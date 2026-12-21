import { randomBytes, randomInt } from 'node:crypto';

const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GOALS = new Set([0, 100, 400, 1000]);
const TTL = 12 * 60 * 60 * 1000;
const STATES = new Set(['ready', 'running', 'finished']);

export class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const reject = (status, message) => { throw new RequestError(status, message); };
const normalizeName = value => {
  const name = typeof value === 'string' ? value.normalize('NFC').trim().replace(/ +/g, ' ') : '';
  if (name.length < 2 || name.length > 24 || !/^[\p{L}\p{M}\p{N} ._'’-]+$/u.test(name))
    reject(400, 'Escribe un alias de 2 a 24 caracteres, sin símbolos especiales.');
  return name;
};
const aliasKey = name => name.normalize('NFKC').toLowerCase();
const roomCode = () => Array.from({ length: 6 }, () => CODE[randomInt(CODE.length)]).join('');
const numberIn = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
const strictKeys = (obj, keys) => {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
      Object.keys(obj).some(key => !keys.includes(key)))
    reject(400, 'La solicitud contiene datos no admitidos.');
};

export function createRooms({ now = Date.now, ttl = TTL, capacity = 500, maxPlayers = 24 } = {}) {
  const rooms = new Map();
  const cleanup = (time = now()) => {
    for (const [code, room] of rooms) if (time - room.touched >= ttl) rooms.delete(code);
  };
  const expose = room => ({
    code: room.code, goal: room.goal, players: [...room.players.values()].map(x => ({ ...x }))
  });
  const lookup = code => {
    const room = rooms.get(code);
    if (room && now() - room.touched < ttl) return room;
    rooms.delete(code);
    reject(404, 'No encontré esa sala. Revisa el código o crea una nueva.');
  };
  function matchPlayer(room, token) {
    const id = room.tokens.get(token);
    if (!id) reject(401, 'Tu sesión ya no está activa. Vuelve a entrar con el código.');
    return room.players.get(id);
  }
  function addPlayer(room, name) {
    if ([...room.players.values()].some(player => aliasKey(player.name) === aliasKey(name)))
      reject(409, 'Ese alias ya participa en esta carrera. Usa el mismo navegador para volver o elige otro alias.');
    if (room.players.size >= maxPlayers) reject(409, 'La sala está llena.');
    const token = randomBytes(32).toString('base64url');
    const id = randomBytes(10).toString('hex');
    room.players.set(id, { id, name, state: 'ready', meters: 0, seconds: 0 });
    room.tokens.set(token, id);
    room.touched = now();
    return { token, playerId: id, room: expose(room) };
  }
  return {
    cleanup,
    directory() {
      cleanup();
      const open = [...rooms.values()].filter(room =>
        [...room.players.values()].some(player => player.state !== 'finished'));
      return { rooms: open.sort((a, b) => b.touched - a.touched).slice(0, 30).map(room => ({
        code: room.code,
        goal: room.goal,
        count: room.players.size,
        running: [...room.players.values()].some(player => player.state === 'running' || player.state === 'finished'),
      })) };
    },
    create(body) {
      strictKeys(body, ['name', 'goal']);
      const name = normalizeName(body.name);
      if (!GOALS.has(body.goal)) reject(400, 'Elige recorrido libre, 100 m, 400 m o 1 km.');
      cleanup();
      if (rooms.size >= capacity) reject(503, 'Hay muchas carreras abiertas; inténtalo más tarde.');
      let code;
      do { code = roomCode(); } while (rooms.has(code));
      const room = { code, goal: body.goal, players: new Map(), tokens: new Map(), touched: now() };
      rooms.set(code, room);
      return addPlayer(room, name);
    },
    join(code, body, token) {
      strictKeys(body, ['name']);
      const room = lookup(code), name = normalizeName(body.name);
      const id = token && room.tokens.get(token), previous = id && room.players.get(id);
      if (previous && aliasKey(previous.name) === aliasKey(name)) {
        room.touched = now();
        return { token, playerId: id, room: expose(room) };
      }
      return addPlayer(room, name);
    },
    read(code, token) {
      const room = lookup(code);
      matchPlayer(room, token);
      room.touched = now();
      return { room: expose(room) };
    },
    progress(code, token, body) {
      const room = lookup(code), player = matchPlayer(room, token);
      strictKeys(body, ['state', 'meters', 'seconds']);
      const { state, meters, seconds } = body;
      if (!STATES.has(state) || !numberIn(meters, 250000) || !numberIn(seconds, 86400))
        reject(400, 'No se pudo guardar ese avance.');
      // A retry after finishing or a stale "ready" message is read-only.
      if (player.state !== 'finished' && state !== 'ready' &&
          meters >= player.meters && seconds >= player.seconds)
        Object.assign(player, { state, meters, seconds });
      room.touched = now();
      return { room: expose(room) };
    }
  };
}

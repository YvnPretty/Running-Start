import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createRaceServer } from './server.mjs';
import { createRooms } from './rooms.mjs';

async function useServer(t, options = {}) {
  const server = createRaceServer(options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const { port } = server.address();
  return async (path, { body, token, method, headers = {} } = {}) => {
    const response = await fetch('http://127.0.0.1:' + port + path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...headers
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, headers: response.headers, data: response.status === 204 ? null : await response.json() };
  };
}
test('a late runner joins the same running room; progress is private, monotonic, immutable', async t => {
  const req = await useServer(t);
  const created = await req('/rooms', { body: { name: 'César', goal: 400 } });
  assert.equal(created.status, 201);
  const a = created.data, path = '/rooms/' + a.room.code;
  assert.equal((await req(path + '/progress', { token: a.token, body: { state: 'running', meters: 40, seconds: 22 } })).status, 200);
  const join = await req(path + '/join', { body: { name: 'Azucena' } });
  assert.equal(join.status, 201);
  const b = join.data;
  assert.equal(b.room.code, a.room.code);
  assert.notEqual(a.playerId, b.playerId);
  assert.notEqual(a.token, b.token);
  assert.deepEqual(b.room.players.map(p => [p.state, p.meters]), [['running', 40], ['ready', 0]]);
  await req(path + '/progress', { token: b.token, body: { state: 'running', meters: 12, seconds: 8 } });
  const first = await req(path + '/progress', { token: a.token, body: { state: 'running', meters: 25, seconds: 25 } });
  assert.deepEqual(first.data.room.players.map(p => [p.meters, p.seconds]), [[40, 22], [12, 8]]);
  await req(path + '/progress', { token: a.token, body: { state: 'finished', meters: 400, seconds: 245 } });
  const retry = await req(path + '/progress', { token: a.token, body: { state: 'running', meters: 505, seconds: 285 } });
  assert.deepEqual(retry.data.room.players[0], { id: a.playerId, name: 'César', state: 'finished', meters: 400, seconds: 245 });
  assert.equal(JSON.stringify(retry.data).includes(a.token), false);
  const other = (await req('/rooms', { body: { name: 'Leo', goal: 0 } })).data;
  assert.equal((await req(path, { token: other.token })).status, 401);
  assert.equal((await req(path)).status, 401);
});
test('public directory lists active rooms with no participant data and omits all-finished rooms', async t => {
  const req = await useServer(t);
  const a = (await req('/rooms', { body: { name: 'Persona privada', goal: 100 } })).data;
  const path = '/rooms/' + a.room.code;
  assert.deepEqual((await req('/rooms')).data, { rooms: [{ code: a.room.code, goal: 100, count: 1, running: false }] });
  await req(path + '/progress', { token: a.token, body: { state: 'running', meters: 42, seconds: 12 } });
  assert.deepEqual((await req('/rooms')).data.rooms[0], { code: a.room.code, goal: 100, count: 1, running: true });
  await req(path + '/progress', { token: a.token, body: { state: 'finished', meters: 102, seconds: 30 } });
  assert.deepEqual((await req('/rooms')).data, { rooms: [] });
});
test('rejects coordinates, invalid aliases, out-of-range movement and oversized bodies', async t => {
  const req = await useServer(t);
  assert.equal((await req('/rooms', { body: { name: 'Leo', goal: 999 } })).status, 400);
  assert.equal((await req('/rooms', { body: { name: '<b>Leo</b>', goal: 100 } })).status, 400);
  assert.equal((await req('/rooms', { body: { name: 'A'.repeat(1100), goal: 0 } })).status, 413);
  const a = (await req('/rooms', { body: { name: 'Leo', goal: 100 } })).data;
  const path = '/rooms/' + a.room.code + '/progress';
  const submit = body => req(path, { token: a.token, body });
  assert.equal((await submit({ state: 'running', meters: 100, seconds: 30, lat: 1 })).status, 400);
  assert.equal((await submit({ state: 'running', meters: -2, seconds: 30 })).status, 400);
});
test('only allows expected production browser origin and preflights cleanly', async t => {
  const req = await useServer(t, { dev: false });
  const allowed = await req('/rooms', { method: 'OPTIONS', headers: { origin: 'https://yvnpretty.github.io' } });
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://yvnpretty.github.io');
  assert.equal((await req('/healthz', { headers: { origin: 'https://unrelated.example' } })).status, 403);
  assert.deepEqual((await req('/healthz')).data, { ok: true });
});
test('idle rooms expire and participant limits apply', () => {
  let clock = 0;
  const rooms = createRooms({ now: () => clock, ttl: 50, maxPlayers: 1 });
  const a = rooms.create({ name: 'Leo', goal: 0 });
  assert.throws(() => rooms.join(a.room.code, { name: 'Juan' }), { status: 409 });
  clock = 51;
  assert.throws(() => rooms.read(a.room.code, a.token), { status: 404 });
  assert.deepEqual(rooms.directory(), { rooms: [] });
});
test('duplicate alias is rejected; the original token can rejoin without creating another player', async t => {
  const req=await useServer(t);
  const a=(await req('/rooms',{body:{name:'Prettyvatt00',goal:100}})).data;
  const p='/rooms/'+a.room.code;
  assert.equal((await req(p+'/join',{body:{name:'  prettyVATT00  '}})).status,409);
  const other=(await req(p+'/join',{body:{name:'Runner Friend'}})).data;
  assert.equal((await req(p+'/join',{token:other.token,body:{name:'Prettyvatt00'}})).status,409);
  const again=await req(p+'/join',{token:a.token,body:{name:'prettyvatt00'}});
  assert.equal(again.data.playerId,a.playerId);
  assert.equal(again.data.room.players.length,2);
  assert.equal(again.data.room.players[0].name,'Prettyvatt00');
});

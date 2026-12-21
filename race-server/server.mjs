import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createRooms, RequestError } from './rooms.mjs';

const PAGES_ORIGIN = 'https://yvnpretty.github.io';
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;
const allowedOrigins = new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean));
const AUTH = /^Bearer ([A-Za-z0-9_-]{43})$/i;
const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
};
async function parseBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
    throw new RequestError(415, 'Envía una solicitud JSON.');
  if (Number(req.headers['content-length'] || 0) > 1024)
    throw new RequestError(413, 'La solicitud es demasiado grande.');
  let size = 0, chunks = [];
  // Do not destroy the stream early: keep a friendly JSON response for oversized bodies.
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= 1024) chunks.push(chunk);
  }
  if (size > 1024) throw new RequestError(413, 'La solicitud es demasiado grande.');
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new RequestError(400, 'La solicitud no contiene un JSON válido.'); }
}
function requestLimit() {
  const counters = new Map();
  let start = 0;
  return (key, limit) => {
    const time = Date.now();
    if (time - start >= 60000) { counters.clear(); start = time; }
    if (!counters.has(key) && counters.size >= 10000) return false;
    const count = (counters.get(key) || 0) + 1;
    counters.set(key, count);
    return count <= limit;
  };
}

export function createRaceServer({ rooms = createRooms(), dev = process.env.NODE_ENV !== 'production' } = {}) {
  const rate = requestLimit();
  const server = createServer({ requestTimeout: 12000, headersTimeout: 8000 }, async (req, res) => {
    const origin = req.headers.origin;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Origin');
    if (origin && origin !== PAGES_ORIGIN && !allowedOrigins.has(origin) && !(dev && DEV_ORIGIN.test(origin)))
      return json(res, 403, { error: 'Este origen no tiene acceso a las salas.' });
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Headers': 'authorization, content-type',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Max-Age': '600'
      });
      return res.end();
    }
    try {
      const path = new URL(req.url, 'http://race.local').pathname;
      if (req.method === 'GET' && path === '/healthz') return json(res, 200, { ok: true });
      const token = AUTH.exec(req.headers.authorization || '')?.[1];
      const ip = req.socket.remoteAddress || 'unknown';
      if (!rate('ip:' + ip, 600) || (token ? !rate('token:' + token, 80) : !rate('anon:' + ip, 120))) {
        res.setHeader('Retry-After', '60');
        throw new RequestError(429, 'Demasiadas solicitudes. Espera un momento e inténtalo otra vez.');
      }
      if (req.method === 'GET' && path === '/rooms') return json(res, 200, rooms.directory());
      if (req.method === 'POST' && path === '/rooms') return json(res, 201, rooms.create(await parseBody(req)));
      const route = /^\/rooms\/([A-Z2-9]{6})(?:\/(join|progress))?$/i.exec(path);
      if (!route) throw new RequestError(404, 'Esa ruta no existe.');
      const code = route[1].toUpperCase(), action = route[2];
      if (req.method === 'POST' && action === 'join') return json(res, 201, rooms.join(code, await parseBody(req), token));
      if (!token) throw new RequestError(401, 'Primero entra a la sala.');
      if (req.method === 'GET' && !action) return json(res, 200, rooms.read(code, token));
      if (req.method === 'POST' && action === 'progress')
        return json(res, 200, rooms.progress(code, token, await parseBody(req)));
      throw new RequestError(405, 'Ese método no está disponible.');
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof RequestError) json(res, error.status, { error: error.message });
      else {
        console.error('Error interno de la API de carreras:', error?.name || 'Error');
        json(res, 500, { error: 'No se pudo atender la solicitud.' });
      }
    }
  });
  const expiry = setInterval(() => rooms.cleanup(), 60000);
  expiry.unref();
  server.on('close', () => clearInterval(expiry));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8787);
  createRaceServer().listen(port, '0.0.0.0', () => console.log('Race API listening on port %d', port));
}

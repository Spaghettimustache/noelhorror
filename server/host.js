// ===== NOEL's server. It does two jobs: it hands out the game page, and it connects everyone who typed the same room code.
// No packages: only Node itself. Run it with  node server/host.js  and open http://localhost:8787
// Rooms live in memory only. Nothing anybody says or does is written down: voices are passed on and forgotten.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const PORT = process.env.PORT || 8787, ROOT = path.join(__dirname, '..'), MAX_IN_ROOM = 8, MAX_MESSAGE = 16 * 1024, VERSION = 2;

// ---- the game page
const OPEN = /^\/(index\.html|style\.css|servers\.js|app\.webmanifest|(src|vendor|fonts|audio|icons)\/[\w.-]+)$/;   // (only these: nothing else in the folder is served)
const KIND = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mp3: 'audio/mpeg', woff2: 'font/woff2', png: 'image/png', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8' };
const cache = new Map();
function file(url) {
  const p = url === '/' ? '/index.html' : url; if (!OPEN.test(p) || p.includes('..')) return null; if (cache.has(p) && !process.env.NOEL_DEV) return cache.get(p);
  try { const raw = fs.readFileSync(path.join(ROOT, p)), ext = p.split('.').pop(), text = /^(html|css|js|webmanifest|txt)$/.test(ext); const f = { raw, gz: text ? zlib.gzipSync(raw, { level: 9 }) : null, type: KIND[ext] || 'application/octet-stream', tag: '"' + crypto.createHash('sha1').update(raw).digest('base64url').slice(0, 16) + '"' }; cache.set(p, f); return f; } catch { return null; }
}
const server = http.createServer((req, res) => {
  const url = decodeURI0(req.url.split('?')[0]); res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (url === '/noel') { let n = 0; for (const r of rooms.values()) n += r.players.size; res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ noel: VERSION, players: n, rooms: rooms.size })); }   // (how the game knows this is a NOEL server, and that it's awake)
  const f = file(url); if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not here'); }
  const h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', vary: 'Accept-Encoding' }; if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, h); return res.end(); }
  const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || ''); if (gz) h['content-encoding'] = 'gzip'; const body = gz ? f.gz : f.raw; h['content-length'] = body.length; res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : body);
});
function decodeURI0(u) { try { return decodeURIComponent(u); } catch { return '/?'; } }

// ---- the rooms: code -> { players, host }. The host is the game that decides what NOEL does; if they leave, somebody else's does.
const rooms = new Map(); let nextId = 1;
const HOST_ONLY = new Set(['new', 'sync', 'note', 'spot', 'chase', 'calm', 'finale', 'win', 'mimic']), ANYONE = new Set(['hello', 'take', 'seen', 'dead', 'out']);
const cleanCode = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const cleanName = n => String(n ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12) || 'Somebody';
const cleanSkin = s => Math.max(0, Math.min(63, s | 0));
const say = (p, m) => frame(p.socket, 1, Buffer.from(typeof m === 'string' ? m : JSON.stringify(m)));
const tellRoom = (r, m, not) => { const s = JSON.stringify(m); for (const p of r.players.values()) if (p !== not) say(p, s); };
const asleep = p => Date.now() - (p.heard || 0) > 4000;   // (a phone that locked, a headset somebody took off: still connected, but their game has stopped)
function pickHost(r) { const all = [...r.players.values()], h = all.find(p => p.playing && !asleep(p)) || all.find(p => p.playing) || all[0]; const now = r.players.get(r.host); if (now && ((now.playing && (!asleep(now) || asleep(h))) || !h.playing)) return; r.host = h ? h.id : 0; if (h) tellRoom(r, { t: 'host', id: r.host }); }
function join(p, m) {
  if (p.room) leave(p); if ((m.v | 0) !== VERSION) return say(p, { t: 'no', why: 'old' }); const code = cleanCode(m.code); if (code.length < 2) return say(p, { t: 'no', why: 'code' });
  let r = rooms.get(code); if (!r) rooms.set(code, r = { code, players: new Map(), host: 0 }); if (r.players.size >= MAX_IN_ROOM) return say(p, { t: 'no', why: 'full' });
  p.name = cleanName(m.name); p.skin = cleanSkin(m.skin); p.playing = false; p.room = r; const others = [...r.players.values()].map(card); r.players.set(p.id, p); if (!r.host) r.host = p.id;
  say(p, { t: 'in', id: p.id, code, host: r.host, players: others }); tellRoom(r, { t: '+', ...card(p) }, p);
}
const card = p => ({ id: p.id, name: p.name, skin: p.skin, playing: p.playing, map: p.map || 1 });
function leave(p) { const r = p.room; if (!r) return; p.room = null; p.playing = false; r.players.delete(p.id); if (!r.players.size) return void rooms.delete(r.code); tellRoom(r, { t: '-', id: p.id }); pickHost(r); }
function heard(p, text) {
  let m; try { m = JSON.parse(text); } catch { return; } if (!m || typeof m !== 'object') return; const r = p.room;
  if (m.t === 'hi') return join(p, m); if (m.t === 'bye') return leave(p); if (!r) return;
  if (m.t === 's') { if (!Array.isArray(m.s) || m.s.length > 40) return; p.heard = Date.now(); const out = JSON.stringify({ t: 's', id: p.id, s: m.s, n: r.host === p.id && Array.isArray(m.n) ? m.n.slice(0, 12) : undefined }); for (const q of r.players.values()) if (q !== p && q.playing && q.socket.writableLength < 65536) say(q, out); return; }   // (where everyone is: skipped for anyone who can't keep up)
  if (m.t === 'play') { p.playing = !!m.on; p.map = Number.isInteger(m.map) && m.map > 0 && m.map < 100 ? m.map : 1; p.heard = Date.now(); tellRoom(r, { t: 'play', id: p.id, on: p.playing, map: p.map }, p); return pickHost(r); }
  if (m.t === 'me') { p.name = cleanName(m.name); p.skin = cleanSkin(m.skin); return tellRoom(r, { t: 'me', ...card(p) }, p); }
  if (m.t === 'e') { const isHost = r.host === p.id; if (!(ANYONE.has(m.e) || (HOST_ONLY.has(m.e) && isHost))) return; m.from = p.id; const s = JSON.stringify(m); if (['hello', 'take', 'seen'].includes(m.e)) { const h = r.players.get(r.host); if (h) say(h, s); } else if (m.to) { const q = r.players.get(m.to | 0); if (q) say(q, s); } else tellRoom(r, m, p); }
}
function spoke(p, data) {   // a bit of somebody's voice: [1, count, 640 bytes] in, [1, who, who, count, 640 bytes] out
  if (!p.room || data[0] !== 1 || data.length < 3 || data.length > 1300) return; const out = Buffer.concat([Buffer.from([1, p.id >> 8 & 255, p.id & 255]), data.subarray(1)]); for (const q of p.room.players.values()) if (q !== p && q.socket.writableLength < 65536) frame(q.socket, 2, out);
}

// ---- WebSockets, by hand
function frame(socket, op, body) { if (socket.destroyed) return; const n = body.length, h = n < 126 ? Buffer.from([0, n]) : n < 65536 ? Buffer.from([0, 126, n >> 8, n & 255]) : null; if (!h) return; h[0] = 0x80 | op; socket.write(Buffer.concat([h, body])); }
const everyone = new Set();
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key']; if (!key || req.url.split('?')[0] !== '/play') return socket.destroy();
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n'); socket.setNoDelay(true);
  if (nextId > 65000) nextId = 1; const p = { id: nextId++, socket, room: null, playing: false, alive: true, budget: 200, name: '', skin: 0 }; everyone.add(p); let buf = Buffer.alloc(0), parts = [], size = 0, kind = 0;
  const end = () => { if (!everyone.delete(p)) return; leave(p); socket.destroy(); };
  socket.on('data', chunk => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    while (buf.length >= 2) {
      const fin = buf[0] & 128, op = buf[0] & 15; let n = buf[1] & 127, o = 2; if (!(buf[1] & 128)) return end(); if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; } else if (n === 127) return end(); if (size + n > MAX_MESSAGE) return end(); if (buf.length < o + 4 + n) return;
      const k = buf.subarray(o, o + 4), d = Buffer.from(buf.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) d[i] ^= k[i & 3]; buf = buf.subarray(o + 4 + n); p.alive = true;
      if (op === 8) { frame(socket, 8, Buffer.alloc(0)); return end(); } if (op === 9) { frame(socket, 10, d); continue; } if (op === 10) continue;
      if (op) kind = op; parts.push(d); size += n; if (!fin) continue; const all = parts.length > 1 ? Buffer.concat(parts) : parts[0]; parts = []; size = 0;
      if (--p.budget < 0) { if (p.budget < -600) return end(); continue; }   // (too much at once: ignored, then cut off)
      try { kind === 2 ? spoke(p, all) : heard(p, all.toString('utf8')); } catch (e) { console.error(e); }
    }
  });
  socket.on('close', end); socket.on('error', end); socket.on('end', end);
});
setInterval(() => { for (const r of rooms.values()) { const h = r.players.get(r.host); if (h && h.playing && asleep(h)) pickHost(r); } }, 1000).unref();
setInterval(() => { for (const p of everyone) p.budget = Math.min(200, Math.max(p.budget, 0) + 80); }, 1000).unref();
setInterval(() => { for (const p of everyone) { if (!p.alive) { p.socket.destroy(); continue; } p.alive = false; frame(p.socket, 9, Buffer.alloc(0)); } }, 15000).unref();
server.listen(PORT, () => console.log('NOEL is at http://localhost:' + PORT));

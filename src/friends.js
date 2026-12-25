// ===== The others: the line to the server, everybody's body, and what each game tells the rest.
// Whoever's game is the host runs NOEL; everyone else is told where he is. (server/host.js picks the host, and a new one if they go)
import { V3, Q, lerp, clamp, damp, deltaAngle } from './util.js';
import { Ape } from './ape.js';
import { Mouth, mic } from './voice.js';
import { play } from './audio.js';
import { headWorld, headWorldQ, walk } from './locomotion.js';
import { SCHOOL, CLOUDS, realMap } from './maps.js';
export const VERSION = 2;
const LATE = 0.13, r3 = v => Math.round(v * 1000) / 1000;
export const tidy = u => { u = String(u || '').trim().replace(/\/+$/, ''); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = (/^(localhost|127\.|192\.168\.|10\.)/.test(u) ? 'http://' : 'https://') + u; try { return new URL(u).origin; } catch { return ''; } };
export async function awake(url, ms = 90000) {   // is there a NOEL server there? (a free one that's gone to sleep takes up to a minute to answer)
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url + '/noel', { signal: c.signal, cache: 'no-store' }); return r.ok && +(await r.json()).noel || 0; } catch { return 0; } finally { clearTimeout(t); }
}
export class Friends {
  constructor(scene) { this.scene = scene; this.peers = new Map(); this.on = false; this.id = 0; this.host = 0; this.code = ''; this.t = 0; this.tick = 0; this.held = false; this.onevent = () => { }; this.onchange = () => { }; this.onback = () => { }; this.inGame = false; this.noel = null; mic.send = b => { if (this.on && this.ws.bufferedAmount < 30000) this.ws.send(b); }; }
  get isHost() { return !this.on || this.host === this.id; }
  get roomMap() { for (const p of this.peers.values()) if (p.playing) return p.map; return 0; }   // (which map the others are already on)
  get playing() { const a = []; for (const p of this.peers.values()) if (p.playing && p.buf.length) a.push(p); return a; }
  nameOf(id) { return id === this.id ? this.me.name : this.peers.get(id)?.name || 'Somebody'; }
  // ---- the line
  join(url, me) { this.url = url; this.me = me; this.wanted = true; return this.open(); }
  open() {
    return new Promise((ok, no) => {
      let settled = false; const fail = why => { if (!settled) { settled = true; no(new Error(why)); } }; let ws; try { ws = new WebSocket(this.url.replace(/^http/, 'ws') + '/play'); } catch { return fail('down'); } ws.binaryType = 'arraybuffer'; this.ws?.close?.(); this.ws = ws; const late = setTimeout(() => { fail('down'); ws.close(); }, 15000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', v: VERSION, ...this.me }));
      ws.onmessage = e => { if (this.ws !== ws) return; if (typeof e.data !== 'string') return this.voice(new Uint8Array(e.data)); const m = JSON.parse(e.data); if (m.t === 'in') { clearTimeout(late); settled = true; this.on = true; this.id = m.id; this.host = m.host; this.code = m.code; this.me.code = m.code; this.clear(); for (const p of m.players) this.add(p); ok(m); this.onchange(); } else if (m.t === 'no') { clearTimeout(late); this.wanted = false; fail(m.why); ws.close(); } else this.heard(m); };
      ws.onclose = () => { clearTimeout(late); fail('down'); if (this.ws !== ws) return; const was = this.on; this.on = false; this.clear(); if (was) this.onchange(); if (was && this.wanted) this.again(0); };
    });
  }
  async again(n) { if (!this.wanted || this.on || n > 14) { if (n > 14) { this.wanted = false; this.onchange(); } return; } await new Promise(r => setTimeout(r, Math.min(6000, 700 * (n + 1)))); if (!this.wanted || this.on) return; try { await this.open(); if (this.inGame) this.raw({ t: 'play', on: true, map: this.map }); this.onback(); } catch { this.again(n + 1); } }
  leave() { this.wanted = false; const w = this.ws; this.ws = null; this.on = false; this.code = ''; this.clear(); try { w?.close(); } catch { } this.onchange(); }
  raw(m) { if (this.on && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  send(e, m = {}) { this.raw({ ...m, t: 'e', e }); }
  play(on, map) { this.inGame = on; if (map) this.map = map; this.raw({ t: 'play', on, map: this.map }); if (!on) for (const p of this.peers.values()) p.ape.show(false); }
  change(name, skin) { Object.assign(this.me ||= {}, { name, skin }); this.raw({ t: 'me', name, skin }); }
  // ---- who's here
  add(m) { const p = { id: m.id, name: m.name, skin: m.skin, playing: !!m.playing, map: realMap(m.map), buf: [], ape: new Ape(this.scene, m.skin % 8, { name: m.name }), mouth: new Mouth(), at: new V3(), q: new Q(), hand: [new V3(), new V3()], hq: [new Q(), new Q()], vr: false, dead: false, out: false, step: 0 }; p.ape.show(false); this.peers.set(m.id, p); return p; }
  drop(p) { p.ape.dispose(); p.mouth.end(); this.peers.delete(p.id); }
  clear() { for (const p of [...this.peers.values()]) this.drop(p); this.noel = null; }
  heard(m) {
    const p = this.peers.get(m.id ?? m.from); if (m.t === 's') { if (p) this.moved(p, m); return; }
    if (m.t === '+') { this.add(m); this.onchange(); } else if (m.t === '-') { if (p) { this.drop(p); this.onevent({ e: 'left', name: p.name, playing: p.playing }); } this.onchange(); } else if (m.t === 'host') { this.host = m.id; this.noel = null; this.onchange(); } else if (m.t === 'play') { if (p && p.playing && m.on) { p.map = realMap(m.map); p.buf = []; p.dead = p.out = false; } else if (p) { p.map = realMap(m.map); p.playing = m.on; p.buf = []; p.dead = p.out = false; if (!m.on) p.ape.show(false); else this.onevent({ e: 'joined', name: p.name }); } this.onchange(); } else if (m.t === 'me') { if (p) { p.name = m.name; p.skin = m.skin; p.ape.look(m.skin % 8); p.ape.tag(m.name, p.noMic); } this.onchange(); }
    else if (m.t === 'e') { if (p && m.e === 'dead') p.dead = true; if (p && m.e === 'out') p.out = true; this.onevent(m); }
  }
  voice(b) { const p = this.peers.get(b[1] << 8 | b[2]); if (p) p.mouth.hear(b.subarray(4)); }
  hush(on) { for (const p of this.peers.values()) { p.mouth.hush = on; p.mouth.quiet(); } }
  mute(id) { const p = this.peers.get(id); if (p) { p.mouth.muted = !p.mouth.muted; p.mouth.quiet(); this.onchange(); } }
  // ---- where everyone is
  moved(p, m) { const s = m.s; if (s.length < 22 || s.some(v => typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 500)) return; const f = s[21]; p.vr = !!(f & 1); p.dead = !!(f & 2); p.out = !!(f & 4); if (p.noMic !== !(f & 8)) { p.noMic = !(f & 8); p.ape.tag(p.name, p.noMic); } p.buf.push({ t: this.t, s }); if (p.buf.length > 14) p.buf.shift(); if (m.n && m.n.length >= 7 && m.n.every(Number.isFinite) && m.id === this.host) this.noel = m.n; }
  update(dt, cam, g) {
    this.t += dt; if (!this.on) return;
    if (this.inGame && (this.tick += dt) >= 1 / 15) { this.tick = Math.min(this.tick - 1 / 15, 1 / 15); const h = headWorld(), q = headWorldQ(), A = g.arms, s = [h.x, h.y, h.z, q.x, q.y, q.z, q.w]; for (const i of [0, 1]) { const v = A.hand[i], k = A.q[i]; s.push(v.x, v.y, v.z, k.x, k.y, k.z, k.w); } s.push((walk.on ? 0 : 1) | (g.phase === 'dead' ? 2 : 0) | (g.phase === 'out' ? 4 : 0) | (mic.on && !mic.muted ? 8 : 0)); for (const c of A.ape.grip) s.push(...c); const n = g.noel; this.raw({ t: 's', s: s.map(r3), n: !this.isHost ? undefined : g.map === CLOUDS ? (n2 => [n2.pos.x, n2.pos.z, n2.yaw, n2.pos.y, n2.still ? 1 : 0, n2.tall, 0].map(r3))(g.heaven.angel) : g.map === SCHOOL ? [n.pos.x, n.pos.z, n.yaw, n.legGoal, n.leanGoal, n.reachGoal, n.jawGoal, n.visible ? 1 : 0].map(r3) : ['notice', 'chase', 'finale'].includes(g.world) ? [n.pos.x, n.pos.z, n.yaw, n.legGoal, n.leanGoal, n.reachGoal, n.jawGoal].map(r3) : undefined }); }
    for (const p of this.peers.values()) {
      if (!this.inGame || !p.playing || !p.buf.length) { p.mouth.at(cam.clone().add(new V3(0, 0.5, 0)), dt); continue; } const T = this.t - LATE, b = p.buf; let i = b.length - 1; while (i > 0 && b[i].t > T) i--; const a = b[i], c = b[Math.min(i + 1, b.length - 1)]; let k = c.t > a.t ? clamp((T - a.t) / (c.t - a.t)) : 1; if (Math.hypot(a.s[0] - c.s[0], a.s[2] - c.s[2]) > 4) k = 1;
      const v = (o, at) => o.set(lerp(a.s[at], c.s[at], k), lerp(a.s[at + 1], c.s[at + 1], k), lerp(a.s[at + 2], c.s[at + 2], k)), q = (o, at) => o.set(a.s[at], a.s[at + 1], a.s[at + 2], a.s[at + 3]).slerp(new Q(c.s[at], c.s[at + 1], c.s[at + 2], c.s[at + 3]), k).normalize(), was = p.at.clone();
      v(p.at, 0); q(p.q, 3); v(p.hand[0], 7); q(p.hq[0], 10); v(p.hand[1], 14); q(p.hq[1], 17); p.mouth.at(p.at, dt); if (this.held) continue; for (let n = 0; n < 6; n++) p.ape.grip[n / 3 | 0][n % 3] = clamp(lerp(a.s[22 + n] ?? 0, c.s[22 + n] ?? 0, k), -0.4, 1);
      const here = !p.dead && !p.out; p.ape.show(here); p.ape.pose(p.at, p.q, p.hand, p.hq, dt); p.ape.wear(p.mouth.level > 0.025 && Math.sin(this.t * 17 + p.id) > -0.35 ? 'talk' : 'calm'); p.ape.label2(cam);
      const go = Math.hypot(p.at.x - was.x, p.at.z - was.z); if (here && go < 2 && (p.step += go) > 0.85) { p.step = 0; const d = p.at.distanceTo(cam); if (d < 16) play((g.map === CLOUDS ? 'puff' : g.lv?.foot || 'snow') + Math.floor(Math.random() * 3), { at: p.hand[0], vol: 0.55, vary: 0.12, ref: 1.4 }); }
    }
  }
  follow(n, dt) {   // (a guest's NOEL goes where the host says)
    const w = this.noel; if (!w) return; const ox = n.pos.x, oz = n.pos.z; if (Math.hypot(w[0] - ox, w[1] - oz) > 6) { n.show(w[0], w[1], w[2]); } else { n.pos.x = damp(ox, w[0], 9, dt); n.pos.z = damp(oz, w[1], 9, dt); } n.vel.x = damp(n.vel.x, (n.pos.x - ox) / dt, 8, dt); n.vel.z = damp(n.vel.z, (n.pos.z - oz) / dt, 8, dt); n.yaw += deltaAngle(n.yaw, w[2]) * (1 - Math.exp(-10 * dt)); n.legGoal = w[3]; n.leanGoal = w[4]; n.reachGoal = w[5]; n.jawGoal = w[6];
  }
}

// ===== THE LAST MAP's rules. Seven strawberries, and somebody who wants them. While he's patient the sun's coming up and he only moves when nobody's looking.
// When his patience runs out everything goes red, his face opens, and the game shuts. (Not "you lose": the page really goes away.)
import * as THREE from '../vendor/three.module.min.js';
import { V3, clamp, lerp, smooth, damp, rand, pick, shuffle, deltaAngle } from './util.js';
import { G, mat } from './gfx.js';
import { buildClouds, Berry, FALL, ISLES } from './clouds.js';
import { Angel, eyeTex } from './angel.js';
import { play } from './audio.js';
import { CLOUDS, TITLE, nextMap } from './maps.js';
import { headWorld, headWorldQ, forward, handWorld, gorilla, teleport, walk } from './locomotion.js';

export const COUNT = 7, TIME = 130, MORE = 18;   // how many, how long he waits, and how many seconds each one buys you
const PARTS = ['fog', 'glow', 'amb', 'low', 'sun', 'sky'];
const DAWN = { fog: [0.86, 0.56, 0.58], glow: [1.24, 0.74, 0.32], amb: [0.47, 0.37, 0.54], low: [0.38, 0.25, 0.34], sun: [1.42, 0.7, 0.28], sky: [1, 1, 1] }, ROSE = { fog: [0.84, 0.36, 0.44], glow: [1.2, 0.5, 0.3], amb: [0.46, 0.3, 0.48], low: [0.34, 0.17, 0.26], sun: [1.5, 0.52, 0.26], sky: [1.02, 0.7, 0.76] }, RUST = { fog: [0.52, 0.13, 0.13], glow: [1.1, 0.26, 0.1], amb: [0.36, 0.17, 0.23], low: [0.26, 0.08, 0.1], sun: [1.4, 0.28, 0.12], sky: [0.86, 0.34, 0.32] };
export const SKY = {   // (the same moods as the woods have, up here)
  calm: { mono: 0, tint: [1, 0.12, 0.12], d: 0.0095, ...Object.fromEntries(PARTS.map(q => [q, DAWN[q].slice()])) },
  red: { mono: 1, tint: [1.1, 0.012, 0.03], fog: [0.3, 0.3, 0.3], glow: [0.75, 0.75, 0.75], d: 0.02, amb: [0.32, 0.32, 0.32], low: [0.16, 0.16, 0.16], sun: [0.55, 0.55, 0.55], sky: [0.62, 0.62, 0.62] },
  door: { mono: 0, tint: [1, 1, 1], fog: [1, 0.96, 0.86], glow: [1.2, 1.1, 0.8], d: 0.09, amb: [1, 0.96, 0.9], low: [0.8, 0.74, 0.7], sun: [0.4, 0.36, 0.26], sky: [1.6, 1.5, 1.3] },
  white: { mono: 0, tint: [1, 1, 1], fog: [1, 0.99, 0.97], glow: [1, 0.99, 0.97], d: 0.3, amb: [0.8, 0.78, 0.8], low: [0.6, 0.58, 0.6], sun: [0.3, 0.27, 0.24], sky: [9, 9, 9] },
};
const THANKS = ['he can smell them', 'he likes the red ones', "don't look away from him", 'have you been here before?', 'he is counting them', 'one more'];
export class Heaven {
  constructor(g) {
    this.g = g; this.moods = SKY; this.torch = 0; this.root = new THREE.Group(); g.scene.add(this.root); this.c = buildClouds(this.root); this.angel = new Angel(this.root); this.ghost = new Angel(this.root); this.eyeT = eyeTex(); this.berries = []; this.spots = []; this.taken = []; this.end = 0; this.p = 1; this.wake = 0; this.wakeGoal = 0; this.safe = null; this.found = 0;
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.22), mat({ map: g.boardTex, blend: true, color: [0.25, 0.2, 0.35], double: true })); bd.applyMatrix4(this.c.board); this.root.add(bd); this.hole = new THREE.Mesh(new THREE.PlaneGeometry(1, 2.12), mat({ keep: true, color: [0, 0, 0], emit: 1, fogK: 0, double: true })); this.hole.visible = false; this.root.add(this.hole);
  }
  // ---- starting
  choose() { const ks = shuffle(Object.keys(ISLES).filter(k => k !== 'start' && k !== 'top')), at = k => [k, Math.floor(Math.random() * this.c.spots[k].length)]; return [at('top'), ...ks.slice(0, COUNT - 1).map(at), at(ks[COUNT - 1])]; }   // (one is always at his feet. The last one isn't a strawberry)
  fresh() { return { map: CLOUDS, spots: this.choose() }; }
  ok(s) { return Array.isArray(s) && s.length === COUNT + 1 && s.every(q => Array.isArray(q) && this.c.spots[q[0]]?.[q[1]]); }
  reset(spots) {
    const g = this.g; g.quit(); for (const b of this.berries) b.dispose(); this.spots = this.ok(spots) ? spots : this.choose(); this.berries = this.spots.map(([k, i], n) => new Berry(this.root, this.c.T, null, this.c.spots[k][i], n, n === COUNT ? this.eyeT : null)); this.taken = []; this.found = g.notes = 0; this.end = g.t + TIME; this.p = 1; this.told = 0; this.wake = this.wakeGoal = 0;
    for (const d of this.c.doors) d.open = d.goal = 0; this.badDoor = Math.floor(Math.random() * this.c.doors.length); this.hole.visible = false; this.c.gate.open = this.c.gate.goal = 0; Object.assign(this, { safe: null, scares: 0, unseen: 0, close: 0, hooked: false }); this.rest = g.t + 12; this.quietTill = g.t + 14; this.nextPing = g.t + 5; this.nextMimic = g.t + rand(45, 75); this.home();
    g.outs = new Set(); g.outAt = 0; g.said = null; g.reading = 0; g.frozen = false; g.page.hide(); g.msg.hide(); this.mix(1); g.setMood('calm', 99); g.head = g.headGoal = 1; g.arms.berries(0, COUNT, 1); g.onHud(0);
  }
  home() { const h = this.found >= COUNT ? this.c.beside : this.c.home, n = this.angel; n.show(h.pos.x, h.pos.y, h.pos.z, h.yaw); n.anger = n.angerGoal = 0; n.still = true; }
  begin(w) {
    const g = this.g; this.reset(w?.spots); g.phase = g.world = 'calm'; g.start = g.t; g.deaths = 0; g.arms.root.visible = true; g.spawn(); g.veil.a = 1; g.veil.col = [1, 1, 1]; g.veil.to(0, 0.9, [1, 1, 1]); g.board();
    g.loops.heaven = play('heaven', { loop: true, bus: 'amb', vol: 1 }); g.loops.hum = play('hum', { loop: true, at: this.angel.headPos(), vol: 0, ref: 1.6, roll: 1.6 }); g.say([[`FIND ${COUNT} STRAWBERRIES`, 62, '#ff5a6a'], ['before he gets mad', 44, '#ffffff']], 6, 1.8); if (w) this.sync(w);
  }
  state(to) { return { to, map: CLOUDS, spots: this.spots, taken: this.taken, left: this.end - this.g.t }; }
  sync(w, back) {
    const g = this.g; if (back && String(w.spots) !== String(this.spots)) { this.reset(w.spots); g.phase = g.world = 'calm'; } for (const i of w.taken || []) { const b = this.berries[i]; if (b && b.on) { b.on = false; b.k = 0; this.taken.push(i); if (!b.bad) this.found++; } } g.notes = this.found; if (Number.isFinite(w.left)) this.end = g.t + clamp(w.left, 1, TIME); this.count(); if (this.found >= COUNT) this.happy();
  }
  count() { this.g.notes = this.found; this.g.arms.berries(this.found, COUNT, this.p); this.g.onHud(this.found); }
  // ---- what the others' games say. true = dealt with
  hear(m) {
    const g = this.g, F = g.friends; if (m.e === 'take') { const b = g.boss && this.berries[m.i]; if (b && b.on && g.world === 'calm') g.tell('note', { i: m.i, by: m.from, left: Math.min(TIME, this.end - g.t + (b.bad ? 0 : MORE)) }); } else if (m.e === 'note') this.got(m.i, m.by, m.left); else if (m.e === 'seen') { if (g.boss) this.sendHome(); } else if (m.e === 'chase') this.mad(); else if (m.e === 'out') { if (g.boss && g.world === 'calm') g.tell('win', { outs: [F.id, ...F.peers.keys()] }); } else if (m.e === 'win') this.win(); else if (m.e === 'mimic') { this.end += 15; return false; } else return false; return true;
  }
  // ---- every frame, wherever you are
  mix(k = 1) {   // the sky follows his mood: a sunrise, then rose, then blood
    const p = this.found >= COUNT ? 1 : this.p, a = smooth(0.62, 0.3, p), b = smooth(0.3, 0.04, p), c = SKY.calm; for (const q of PARTS) for (let i = 0; i < 3; i++) c[q][i] = lerp(lerp(DAWN[q][i], ROSE[q][i], a), RUST[q][i], b);
  }
  update(dt, view, menu) {
    const g = this.g, c = this.c, t = g.t; if (g.phase === 'calm') { this.p = this.found >= COUNT ? 1 : clamp((this.end - t) / TIME); this.wakeGoal = smooth(0.6, 0.05, this.p) * 0.62; } this.mix();
    c.name.visible = !!menu; c.sky.position.copy(view); this.wake = damp(this.wake, menu ? 0 : this.wakeGoal, this.wakeGoal > 0.9 ? 5 : 0.8, dt);
    const to = this.angel.visible && !menu ? this.angel.headPos().sub(view).normalize() : null; c.skyEyes.forEach((e, i) => { const u = e.material.uniforms, bl = Math.sin(t * (0.5 + i * 0.13) + i * 5) > 0.992 ? 0.1 : 1; u.uOpen.value = clamp(this.wake * (1.15 - (i % 3) * 0.12)) * bl; u.uSky.value.copy(G.uSky.value); e.lookAt(view); const R = new V3(1, 0, 0).applyQuaternion(e.quaternion), U = new V3(0, 1, 0).applyQuaternion(e.quaternion), v = to && this.p < 0.95 && g.phase === 'calm' ? to : new V3(0, 0, 0); u.uLook.value.set(clamp(v.dot(R), -1, 1), clamp(v.dot(U) - 0.2, -1, 1) * (to ? 1 : 0)); });   // (they watch him. At the end they watch you)
    c.sea.position.x = view.x; c.sea.position.z = view.z; c.sea.material.uniforms.map.value.offset.set(0, 0); c.swings.forEach((s, i) => { s.rotation.x = Math.sin(t * 1.9 + i) * [0.55, 0.05, 0.1][i]; }); c.spin.rotation.y += dt * (0.55 + (1 - (this.p ?? 1)) * 3); c.puffs.visible = !G.uLite.value; c.flag.rotation.y = 0.5 + Math.sin(t * 1.3) * 0.35; c.riders.forEach((o, i) => { const v = o.position, near = Math.hypot(v.x - view.x, v.z - view.z) < 5 ? 1 : 0.35; o.rotation.x = Math.sin(t * 3.1 + i * 2) * 0.16 * near; o.rotation.z = Math.sin(t * 2.3 + i) * 0.05 * near; o.rotation.y += deltaAngle(o.rotation.y, Math.atan2(-(view.x - v.x), -(view.z - v.z))) * 0.03; }); c.face.material.uniforms.map.value = this.p < 0.4 ? c.T.scream : c.T.smile; c.duck.rotation.y = Math.sin(t * 0.3) * 0.7 + 2; c.duck.position.y = ISLES.pool[1] - 0.87 + Math.sin(t * 1.3) * 0.03; c.drift.forEach((o, i) => { o.rotation.y = Math.sin(t * 0.4 + i) * 0.5; o.rotation.z = Math.sin(t * 0.7 + i * 2) * 0.06; }); c.water.position.y = ISLES.pool[1] - 0.8 + Math.sin(t * 0.9) * 0.015;
    for (const d of c.doors) { d.open = damp(d.open, d.goal, d.goal ? 2.2 : 5, dt); d.o.rotation.y = d.yaw + d.open * 1.9; } const q = c.gate; q.open = damp(q.open, q.goal, 1.2, dt); q.doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * q.open * 1.75; }); q.beam.visible = q.open > 0.02; q.beam.material.uniforms.uOpacity.value = q.open * 0.6;
    for (const b of this.berries) b.update(dt, t, view); this.angel.update(dt, view); this.ghost.update(dt, view);
  }
  // ---- playing
  play(dt, me) {
    const g = this.g, t = g.t, n = this.angel; this.grab(me); if (g.co) { const r = g.co.next(dt); if (r.done) g.co = null; }
    if (g.phase !== 'calm') return; if (me.y < FALL + 1.5) this.fell(); else if (this.c.near(me.x, me.y, me.z) !== null) { const I = this.c.at(me); if (Math.hypot(me.x - I.x, me.z - I.z) < I.r - 1.2) this.safe = me.clone(); }
    if (g.boss) this.decide(dt); else this.follow(dt); if (g.phase !== 'calm') return; this.calm(dt, me);
    if (this.c.gate.open > 0.5 && !this.hooked && Math.hypot(me.x - this.c.gate.pos.x, me.z - this.c.gate.pos.z) < 1.7) { this.hooked = true; if (g.boss) g.tell('win', { outs: [g.friends.id, ...g.friends.peers.keys()] }); else g.friends.send('out'); }
  }
  grab(me) {   // touch it (VR), or go up to it
    const g = this.g; g.prompt = null; if (g.frozen || g.phase !== 'calm') return; for (const b of this.berries) if (b.on) { const d = me.distanceTo(b.pos); if (d > 3) continue; let got = false; if (walk.on) { const to = b.pos.clone().sub(me).normalize(); if (d < 2.3 && (to.dot(g.fwd) > 0.5 || d < 1)) { g.prompt = b; got = g.press || (d < 0.85 && !b.bad); } } else for (const i of [0, 1]) { const h = i ? gorilla.lastRight : gorilla.lastLeft; if (Math.min(h.distanceTo(b.g.position), handWorld(i).distanceTo(b.g.position)) < 0.24) got = true; } if (got) { this.take(b); break; } } g.press = false;
  }
  take(b) { const g = this.g; if (g.boss) return this.hear({ e: 'take', i: b.i, from: g.friends.id }); if (b.asked > g.t) return; b.asked = g.t + 1.2; g.friends.send('take', { i: b.i }); }
  got(i, by, left) {
    const g = this.g, b = this.berries[i]; if (!b || !b.on) return; const mine = by === g.friends.id; b.take(); this.taken.push(i); if (Number.isFinite(left)) this.end = g.t + clamp(left, 1, TIME);
    if (b.bad) { play('pop', { at: b.pos, vol: 1 }); if (mine && !g.cast) { g.quit(); g.run(this.sFake()); } else if (!mine) g.note2(`${g.friends.nameOf(by)} picked the wrong one`, '#ff3a22'); return; }
    this.found++; this.count(); play('berry', { at: mine ? null : b.pos, vol: 0.9, ref: 5 }); this.quietTill = Math.max(this.quietTill, g.t + 3); if (mine) g.buzz(0.6, 80);
    if (this.found >= COUNT) return this.happy(); g.note2(mine ? `${this.found} of ${COUNT}. ${THANKS[this.found - 1]}` : `${g.friends.nameOf(by)} found one: ${this.found} of ${COUNT}`, '#ffffff', true); if (this.p > 0.3) this.told = 0;
  }
  happy() { const g = this.g; this.c.gate.goal = 1; this.p = 1; this.wakeGoal = 0; this.home(); g.said = null; g.say([['HE IS HAPPY NOW', 66, '#ffffff'], ['his gate is open, up the big stairs', 42, '#ffd76a']], 6, 0.4); play('win', { vol: 0.5 }); play('creak', { at: this.c.gate.pos, vol: 1.2, ref: 12 }); g.arms.berries(COUNT, COUNT, 1); }
  fell() { const g = this.g, s = this.safe || this.c.spawn.pos, I = this.c.at(s), p = new V3(s.x, 0, s.z), d = Math.hypot(p.x - I.x, p.z - I.z); if (d > I.r - 2) { p.x = I.x + (p.x - I.x) * (I.r - 2) / d; p.z = I.z + (p.z - I.z) * (I.r - 2) / d; } p.y = (this.c.near(p.x, s.y, p.z) ?? I.y) + 0.05; play('puff1', { vol: 1 }); g.veil.a = 1; g.veil.to(0, 1.6, [1, 1, 1]); teleport(p, Math.atan2(-(I.x - p.x || 0.01), -(I.z - p.z || 0.01))); g.note2('you fell. he put you back', '#ffffff'); this.end -= 3; }
  // ---- him. This runs in the host's game (or yours, if you're alone)
  decide(dt) {
    const g = this.g, t = g.t, n = this.angel; if (this.found >= COUNT) { n.still = false; return; } if (t > this.end) return g.tell('chase', { x: 0, z: 0 });
    if (g.friends.playing.length && t > this.nextMimic && this.end - t > 25 && !g.co) { this.nextMimic = 9e9; return g.tell('mimic'); }
    const all = g.people(), face = n.headPos(), seen = all.some(p => { const x = face.x - p.at.x, z = face.z - p.at.z, L = Math.hypot(x, z); return L < 1.2 || (L < 75 && (x * p.look.x + z * p.look.z) / L > 0.55 && (g.clear(p.at, face) || g.clear(p.at, face.clone().add(new V3(0, -1.4, 0))))); }); n.still = seen; this.unseen = seen ? 0 : this.unseen + dt; if (seen || this.unseen < 0.3 || t < this.rest || !all.length) return;
    const p = all.sort((a, b) => a.at.distanceTo(face) - b.at.distanceTo(face))[0], dx = p.at.x - n.pos.x, dz = p.at.z - n.pos.z, d = Math.hypot(dx, dz) || 1e-3, go = Math.min(Math.max(0, d - 1.75), dt * lerp(3.4, 1.9, this.p) * (d > 12 ? 1.7 : 1)); n.pos.x += dx / d * go; n.pos.z += dz / d * go; const y = (this.c.near(n.pos.x, Math.max(p.at.y, n.pos.y), n.pos.z) ?? p.at.y - 0.85) + 0.22; n.pos.y = damp(n.pos.y, d < 6 ? Math.min(y, p.at.y - 0.5) : y, 3, dt); n.tallGoal = d < 7 ? clamp(p.at.y + 0.2 - n.pos.y, 0.95, 3.05) : 3.05; n.yaw = g.faceTo(n.pos, p.at);   // (he bends down to you)
  }
  sendHome() { this.home(); this.rest = this.g.t + rand(26, 40); }
  follow(dt) { const w = this.g.friends.noel, n = this.angel; if (!w || this.found >= COUNT) return; const far = Math.hypot(w[0] - n.pos.x, w[1] - n.pos.z) > 7; if (far) n.show(w[0], w[3], w[1], w[2]); else { n.pos.x = damp(n.pos.x, w[0], 12, dt); n.pos.z = damp(n.pos.z, w[1], 12, dt); n.pos.y = damp(n.pos.y, w[3], 12, dt); n.yaw = w[2]; } n.still = !!w[4]; n.tallGoal = w[5] || 3.05; }
  // ---- and what it does to you
  calm(dt, me) {
    const g = this.g, t = g.t, n = this.angel, L = g.loops, done = this.found >= COUNT, p = this.p; L.heaven?.rate(done ? 1 : lerp(0.72, 1, smooth(0.02, 0.5, p)), 1.5); const face = n.headPos(), v = face.clone().sub(me), flat = Math.hypot(n.pos.x - me.x, n.pos.z - me.z), look = v.clone().normalize().dot(g.fwd); if (L.hum) { L.hum.move(face); L.hum.gain(done ? 0 : 0.9, 0.5); }
    if (Math.abs((this.shown ?? 9) - p) > 0.02) { this.shown = p; g.arms.berries(this.found, COUNT, p); }
    if (!done) { if (this.told < 1 && p < 0.52) { this.told = 1; g.note2('he is waiting', '#ffe1ea'); } else if (this.told < 2 && p < 0.25) { this.told = 2; play('toll', { vol: 0.8 }); g.say([['HE IS GETTING MAD', 64, '#ff3a22'], [`${COUNT - this.found} more. hurry`, 44, '#ffffff']], 3); } if (this.end - t < 14) g.heart(dt, lerp(150, 90, clamp((this.end - t) / 14))); }
    if (t > this.nextPing) { this.nextPing = t + 4.5; const b = this.berries.filter(b => b.on && !b.bad).sort((a, b) => a.pos.distanceTo(me) - b.pos.distanceTo(me))[0]; if (b) play('ping', { at: b.pos, vol: 0.9, ref: 5, roll: 0.8 }); }   // (you can hear the nearest one)
    if (g.co || done || t < this.quietTill) return;
    if (flat < 2.9 && Math.abs(face.y - me.y) < 2.4 && t > this.rest) { this.close += dt; if (look > 0.62 || this.close > 8) return this.meet(); if (this.close > 2.2 && !this.breathed) { this.breathed = true; play('breath', { at: face, vol: 1.1, ref: 1.8 }); } } else { this.close = 0; this.breathed = false; }
    const d = this.c.doors[this.badDoor]; if (d && !d.used) { const q = d.mid.clone().sub(me), D = q.length(); if (D < 3.1 && q.y > -1.2 && q.divideScalar(D).dot(g.fwd) > 0.8) { d.used = true; g.run(this.sDoor(d)); } }
  }
  meet() { const g = this.g, n = this.angel, h = this.ghost; h.show(n.pos.x, n.pos.y, n.pos.z, n.yaw); h.lookQ.copy(n.lookQ); h.fresh = false; h.tall = h.tallGoal = n.tall; h.anger = h.angerGoal = 0; h.still = true; const from = this.close > 8; this.close = 0; if (g.boss) this.sendHome(); else { this.angel.hide(); g.friends.send('seen'); this.rest = g.t + 8; } g.run(this.sAngel(from)); }
  hush(on) { const L = this.g.loops; for (const k of ['heaven', 'hum']) L[k]?.gain(on ? 0 : k === 'hum' ? 0.9 : 1, on ? 0.08 : 1.5); }
  after(s) { this.ghost.hide(); this.ghost.anger = this.ghost.angerGoal = 0; this.g.veil.a = 1; this.g.veil.to(0, 6, [1, 1, 1]); this.hush(false); this.scares++; this.g.deaths++; this.quietTill = this.g.t + s; }
  *leap(from) { const h = this.ghost; h.still = false; h.angerGoal = 1; h.anger = Math.max(h.anger, 0.7); if (!h.visible) { h.show(from.x, from.y - 3, from.z, 0); h.anger = h.angerGoal = 1; } yield* this.g.pounce(h, from); }
  *sAngel(front) { const g = this.g; this.hush(true); if (front) { this.ghost.hide(); play('whisper', { at: headWorld().addScaledVector(g.flat, -0.6), vol: 1.3, ref: 1.2 }); yield* g.wait(1.3); yield* this.leap(g.ahead(3)); } else { yield* g.wait(rand(0.35, 0.8)); play('crack', { at: this.ghost.headPos(), vol: 0.8, bus: 'scare', ref: 3 }); this.ghost.still = false; this.ghost.angerGoal = 1; this.ghost.jawGoal = 0.35; yield* g.wait(0.3); yield* this.leap(); } this.after(rand(25, 38)); }   // you turned round
  *sFake() { const g = this.g; this.hush(true); yield* g.wait(0.45); const h = this.ghost, e = headWorld(), f = g.ahead(1).sub(e).setY(0).normalize(); let p, d = 17; do p = e.clone().addScaledVector(f, d); while (!(g.clear(e, p.clone().add(new V3(0, 0.6, 0))) && g.clear(e, p.clone().add(new V3(0, -0.6, 0)))) && (d -= 1) > 6); yield* g.rush(h, () => { h.show(p.x, p.y - 2.6, p.z, g.faceTo(p, headWorld())); h.still = true; h.black = h.blackGoal = 1; }); h.blackGoal = 0; this.after(16); }   // that wasn't a strawberry
  *sDoor(d) { const g = this.g; this.hole.position.copy(d.mid).setY(d.mid.y - 0.02); this.hole.rotation.y = d.yaw; this.hole.visible = true; d.goal = 1; play('creak', { at: d.mid, vol: 1.4, ref: 4 }); this.hush(true); yield* g.wait(1.5); if (headWorld().distanceTo(d.mid) < 7) { yield* this.leap(d.mid.clone().add(new V3(0, 0.35, 0))); d.goal = 0; this.after(12); } else { d.goal = 0; this.hush(false); } yield* g.wait(0.6); this.hole.visible = false; }   // there was something behind that one
  mad() { const g = this.g; if (g.world === 'mad') return; g.quit(); g.phase = g.world = 'mad'; g.frozen = true; g.prompt = null; gorilla.velocity.set(0, 0, 0); g.said = null; g.msg.hide(); g.run(this.sMad()); }
  *sMad() {   // too slow
    const g = this.g, h = this.ghost, L = g.loops; this.angel.hide(); L.hum?.stop(0.1); L.heaven?.rate(0.2, 1.8); L.heaven?.gain(0, 2.4); g.setMood('red', 2.1); this.wakeGoal = 1; play('toll', { vol: 1 }); g.arms.berries(this.found, COUNT, 0); yield* g.wait(1.5);
    const f = forward(true), me = headWorld(); let d = 12, t = 0; const put = dt => { const w = forward(true); f.lerp(w, 1 - Math.exp(-5 * dt)).setY(0); if (f.lengthSq() < 0.01) f.copy(w); f.normalize(); const m = headWorld(); h.pos.set(m.x + f.x * d, m.y - 2.5, m.z + f.z * d); h.yaw = g.faceTo(h.pos, m); }; h.show(me.x + f.x * d, me.y - 2.5, me.z + f.z * d, 0); h.still = false; h.anger = 0; h.blackGoal = 1; h.black = 0.6; put(1);
    g.say([['HE IS MAD', 150, '#ffffff'], [`you only found ${this.found}`, 58, '#ffffff']], 1.9); L.chase = play('chase', { loop: true, bus: 'scare', vol: 0.5 }); while (t < 1.5) { const dt = yield; t += dt; if (t > 0.35) h.angerGoal = 1; put(dt); }
    play('riser', { bus: 'scare', vol: 0.9 }); h.shake = 0.5; h.reachGoal = 0.4; t = 0; while (t < 1.5) { const dt = yield; t += dt; d = lerp(12, 5.2, smooth(0, 1.5, t)); h.jawGoal = 0.75 * smooth(0.2, 1.4, t); put(dt); }
    L.chase?.stop(0.05); L.chase = null; yield* this.leap(h.headPos()); h.hide(); g.veil.a = 1; g.veil.to(1, 60, [0, 0, 0]); g.stopLoops(); g.phase = 'gone'; g.onClose(); while (true) yield;
  }
  win() {
    const g = this.g; if (g.phase === 'won') return; g.quit(); g.phase = g.world = 'won'; g.frozen = true; const secs = Math.round(g.t - g.start), time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`; g.stopLoops();
    g.run((function* () { g.setMood('door', 4); g.veil.to(1, 2.2, [1, 1, 1]); play('win', { vol: 0.9 }); yield* g.wait(1.4); g.said = null; g.say([['YOU GOT OUT', 96, '#e8485c']], 2.4); yield* g.wait(3.6); this.angel.hide(); g.setMood('white', 99); g.spawn(); g.say([["he's still hungry", 54, '#e8485c']], 1.5); yield* g.wait(1.9); g.veil.a = 0; g.veil.to(0, 30); yield* this.leap(g.ahead(3.4)); this.ghost.hide(); g.veil.a = 1; g.veil.to(1, 30, [0, 0, 0]); yield* g.wait(1.1);
      g.said = null; g.say([[`MAP ${CLOUDS} SURVIVED`, 78, '#ffd76a'], [`${time}   jumped on ${g.deaths} time${g.deaths === 1 ? '' : 's'}`, 42], [`next: ${TITLE[nextMap(CLOUDS)]}`, 42]], 6); yield* g.wait(7); g.want = nextMap(CLOUDS); g.begin(); }).call(this));
  }
  quit() { this.ghost.hide(); this.ghost.shake = 0; this.ghost.anger = this.ghost.angerGoal = 0; this.hole.visible = false; for (const d of this.c.doors) d.goal = 0; if (this.g.phase === 'calm') this.hush(false); }
  menu(cam) { this.reset(); this.angel.show(this.c.home.pos.x, this.c.home.pos.y, this.c.home.pos.z, this.c.home.yaw); }
}

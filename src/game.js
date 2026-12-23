// ===== The night: four lanterns, one NOEL. Calm -> he's noticed you (the colour goes) -> he runs (red) -> calm again.
// And in between, the director: every so often, something jumps out at you.
import * as THREE from 'three';
import { V3, UP, clamp, lerp, smooth, damp, rand, pick, shuffle } from './util.js';
import { G, LIGHTS } from './gfx.js';
import { groundAt, OUT } from './forest.js';
import { Noel } from './noel.js';
import { Lantern, Panel, Veil, Lost, Arms, words, noteTexture, makeSnow, makeSky } from './things.js';
import { play } from './audio.js';
import { raycast } from './physics.js';
import { gorilla, headWorld, headWorldQ, handWorld, forward, teleport, walk, rig } from './locomotion.js';

const MOOD = {   // mono: how much colour is gone; tint: what it's replaced with
  calm: { mono: 0, tint: [1, 1, 1], fog: [0.055, 0.075, 0.125], d: 0.047, amb: [0.3, 0.36, 0.54], moon: [0.3, 0.37, 0.54] },
  grey: { mono: 1, tint: [0.96, 1, 1.02], fog: [0.17, 0.175, 0.18], d: 0.045, amb: [0.3, 0.3, 0.3], moon: [0.36, 0.36, 0.36] },
  red: { mono: 1, tint: [2.5, 0.05, 0.06], fog: [0.33, 0.33, 0.33], d: 0.05, amb: [0.24, 0.24, 0.24], moon: [0.22, 0.22, 0.22] },
  dark: { mono: 1, tint: [0.6, 0.6, 0.62], fog: [0, 0, 0], d: 0.16, amb: [0.02, 0.02, 0.02], moon: [0, 0, 0] },
  face: { mono: 0, tint: [1, 1, 1], fog: [0, 0, 0], d: 0.42, amb: [0.42, 0.4, 0.38], moon: [0.1, 0.1, 0.1] },
  door: { mono: 0, tint: [1, 1, 1], fog: [1, 0.92, 0.74], d: 0.2, amb: [0.9, 0.85, 0.75], moon: [0.4, 0.4, 0.3] },
};
export class Game {
  constructor(scene, forest) {
    this.scene = scene; this.f = forest; const T = forest.T; this.T = T;
    this.noel = new Noel(scene, T); this.ghost = new Noel(scene, T); this.lost = new Lost(scene, T); this.arms = new Arms(scene, T); this.veil = new Veil(scene); this.page = new Panel(scene, 0.4, 0.514); this.msg = new Panel(scene, 0.9, 0.45); this.msg.y = 0.2; this.snow = makeSnow(scene); this.sky = makeSky(scene);
    this.noel.onStep = (p, s) => play(pick(['stomp0', 'stomp1', 'stomp2']), { at: p, vol: 0.5 + s * 0.12, vary: 0.1, ref: 3.5 }); this.ghost.onStep = (p, s) => play(pick(['stomp0', 'stomp1', 'stomp2']), { at: p, vol: 0.8, vary: 0.1, ref: 3 });
    this.t = 0; this.mood = null; this.setMood('calm', 99); this.head = 1; this.headGoal = 1; this.lanterns = []; this.phase = 'menu'; this.co = null; this.loops = {}; this.onHud = () => { }; this.buzz = () => { }; this.prompt = null; this.frozen = false; this.deaths = 0; this.seen = {}; this.lastLoud = 0; this.bag = [];
    this.noteTex = [0, 1, 2, 3].map(noteTexture);
  }
  // ---- the look of everything
  setMood(name, k = 3) { this.moodName = name; this.goal = MOOD[name]; this.moodK = k; if (!this.mood) { const m = MOOD[name]; this.mood = { mono: m.mono, d: m.d, tint: m.tint.slice(), fog: m.fog.slice(), amb: m.amb.slice(), moon: m.moon.slice() }; } if (k >= 50) this.applyMood(1); }
  applyMood(dt) { const m = this.mood, g = this.goal, a = 1 - Math.exp(-this.moodK * dt); m.mono = lerp(m.mono, g.mono, a); m.d = lerp(m.d, g.d, a); for (const k of ['tint', 'fog', 'amb', 'moon']) for (let i = 0; i < 3; i++) m[k][i] = lerp(m[k][i], g[k][i], a); G.uMono.value = m.mono; G.uFogD.value = m.d; G.uTint.value.set(...m.tint); G.uFogCol.value.set(...m.fog); G.uAmb.value.set(...m.amb); G.uMoonCol.value.set(...m.moon); }
  // ---- starting a night
  begin() {
    this.stopLoops(); this.reset(); this.phase = 'calm'; this.start = this.t; this.deaths = 0; this.arms.root.visible = true; this.spawn(); this.veil.a = 1; this.veil.to(0, 0.9);
    this.loops.wind = play('wind', { loop: true, bus: 'amb', vol: 0.9 }); this.loops.drone = play('drone', { loop: true, bus: 'amb', vol: 0.4 });
    this.nextHunt = this.t + 75; this.nextScare = this.t + rand(20, 32); this.nextWatch = this.t + rand(9, 16); this.nextOdd = this.t + rand(12, 25); this.say([['FIND 4 YELLOW LIGHTS', 62, '#f2c14e'], [walk.on ? 'take the note off each one' : 'push off the ground with your hands', 40]], 6.5, 2.2);
  }
  reset() {
    for (const l of this.lanterns) l.dispose(); const spots = shuffle(this.f.places).slice(0, 4); this.lanterns = spots.map(p => { const l = new Lantern(this.scene, this.T, this.f.mats, p.at, p.centre); l.place = p; return l; });
    this.notes = 0; this.arms.letters(0); this.seen = {}; this.noel.hide(); this.ghost.hide(); this.lost.root.visible = false; this.co = null; this.reading = 0; this.frozen = false; this.page.hide(); this.msg.hide(); this.setMood('calm', 99); this.headGoal = this.head = 1; this.bag = []; this.f.door.goal = 0; this.f.door.open = 0; for (const l of this.f.letters) l.on = l.goal = 0; for (const s of this.f.snowmen) { s.position.copy(s.userData.home); s.userData.seen = 0; } this.onHud(0);
  }
  spawn() { teleport(this.f.spawn.pos, this.f.spawn.yaw); }
  stopLoops() { for (const k in this.loops) { this.loops[k]?.stop(0.6); } this.loops = {}; }
  menu() { this.stopLoops(); this.reset(); this.phase = 'menu'; this.arms.root.visible = false; this.veil.a = 0; this.veil.to(0); this.noel.show(5.5, -1.6, 2.6); this.noel.bulbs = 1; for (const l of this.f.letters) l.goal = 1; }
  say(lines, secs = 4, wait = 0) { this.said = { lines, at: this.t + wait, end: this.t + wait + secs }; }
  loud(name, vol = 1, o = {}) { this.lastLoud = this.t; this.buzz(1, 260); return play(name, { bus: 'scare', vol, ...o }); }
  // ---- every frame
  update(dt, cam) {
    this.t += dt; const t = this.t, me = headWorld(), q = headWorldQ(), view = this.phase === 'menu' ? cam : me; G.uTime.value = t; this.me = me; this.fwd = forward(); this.flat = forward(true); this.applyMood(dt); this.sky.position.copy(view);
    if (this.phase === 'menu') this.menuStep(dt, cam); else { this.play(dt, me); this.arms.update(dt); }
    // your torch: it doesn't like him either
    const near = this.noel.visible ? me.distanceTo(this.noel.pos) : 99, jitter = this.phase === 'chase' || (near < 12 && this.phase !== 'finale') ? (Math.sin(t * 37) * Math.sin(t * 23.7) > 0.25 ? 0.25 : 1) : 1; this.head = damp(this.head, this.headGoal * jitter, 26, dt);
    G.uHeadPos.value.copy(view); if (this.phase !== 'menu') G.uHeadDir.value.set(0, -0.06, -1).applyQuaternion(q).normalize(); const h = this.phase === 'menu' ? 0.85 : this.head * (this.moodName === 'face' ? 0.7 : 1); G.uHeadCol.value.set(1.25 * h, 1.16 * h, 0.98 * h);
    for (const l of this.lanterns) l.update(dt, t, cam); this.scenery(dt, view); this.noel.update(dt, view, cam); this.ghost.update(dt, view, cam); this.page.update(dt, walk.on); this.msg.update(dt, walk.on); this.veil.update(dt, cam); this.lights(view);
    if (this.said) { if (t > this.said.at && !this.said.up) { this.said.up = true; this.msg.show(words(this.said.lines), 0.85); } if (t > this.said.end) { this.msg.hide(); this.said = null; } }
  }
  lights(me) {
    const L = []; for (const l of this.lanterns) if (l.lit > 0.02) L.push([l.pos, [1.7 * l.k, 1.08 * l.k, 0.42 * l.k], 8.5]); const fl = 0.8 + 0.2 * Math.sin(this.t * 13) * Math.sin(this.t * 7.1); L.push([this.f.fire, [1.1 * fl, 0.42 * fl, 0.14 * fl], 5.5]);
    if (this.f.door.open > 0.02) L.push([this.f.door.light, [2.2 * this.f.door.open, 1.8 * this.f.door.open, 1.1 * this.f.door.open], 13]); this.f.letters.forEach((l, i) => { if (l.on > 0.05) L.push([l.pos, [0.62 * l.on, 0.42 * l.on, 0.16 * l.on], 5.5]); });
    for (const n of [this.noel, this.ghost]) if (n.visible && !n.headAt) L.push([n.headPos().add(new V3(0, 0.5, 0)), [1.5 * n.bulbs, 0.1, 0.06], 6.5]);
    L.sort((a, b) => a[0].distanceTo(me) - a[2] - b[0].distanceTo(me) + b[2]); for (let i = 0; i < LIGHTS; i++) { const l = L[i]; if (l && this.moodName !== 'face' && this.moodName !== 'dark') { G.uLP.value[i].set(l[0].x, l[0].y, l[0].z, l[2]); G.uLC.value[i].set(...l[1]); } else G.uLC.value[i].set(0, 0, 0); }
  }
  scenery(dt, me) {
    const f = this.f, t = this.t; f.door.open = damp(f.door.open, f.door.goal || 0, 1.3, dt); f.door.slab.rotation.y = -f.door.open * 1.9; f.door.light ||= f.door.pos.clone().add(new V3(0, 0.3, 0.6)); const g = 0.45 + f.door.open * 0.55; f.door.glow.material.uniforms.uColor.value.setRGB(g, 0.86 * g, 0.5 * g); f.door.beam.visible = f.door.open > 0.01; f.door.beam.material.uniforms.uOpacity.value = f.door.open * 0.85;
    f.letters.forEach((l, i) => { l.on = damp(l.on, l.goal || 0, 3, dt); const k = l.on * (0.9 + 0.1 * Math.sin(t * 8 + i * 2)); l.bulbs.uniforms.uEmit.value = l.on; l.bulbs.uniforms.uFogK.value = 1 - l.on * 0.6; l.bulbs.uniforms.uColor.value.setRGB(0.2 + 1.6 * k, 0.16 + 1.05 * k, 0.12 + 0.32 * k); l.g.rotation.x = Math.sin(t * 0.8 + i) * 0.03; l.g.rotation.z = Math.sin(t * 0.6 + i * 1.7) * 0.025; });
    const sw = f.swings[0], d = me.distanceTo(sw.position); this.sw = damp(this.sw ?? 0.5, d < 7.5 ? 0 : 0.5, d < 7.5 ? 6 : 0.5, dt); sw.rotation.x = Math.sin(t * 2.1) * this.sw;   // it stops when you come close
    for (const s of f.snowmen) { const v = s.position.clone().add(new V3(0, 0.8, 0)).sub(me), L = v.length(); if (L > 24) continue; const looking = v.divideScalar(L).dot(this.phase === 'menu' ? UP : this.fwd) > 0.55; if (looking) { s.userData.seen = 1; continue; } if (s.userData.seen) { s.userData.seen = 0; s.rotation.y = Math.atan2(me.x - s.position.x, me.z - s.position.z) + Math.PI; if (L > 1.9 && L < 14 && this.phase !== 'menu') { const p = s.position.clone().lerp(new V3(me.x, 0, me.z), Math.min(0.9, L - 1.7) / L); p.y = groundAt(p.x, p.z); s.position.copy(p); if (Math.random() < 0.5) play('snow1', { at: p, vol: 0.9 }); } } }
  }
  menuStep(dt) { this.noel.tiltGoal = 0.35; }
  // ---- playing
  play(dt, me) {
    const t = this.t, on = this.phase === 'calm'; this.grab(me); this.prox(me);
    if (Math.hypot(me.x, me.z) > OUT || me.y < -30) { if (this.phase !== 'dead' && this.phase !== 'won') { if (this.phase === 'finale') { this.spawn(); } else { this.run(this.sLunge()); this.spawn(); } } }
    if (this.co) { const r = this.co.next(dt); if (r.done) this.co = null; }
    if (this.phase === 'calm') this.calm(dt, me); else if (this.phase === 'notice') this.notice(dt, me); else if (this.phase === 'chase' || this.phase === 'finale') this.chase(dt, me);
    if (this.phase === 'finale' && this.f.door.open > 0.5 && Math.hypot(me.x - this.f.door.pos.x, me.z - this.f.door.pos.z) < 1.15 && me.y < this.f.door.pos.y + 1.4) this.win();
    // the music box: it's coming from the nearest lantern that's still burning
    if (on && this.lanterns.some(l => l.on) && (!this.box || this.box.done)) { if (t > (this.boxAt || 0)) { const l = this.lanterns.filter(l => l.on).sort((a, b) => a.pos.distanceTo(me) - b.pos.distanceTo(me))[0]; this.box = play('musicbox', { at: l.pos, vol: 0.85, ref: 3.2, roll: 1 }); this.boxOf = l; this.boxAt = t + 27; } }
    if (this.box && !this.box.done && (!on || (this.boxOf && !this.boxOf.on))) { this.box.stop(0.3); this.box = null; this.boxAt = t + 8; }
  }
  run(co) { this.co = co; }
  *wait(s) { let t = 0; while (t < s) t += yield; }
  grab(me) {   // take a note: touch it (VR), or go up to it and press
    this.prompt = null; if (this.frozen || this.reading > this.t) return;
    for (const l of this.lanterns) if (l.on) { let got = false; const d = me.distanceTo(l.notePos);
      if (walk.on) { const to = l.pos.clone().sub(me).normalize(); if (d < 2 && (to.dot(this.fwd) > 0.55 || d < 0.9)) { this.prompt = l; got = this.press || d < 0.62; } } else for (const i of [0, 1]) { const h = i ? gorilla.lastRight : gorilla.lastLeft; if (Math.min(h.distanceTo(l.notePos), h.distanceTo(l.pos), handWorld(i).distanceTo(l.notePos)) < 0.2) got = true; }
      if (got) { this.take(l); break; } }
    this.press = false;
  }
  take(l) {
    const n = this.notes++; l.put(); play('paper', { vol: 0.9 }); play('out', { at: l.pos, vol: 1, wait: 0.25 }); play('toll', { vol: 0.85, wait: 0.9 }); this.buzz(0.6, 80); this.page.show(this.noteTex[n], walk.on ? 0.5 : 0.6); this.reading = this.t + (n === 3 ? 6 : 8); this.arms.letters(this.notes); this.onHud(this.notes); this.said = null; this.msg.hide(); this.f.letters[n].goal = 1; this.nextScare = Math.max(this.nextScare, this.t + 11); this.nextWatch = this.t + 14;
    if (this.co && this.phase === 'calm') { this.co = null; this.ghost.hide(); this.lost.root.visible = false; this.headGoal = 1; this.setMood('calm', 6); }
    this.run((function* () { yield* this.wait(n === 3 ? 5.5 : 7.5); this.page.hide(); this.reading = 0; if (n === 3) yield* this.finale(); else if (l.place.name === 'log') yield* this.sLog(); else if (n === 1 || Math.random() < 0.35) yield* this.sBehind(); else this.nextHunt = Math.min(this.nextHunt, this.t + rand(8, 22)); }).call(this));
  }
  calm(dt, me) {
    const t = this.t; if (this.reading > t || this.co) return;
    if (t > this.nextHunt && this.notes > 0) return this.spot(); if (t > this.nextScare) { this.scare(); return; }
    // sometimes he's only standing there
    const n = this.noel; if (!n.visible) { if (t > this.nextWatch) { const p = this.place(14, 22, 0.35, true); if (p) { n.show(p.x, p.z, this.faceTo(p, me)); n.bulbs = 1; this.watched = 0; this.watchEnd = t + 16; } this.nextWatch = t + 1.5; } }
    else { const v = n.headPos().sub(me), d = v.length(), look = v.divideScalar(d).dot(this.fwd); n.yaw = this.faceTo(n.pos, me); if (look > 0.86 && this.clear(me, n.headPos())) this.watched += dt; if (d < 9) { if (this.notes > 0) return this.spot(true); this.gone(n); } else if (this.watched > 1.5 || t > this.watchEnd) this.gone(n, this.watched > 1.5); }
    if (t > this.nextOdd) { this.nextOdd = t + rand(11, 26); const a = rand(6.28), p = me.clone().add(new V3(Math.cos(a) * 9, 1, Math.sin(a) * 9)); const [s, v] = pick([['whisper', 0.8], ['bells', 0.7], ['snow0', 1], ['creak', 0.9], ['wood1', 1], ['crows', 0.7], ['breath', 0.8]]); play(s, { at: p, vol: v, ref: 4, vary: 0.08 }); }
  }
  gone(n, loud) { n.hide(); this.nextWatch = this.t + rand(16, 34); if (loud) play('sting', { bus: 'scare', vol: 0.5 }); }
  faceTo(a, b) { return Math.atan2(-(b.x - a.x), -(b.z - a.z)); }
  clear(a, b) { const d = b.clone().sub(a), L = d.length(); return L < 0.1 || !raycast(a, d, L - 0.1); }
  place(near, far, cone, sight) {   // somewhere round you: `cone` = how far off straight ahead (1 = anywhere)
    const base = Math.atan2(this.flat.x, this.flat.z); for (let i = 0; i < 24; i++) { const a = base + rand(-1, 1) * Math.PI * cone, r = rand(near, far), x = this.me.x + Math.sin(a) * r, z = this.me.z + Math.cos(a) * r; if (Math.hypot(x, z) > 52 || Math.hypot(x, z) < 3 || this.f.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.5)) continue; const p = new V3(x, groundAt(x, z), z); if (sight && !this.clear(this.me, p.clone().add(new V3(0, 2.4, 0)))) continue; return p; } return null;
  }
  // ---- the hunt
  spot(already = false) {   // he's seen you
    const n = this.noel, me = this.me; if (!already || !n.visible) { const p = this.place(22, 29, 1, false) || new V3(0, 0, 0); n.show(p.x, p.z, this.faceTo(p, me)); } n.bulbs = 1; this.phase = 'notice'; this.phaseAt = this.t; this.setMood('grey', 2.6); this.loops.wind?.gain(0.12, 0.6); this.loops.drone?.gain(0.9, 1); play('bells', { at: n.headPos(), vol: 1, ref: 9 }); play('bells', { at: n.headPos(), vol: 1, ref: 9, wait: 1.9 }); this.loops.heart = null; this.beat = 0;
  }
  heart(dt, rate) { this.beat = (this.beat || 0) - dt; if (this.beat <= 0) { this.beat = 60 / rate; play('heart', { vol: 0.95, bus: 'scare' }); this.buzz(0.25, 40); } }
  notice(dt, me) { const n = this.noel; n.yaw = this.faceTo(n.pos, me); this.heart(dt, 78); if (this.t - this.phaseAt > 4.6 || me.distanceTo(n.headPos()) < 6) { this.phase = 'chase'; this.phaseAt = this.t; this.setMood('red', 7); if (Math.hypot(me.x - n.pos.x, me.z - n.pos.z) > 21) { const p = this.place(16, 20, 1, false); if (p) n.show(p.x, p.z, this.faceTo(p, me)); } this.loud('scream2', 0.9, { at: n.headPos(), ref: 14 }); this.loops.chase = play('chase', { loop: true, bus: 'scare', vol: 0.5 }); this.runFor = 17 + this.notes * 3; this.grow = 0; } }
  chase(dt, me) {
    const n = this.noel, fin = this.phase === 'finale', el = this.t - this.phaseAt, dx = me.x - n.pos.x, dz = me.z - n.pos.z, d = Math.hypot(dx, dz) || 1e-3, up = me.y - groundAt(n.pos.x, n.pos.z); this.heart(dt, lerp(150, 100, clamp(d / 25))); this.loops.chase?.gain(lerp(0.95, 0.4, clamp(d / 24)), 0.3);
    // up a tree? he gets taller
    if (d < 2.6 && up > n.legH + 1.5) { n.legGoal = Math.min(11, n.legGoal + dt * 0.8); this.grow += dt; if (Math.random() < dt * 1.2) play('creak', { at: n.pos, vol: 1.2, ref: 4, vary: 0.2 }); } else if (d > 5 || up < 2) n.legGoal = damp(n.legGoal, d < 6 ? 1.15 : 1.95, 2.5, dt);
    n.leanGoal = d < 6 && up < 3 ? 0.95 : 0.35; n.reachGoal = d < 5 ? 1 : 0; n.jawGoal = d < 9 ? 0.75 : 0.25;
    const want = new V3(dx / d, 0, dz / d), push = new V3(); for (const o of this.f.obstacles) { const ox = n.pos.x - o.x, oz = n.pos.z - o.z, od = Math.hypot(ox, oz), R = o.r + 1.1; if (od < R && Math.hypot(me.x - o.x, me.z - o.z) > o.r + 0.8) { const k = (R - od) / R, tx = -oz / od, tz = ox / od, s = tx * want.x + tz * want.z < 0 ? -1 : 1; push.x += (ox / od * 1.5 + tx * s * 1.4) * k; push.z += (oz / od * 1.5 + tz * s * 1.4) * k; } }
    const dir = want.add(push).normalize(), slow = d < 0.9 ? 0.1 : 1, sp = (fin ? 3.5 : 3.25 + this.notes * 0.2) * smooth(0, 1.4, el) * (d < 4.5 ? 1.12 : 1) * slow * (walk.on ? 1 : 0.9); n.vel.x = damp(n.vel.x, dir.x * sp, 6, dt); n.vel.z = damp(n.vel.z, dir.z * sp, 6, dt); n.pos.x += n.vel.x * dt; n.pos.z += n.vel.z * dt; n.yaw = this.faceTo(n.pos, me);
    if (this.t > (this.nextRoar || 0) && el > 2) { this.nextRoar = this.t + rand(4, 7.5); play(pick(['scream2', 'breath', 'giggle']), { at: n.headPos(), vol: 0.8, ref: 5, vary: 0.12, bus: 'scare' }); }
    if (d < 1.35 && up < n.legH + 2.1 && el > 0.8) return this.die();
    if (!fin && (el > this.runFor || (d > 34 && el > 7))) { this.endHunt(); play('giggle', { at: n.headPos(), vol: 0.9, ref: 6 }); n.hide(); }
    if (fin && d > 30) { const p = this.place(18, 23, 1, false); if (p) { n.pos.copy(p); for (const l of n.legs) { l.foot.copy(p); l.t = 1; } } }   // (there's no losing him at the end)
  }
  endHunt() { this.phase = 'calm'; this.setMood('calm', 1.5); this.loops.chase?.stop(1.2); this.loops.chase = null; this.loops.wind?.gain(0.9, 2); this.loops.drone?.gain(0.4, 2); this.nextHunt = this.t + rand(50, 78) - this.notes * 7; this.nextScare = this.t + rand(12, 26); this.nextWatch = this.t + rand(14, 24); }
  *face(n, secs, from, to, shake = 1) { let t = 0; n.jawGoal = 1; n.reach = n.reachGoal = 1; n.shake = shake; n.bulbs = 1; while (t < secs) { const f = forward(), d = lerp(from, to, smooth(0, 0.13, t)) + Math.sin(t * 40) * 0.012; n.headAt = headWorld().addScaledVector(f, d).add(new V3(0, 0.05, 0)); n.yaw = Math.atan2(f.x, f.z); t += yield; } n.shake = 0; }   // his face, right in yours
  die() {
    this.phase = 'dead'; this.deaths++; this.frozen = true; this.prompt = null; this.loops.chase?.stop(0.05); this.loops.chase = null; this.page.hide(); this.reading = 0; gorilla.velocity.set(0, 0, 0); const fin = this.notes === 4;
    this.run((function* () { this.setMood('face', 40); this.loud('kill', 1); this.loud('boom', 0.8); yield* this.face(this.noel, 1.55, 1.5, 0.47, 1); this.noel.hide(); this.veil.a = 1; this.veil.to(1, 30); this.setMood('calm', 99); yield* this.wait(0.9); play('breath', { vol: 0.7 }); this.say([[pick(['HE HAS YOUR SHAPE NOW', 'YOU LOOKED BACK', 'TOO SLOW', 'HE LIKES IT WHEN YOU RUN']), 56, '#ff3a22'], ['you keep your notes. wake up.', 40]], 2.8); yield* this.wait(3); this.spawn(); this.frozen = false; this.veil.to(0, 1.2); this.endHunt(); this.nextHunt += 12; if (fin) { yield* this.wait(3); yield* this.finale(); } }).call(this));
  }
  // ---- the end of the night
  *finale() {
    this.f.door.goal = 1; const p = this.me.clone(), out = Math.hypot(p.x, p.z) > 14; let x = p.x * (1 + 21 / Math.hypot(p.x, p.z)), z = p.z * (1 + 21 / Math.hypot(p.x, p.z)); if (!out || Math.hypot(x, z) > 58) { const s = this.place(19, 25, 1, false); if (s) { x = s.x; z = s.z; } else { x *= 0.6; z *= 0.6; } } this.noel.show(x, z, this.faceTo({ x, z }, p)); this.noel.bulbs = 1; play('creak', { at: this.f.door.pos, vol: 1.4, ref: 16 }); play('toll', { at: this.f.door.pos, vol: 1, ref: 20, wait: 0.3 }); this.setMood('grey', 4); this.loops.wind?.gain(0.1, 0.3); yield* this.wait(1.3); this.loops.chase?.stop(0.1); this.phase = 'finale'; this.phaseAt = this.t; this.setMood('red', 7); this.loud('scream0', 0.9, { at: this.noel.headPos(), ref: 16 }); this.loops.chase = play('chase', { loop: true, bus: 'scare', vol: 0.6 }); this.say([['THE DOOR IS OPEN', 70, '#fff3cf'], ['RUN TO THE BIG TREE', 52, '#ff3a22']], 3.2);
  }
  win() {
    this.phase = 'won'; this.frozen = true; this.noel.hide(); this.stopLoops(); const secs = Math.round(this.t - this.start), time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    this.run((function* () { this.setMood('door', 5); this.veil.to(1, 2.4, [1, 0.94, 0.8]); play('win', { vol: 0.9 }); yield* this.wait(1.2); this.say([['YOU GOT OUT', 96, '#fff6dc']], 2.6); yield* this.wait(3.4); this.msg.hide(); this.veil.to(1, 9, [0, 0, 0]); yield* this.wait(1.4); play('whisper', { vol: 1, bus: 'scare' }); yield* this.wait(1.7); this.spawn(); this.f.door.open = this.f.door.goal = 0; this.setMood('face', 99); this.veil.a = 0; this.veil.to(0, 30); this.loud('kill', 1); this.loud('boom', 0.9); this.noel.show(this.me.x, this.me.z, 0); yield* this.face(this.noel, 1.5, 1.7, 0.45, 1); this.noel.hide(); this.veil.a = 1; this.veil.to(1, 30); yield* this.wait(1.1); this.say([['MAP 1 SURVIVED', 78, '#f2c14e'], [`${time}   caught ${this.deaths} time${this.deaths === 1 ? '' : 's'}`, 42], ['he knows your name now', 42, '#ff3a22']], 7); yield* this.wait(8); this.begin(); }).call(this));
  }
  // ---- JUMP SCARES
  scare(name) {
    if (!name) { if (!this.bag.length) this.bag = shuffle(['Lunge', 'Drop', 'Behind', 'Runner', 'Blackout', 'Bang', 'Lunge', 'Drop', 'Blackout']); name = this.bag.pop(); if (name === this.lastScare && this.bag.length) { this.bag.unshift(name); name = this.bag.pop(); } this.lastScare = name; } this.gone(this.noel); this.nextScare = this.t + rand(21, 46) - this.notes * 3; this.run(this['s' + name]());
  }
  *sLunge() {   // out of the dark, straight at you
    const p = this.place(9, 12, 0.13, true) || this.place(7, 12, 0.3, true); if (!p) return yield* this.sDrop(); const g = this.ghost; g.show(p.x, p.z, this.faceTo(p, this.me)); g.bulbs = 0; g.leanGoal = 0.3; if (Math.random() < 0.6) play('riser', { bus: 'scare', vol: 0.7 }); else this.loops.wind?.gain(0.1, 0.3); yield* this.wait(1.15); g.bulbs = 1; g.jawGoal = 1; g.reachGoal = 1; g.leanGoal = 0.9; g.legGoal = 1.1; this.loud(pick(['scream0', 'scream1']), 1, { at: g.headPos(), ref: 12 }); let t = 0, d = 9;
    while (d > 1.5 && t < 1.6) { const dt = yield; t += dt; const v = headWorld().sub(g.pos).setY(0); d = v.length(); v.divideScalar(d || 1); g.vel.copy(v).multiplyScalar(13); g.pos.addScaledVector(v, Math.min(13 * dt, Math.max(0, d - 1))); g.yaw = this.faceTo(g.pos, headWorld()); } this.loud('boom', 0.9); yield* this.face(g, 0.36, 0.9, 0.5); g.hide(); this.loops.wind?.gain(0.9, 1.5);
  }
  *sDrop() {   // down out of the branches, upside down
    const g = this.ghost, f = forward(true); g.show(this.me.x, this.me.z, 0); g.bulbs = 1; g.jaw = g.jawGoal = 1; g.reach = g.reachGoal = 0; let t = 0; play('crack', { bus: 'scare', vol: 0.8 }); yield* this.wait(0.22); this.loud('scream1', 1); this.loud('boom', 0.6);
    while (t < 1.25) { const dt = yield; t += dt; const h = headWorld(), y = t < 0.12 ? lerp(4, 0, t / 0.12) : t > 1.05 ? lerp(0, 5, (t - 1.05) / 0.2) : Math.sin(t * 30) * 0.02; const w = h.clone().addScaledVector(f, 0.85); if (g.hang) { g.hang.x = damp(g.hang.x, w.x, 5, dt); g.hang.z = damp(g.hang.z, w.z, 5, dt); g.hang.y = h.y + y - 0.02; } else g.hang = w; g.yaw = Math.atan2(f.x, f.z); g.shake = 0.6; } g.hide(); g.shake = 0;
  }
  *sBehind() {   // breathing, behind you. don't turn round
    const g = this.ghost, back = this.me.clone().addScaledVector(this.flat, -2.1); g.show(back.x, back.z, this.faceTo(back, this.me)); g.bulbs = 0; g.legH = g.legGoal = clamp(this.me.y - groundAt(back.x, back.z) - 0.55, 0.55, 9); g.lean = g.leanGoal = 1.05; const br = play('breath', { at: g.pos.clone().setY(this.me.y), vol: 1.3, ref: 2 }); this.loops.wind?.gain(0.25, 0.6); let t = 0;
    while (t < 7.5) { t += yield; const h = headWorld(), v = g.headPos().sub(h), d = v.length(); if (t > 0.5 && v.divideScalar(d).dot(forward()) > 0.72) { br?.stop(0.02); this.loud('scream1', 1); this.loud('boom', 0.7); yield* this.face(g, 0.75, Math.min(d, 1.4), 0.5); break; } if (d > 6) break; if (t > 4.2 && !this.said2) { this.said2 = true; play('whisper', { at: g.headPos(), vol: 1.5, ref: 2 }); } } this.said2 = false; br?.stop(0.3); g.hide(); this.loops.wind?.gain(0.9, 1.5);
  }
  *sRunner() {   // one of the Lost, right across in front of you
    const f = this.flat.clone(), r = new V3(-f.z, 0, f.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1), L = this.lost, a = this.me.clone().addScaledVector(f, 3.4).addScaledVector(r, -11), yaw = Math.atan2(-r.x, -r.z); L.root.visible = true; let s = 0, st = 0, hit = false; this.loud('giggle', 1, { at: a, ref: 6 });
    while (s < 22) { const dt = yield; s += dt * 10.5; const x = a.x + r.x * s, z = a.z + r.z * s; L.pose(x, z, yaw, dt, 10); if ((st -= dt) <= 0) { st = 0.13; play(pick(['snow0', 'snow1', 'stomp1']), { at: new V3(x, groundAt(x, z), z), vol: 1.2, ref: 3, rate: 1.4 }); } if (!hit && s > 9.5) { hit = true; this.loud('sting', 1); this.loud('scream1', 0.55, { at: new V3(x, this.me.y, z), ref: 4, rate: 1.35 }); } } L.root.visible = false;
  }
  *sBlackout() {   // your torch goes. then it comes back
    play('pop', { bus: 'scare', vol: 1 }); this.headGoal = 0; this.setMood('dark', 16); for (const k of ['wind', 'drone']) this.loops[k]?.gain(0, 0.2); yield* this.wait(rand(1.3, 2)); play('whisper', { at: this.me.clone().addScaledVector(this.flat, -0.8), vol: 1.2, ref: 1 }); yield* this.wait(rand(1.4, 2.4)); const g = this.ghost; g.show(this.me.x, this.me.z, 0); this.headGoal = 1; this.head = 1; this.setMood('face', 99); this.loud('scream2', 1); this.loud('boom', 0.9); yield* this.face(g, 0.85, 0.85, 0.47); g.hide(); this.setMood('dark', 99); yield* this.wait(0.35); this.setMood('calm', 2.2); this.loops.wind?.gain(0.9, 2); this.loops.drone?.gain(0.4, 2);
  }
  *sBang() { const a = rand(6.28), p = this.me.clone().add(new V3(Math.cos(a) * 2.5, 1, Math.sin(a) * 2.5)); this.loud('crack', 1, { at: p, ref: 5 }); this.loud('boom', 0.55); yield* this.wait(0.35); play('crows', { at: p.add(new V3(0, 5, 0)), vol: 1.3, ref: 6 }); yield* this.wait(1.5); if (Math.random() < 0.5) yield* this.sBehind(); }
  *sLog() { const g = this.ghost, e = this.f.logEnds.slice().sort((a, b) => b.clone().sub(this.me).normalize().dot(this.fwd) - a.clone().sub(this.me).normalize().dot(this.fwd))[0]; if (this.me.distanceTo(e) > 6.5) return; this.seen.log = 1; g.show(e.x, e.z, 0); g.bulbs = 1; g.jawGoal = 1; g.shake = 0.5; this.loud('scream0', 1, { at: e, ref: 10 }); this.loud('boom', 0.7); let t = 0; while (t < 1.1) { g.headAt = e.clone(); const v = this.me.clone().sub(e); g.yaw = Math.atan2(-v.x, -v.z); t += yield; } g.hide(); g.shake = 0; }
  *sWell() { const g = this.ghost, w = this.f.well, me = this.me; g.show(w.x, w.z, 0); g.bulbs = 1; g.jawGoal = 1; g.shake = 0.6; this.loud('scream2', 1, { at: w, ref: 9 }); this.loud('boom', 0.8); let t = 0; while (t < 1.2) { const y = t < 0.15 ? t / 0.15 : t > 1 ? (1.2 - t) / 0.2 : 1; g.headAt = w.clone().add(new V3(0, lerp(-0.9, 0.75, y), 0)); const v = headWorld().sub(w); g.yaw = Math.atan2(-v.x, -v.z); t += yield; } g.hide(); g.shake = 0; }
  prox(me) {   // things that happen in certain places, once a night
    if (this.phase !== 'calm' || this.co || this.reading > this.t || this.t - this.lastLoud < 7) return; const w = this.f.well; if (!this.seen.well && me.distanceTo(w) < 2.2) { this.seen.well = 1; this.gone(this.noel); this.run(this.sWell()); }
    const s = this.f.swings[0].position; if (!this.seen.swing && Math.hypot(me.x - s.x, me.z - s.z) < 6.5) { this.seen.swing = 1; play('giggle', { at: s, vol: 1, ref: 4 }); this.nextScare = Math.min(this.nextScare, this.t + rand(4, 9)); }
  }
}

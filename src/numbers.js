// ===== MAP 2's rules. Seven numbers, one front door, and Noel, who's come inside. In here he walks: he goes from room to room looking for you,
// the lights go out where he is, and he hears it when you take a number. If he sees you, he runs. Get out of sight and he loses you.
// (The numbers are different every night, and so are the places. Never the same places as last time, either: see choose())
import * as THREE from '../vendor/three.module.min.js';
import { V3, clamp, lerp, damp, rand, pick, shuffle, smooth } from './util.js';
import { mat } from './gfx.js';
import { SCHOOL } from './maps.js';
import { buildSchool, Digit, INK, NX, NZ, CELL, cellOf, middle, room, distances, pass } from './school.js';
import { play } from './audio.js';
import { closest, raycast } from './physics.js';
import { headWorld, handWorld, gorilla, walk } from './locomotion.js';

export const COUNT = 7;
const SAYS = ['he heard that', "don't run in the halls", 'he is counting too', 'watch the lights', 'no talking', 'one more'];
const store = { get() { try { return JSON.parse(localStorage.getItem('noel.spots')) || []; } catch { return []; } }, set(v) { try { localStorage.setItem('noel.spots', JSON.stringify(v)); } catch { } } };
const inside = (x, z) => { const [i, j] = cellOf(x, z); return room(i, j) !== ' '; };
export class School {
  constructor(g) {
    this.g = g; this.root = new THREE.Group(); g.scene.add(this.root); this.c = buildSchool(this.root, g.f); this.digits = []; this.spots = []; this.nums = []; this.taken = []; this.found = 0; this.want = null; this.path = null;
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.21), mat({ map: g.boardTex, blend: true, emit: 0.3 })); bd.applyMatrix4(this.c.board); this.root.add(bd);
    this.torch = 0.7; this.wind = 0.35; this.drone = 0.55; this.grace = 2.2; this.foot = 'wood'; this.stay = 'you keep your numbers. wake up.'; this.scares = ['Rush', 'Rush', 'Rush', 'Drop', 'Blackout', 'Behind', 'Runner'];
    this.moods = { calm: { mono: 0, tint: [1, 1, 1], fog: [0.13, 0.075, 0.115], glow: [0.6, 0.3, 0.13], d: 0.036, amb: [0.34, 0.262, 0.32], low: [0.225, 0.155, 0.165], sun: [2.5, 1.27, 0.5], sky: [1, 1, 1] } };
  }
  // ---- starting
  choose() {   // seven different rooms, a place in each, and seven different numbers. Nothing that was used last night
    const S = this.c.spots, last = new Set(store.get()), at = [], free = k => S[k].map((_, i) => i).filter(i => !last.has(k + i)); for (const k of shuffle(Object.keys(S))) if (at.length < COUNT && free(k).length) at.push([k, pick(free(k))]);
    store.set(at.map(q => q[0] + q[1])); return { spots: at, nums: shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, COUNT) };
  }
  ok(w) { return !!w && Array.isArray(w.spots) && w.spots.length === COUNT && w.spots.every(q => Array.isArray(q) && this.c.spots[q[0]]?.[q[1]]) && Array.isArray(w.nums) && w.nums.length === COUNT && w.nums.every(n => Number.isInteger(n) && n >= 0 && n <= 9); }
  fresh() { return { map: SCHOOL, ...this.choose() }; }
  reset(w) {
    const g = this.g; g.quit(); for (const d of this.digits) d.dispose(); if (!this.ok(w)) w = this.choose(); this.spots = w.spots; this.nums = w.nums; this.digits = this.spots.map(([k, i], n) => new Digit(this.root, g.T.glow, this.c.spots[k][i], this.nums[n], n)); this.taken = []; this.found = g.notes = 0;
    Object.assign(this, { comes: g.t + 32, want: null, path: null, repath: 0, saw: 0, lost: 0, nextPing: g.t + 6, nextSong: g.t + 14, until: 0, gone: 0, nextSteps: g.t + rand(24, 40), stuck: 0, tries: 0 }); this.c.door.goal = this.c.door.open = 0;
    g.outs = new Set(); g.outAt = 0; g.finaleAt = 0; g.said = null; g.after = null; g.reading = 0; g.frozen = false; g.bag = []; g.noel.hide(); g.page.hide(); g.msg.hide(); g.setMood('calm', 99); g.head = g.headGoal = 1; this.count();
  }
  begin(w) {
    const g = this.g; this.reset(w); g.phase = g.world = 'calm'; g.start = g.t; g.deaths = 0; g.arms.root.visible = true; g.spawn(); g.veil.a = 1; g.veil.to(0, 0.9); g.board(); g.nextScare = g.t + rand(50, 75); g.nextOdd = g.t + rand(8, 16); g.nextMimic = g.t + rand(80, 120);
    g.loops.wind = play('wind', { loop: true, bus: 'amb', vol: this.wind }); g.loops.drone = play('drone', { loop: true, bus: 'amb', vol: this.drone }); g.say([[`FIND ${COUNT} NUMBERS`, 64, '#ffdc3a'], ['then get out of the front door', 42]], 6, 2); if (w) this.sync(w);
  }
  state(to) { const g = this.g, n = g.noel; return { to, map: SCHOOL, spots: this.spots, nums: this.nums, taken: this.taken, world: g.world, x: n.pos.x, z: n.pos.z, el: g.t - g.phaseAt, run: g.runFor }; }
  sync(w, back) {
    const g = this.g; if (back && String([w.spots, w.nums]) !== String([this.spots, this.nums])) { this.reset(w); g.phase = g.world = 'calm'; } for (const i of w.taken || []) { const d = this.digits[i]; if (d && d.on) { d.on = false; d.k = 0; this.taken.push(i); this.found++; } } this.count();
    if (w.world === 'chase') { g.hunt(w.x, w.z, w.run); g.phaseAt = g.t - (w.el || 0); } else if (w.world === 'finale') this.finale(w.x, w.z); else if (back && g.world !== 'calm') g.endHunt();
  }
  shown() { return this.nums.map((n, i) => this.taken.includes(i) ? n : null); }
  count() {   // the boxes over the door, on your hand, and at the top of the screen
    const g = this.g, l = this.shown(), c = this.c.slots.image, x = c.getContext('2d'), w = c.width / COUNT; g.notes = this.found; g.arms.digits(l, INK); g.onHud(this.found, l); x.fillStyle = '#120f14'; x.fillRect(0, 0, c.width, c.height); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '74px "Special Elite", monospace'; l.forEach((n, i) => { x.fillStyle = n === null ? '#2b2630' : '#0a090c'; x.fillRect(i * w + 6, 6, w - 12, c.height - 12); x.strokeStyle = n === null ? '#6d6470' : INK[i]; x.lineWidth = 4; x.strokeRect(i * w + 8, 8, w - 16, c.height - 16); if (n !== null) { x.fillStyle = INK[i]; x.fillText(n, (i + 0.5) * w, c.height / 2 + 6); } }); this.c.slots.needsUpdate = true;
  }
  // ---- what the others' games say. true = dealt with
  hear(m) {
    const g = this.g; if (m.e === 'take') { const d = g.boss && this.digits[m.i]; if (d && d.on && g.phase !== 'won') g.tell('note', { i: m.i, by: m.from }); } else if (m.e === 'note') this.got(m.i, m.by); else if (m.e === 'calm') g.endHunt(true); else if (m.e === 'finale') this.finale(m.x, m.z); else if (m.e === 'spot' || m.e === 'seen') return true; else return false; return true;
  }
  rest() { this.until = 0; this.gone = this.g.t; this.comes = this.g.t + rand(26, 40); this.pause = undefined; this.want = this.path = null; this.saw = 0; }
  // ---- every frame, wherever you are
  update(dt, view, menu) {
    const g = this.g, t = g.t, c = this.c, n = g.noel, d = c.door, hot = ['chase', 'finale'].includes(g.world) && !menu; c.name.visible = !!menu; d.open = damp(d.open, d.goal, 1.6, dt); for (const l of d.leaves) l.rotation.y = -l.userData.s * d.open * 1.7; const k = 0.5 + d.open * 0.5; d.glow.material.uniforms.uColor.value.setRGB(1.5 * k, 1.35 * k, k); d.beam.visible = d.open > 0.01; d.beam.material.uniforms.uOpacity.value = d.open * 0.8;
    for (const l of c.lamps) { let k = l.dead ? 0 : 1; if (k && n.visible && !menu) { const D = Math.hypot(l.at.x - n.pos.x, l.at.z - n.pos.z); if (D < 8) k = Math.sin(t * 31 + l.s) * Math.sin(t * 17 + l.s * 2) > lerp(0.75, -0.5, clamp((D - 4.5) / 3.5)) ? 1 : 0.04; } if (k && l.bad) k *= Math.sin(t * 13 + l.s) * Math.sin(t * 5.3 + l.s * 3) > 0.55 ? 0.15 : 1; if (hot) k *= 0.45; l.k = damp(l.k, k, 26, dt); l.o.visible = Math.hypot(l.at.x - view.x, l.at.z - view.z) < 32; l.m.uniforms.uColor.value.setRGB(0.1 + l.k * 1.1, 0.1 + l.k * 1.02, 0.09 + l.k * 0.8); }   // (you can tell where he is by the lights)
    for (const q of this.digits) q.update(dt, t, view);
  }
  lights(me) { const c = this.c, L = c.lamps.filter(l => l.k > 0.05).map(l => [l.at, [1.05 * l.k, 0.92 * l.k, 0.66 * l.k], l.r]), t = this.g.t; L.push([c.tree, [0.8 + 0.25 * Math.sin(t * 1.7), 0.45, 0.25 + 0.2 * Math.sin(t * 1.1)], 5]); if (c.door.open > 0.02) L.push([c.door.light, [2.2 * c.door.open, 1.8 * c.door.open, 1.1 * c.door.open], 13]); return L; }
  fits(x, z) { return inside(x, z) && !closest(new V3(x, 1.3, z), 0.6); }   // is there room for him to stand here?
  // ---- playing
  play(dt, me) {
    const g = this.g, t = g.t, F = g.friends; this.grab(me); if (g.co) { const r = g.co.next(dt); if (r.done) g.co = null; }
    if ((me.y < -4 || !inside(me.x, me.z)) && !['dead', 'won', 'out'].includes(g.phase)) g.spawn();
    if (g.boss) this.decide(dt); else this.follow(dt); if (g.phase === 'calm') this.calm(dt, me); else if (g.phase === 'chase' || g.phase === 'finale') g.chased(dt, me);
    if (g.phase === 'finale' && this.c.door.open > 0.5 && Math.hypot(me.x - this.c.door.pos.x, me.z - this.c.door.pos.z) < 1.3 && me.y < 2.6) g.through();
    const near = t > this.nextPing && this.digits.filter(d => d.on).sort((a, b) => a.pos.distanceTo(me) - b.pos.distanceTo(me))[0]; if (near) { this.nextPing = t + 5; play('ping', { at: near.pos, vol: 0.75, ref: 3.5, roll: 1.1 }); }   // (you can hear the nearest one)
    if (t > this.nextSong && g.phase === 'calm') { this.nextSong = t + rand(38, 60); play('musicbox', { at: this.c.piano, vol: 1, ref: 4, roll: 1, rate: 0.8 }); }
  }
  grab(me) {   // touch it (VR), or go up to it
    const g = this.g; g.prompt = null; if (!g.frozen && ['calm', 'chase', 'finale'].includes(g.phase)) for (const d of this.digits) if (d.on) { const D = me.distanceTo(d.pos); if (D > 3) continue; let got = false; if (walk.on) { const to = d.pos.clone().sub(me).normalize(); if (D < 2.2 && (to.dot(g.fwd) > 0.5 || D < 0.9) && g.clear(me, d.pos)) { g.prompt = d; got = g.press || D < 0.8; } } else for (const i of [0, 1]) { const h = i ? gorilla.lastRight : gorilla.lastLeft; if (Math.min(h.distanceTo(d.g.position), handWorld(i).distanceTo(d.g.position)) < 0.26) got = true; } if (got) { this.take(d); break; } } g.press = false;
  }
  take(d) { const g = this.g; if (g.boss) return g.tell('note', { i: d.i, by: g.friends.id }); if (d.asked > g.t) return; d.asked = g.t + 1.2; g.friends.send('take', { i: d.i }); }
  got(i, by) {
    const g = this.g, d = this.digits[i]; if (!d || !d.on) return; const mine = by === g.friends.id, last = this.found === COUNT - 1; d.take(); this.taken.push(i); this.found++; this.count(); play('berry', { at: mine ? null : d.pos, vol: 0.9, ref: 5 }); play('toll', { vol: 0.6, wait: 0.5 }); if (mine) g.buzz(0.6, 80); this.want = d.pos.clone(); this.path = null; this.comes = Math.min(this.comes, Math.max(g.t + 12, (this.gone || 0) + 18)); g.nextScare = Math.max(g.nextScare, g.t + 10);
    if (last) { g.finaleAt = g.t + 3; g.note2('that was all of them', INK[i], true); return; } g.note2(mine ? `${this.nums[i]}! ${this.found} of ${COUNT}. ${SAYS[this.found - 1]}` : `${g.friends.nameOf(by)} found a ${this.nums[i]}: ${this.found} of ${COUNT}`, INK[i], true);
  }
  // ---- him. This runs in the host's game (or yours, if you're alone)
  decide(dt) {
    const g = this.g, t = g.t, n = g.noel, W = g.world, all = g.people(), el = t - g.phaseAt;
    if (W === 'calm') {
      if (g.finaleAt && t > g.finaleAt) { g.finaleAt = 0; const p = this.far(all, 4, true) || this.far(all, 6) || middle(0, 3); return g.tell('finale', { x: p.x, z: p.z }); } if (g.finaleAt) return;
      if (g.friends.playing.length && t > g.nextMimic && !g.co && !n.visible) { g.nextMimic = t + rand(110, 190); return g.tell('mimic'); }
      if (!n.visible) { if (t > this.comes && all.length) { this.comes = t + 2; const p = this.far(all, 5); if (p) { n.show(p.x, p.z, 0); n.legH = n.legGoal = 1.2; n.lean = n.leanGoal = 0.45; n.bulbs = 1; this.path = null; this.saw = 0; this.until = t + rand(32, 48); } } return; }
      this.until ||= t + rand(32, 48); if (t > this.until && this.saw < 0.05 && all.every(p => p.at.distanceTo(n.pos) > 7 && !g.clear(p.at, n.headPos()))) { n.hide(); this.rest(); return; }   // (he wanders off again: that's when the other things happen)
      n.legGoal = 1.2; n.leanGoal = 0.45; n.jawGoal = 0; n.reachGoal = 0; if (!this.want || Math.hypot(this.want.x - n.pos.x, this.want.z - n.pos.z) < 1.6) { if (this.want && this.pause === undefined) this.pause = t + rand(0.8, 2.2); if (!this.want || t > this.pause) { this.pause = undefined; this.want = this.prowl(all); this.path = null; } }
      this.go(this.want, t < (this.pause ?? 0) ? 0 : 1.35, dt); const F = new V3(-Math.sin(n.yaw), 0, -Math.cos(n.yaw)), eye = n.headPos(); let best = null, bd = 99; for (const p of all) { const v = p.at.clone().sub(eye), D = v.length(); if (D < 15 && D < bd && (v.setY(0).normalize().dot(F) > 0.25 || D < 3.2) && g.clear(eye, p.at)) { best = p; bd = D; } }
      this.saw = clamp(this.saw + (best ? dt * (bd < 6 ? 1.5 : 0.8) : -dt * 0.6), 0, 1); if (this.saw >= 1) { this.saw = 0; this.lost = 0; g.tell('chase', { x: n.pos.x, z: n.pos.z, run: 26 }); }
    } else if (W === 'chase' || W === 'finale') {
      this.stalk(dt, all, W === 'finale', el); if (g.world === 'finale' && g.outs.size) { const ids = [g.friends.id, ...g.friends.playing.map(p => p.id)]; if (ids.every(i => g.outs.has(i)) || t > g.outAt + 25) g.tell('win', { outs: ids.filter(i => g.outs.has(i)) }); }
    }
  }
  prowl(all) { const p = pick(all), a = []; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const q = middle(i, j); if (room(i, j) !== ' ' && (!p || Math.hypot(q.x - p.at.x, q.z - p.at.z) < 15)) a.push(q); } return pick(a) || middle(7, 3); }   // (never very far from somebody)
  far(all, least, back) {   // somewhere he can come in without anybody seeing it (back: and further from the front door than you are, so he's never standing in your way)
    const D = all.map(p => distances(...cellOf(p.at.x, p.at.z))), ok = [], E = back && distances(...cellOf(this.c.door.pos.x, this.c.door.pos.z - 1)), home = back && Math.max(...all.map(p => { const [a, b] = cellOf(p.at.x, p.at.z); return E[b * NX + a] ?? 0; })); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const q = middle(i, j); if (room(i, j) === ' ' || !this.fits(q.x, q.z) || (back && E[j * NX + i] < home + 3)) continue; const d = Math.min(99, ...D.map(m => m[j * NX + i] < 0 ? 99 : m[j * NX + i])); if (d < least || d > least + 5) continue; if (all.some(p => this.g.clear(p.at, new V3(q.x, 2.2, q.z)))) continue; ok.push(q); } return ok.length ? pick(ok) : null;
  }
  wide(a, b) { const d = new V3(b.x - a.x, 0, b.z - a.z), L = d.length(); if (L < 0.05) return true; d.divideScalar(L); const s = new V3(-d.z, 0, d.x); return [-0.5, 0, 0.5].every(k => !raycast(new V3(a.x, 2.45, a.z).addScaledVector(s, k), d, L)); }   // can he go straight there? (over the desks, not through the walls)
  go(to, speed, dt) {   // along the corridors to `to`. Not through walls
    const n = this.g.noel, [ti, tj] = cellOf(to.x, to.z), [i, j] = cellOf(n.pos.x, n.pos.z), goal = tj * NX + ti; if (this.path?.goal !== goal) this.path = { goal, d: distances(ti, tj) }; const D = this.path.d; let aim = to;
    if (!(ti === i && tj === j) || !this.wide(n.pos, to)) { let a = i, b = j, best = middle(i, j); for (let k = 0; k < 6 && D[b * NX + a] > 0; k++) { let nx = null; for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { const x = a + dx, z = b + dz; if (x >= 0 && z >= 0 && x < NX && z < NZ && pass(a, b, x, z) && D[z * NX + x] === D[b * NX + a] - 1) { nx = [x, z]; break; } } if (!nx) break; [a, b] = nx; const q = middle(a, b); if (this.wide(n.pos, q)) best = q; else if (k > 0) break; } aim = D[j * NX + i] >= 0 && D[j * NX + i] < 5 && this.wide(n.pos, to) ? to : best; }
    const dx = aim.x - n.pos.x, dz = aim.z - n.pos.z, d = Math.hypot(dx, dz) || 1e-3, v = Math.min(speed, d * 6); n.vel.x = damp(n.vel.x, dx / d * v, 9, dt); n.vel.z = damp(n.vel.z, dz / d * v, 9, dt); const x = n.pos.x + n.vel.x * dt, z = n.pos.z + n.vel.z * dt, hit = closest(new V3(x, 2.45, z), 0.4); n.pos.x = x; n.pos.z = z; if (hit) { const ox = x - hit.point.x, oz = z - hit.point.z, o = Math.hypot(ox, oz); if (o > 1e-3 && o < 0.4) { n.pos.x += ox / o * (0.4 - o); n.pos.z += oz / o * (0.4 - o); } }
    if (Math.hypot(n.vel.x, n.vel.z) > 0.2) { const y = Math.atan2(-n.vel.x, -n.vel.z); n.yaw += Math.atan2(Math.sin(y - n.yaw), Math.cos(y - n.yaw)) * (1 - Math.exp(-5 * dt)); } this.stuck = speed > 0.5 && Math.hypot(n.vel.x, n.vel.z) < 0.25 ? this.stuck + dt : 0; if (this.stuck > 1.5) { const m = middle(i, j); n.pos.x = damp(n.pos.x, m.x, 5, dt); n.pos.z = damp(n.pos.z, m.z, 5, dt); if (this.stuck > 3) { this.stuck = 0; this.want = null; } } return d;
  }
  stalk(dt, all, fin, el) {   // first he only stares, so you've got a moment to run. Then he goes for whoever's nearest on foot, and he has to see you to keep going
    const g = this.g, n = g.noel, far = p => Math.hypot(p.at.x - n.pos.x, p.at.z - n.pos.z) * (p.id === g.prey ? 0.8 : 1), p = all.sort((a, b) => far(a) - far(b))[0]; if (!p) { n.vel.multiplyScalar(0.9); if (!fin && el > 2) g.tell('calm'); return; } g.prey = p.id; const D = Math.hypot(p.at.x - n.pos.x, p.at.z - n.pos.z), up = p.at.y, low = up < 1.6, eye = n.headPos(), see = g.clear(eye, p.at) || D < 2;
    n.legGoal = D < 2.6 && up > n.legH + 1.5 ? Math.min(5, n.legGoal + dt * 0.8) : D < 6 ? low ? 0.95 : 1.3 : 1.2; n.leanGoal = D < 6 && up < 3 ? low ? 1.3 : 0.95 : 0.5; n.reachGoal = D < (low ? 2.8 : 4) && see ? 1 : 0; n.jawGoal = D < 9 ? 0.9 : 0.5; this.lost = see ? 0 : this.lost + dt; if (see || this.lost < 1.2 || fin) this.last = p.at.clone();   // (after that he only goes where he last saw you)
    const sp = ((fin ? 3.55 : 3.25 + this.found * 0.09) * (fin ? smooth(0, 1.4, el) : smooth(0.8, 2.4, el)) * (D < 4.5 ? 1.1 : 1)) * (D < 0.9 ? 0.1 : 1) * (p.flat ? 1 : 0.9); this.go(this.last || p.at, sp, dt); if (see && D < 5) n.yaw = g.faceTo(n.pos, p.at);
    if (!fin && (el > g.runFor || this.lost > 5.5)) g.tell('calm'); else if (fin && D > 24) { const s = this.far(all, 5, true); if (s) { n.pos.x = s.x; n.pos.z = s.z; for (const l of n.legs) { l.foot.copy(s); l.t = 1; } } }
  }
  follow(dt) { const w = this.g.friends.noel, n = this.g.noel; if (!w || w.length < 8) return; if (!w[7]) { if (this.g.world === 'calm' && n.visible) n.hide(); return; } if (!n.visible) { n.show(w[0], w[1], w[2]); n.legH = w[3]; n.bulbs = 1; } this.g.friends.follow(n, dt); }
  // ---- and what it does to you
  calm(dt, me) {
    const g = this.g, t = g.t, n = g.noel; if (g.co) return; const D = n.visible ? Math.hypot(n.pos.x - me.x, n.pos.z - me.z) : 99; if (D < 14) { g.heart(dt, lerp(112, 62, clamp((D - 3) / 11))); if (t > (this.nextBreath || 0)) { this.nextBreath = t + rand(5, 8); play(pick(['breath', 'creak', 'breath']), { at: n.headPos(), vol: 0.9, ref: 3 }); } } const busy = D < 16 || g.finaleAt;
    if (t > g.nextScare) { if (busy || t - g.lastLoud < 40) g.nextScare = t + 5; else if (!g.stand() && this.tries++ < 40) g.nextScare = t + 0.7; else { this.tries = 0; g.scare(); return; } } if (t > this.nextSteps) { this.nextSteps = t + rand(45, 80); if (!busy && t - g.lastLoud > 6 && g.nextScare - t > 12) { g.run(g.sSteps()); return; } }
    if (t > g.nextOdd) { g.nextOdd = t + rand(10, 22); const a = rand(6.28), p = me.clone().add(new V3(Math.cos(a) * 9, 1, Math.sin(a) * 9)), [s, v] = pick([['giggle', 0.6], ['creak', 0.9], ['whisper', 0.8], ['wood1', 1], ['stone', 0.9], ['pop', 0.4], ['paper', 0.8]]); play(s, { at: p, vol: v, ref: 4, vary: 0.08 }); }
  }
  finale(x, z) {
    const g = this.g; this.c.door.goal = 1; g.finaleAt = 0; this.lost = 0; this.last = null; this.path = null; g.noel.show(x, z, g.faceTo({ x, z }, g.me)); g.noel.legH = g.noel.legGoal = 1.2; g.noel.bulbs = 1; g.phaseAt = g.t + 1.3; if (!g.turn('finale')) return; g.quit(); play('creak', { at: this.c.door.pos, vol: 1.4, ref: 16 }); play('toll', { vol: 1 }); play('toll', { vol: 1, wait: 0.9 }); g.setMood('grey', 4); g.loops.wind?.gain(0.1, 0.3); g.loops.chase?.stop(0.1);
    g.run((function* () { yield* this.g.wait(1.3); g.redden(); g.nextRoar = g.t + rand(4.5, 7); play('boom', { bus: 'scare', vol: 0.5 }); g.said = null; g.say([['THE FRONT DOOR IS OPEN', 62, '#fff3cf'], ['follow the green signs. RUN', 50, '#ff3a22']], 3.4); }).call(this));
  }
  shut() { this.c.door.open = this.c.door.goal = 0; }
  quit() { }
  menu() { this.reset(); const n = this.g.noel; for (const d of this.digits) d.k = 0, d.on = false; n.show(5.9, 15.6, 0); n.legH = n.legGoal = 1.25; n.lean = n.leanGoal = 0.4; n.bulbs = 1; }
}

// ===== The night: four lanterns, one NOEL. Calm -> he's noticed you (the colour goes) -> he runs (red) -> calm again.
// And in between, the director: every so often, something jumps out at you.
// Two things to keep apart: `world` is what's happening to everybody (the host's game decides it and tells the rest, see hear()),
// `phase` is what's happening to you: the same as the world, unless you're dead, out, waiting to get in, or in the menu.
import * as THREE from '../vendor/three.module.min.js';
import { V3, Q, UP, clamp, lerp, smooth, damp, deltaAngle, rand, pick, shuffle } from './util.js';
import { G, LIGHTS, mat, finish, canvas, useSun } from './gfx.js';
import { groundAt, useGround, OUT, SUN } from './forest.js';
import { Heaven } from './heaven.js';
import { School } from './numbers.js';
import { Bee } from './bee.js';
import { WOODS, SCHOOL, CLOUDS, BEE, TITLE, nextMap, placeOf } from './maps.js';
import { SUN as SUN2 } from './clouds.js';
import { Noel } from './noel.js';
import { Lantern, Panel, Veil, Lost, Arms, words, noteTexture, makeSnow } from './things.js';
import { Glare } from './sky.js';
import { play, shriek, NOTE } from './audio.js';
import { raycast, closest, useWorld } from './physics.js';
import { Ape } from './ape.js';
import { Friends } from './friends.js';
import { mic, say as speak } from './voice.js';
import { gorilla, headWorld, headWorldQ, handWorld, forward, teleport, walk, rig } from './locomotion.js';

const MOOD = {   // mono: how much colour is gone. tint: what it's replaced with. fog, glow: the haze, and the haze round the sun. amb, low: light from the sky and off the ground
  calm: { mono: 0, tint: [1, 1, 1], fog: [0.49, 0.3, 0.35], glow: [1.2, 0.6, 0.2], d: 0.032, amb: [0.49, 0.385, 0.47], low: [0.31, 0.2, 0.19], sun: [1.95, 0.98, 0.38], sky: [1, 1, 1] },
  grey: { mono: 1, tint: [0.96, 1, 1.02], fog: [0.2, 0.2, 0.2], glow: [0.46, 0.46, 0.46], d: 0.036, amb: [0.3, 0.3, 0.3], low: [0.16, 0.16, 0.16], sun: [0.8, 0.8, 0.8], sky: [0.6, 0.6, 0.6] },
  red: { mono: 1, tint: [1.45, 0.02, 0.03], fog: [0.26, 0.26, 0.26], glow: [0.6, 0.6, 0.6], d: 0.042, amb: [0.22, 0.22, 0.22], low: [0.1, 0.1, 0.1], sun: [0.55, 0.55, 0.55], sky: [0.55, 0.55, 0.55] },
  dark: { mono: 1, tint: [0.6, 0.6, 0.62], fog: [0, 0, 0], glow: [0, 0, 0], d: 0.16, amb: [0.02, 0.02, 0.02], low: [0.01, 0.01, 0.01], sun: [0, 0, 0], sky: [0, 0, 0] },
  face: { mono: 0, tint: [1, 1, 1], fog: [0, 0, 0], glow: [0, 0, 0], d: 0.42, amb: [0.46, 0.44, 0.42], low: [0.3, 0.28, 0.26], sun: [0, 0, 0], sky: [0, 0, 0] },
  door: { mono: 0, tint: [1, 1, 1], fog: [1, 0.9, 0.7], glow: [1.2, 1, 0.7], d: 0.2, amb: [0.9, 0.85, 0.75], low: [0.7, 0.6, 0.5], sun: [0.5, 0.45, 0.3], sky: [1.5, 1.4, 1.2] },
};
const PARTS = ['tint', 'fog', 'glow', 'amb', 'low', 'sun', 'sky'];
export class Game {
  constructor(scene, forest) {
    this.scene = scene; this.woods = forest.root; this.map = this.want = WOODS; this.heaven = this.school = this.bee = null; this.onBee = () => { }; this.onClose = () => { }; this.onMap = () => { }; this.f = forest; const T = forest.T; this.T = T;
    this.noel = new Noel(scene, T); this.ghost = new Noel(scene, T); this.lost = new Lost(scene, T); this.arms = new Arms(scene); this.friends = new Friends(scene); this.friends.onevent = m => this.hear(m); this.friends.onback = () => { if (this.phase !== 'menu' && this.phase !== 'wait') this.friends.send('hello'); }; this.double = new Ape(scene, 0); this.copies = []; this.skin = 0; this.world = 'menu'; this.veil = new Veil(scene); this.page = new Panel(scene, 0.4, 0.514); this.msg = new Panel(scene, 0.9, 0.45); this.msg.y = 0.2; this.snow = makeSnow(scene); this.sky = forest.sky; this.glare = new Glare(scene); this.glareIn = 0; this.sunny = 0; useSun(SUN, forest.shadow);
    this.noel.onStep = (p, s) => play(pick(['stomp0', 'stomp1', 'stomp2']), { at: p, vol: 0.7 + s * 0.16, vary: 0.1, ref: 4 }); this.ghost.onStep = (p, s) => play(pick(['stomp0', 'stomp1', 'stomp2']), { at: p, vol: 0.8, vary: 0.1, ref: 3 });
    this.t = 0; this.mood = null; this.setMood('calm', 99); this.head = 1; this.headGoal = 1; this.lanterns = []; this.phase = 'menu'; this.co = null; this.loops = {}; this.onHud = () => { }; this.buzz = () => { }; this.prompt = null; this.frozen = false; this.deaths = 0; this.seen = {}; this.lastLoud = 0; this.bag = [];
    this.noteTex = [0, 1, 2, 3].map(noteTexture); this.boardTex = finish(canvas(260, 44, () => { }), false); const bd = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.21), mat({ map: this.boardTex, blend: true })); bd.applyMatrix4(forest.board); this.woods.add(bd); this.board();
  }
  get lv() { return this.map === SCHOOL ? this.school : this.map === CLOUDS ? this.heaven : this.map === BEE ? this.bee : null; }   // (the rules of the map you're on. The woods' are in here)
  // ---- the look of everything
  setMood(name, k = 3) { this.moodName = name; this.goal = this.lv?.moods[name] || MOOD[name]; this.moodK = k; if (!this.mood) { const m = MOOD[name]; this.mood = { mono: m.mono, d: m.d }; for (const q of PARTS) this.mood[q] = m[q].slice(); } if (k >= 50) this.applyMood(1); }
  applyMood(dt) { const m = this.mood, g = this.goal, a = 1 - Math.exp(-this.moodK * dt); m.mono = lerp(m.mono, g.mono, a); m.d = lerp(m.d, g.d, a); for (const k of PARTS) for (let i = 0; i < 3; i++) m[k][i] = lerp(m[k][i], g[k][i], a); G.uMono.value = m.mono; G.uFogD.value = m.d; G.uTint.value.set(...m.tint); G.uFogCol.value.set(...m.fog); G.uFogSun.value.set(...m.glow); G.uAmb.value.set(...m.amb); G.uLow.value.set(...m.low); G.uSunCol.value.set(...m.sun); G.uSky.value.set(...m.sky); }
  go(map) {   // which map is there: 1 the woods, 2 the school, 3 the clouds, 4 the spelling bee, which is in the school (built the first time anybody wants them)
    if (map === CLOUDS) this.heaven ||= new Heaven(this); if (map === SCHOOL || map === BEE) this.school ||= new School(this); if (map === BEE && !this.bee) { this.bee = new Bee(this); this.bee.onPad = () => this.onBee(); } if (this.map !== map) { this.quit(); for (const l of this.lanterns) l.dispose(); this.lanterns = []; } this.map = this.want = map; const h = this.lv, c = h ? h.c : this.f; this.woods.visible = this.snow.visible = !h; for (const l of [this.heaven, this.school]) if (l) l.root.visible = l.root === h?.root; if (this.bee) { this.bee.own.visible = h === this.bee; if (h !== this.bee) this.bee.away(); } useWorld(c.world); useGround(h ? c.ground : null); walk.ladders = c.ladders || []; useSun(map === CLOUDS ? SUN2 : SUN, c.shadow); if (h) { this.noel.hide(); this.box?.stop(0.1); this.box = null; } this.veil.col = [0, 0, 0]; if (this.friends.inGame && this.friends.map !== map) this.friends.play(true, map); this.onMap(map);
  }
  look(i) { this.skin = i; this.arms.look(i); this.double.look(i); for (const c of this.copies) c.look(i); }
  board() { const c = this.boardTex.image, g = c.getContext('2d'), F = this.friends, n = [...F.peers.values()].filter(p => p.playing).length + 1; g.clearRect(0, 0, c.width, c.height); g.font = '40px "Reenie Beanie", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#efe6cd'; g.fillText(F.on ? `code ${F.code}: ${n} of you` : 'only you out here', c.width / 2, c.height / 2 + 2, c.width - 8); this.boardTex.needsUpdate = true; }
  // ---- what's happening to everybody
  get boss() { return this.friends.isHost; }
  tell(e, m = {}) { if (!this.boss) return; if (this.friends.on) this.friends.send(e, m); this.hear({ e, ...m, from: this.friends.id }); }
  hear(m) {
    const F = this.friends, live = !['menu', 'wait'].includes(this.phase), me = m.from === F.id;
    if (m.e === 'hello') { if (me) { if (this.phase === 'wait') { this.go(this.want); this.tell('new', this.lv ? this.lv.fresh() : { map: WOODS, places: this.pickPlaces() }); } } else if (this.boss && live && !['won', 'mad'].includes(this.world)) F.send('sync', this.lv ? this.lv.state(m.from) : { to: m.from, map: WOODS, places: this.places, taken: this.taken, world: this.world, x: this.noel.pos.x, z: this.noel.pos.z, el: this.t - this.phaseAt, run: this.runFor }); return; }
    if (m.e === 'new') { if (this.phase === 'won') this.pending = m; else if (this.phase !== 'menu') this.begin(m); return; } if (m.e === 'sync') { if (this.phase === 'wait') this.begin(m); else if (live && !['won', 'mad', 'gone'].includes(this.phase)) { if ((m.map || WOODS) !== this.map) this.begin(m); else if (this.lv) this.lv.sync(m, true); else this.sync(m, true); } return; }
    if (!live) return; if (m.e === 'joined' || m.e === 'left') { this.board(); if (m.e === 'joined' || m.playing) this.note2(`${m.name} ${m.e === 'joined' ? 'is here' : 'is gone'}`); return; }
    if (this.lv?.hear(m)) return;
    if (m.e === 'take') { const l = this.boss && this.lanterns[m.i]; if (l && l.on && this.phase !== 'won') this.tell('note', { i: m.i, by: m.from }); } else if (m.e === 'note') this.note(m.i, m.by); else if (m.e === 'seen') { if (this.boss && this.world === 'calm' && this.notes > 0 && this.notes < 4 && Number.isFinite(m.x + m.z)) this.tell('spot', { x: m.x, z: m.z }); }
    else if (m.e === 'spot') this.spot(m.x, m.z); else if (m.e === 'chase') this.hunt(m.x, m.z, m.run); else if (m.e === 'calm') this.endHunt(true); else if (m.e === 'finale') this.finale(m.x, m.z); else if (m.e === 'win') this.win(m.outs || []);
    else if (m.e === 'mimic') { if (this.phase === 'calm' && !(this.reading > this.t)) { this.quit(); this.run(this.sMimic()); } }
    else if (m.e === 'dead') { const p = F.peers.get(m.from); if (p) { play('note', { at: p.at.clone(), vol: 0.7, ref: 6, bus: 'scare' }); this.note2(`HE GOT ${p.name}`, '#ff3a22'); } } else if (m.e === 'out') { this.outs.add(m.from); this.outAt ||= this.t; this.note2(`${F.nameOf(m.from)} got out`, '#fff3cf'); }
  }
  note2(text, col = '#e6dcc0', now) { if (!now && (this.reading > this.t || ['dead', 'won'].includes(this.phase) || (this.said && this.said.lines[0][1] > 50))) return; this.said = null; this.say([[text, 46, col]], 2.6); }
  turn(w) { this.world = w; if (['calm', 'notice', 'chase', 'finale'].includes(this.phase)) { this.phase = w; return true; } return false; }   // (true: it's your world too)
  people() { const a = []; if (!['dead', 'out', 'won', 'wait', 'menu'].includes(this.phase)) a.push({ id: this.friends.id, at: this.me, look: this.flat, flat: walk.on }); for (const p of this.friends.playing) if (!p.dead && !p.out) a.push({ id: p.id, at: p.at, look: new V3(0, 0, -1).applyQuaternion(p.q).setY(0).normalize(), flat: !p.vr }); return a; }
  // ---- starting a night
  pickPlaces() { return shuffle(this.f.places.map((_, i) => i)).slice(0, 4); }
  begin(w) {   // w: the night the others are already in
    const F = this.friends; this.stopLoops(); this.double.show(false); if (F.on && !w) { w = this.pending; this.pending = null; }
    if (F.on && !w) { this.go(this.want); if (this.lv) this.lv.reset(); else this.reset(); this.arms.root.visible = true; this.spawn(); this.phase = this.world = 'wait'; this.frozen = true; this.veil.a = 1; this.veil.to(1, 30); this.asked = this.t; F.send('hello'); return; }
    this.go(w ? w.map || WOODS : this.want); if (this.lv) return this.lv.begin(w);
    this.reset(w?.places); this.phase = this.world = 'calm'; this.start = this.t; this.deaths = 0; this.arms.root.visible = true; this.spawn(); this.veil.a = 1; this.veil.to(0, 0.9); this.board();
    this.loops.wind = play('wind', { loop: true, bus: 'amb', vol: 0.9 }); this.loops.drone = play('drone', { loop: true, bus: 'amb', vol: 0.4 });
    this.nextHunt = this.t + 90; this.nextScare = this.t + rand(40, 65); this.nextWatch = this.t + rand(9, 16); this.nextOdd = this.t + rand(12, 25); this.nextMimic = this.t + rand(70, 110); this.nextTrick = this.t + rand(22, 36); this.tricks = []; this.say([['FIND 4 YELLOW LIGHTS', 62, '#f2c14e'], [walk.on ? 'take the note off each one' : 'push off the ground with your hands', 40]], 6.5, 2.2);
    if (w) this.sync(w);
  }
  sync(w, back) {   // catch up with a night that's already going
    if (back && String(w.places) !== String(this.places)) { this.reset(w.places); this.phase = this.world = 'calm'; } for (const i of w.taken || []) { const l = this.lanterns[i]; if (l && l.on) { l.put(); l.lit = 0; this.taken.push(i); this.f.letters[this.notes++].goal = 1; } } this.arms.letters(this.notes); this.onHud(this.notes);
    if (w.world === 'notice') this.spot(w.x, w.z); else if (w.world === 'chase') { this.hunt(w.x, w.z, w.run); this.phaseAt = this.t - (w.el || 0); } else if (w.world === 'finale') this.finale(w.x, w.z); else if (back && this.world !== 'calm') this.endHunt();
  }
  reset(places) {
    for (const l of this.lanterns) l.dispose(); this.quit(); this.places = places && places.length === 4 && places.every(i => this.f.places[i]) ? places.slice() : this.pickPlaces(); this.lanterns = this.places.map(i => { const p = this.f.places[i], l = new Lantern(this.woods, this.T, this.f.mats, p.at, p.centre); l.place = p; return l; });
    this.taken = []; this.outs = new Set(); this.outAt = 0; this.finaleAt = 0; this.after = null; this.said = null; this.notes = 0; this.arms.letters(0); this.seen = {}; this.noel.hide(); this.reading = 0; this.frozen = false; this.page.hide(); this.msg.hide(); this.setMood('calm', 99); this.headGoal = this.head = 1; this.bag = []; this.f.door.goal = 0; this.f.door.open = 0; for (const l of this.f.letters) l.on = l.goal = 0; for (const s of this.f.snowmen) { s.position.copy(s.userData.home); s.userData.seen = 0; } this.onHud(0);
  }
  quit() { this.co = null; this.heaven?.quit(); this.school?.quit(); this.ghost.hide(); this.ghost.shake = 0; this.lost.root.visible = false; if (this.cast) this.unmimic(); if (this.headGoal !== undefined) this.headGoal = 1; }   // whatever scare is going on: stop it, tidily
  spawn() { if (this.lv?.seat) return this.lv.seat(); const s = (this.lv ? this.lv.c : this.f).spawn, n = this.friends.on ? this.friends.id % 7 : 0; for (let i = 0; i < 14; i++) { const k = (n + i) % 14, p = s.pos.clone().add(new V3((k % 7 - (k % 7 ? 3.5 : 0)) * 0.75 * (k ? 1 : 0), 0, k > 6 ? 1.3 : 0)); p.y = groundAt(p.x, p.z) + 0.05; if (!closest(p.clone().add(new V3(0, 0.6, 0)), 0.38)) { teleport(p, s.yaw); return; } } teleport(s.pos, s.yaw); }   // (room for everybody)
  stopLoops() { for (const k in this.loops) { this.loops[k]?.stop(0.6); } this.loops = {}; }
  menu() { this.stopLoops(); this.go(this.want); if (!this.lv) this.reset(); this.phase = this.world = 'menu'; this.pending = null; this.friends.play(false); this.double.show(true); this.arms.root.visible = false; this.veil.a = 0; this.veil.to(0); if (this.lv) return this.lv.menu(); this.noel.show(4.7, -0.9, 2.75); this.noel.bulbs = 1; for (const l of this.f.letters) l.goal = 1; }
  say(lines, secs = 4, wait = 0) { this.said = { lines, at: this.t + wait, end: this.t + wait + secs }; }
  scream(vol = 1) { this.lastLoud = this.t; this.said = null; this.msg.hide(); this.buzz(1, NOTE * 950); return shriek(vol); }   // one short solid note
  loud(name, vol = 1, o = {}) { this.lastLoud = this.t; this.buzz(1, 260); return play(name, { bus: 'scare', vol, ...o }); }
  // ---- every frame
  update(dt, cam) {
    this.t += dt; const t = this.t, me = headWorld(), q = headWorldQ(), view = this.phase === 'menu' ? cam : me; G.uTime.value = t; this.me = me; this.fwd = forward(); this.flat = forward(true); this.applyMood(dt); this.sky.position.copy(view);
    this.friends.update(dt, cam, this); if (this.phase === 'menu') this.menuStep(dt, cam); else { this.play(dt, me); this.arms.update(dt); }
    // your torch: it doesn't like him either
    const near = this.noel.visible ? me.distanceTo(this.noel.pos) : 99, jitter = this.phase === 'chase' || (near < 12 && this.phase !== 'finale') ? (Math.sin(t * 37) * Math.sin(t * 23.7) > 0.25 ? 0.25 : 1) : 1; this.head = damp(this.head, this.headGoal * jitter, 26, dt);
    G.uHeadPos.value.copy(view); if (this.phase !== 'menu') G.uHeadDir.value.set(0, -0.06, -1).applyQuaternion(q).normalize(); const h = this.phase === 'menu' ? 0.85 : this.head * (this.moodName === 'face' ? 0.7 : 1); const day = ['dark', 'face'].includes(this.moodName) ? h : h * (this.lv?.torch ?? (this.moodName === 'calm' ? 0.3 : 0.8)); G.uHeadCol.value.set(1.32 * day, 1.12 * day, 0.84 * day);
    for (const l of this.lanterns) l.update(dt, t, cam); if (this.lv) this.lv.update(dt, view, this.phase === 'menu'); else this.scenery(dt, view); this.noel.update(dt, view, cam); this.ghost.update(dt, view, cam); this.page.update(dt, walk.on); this.msg.update(dt, walk.on); this.veil.update(dt, cam); this.lights(view); this.casts(view); this.glare.update(dt, view, this.sunny, this.moodName === 'calm' ? (this.map === CLOUDS ? 0.24 : 0.36) : this.moodName === 'red' || this.moodName === 'grey' ? 0.2 : 0);
    if (this.said) { if (t > this.said.at && !this.said.up) { this.said.up = true; this.msg.show(words(this.said.lines), 0.85); } if (t > this.said.end) { this.msg.hide(); this.said = null; } }
  }
  casts(me) {   // who has a shadow. (His is very long)
    const C = [], add = (p, y0, h) => { if (h > 0.2) C.push([p.x, y0, p.z, h, p.distanceTo(me)]); }, up = this.map === CLOUDS;
    if (up) { for (const n of [this.heaven.angel, this.heaven.ghost]) if (n.visible && !n.headAt) add(n.pos, n.pos.y, n.headPos().y - n.pos.y + 0.3); } else for (const n of [this.noel, this.ghost]) if (n.visible && !n.headAt && !n.hang) add(n.pos, groundAt(n.pos.x, n.pos.z), n.headPos().y - groundAt(n.pos.x, n.pos.z) + 0.7);
    if (this.phase !== 'menu') { const y = up ? this.heaven.c.near(me.x, me.y - 0.5, me.z) ?? me.y - 9 : groundAt(me.x, me.z); if (me.y - y < 6) add(me, y, me.y - y + 0.1); } else if (this.double.root.visible && this.stage) add(this.stage, this.stage.y, 0.85);
    for (const p of this.friends.peers.values()) if (p.ape?.root.visible && p.playing) add(p.ape.at, p.ape.at.y - 0.75, 0.85);
    C.sort((a, b) => a[4] - b[4]); G.uCast.value.forEach((v, i) => C[i] ? v.set(C[i][0], C[i][1], C[i][2], C[i][3]) : v.set(0, -999, 0, 0));
    if ((this.glareIn -= 1) < 0) { this.glareIn = 5; this.sunny = raycast(me, G.uSunDir.value, 160) ? 0 : 1; }
  }
  lights(me) {
    if (this.map === CLOUDS) { for (const v of G.uLC.value) v.set(0, 0, 0); return; }
    const L = []; if (this.lv) L.push(...this.lv.lights(me)); else { for (const l of this.lanterns) if (l.lit > 0.02) L.push([l.pos, [1.7 * l.k, 1.08 * l.k, 0.42 * l.k], 8.5]); const fl = 0.8 + 0.2 * Math.sin(this.t * 13) * Math.sin(this.t * 7.1); L.push([this.f.fire, [1.1 * fl, 0.42 * fl, 0.14 * fl], 5.5]);
    if (this.f.door.open > 0.02) L.push([this.f.door.light, [2.2 * this.f.door.open, 1.8 * this.f.door.open, 1.1 * this.f.door.open], 13]); this.f.letters.forEach((l, i) => { if (l.on > 0.05) L.push([l.pos, [0.62 * l.on, 0.42 * l.on, 0.16 * l.on], 5.5]); }); }
    for (const n of [this.noel, this.ghost]) if (n.visible && !n.headAt) L.push([n.headPos().add(new V3(0, 0.5, 0)), [(n.hang ? 0.45 : 1.5) * n.bulbs, n.hang ? 0.03 : 0.1, 0.05], 6.5]);
    L.sort((a, b) => a[0].distanceTo(me) - a[2] - b[0].distanceTo(me) + b[2]); for (let i = 0; i < LIGHTS; i++) { const l = L[i]; if (l && this.moodName !== 'face' && this.moodName !== 'dark') { G.uLP.value[i].set(l[0].x, l[0].y, l[0].z, l[2]); G.uLC.value[i].set(...l[1]); } else G.uLC.value[i].set(0, 0, 0); }
  }
  scenery(dt, me) {
    const f = this.f, t = this.t, hunted = ['notice', 'chase', 'finale', 'dead'].includes(this.phase); this.wake = damp(this.wake || 0, hunted ? 1 : 0, hunted ? 5 : 1.2, dt); f.skyEyes.forEach((e, i) => { const u = e.material.uniforms; u.uOpen.value = clamp(this.wake * (1.1 - i * 0.1)) * (Math.sin(t * (0.6 + i * 0.13) + i * 5) > 0.992 ? 0.1 : 1); u.uSky.value.copy(G.uSky.value); e.lookAt(me); }); f.door.open = damp(f.door.open, f.door.goal || 0, 1.3, dt); f.door.slab.rotation.y = -f.door.open * 1.9; f.door.light ||= f.door.pos.clone().add(new V3(0, 0.3, 0.6)); const g = 0.45 + f.door.open * 0.55; f.door.glow.material.uniforms.uColor.value.setRGB(g, 0.86 * g, 0.5 * g); f.door.beam.visible = f.door.open > 0.01; f.door.beam.material.uniforms.uOpacity.value = f.door.open * 0.85;
    f.letters.forEach((l, i) => { l.on = damp(l.on, l.goal || 0, 3, dt); const k = l.on * (0.9 + 0.1 * Math.sin(t * 8 + i * 2)); l.bulbs.uniforms.uEmit.value = l.on; l.bulbs.uniforms.uFogK.value = 1 - l.on * 0.6; l.bulbs.uniforms.uColor.value.setRGB(0.2 + 1.6 * k, 0.16 + 1.05 * k, 0.12 + 0.32 * k); l.g.rotation.x = Math.sin(t * 0.8 + i) * 0.03; l.g.rotation.z = Math.sin(t * 0.6 + i * 1.7) * 0.025; });
    const sw = f.swings[0], d = me.distanceTo(sw.position); this.sw = damp(this.sw ?? 0.5, d < 7.5 ? 0 : 0.5, d < 7.5 ? 6 : 0.5, dt); sw.rotation.x = Math.sin(t * 2.1) * this.sw;   // it stops when you come close
    for (const s of f.snowmen) { const v = s.position.clone().add(new V3(0, 0.8, 0)).sub(me), L = v.length(); if (L > 24) continue; const looking = v.divideScalar(L).dot(this.phase === 'menu' ? UP : this.fwd) > 0.55; if (looking) { s.userData.seen = 1; continue; } if (s.userData.seen) { s.userData.seen = 0; s.rotation.y = Math.atan2(me.x - s.position.x, me.z - s.position.z) + Math.PI; if (L > 1.9 && L < 14 && this.phase !== 'menu') { const p = s.position.clone().lerp(new V3(me.x, 0, me.z), Math.min(0.9, L - 1.7) / L); p.y = groundAt(p.x, p.z); s.position.copy(p); if (Math.random() < 0.5) play('snow1', { at: p, vol: 0.9 }); } } }
  }
  menuStep(dt, cam) { if (this.lv?.menuStep) { this.lv.menuStep(); this.hm = { back: 0 }; } else { this.room(cam); this.haunt(cam); } const p = this.stage || new V3(-2.4, 0, 3.4), t = this.t; p.y = groundAt(p.x, p.z); const to = cam.clone().add(new V3(Math.sin(t * 0.7) * 0.7, Math.sin(t * 0.43) * 0.25, 0)); if (this.hm.back) to.lerp(this.noel.headPos(), this.hm.back); this.double.stand(p, to, dt, { t, tilt: Math.sin(t * 0.5) * 0.09, yaw: Math.atan2(-(cam.x - p.x), -(cam.z - p.z)) + 0.3 }); }
  room(cam) { const p = this.stage, W = innerWidth, H = innerHeight; if (!p || W < H) return; const x = this.map === SCHOOL ? 3 : 0, k = Math.max(0.5, Math.abs(cam.z - p.z) * 0.4663 * (W - Math.min(430, W * 0.46)) / H - 0.62); p.x = clamp(p.x, x - k, x + k); }   // (whoever you are stays clear of the page, however square the screen is)
  haunt(cam) {   // behind the menu: the lights fail, and every time they come back he's nearer. Then his hands are on you. Then he's looking at whoever is reading this. (It never makes a sound)
    const t = this.t, m = this.map, up = m === CLOUDS, tall = innerWidth < innerHeight; let H = this.hm; if (!H || H.map !== m || H.tall !== tall || t - H.last > 0.4) H = this.hm = { map: m, tall, i: -1, n: 0, next: t, back: 0 };
    H.last = t; const left = H.next - t; if (up && tall) { const k = 0.74; this.heaven.c.name.scale.setScalar(k); this.heaven.c.name.position.set(0, 9.3 - 9.3 * k, -11 + 11 * k); } else if (up) { this.heaven.c.name.scale.setScalar(1); this.heaven.c.name.position.set(0, 0, 0); } if (up) this.heaven.c.name.updateMatrix();   // (the name has to fit on a phone)
    if (m === WOODS) for (const l of this.f.letters) l.g.scale.setScalar(tall ? 0.86 : 1);
    if (H.i >= 0 && H.i < 3 && matchMedia('(prefers-reduced-motion: reduce)').matches) { H.next = t + 1; return; }
    if (m === WOODS && H.i >= 0) this.f.letters.forEach((l, i) => { l.goal = H.i < 3 && left > 1.5 - i * 0.36 ? 1 : 0; });   // N, O, E, L: out they go
    if (H.i === 2) H.back = up ? 0 : smooth(2.6, 1.4, left);   // you've noticed
    const page = document.body.classList, out = left > 0 && H.i >= 0 && left < (up ? 0.4 : 0.2) || !up && H.i > 0 && H.next - t > 1.3 && H.i === 3; page.toggle('out', out); if (H.i === 3) page.add('clawed');   // (what he does to the light, and to the page)
    if (left > 0) { const f = up ? 0 : left < 0.95 && left > 0.86 ? 0.55 : left < 0.6 && left > 0.52 ? 0.7 : 0; if (H.i < 0) return; if (left < (up ? 0.5 : 0.2)) this.veil.to(1, up ? 9 : 24); else this.veil.to(f, 26); return; }
    H.i = H.i < 0 || H.i > 2 || (H.i === 2 && (up || H.n % 2)) ? 0 : H.i + 1; if (!H.i && H.next !== t) H.n++; H.next = t + [8, 6, 7, 1.5][H.i]; H.back = 0; this.veil.to(0, H.i === 3 ? 30 : up ? 3 : 11);
    const s = m === SCHOOL ? -1 : 1, ox = m === SCHOOL ? 3 : 0, wide = 0.4663 * (tall ? innerWidth : innerWidth - Math.min(430, innerWidth * 0.46)) / innerHeight, at = (u, d) => [ox + s * u * d * wide, cam.z - s * d], p = this.stage, square = tall || wide < 0.5;   // (square: the name fills the whole width, so he has to crouch under it. u: across the part of the picture the menu doesn't cover, d: how far off)
    if (up) { const n = this.heaven.angel, h = this.heaven.c.home.pos; if (!H.i) { this.heaven.home(); return; } const k = [0, 0.45, 0][H.i], [x, z] = H.i === 1 ? [0, lerp(p.z, h.z, k)] : [p.x * 0.4, p.z - 1.6]; const y = this.heaven.c.near(x, lerp(0.5, h.y, k) + 0.6, z) ?? lerp(0, h.y, k); n.show(x, y, z, Math.atan2(-(cam.x - x), -(cam.z - z))); n.still = true; return; }
    const n = this.noel, face = (x, z) => Math.atan2(-(cam.x - x), -(cam.z - z)); n.tiltGoal = 0.35;
    if (H.i < 2) { const [x, z] = H.i ? at(0.62, m === SCHOOL ? 5.4 : tall ? 10.5 : 5.6) : m === SCHOOL ? at(0.4, 8.6) : square ? at(...(tall ? [-0.56, 10.4] : [0.66, 5.9])) : at(0.9, cam.z + 0.9); n.show(x, z, face(x, z)); if (square && !H.i && m === WOODS) { n.legH = n.legGoal = 0.7; n.lean = n.leanGoal = 0.75; } if (m === SCHOOL || H.i) { n.legH = n.legGoal = m === SCHOOL ? 1.25 : 1.5; n.lean = n.leanGoal = 0.4; } }
    else if (H.i === 2) { const d = p.clone().sub(cam).setY(0).normalize(), R = new V3(-d.z, 0, d.x), x = p.x + d.x * 0.75, z = p.z + d.z * 0.75; n.show(x, z, face(x, z)); n.legH = n.legGoal = 0.75; n.lean = n.leanGoal = 0.55; n.jaw = n.jawGoal = 0.12; const y = groundAt(p.x, p.z); n.grips = [1, -1].map(k => ({ at: new V3(p.x, y + 0.72, p.z).addScaledVector(R, k * 0.27).addScaledVector(d, 0.05), to: new V3(-d.x * 0.6 - R.x * k * 0.3, -1, -d.z * 0.6 - R.z * k * 0.3) })); }
    else { const d = tall ? 1.75 : 1.25, tip = m === SCHOOL ? tall ? -0.05 : 0.06 : tall ? -0.2 : 0.04, [x, z] = at(tall ? 0 : 0.12, d); n.show(x, z, face(x, z)); n.headAt = new V3(x, cam.y + d * (tip + (tall ? 0.24 : 0)), z); n.jaw = 0.25; n.jawGoal = 0.95; n.reach = n.reachGoal = 0; }
    n.bulbs = 1;
  }
  // ---- playing
  play(dt, me) {
    const t = this.t, F = this.friends, on = this.phase === 'calm';
    if (this.phase === 'wait') { if (!F.on) this.begin({ map: this.want }); else if (t > this.asked + 3) { this.asked = t; F.send('hello'); if (!this.said) this.say([['the others are nearly ready', 46]], 60); } return; }
    if (this.lv) return this.lv.play(dt, me);
    this.grab(me); this.prox(me); if (this.reading && t > this.reading) { this.reading = 0; this.page.hide(); if (this.after && on && !this.co) this.run(this.after()); this.after = null; }
    if (Math.hypot(me.x, me.z) > OUT || me.y < -30) { if (!['dead', 'won', 'out'].includes(this.phase)) { if (this.phase === 'calm') this.run(this.sLunge()); this.spawn(); } }
    if (this.co) { const r = this.co.next(dt); if (r.done) this.co = null; }
    if (this.boss) this.decide(dt); else if (['notice', 'chase', 'finale'].includes(this.world)) F.follow(this.noel, dt);
    if (this.phase === 'calm') this.calm(dt, me); else if (this.phase === 'notice') this.notice(dt, me); else if (this.phase === 'chase' || this.phase === 'finale') this.chased(dt, me);
    if (this.phase === 'finale' && this.f.door.open > 0.5 && Math.hypot(me.x - this.f.door.pos.x, me.z - this.f.door.pos.z) < 1.15 && me.y < this.f.door.pos.y + 1.4) this.through();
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
  take(l) { const i = this.lanterns.indexOf(l); if (this.boss) return this.tell('note', { i, by: this.friends.id }); if (l.asked > this.t) return; l.asked = this.t + 1.2; this.friends.send('take', { i }); }
  note(i, by) {
    const l = this.lanterns[i]; if (!l || !l.on) return; const n = this.notes++, mine = by === this.friends.id, last = n === 3; this.taken.push(i); l.put(); play('out', { at: l.pos, vol: 1, wait: 0.25 }); play('toll', { vol: 0.85, wait: 0.9 }); this.arms.letters(this.notes); this.onHud(this.notes); this.f.letters[n].goal = 1; this.nextScare = Math.max(this.nextScare, this.t + 11); this.nextWatch = this.t + 14; this.nextTrick = Math.max(this.nextTrick, this.t + 10); this.nextHunt = Math.max(this.nextHunt, this.t + 9); if (last) this.finaleAt = this.t + 5.5; else if (Math.random() > 0.35 && n !== 1) this.nextHunt = Math.min(this.nextHunt, this.t + rand(15, 30));
    if (!mine) { if (this.phase === 'calm') this.note2(`${this.friends.nameOf(by)} found a note: ${this.notes} of 4`, '#f2c14e'); return; }
    play('paper', { vol: 0.9 }); this.buzz(0.6, 80); if (this.phase === 'calm') { this.quit(); this.setMood('calm', 6); } this.said = null; this.msg.hide(); this.page.show(this.noteTex[n], walk.on ? 0.5 : 0.6); this.reading = this.t + (last ? 5.5 : 7.5);
    this.after = last ? null : l.place.name === 'log' ? () => this.sLog() : n === 1 ? () => this.sRush() : Math.random() < 0.2 && this.t - this.lastLoud > 25 ? () => this.sBehind() : null;
  }
  calm(dt, me) {
    const t = this.t; if (this.reading > t || this.co) return; if (t > this.nextScare) { if (t - this.lastLoud < 40) this.nextScare = this.lastLoud + 40 + rand(12); else { this.scare(); return; } }
    // tricks: only YOU get these. Each game picks its own, and nobody else is told, so when you say "look, behind that tree" there's nothing there
    if (t > this.nextTrick) { if (this.noel.visible || t - this.lastLoud < 6 || this.nextScare - t < 2) this.nextTrick = t + 2; else { if (!this.tricks.length) this.tricks = shuffle(['Peek', 'Steps', 'Steps']); const pal = this.friends.playing.some(p => p.at.distanceTo(me) < 14); this.nextTrick = t + rand(36, 64) * (pal ? 0.65 : 1); this.nextScare = Math.max(this.nextScare, t + 12); this.run(this['s' + this.tricks.pop()]()); return; } }
    // sometimes he's only standing there
    const n = this.noel; if (!n.visible) { if (t > this.nextWatch) { const p = this.place(14, 22, 0.35, true); if (p) { n.show(p.x, p.z, this.faceTo(p, me)); n.bulbs = 1; this.watched = 0; this.watchEnd = t + 16; } this.nextWatch = t + 1.5; } }
    else { const v = n.headPos().sub(me), d = v.length(), look = v.divideScalar(d).dot(this.fwd); n.yaw = this.faceTo(n.pos, me); if (look > 0.86 && this.clear(me, n.headPos())) this.watched += dt; if (d < 9) { if (this.notes > 0 && this.notes < 4) { const at = { x: n.pos.x, z: n.pos.z }; if (this.boss) return this.tell('spot', at); this.friends.send('seen', at); } this.gone(n); } else if (this.watched > 1.5 || t > this.watchEnd) this.gone(n, this.watched > 1.5); }
    if (t > this.nextOdd) { this.nextOdd = t + rand(11, 26); const a = rand(6.28), p = me.clone().add(new V3(Math.cos(a) * 9, 1, Math.sin(a) * 9)); const [s, v] = pick([['whisper', 0.8], ['bells', 0.7], ['snow0', 1], ['creak', 0.9], ['wood1', 1], ['crows', 0.7], ['breath', 0.8]]); play(s, { at: p, vol: v, ref: 4, vary: 0.08 }); }
  }
  gone(n, loud) { n.hide(); this.nextWatch = this.t + rand(16, 34); if (loud) play('sting', { bus: 'scare', vol: 0.5 }); }
  faceTo(a, b) { return Math.atan2(-(b.x - a.x), -(b.z - a.z)); }
  clear(a, b) { const d = b.clone().sub(a), L = d.length(); return L < 0.1 || !raycast(a, d, L - 0.1); }
  sees(a, b) { if (this.lv) return this.clear(a, b); const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1; return this.clear(a, b) && !this.f.trees.some(o => { if (o.low === undefined) return false; const k = clamp(((o.x - a.x) * dx + (o.z - a.z) * dz) / L); return Math.hypot(a.x + dx * k - o.x, a.z + dz * k - o.z) < 2.9 && lerp(a.y, b.y, k) > o.low; }); }   // (pine needles count too)
  fits(x, z) { return this.lv?.fits ? this.lv.fits(x, z) : Math.hypot(x, z) <= 52 && Math.hypot(x, z) >= 3 && !this.f.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.5); }
  place(near, far, cone, sight, me = this.me, flat = this.flat) {   // somewhere round you: `cone` = how far off straight ahead (1 = anywhere)
    const base = Math.atan2(flat.x, flat.z); for (let i = 0; i < 24; i++) { const a = base + rand(-1, 1) * Math.PI * cone, r = rand(near, far), x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r; if (!this.fits(x, z)) continue; const p = new V3(x, groundAt(x, z), z); if ((sight || this.lv) && !this.clear(me, p.clone().add(new V3(0, 2.4, 0)))) continue; return p; } return null;
  }
  // ---- the hunt. This part only runs in the host's game (or yours, if you're alone)
  decide(dt) {
    const t = this.t, n = this.noel, W = this.world, el = t - this.phaseAt, all = this.people();
    if (W === 'calm') {
      if (this.finaleAt && t > this.finaleAt) { this.finaleAt = 0; const p = pick(all) || { at: new V3(0, 0, 12) }, a = p.at, k = 1 + 21 / Math.max(0.1, Math.hypot(a.x, a.z)); let x = a.x * k, z = a.z * k; if (Math.hypot(a.x, a.z) <= 14 || Math.hypot(x, z) > 58) { const s = this.place(19, 25, 1, false, a, p.look || this.flat); if (s) { x = s.x; z = s.z; } else { x *= 0.6; z *= 0.6; } } return this.tell('finale', { x, z }); }
      if (this.phase !== 'calm' || this.co || this.reading > t || this.finaleAt) return;
      if (t > this.nextHunt && this.notes > 0 && this.notes < 4) { const p = pick(all), s = this.place(22, 29, 1, false, p.at, p.look) || new V3(0, 0, 0); return this.tell('spot', { x: s.x, z: s.z }); }
      if (this.friends.playing.length && t > this.nextMimic && t < this.nextHunt - 9) { this.nextMimic = t + rand(110, 190); return this.tell('mimic'); }
    } else if (W === 'notice') { const p = pick(all); if (el > 4.6 || all.some(p => p.at.distanceTo(n.headPos()) < 6)) { let { x, z } = n.pos; if (p && !all.some(p => Math.hypot(p.at.x - x, p.at.z - z) < 21)) { const s = this.place(16, 20, 1, false, p.at, p.look); if (s) { x = s.x; z = s.z; } } this.tell('chase', { x, z, run: 17 + this.notes * 3 }); } }
    else if (W === 'chase' || W === 'finale') { this.stalk(dt, all, W === 'finale', el); if (this.world === 'finale' && this.outs.size) { const ids = [this.friends.id, ...this.friends.playing.map(p => p.id)]; if (ids.every(i => this.outs.has(i)) || t > this.outAt + 25) this.tell('win', { outs: ids.filter(i => this.outs.has(i)) }); } }
  }
  stalk(dt, all, fin, el) {   // he goes for whoever's nearest
    const n = this.noel, far = p => Math.hypot(p.at.x - n.pos.x, p.at.z - n.pos.z) * (p.id === this.prey ? 0.8 : 1), p = all.sort((a, b) => far(a) - far(b))[0]; if (!p) { n.vel.multiplyScalar(0.9); if (!fin && el > 2) this.tell('calm'); return; } this.prey = p.id;
    const me = p.at, dx = me.x - n.pos.x, dz = me.z - n.pos.z, d = Math.hypot(dx, dz) || 1e-3, up = me.y - groundAt(n.pos.x, n.pos.z), low = up < 1.6;   // low: you're on the ground, so he stays down there with you
    if (d < 2.6 && up > n.legH + 1.5) { n.legGoal = Math.min(11, n.legGoal + dt * 0.8); } else if (d > 5 || up < 2) n.legGoal = damp(n.legGoal, d < 6 ? low ? 0.95 : 1.15 : 1.95, 2.5, dt);   // up a tree? he gets taller
    n.leanGoal = d < 6 && up < 3 ? low ? 1.3 : 0.95 : 0.35; n.reachGoal = d < (low ? 2.8 : 5) ? 1 : 0; n.jawGoal = d < 9 ? 0.9 : 0.5;
    const want = new V3(dx / d, 0, dz / d), push = new V3(); for (const o of this.f.obstacles) { const ox = n.pos.x - o.x, oz = n.pos.z - o.z, od = Math.hypot(ox, oz), R = o.r + 1.1; if (od < R && Math.hypot(me.x - o.x, me.z - o.z) > o.r + 0.8) { const k = (R - od) / R, tx = -oz / od, tz = ox / od, s = tx * want.x + tz * want.z < 0 ? -1 : 1; push.x += (ox / od * 1.5 + tx * s * 1.4) * k; push.z += (oz / od * 1.5 + tz * s * 1.4) * k; } }
    const dir = want.add(push).normalize(), slow = d < 0.9 ? 0.1 : 1, sp = (fin ? 3.5 : 3.25 + this.notes * 0.2) * smooth(0, 1.4, el) * (d < 4.5 ? 1.12 : 1) * slow * (p.flat ? 1 : 0.9); n.vel.x = damp(n.vel.x, dir.x * sp, 6, dt); n.vel.z = damp(n.vel.z, dir.z * sp, 6, dt); n.pos.x += n.vel.x * dt; n.pos.z += n.vel.z * dt; n.yaw = this.faceTo(n.pos, me);
    if (!fin && (el > this.runFor || (d > 34 && el > 7))) this.tell('calm'); else if (fin && d > 30) { const s = this.place(18, 23, 1, false, p.at, p.look); if (s) { n.pos.copy(s); for (const l of n.legs) { l.foot.copy(s); l.t = 1; } } }   // (there's no losing him at the end)
  }
  // ---- and this part is what it does to you
  spot(x, z) {   // he's seen you
    const n = this.noel; this.phaseAt = this.t; n.show(x, z, this.faceTo({ x, z }, this.me)); n.bulbs = 1; if (!this.turn('notice')) return; this.quit(); this.setMood('grey', 2.6); this.loops.wind?.gain(0.12, 0.6); this.loops.drone?.gain(0.9, 1); play('bells', { at: n.headPos(), vol: 1, ref: 9 }); play('bells', { at: n.headPos(), vol: 1, ref: 9, wait: 1.9 }); this.beat = 0;
  }
  heart(dt, rate) { this.beat = (this.beat || 0) - dt; if (this.beat <= 0) { this.beat = 60 / rate; play('heart', { vol: 0.95, bus: 'scare' }); this.buzz(0.25, 40); } }
  notice(dt, me) { const n = this.noel; n.yaw = this.faceTo(n.pos, me); this.heart(dt, 78); }
  hunt(x, z, run) { const n = this.noel; if (!n.visible || Math.hypot(n.pos.x - x, n.pos.z - z) > 1) n.show(x, z, this.faceTo({ x, z }, this.me)); n.bulbs = 1; this.phaseAt = this.t; this.runFor = run || 20; if (this.turn('chase')) { this.quit(); this.redden(); this.nextRoar = this.t + rand(4.5, 7); play('breath', { at: n.headPos(), vol: 1.6, ref: 7, bus: 'scare', rate: 0.7 }); play('boom', { bus: 'scare', vol: 0.45 }); this.buzz(0.6, 200); } }
  redden() { this.setMood('red', 7); this.loops.wind?.gain(0.1, 0.3); this.loops.chase?.stop(0.1); this.loops.chase = play('chase', { loop: true, bus: 'scare', vol: this.world === 'finale' ? 0.6 : 0.5 }); }
  chased(dt, me) {
    const n = this.noel, el = this.t - this.phaseAt, d = Math.hypot(me.x - n.pos.x, me.z - n.pos.z) || 1e-3, up = me.y - groundAt(n.pos.x, n.pos.z); this.heart(dt, lerp(150, 100, clamp(d / 25))); this.loops.chase?.gain(lerp(0.95, 0.4, clamp(d / 24)), 0.3);
    if (n.legGoal > n.legH + 0.1 && n.legGoal > 2.1 && Math.random() < dt * 1.2) play('creak', { at: n.pos, vol: 1.2, ref: 4, vary: 0.2 });
    if (this.t > (this.nextRoar || 0) && el > 2) { this.nextRoar = this.t + rand(4, 7.5); play(pick(['creak', 'breath', 'giggle']), { at: n.headPos(), vol: 0.6, ref: 5, bus: 'scare' }); }
    if (n.visible && d < 1.35 && up < n.legH + 2.1 && el > (this.lv?.grace ?? 0.8) && (!this.lv || this.clear(me, new V3(n.pos.x, me.y, n.pos.z)))) this.die();   // (not through a wall)
  }
  endHunt(laugh) {
    const n = this.noel; if (laugh && n.visible) play('giggle', { at: n.headPos(), vol: 0.9, ref: 6 }); n.hide(); this.nextHunt = this.t + rand(70, 100) - this.notes * 7; this.nextScare = this.t + rand(35, 60); this.nextWatch = this.t + rand(14, 24); this.nextTrick = this.t + rand(8, 18); if (this.nextMimic < this.t + 12) this.nextMimic = this.t + rand(12, 30); this.lv?.rest?.(); if (this.turn('calm')) this.settle();
  }
  settle() { this.setMood('calm', 1.5); this.loops.chase?.stop(1.2); this.loops.chase = null; this.loops.wind?.gain(this.lv?.wind ?? 0.9, 2); this.loops.drone?.gain(this.lv?.drone ?? 0.4, 2); }
  quiet(on) {   // just before: the wind, the hum and the music box all stop. (And afterwards they creep back)
    const k = on ? 0.15 : 1.5, L = this.loops; L.wind?.gain(on ? 0.03 : this.lv?.wind ?? 0.9, k); L.drone?.gain(on ? 0.03 : this.lv?.drone ?? 0.4, k); L.heaven?.gain(on ? 0.03 : 1, k); this.box?.gain(on ? 0 : 0.85, k);
  }
  eyes(n, d, f = forward()) {   // where his face fills the middle of what you see, `d` metres away: eyes above the middle, mouth below. In a headset too, whichever way you're looking
    return headWorld().addScaledVector(f, d).addScaledVector(new V3(0, 1, 0).addScaledVector(f, -f.y).normalize(), n.hang ? -Math.min(0.27, 0.5 * d) : Math.min(n.rise?.[0] ?? 0.19, 0.3 * d));
  }
  front(n) {   // up close, no wall and no snow gets in the way of him. (The angel does this by himself. 901: after the sky, or it would paint itself over the wall)
    const at = n.headAt || n.hang; if (n.front !== undefined || !at) return; n.over = at.distanceTo(this.me) < 1.7 && (!!closest(at, 0.42) || at.y - groundAt(at.x, at.z) < 0.55 || !this.clear(headWorld(), at)); if (n.drawn) return; n.drawn = true;
    let first = null; const each = (o, see) => o.traverse(m => { if (m.isMesh && !m.material.transparent) see(m); }); each(n.head, m => { first ||= m; }); each(n.root, m => { m.renderOrder = m === first ? 901 : 902; }); first.frustumCulled = false; first.onBeforeRender = r => { if (n.over && (n.headAt || n.hang)) { r.state.buffers.depth.setMask(true); r.clearDepth(); } };
  }
  *face(n, secs, from, to, shake = 1) {   // his face, right in yours, mouth opening all the way. Then it's over: quick is what makes you jump
    let t = 0; n.jawGoal = 1.12; n.reach = n.reachGoal = 1; n.shake = shake; n.bulbs = 1; n.crawl = 0; if (walk.on) to += 0.1;
    while (t < secs) { const f = forward(); n.aim = f.clone().negate(); n.headAt = this.eyes(n, lerp(from, to, smooth(0, 0.1, t)) - 0.12 * smooth(secs * 0.5, secs, t)); this.front(n); if (n.wide !== undefined) n.wide = smooth(0, secs * 0.8, t); n.yaw = Math.atan2(f.x, f.z); t += yield; } n.shake = 0; n.aim = null; if (n.wide) n.wide = 0; }
  *pounce(n, from, late = 0) {   // off the ground and straight into your face, claws first. It always ends right in front of you, wherever you're looking, and the scream starts as he jumps. (late: it already has, so many seconds ago)
    const a = (from || n.headPos()).clone(), D = a.distanceTo(headWorld()), T = clamp(D / 22, 0.13, 0.28); n.headAt = a; n.hang = null; n.grips = null; n.roll = 0; n.vel.set(0, 0, 0); n.crawl = 0; n.bulbs = 1; n.jaw = 0.5; n.jawGoal = 1.1; n.reach = n.reachGoal = 1; n.shake = 0; if (!late) this.scream(); let t = 0;
    while (t < T) { const h = headWorld(), k = Math.pow(t / T, 1.6); n.tilt = n.tiltGoal = 0; n.dive = smooth(0, 0.35, t / T); n.headAt = a.clone().lerp(this.eyes(n, 0.6), k).add(new V3(0, Math.sin(k * Math.PI) * Math.min(0.55, D * 0.07), 0)); n.yaw = this.faceTo(n.headAt, h); this.front(n); t += yield; }
    yield* this.face(n, NOTE - t - late, 0.6, 0.5);
  }
  *rush(n, show) {   // everything goes quiet. He's standing a long way off. Then he isn't
    show(); n.bulbs = 0.5; n.jaw = n.jawGoal = 0; this.lastLoud = this.t; this.quiet(true); let t = 0;
    while (t < 1.1) { t += yield; n.bulbs = 0.5 + 0.5 * smooth(0.5, 1.1, t); n.yaw = this.faceTo(n.pos, headWorld()); }
    let a = n.headPos().clone(); const v = a.clone().sub(headWorld()).setY(0).normalize(); if (v.dot(forward(true)) < 0.8) { const h = headWorld(), f = forward(true), w = raycast(h, f, 10); a = h.addScaledVector(f, w ? Math.max(1.2, w.distance - 0.6) : 10).add(new V3(0, 0.4, 0)); }   // (you looked away: he's there as well)
    this.scream(); n.bulbs = 1; n.jawGoal = 1.1; n.still = false; n.dive = 0; const T = 0.34, end = walk.on ? 0.6 : 0.48, near = end / Math.max(1, a.distanceTo(headWorld())); t = 0;   // (a screen shows you less than a headset: a bit further off, so his eyes and his whole mouth are on it)
    while (t < T + 0.09) {   // he doubles in size, and doubles, and doubles: you see him coming the whole way, and then there's only his face
      const h = headWorld(), f = forward(), u = Math.min(1, t / T), k = (1 - Math.pow(near, Math.pow(u, 1.3))) / (1 - near); n.tilt = n.tiltGoal = 0; n.headAt = a.clone().lerp(this.eyes(n, end - 0.07 * smooth(T, T + 0.09, t)), k); n.aim = h.clone().sub(n.headAt).normalize().lerp(f.clone().negate(), k * k); n.shake = u < 1 ? 0 : 0.5; n.yaw = this.faceTo(n.headAt, h); this.front(n); t += yield;
    }
    n.hide(); n.aim = null; n.shake = 0; this.quiet(false); this.gulp(11, 2);
  }
  ahead(d, up = 0) { return headWorld().addScaledVector(forward(), d).add(new V3(0, up, 0)); }
  steer(p, go, dt) {   // p comes `go` metres nearer, and round to where you're looking: nothing gets to you from the side
    const h = headWorld(), f = forward(true), x = p.x - h.x, z = p.z - h.z, a = Math.atan2(x, z), b = a + deltaAngle(a, Math.atan2(f.x, f.z)) * (1 - Math.exp(-8 * dt)), d = Math.max(1, Math.hypot(x, z) - go); p.set(h.x + Math.sin(b) * d, 0, h.z + Math.cos(b) * d); p.y = groundAt(p.x, p.z); return d;
  }
  gulp(k = 6, hold = 1.5) { this.veil.a = hold; this.veil.to(0, k); }   // black, and then the forest again, very quiet. (More than 1: all black for a few frames first, so you never see him go)
  die() {
    const F = this.friends, fin = this.world === 'finale', solo = !F.on; this.quit(); this.phase = 'dead'; this.deaths++; this.frozen = true; this.prompt = null; this.loops.chase?.stop(0.05); this.loops.chase = null; this.page.hide(); this.reading = 0; this.after = null; gorilla.velocity.set(0, 0, 0); if (solo) this.endHunt(); else F.send('dead');
    this.run((function* () { const g = this.ghost; this.setMood('face', 40); g.show(this.me.x, this.me.z, 0); yield* this.pounce(g, this.ahead(3)); g.hide(); this.veil.a = 1; this.veil.to(1, 30); this.setMood('calm', 99); yield* this.wait(0.9); play('breath', { vol: 0.7 }); this.said = null; this.say([[pick(this.lv?.taunts || ['HE HAS YOUR SHAPE NOW', 'YOU LOOKED BACK', 'TOO SLOW', 'HE LIKES IT WHEN YOU RUN']), 56, '#ff3a22'], [this.lv?.stay || 'you keep your notes. wake up.', 40]], 2.8); yield* this.wait(3); this.spawn(); this.frozen = false; this.veil.to(0, 1.2);
      this.phase = this.world; if (this.world === 'chase' || this.world === 'finale') this.redden(); else if (this.world === 'notice') this.setMood('grey', 4); else { this.settle(); this.nextHunt += 12; } if (solo && fin) this.finaleAt = this.t + 3; }).call(this));
  }
  // ---- the end of the night
  finale(x, z) {
    this.f.door.goal = 1; this.finaleAt = 0; this.noel.show(x, z, this.faceTo({ x, z }, this.me)); this.noel.bulbs = 1; this.phaseAt = this.t + 1.3; if (!this.turn('finale')) return; this.quit(); this.page.hide(); this.reading = 0; play('creak', { at: this.f.door.pos, vol: 1.4, ref: 16 }); play('toll', { at: this.f.door.pos, vol: 1, ref: 20, wait: 0.3 }); this.setMood('grey', 4); this.loops.wind?.gain(0.1, 0.3); this.loops.chase?.stop(0.1);
    this.run((function* () { yield* this.wait(1.3); this.redden(); this.nextRoar = this.t + rand(4.5, 7); play('boom', { bus: 'scare', vol: 0.5 }); this.said = null; this.say([['THE DOOR IS OPEN', 70, '#fff3cf'], ['RUN TO THE BIG TREE', 52, '#ff3a22']], 3.2); }).call(this));
  }
  through() {   // you made it to the door
    const F = this.friends; if (!F.on) return this.tell('win', { outs: [F.id] }); this.quit(); this.phase = 'out'; this.frozen = true; this.outs.add(F.id); this.outAt ||= this.t; F.send('out'); this.stopLoops(); this.setMood('door', 5); this.veil.to(0.8, 2.4, [1, 0.94, 0.8]); play('win', { vol: 0.9 }); this.said = null; this.say([['YOU GOT OUT', 96, '#fff6dc'], ['the others have 25 seconds', 44, '#fff6dc']], 5, 0.8);
  }
  win(outs) {
    const F = this.friends, got = !F.on || outs.includes(F.id), was = this.phase; this.quit(); this.phase = this.world = 'won'; this.frozen = true; this.noel.hide(); this.stopLoops(); this.page.hide(); this.reading = 0; const secs = Math.round(this.t - this.start), time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, left = F.on ? [F.id, ...F.playing.map(p => p.id)].filter(i => !outs.includes(i)).map(i => F.nameOf(i)) : [];
    this.run((function* () {
      if (got) { this.setMood('door', 5); this.veil.to(1, 2.4, [1, 0.94, 0.8]); if (was !== 'out') { play('win', { vol: 0.9 }); yield* this.wait(1.2); this.said = null; this.say([[this.lv?.home || 'YOU GOT OUT', 96, '#fff6dc']], 2.6); yield* this.wait(3.4); } else yield* this.wait(1); } else { play('crack', { bus: 'scare', vol: 1 }); this.setMood('dark', 12); this.headGoal = 0; this.said = null; this.say([['THE DOOR SHUT', 80, '#ff3a22'], ['they left you', 48]], 2.4); yield* this.wait(3); }
      this.msg.hide(); this.veil.to(1, 9, [0, 0, 0]); yield* this.wait(1.4); play('whisper', { vol: 1, bus: 'scare' }); yield* this.wait(1.7); this.spawn(); if (this.lv) this.lv.shut(); else this.f.door.open = this.f.door.goal = 0; this.headGoal = 1; this.setMood('face', 99); this.veil.a = 0; this.veil.to(0, 30); this.noel.show(this.me.x, this.me.z, 0); yield* this.pounce(this.noel, this.ahead(3.2)); this.noel.hide(); this.veil.a = 1; this.veil.to(1, 30); yield* this.wait(1.1);
      this.said = null; this.say([[got ? `MAP ${placeOf(this.map)} SURVIVED` : 'LEFT BEHIND', 78, got ? '#f2c14e' : '#ff3a22'], [`${time}   caught ${this.deaths} time${this.deaths === 1 ? '' : 's'}`, 42], [left.length && got ? `left behind: ${left.join(', ')}` : 'he knows your name now', 42, '#ff3a22'], ...(outs.length ? [[`next: ${TITLE[nextMap(this.map)]}`, 42]] : [])], 7); yield* this.wait(8); if (outs.length) this.want = nextMap(this.map); this.begin(); }).call(this));
  }
  // ---- JUMP SCARES
  scare(name) {
    if (!name) { if (!this.bag.length) this.bag = shuffle(this.lv?.scares || ['Rush', 'Rush', 'Rush', 'Rush', 'Drop', 'Behind', 'Runner', 'Blackout', 'Bang', ...(this.friends.playing.length ? [] : ['Mimic'])]); name = this.bag.pop(); if ((name === this.lastScare || (name === 'Mimic' && this.t < this.start + 60)) && this.bag.length) { this.bag.unshift(name); name = this.bag.pop(); } this.lastScare = name; } if (!this.lv) this.gone(this.noel); this.nextScare = this.t + rand(60, 100) - this.notes * 5; this.run(this['s' + name]());
  }
  stand() {   // somewhere ahead of you, with nothing in the way: you're meant to see him
    const base = Math.atan2(this.flat.x, this.flat.z), wide = walk.on ? Math.min(0.32, Math.atan(Math.tan(0.66) * innerWidth / innerHeight) * 0.6) : 0.25, me = headWorld();
    for (let i = 0; i < 60; i++) { const k = i / 60, a = base + rand(-wide, wide) * (0.5 + k * 0.5), r = rand(lerp(14, this.lv ? 5 : 6.5, k), lerp(19, this.lv ? 8 : 10, k)), x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r; if (this.lv ? !this.fits(x, z) : Math.hypot(x, z) > 54 || this.f.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.6)) continue; const p = new V3(x, groundAt(x, z), z); if ((this.lv ? [1.2, 2, 2.6] : [1.2, 2.2, 3.3]).every(y => this.sees(me, p.clone().add(new V3(0, y, 0))))) return p; } return null;
  }
  *sRush() { const g = this.ghost, p = this.stand() || this.stand(); if (!p) return yield* this.sDrop(); yield* this.rush(g, () => { g.show(p.x, p.z, this.faceTo(p, this.me)); if (this.lv) { g.legH = g.legGoal = 1.2; g.lean = g.leanGoal = 0.4; } }); }
  *sLunge() {   // out of the dark, straight at you: a run on all fours, and then he jumps
    const p = this.place(9, 12, 0.05, true) || this.place(8, 12, 0.14, true) || this.place(7, 10, 0.1, false); if (!p) return yield* this.sDrop(); const g = this.ghost; g.show(p.x, p.z, this.faceTo(p, this.me)); g.bulbs = 0; g.leanGoal = 0.3; this.quiet(true); const up = Math.random() < 0.6; if (up) play('riser', { bus: 'scare', vol: 0.7 }); yield* this.wait(up ? 1.9 : 1.15); g.bulbs = 1; g.jawGoal = 0.8; g.leanGoal = 0.9; g.legGoal = 1.1; g.crawl = 1; let t = 0, d = 9;
    while (d > 4.4 && t < 1.2) { const dt = yield; t += dt; d = this.steer(g.pos, 13 * dt, dt); g.yaw = this.faceTo(g.pos, headWorld()); g.vel.set(-Math.sin(g.yaw) * 13, 0, -Math.cos(g.yaw) * 13); } yield* this.pounce(g); g.hide(); this.gulp(); this.quiet(false);
  }
  *sDrop() {   // something snaps, over your head. Nothing. And then he's down out of the branches, upside down, and swinging in
    const g = this.ghost; this.quiet(true); play('crack', { at: this.me.clone().add(new V3(0, 2.2, 0)), bus: 'scare', vol: 0.8, ref: 3 }); yield* this.wait(0.95); g.show(this.me.x, this.me.z, 0); g.bulbs = 0.45; g.jaw = g.jawGoal = 1; g.reach = g.reachGoal = 0; g.shake = 0.5; g.hang = new V3(); this.scream(); let t = 0;
    while (t < NOTE) { const f = forward(); f.y = clamp(f.y, -0.75, 0.6); f.normalize(); g.tilt = g.tiltGoal = 0; g.aim = f.clone().negate(); g.hang = this.eyes(g, lerp(1.15, walk.on ? 0.62 : 0.55, smooth(0.08, 0.24, t)) - 0.13 * smooth(0.26, NOTE, t)); g.hang.y += 4 * Math.pow(1 - Math.min(1, t / 0.1), 1.5); g.yaw = Math.atan2(f.x, f.z); this.front(g); t += yield; } g.hide(); g.shake = 0; this.gulp(); this.quiet(false);
  }
  *sBehind() {   // breathing, behind you. It stops when you start to turn. don't turn round
    const g = this.ghost, back = this.me.clone().addScaledVector(this.flat, -2.1); if (this.lv && !this.clear(this.me, back)) return yield* this.sRush(); g.show(back.x, back.z, this.faceTo(back, this.me)); g.bulbs = 0; g.legH = g.legGoal = clamp(this.me.y - groundAt(back.x, back.z) - 0.55, 0.55, 9); g.lean = g.leanGoal = 1.05; const br = play('breath', { at: g.pos.clone().setY(this.me.y), vol: 1.3, ref: 2 }); this.loops.wind?.gain(0.25, 0.6); let t = 0, held = false;
    while (t < 7.5) { t += yield; const h = headWorld(), v = g.headPos().sub(h), d = v.length(), look = v.clone().setY(0).normalize().dot(forward(true)); if (t > 0.5 && look > -0.35 && !held) { held = true; br?.stop(0.06); this.quiet(true); } if (t > 0.5 && look > 0.8) { yield* this.pounce(g); this.gulp(); break; } if (d > 6) break; if (t > 4.2 && !held && !this.said2) { this.said2 = true; play('whisper', { at: g.headPos(), vol: 1.5, ref: 2 }); } } this.said2 = false; br?.stop(0.3); g.hide(); this.quiet(false);
  }
  *sPeek() {   // fingers round a tree. then a face. Look straight at it and it jumps at you. (Or it's gone, there's nothing behind the tree, and THEN it jumps at you.)
    const g = this.ghost;
    const half = walk.on ? Math.min(0.75, Math.atan(Math.tan(0.66) * innerWidth / innerHeight)) : 0.75, base = Math.atan2(this.flat.x, this.flat.z), spots = [];
    const behind = (o, me, s, lean, legs) => { const v = new V3(o.x - me.x, 0, o.z - me.z).normalize(), R = new V3(-v.z, 0, v.x), top = groundAt(o.x, o.z) + legs + 1.5 * Math.cos(lean); return { v, R, x: o.x + v.x * (o.r + 0.3), z: o.z + v.z * (o.r + 0.3), head: new V3(o.x, top, o.z).addScaledVector(v, o.r + 0.1).addScaledVector(R, s * 1.5 * Math.sin(lean)) }; };
    for (const o of this.f.trees) { const d = Math.hypot(o.x - this.me.x, o.z - this.me.z); if (o.r < 0.25 || o.h < 6 || d < 5 || d > 12) continue; let a = Math.atan2(o.x - this.me.x, o.z - this.me.z) - base; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (a > half * 0.85) continue; for (const s of [-1, 1]) for (const legs of [0.45, 0.85, 1.3, 1.95, 2.8]) { const h = behind(o, this.me, s, Math.asin(Math.min(0.9, (o.r + 0.3) / 1.5)), legs).head; if (!(h.y + 0.35 > o.low) && this.sees(this.me, h)) spots.push({ o, s, legs, k: a * 3 + Math.abs(d - 7) * 0.45 + rand(1.5) }); } }
    const at = spots.sort((a, b) => a.k - b.k)[0]; if (!at) return; const { o, s, legs } = at, most = Math.asin(Math.min(0.9, (o.r + 0.3) / 1.5)); let out = 0, t = 0, seen = 0, going = 0, jump = false; const enough = rand(0.55, 1.5), slow = rand(1.3, 2.4);
    const put = (dt, fast) => { const me = headWorld(), b = behind(o, me, s, most * out, legs), y = groundAt(o.x, o.z); g.pos.set(b.x, y, b.z); g.yaw = Math.atan2(b.v.x, b.v.z); g.roll = s * most * out; g.legGoal = legs; g.tiltGoal = -s * 0.45 * out; g.bulbs = 0.32 * out; g.grips = [-1, 1].map(q => { const side = b.R.clone().multiplyScalar(-q), k = q === -s ? smooth(0, 0.35, fast) : smooth(0.1, 0.6, fast), hy = y + legs + (q === -s ? 0.75 : 1.02); return { at: new V3(o.x, hy, o.z).addScaledVector(side, o.r + 0.02).addScaledVector(b.v, lerp(o.r + 0.5, 0.06, k)), to: b.v.clone().negate().addScaledVector(side, -0.42).add(new V3(0, 0.12, 0)) }; }); return b; };
    const b0 = behind(o, this.me, s, 0, legs); g.show(b0.x, b0.z, Math.atan2(b0.v.x, b0.v.z)); g.legH = g.legGoal = legs; g.jawGoal = 0; put(0, 0); play('creak', { at: new V3(o.x, this.me.y, o.z), vol: 1.1, ref: 4, vary: 0.15 });
    while (true) { const dt = yield; t += dt; const h = headWorld(), v = g.headPos().sub(h), d = v.length(), look = v.divideScalar(d).dot(forward()); if (!going) { out = smooth(0.7, 0.7 + slow, t); if (out > 0.5 && look > 0.95 && this.clear(h, g.headPos())) { if (!seen) this.quiet(true); seen += dt; } if (d < 4.2 || (seen > enough && Math.random() < 0.25)) { jump = true; break; } if (seen > enough || t > 10) { going = t; if (seen > 0) play('snow1', { at: g.pos.clone(), vol: 1.2, ref: 3 }); } } else { const k = (t - going) / 0.2; out = Math.min(out, 1 - smooth(0, 1, k)); if (k >= 1) break; } put(dt, going ? 1 - (t - going) / 0.2 : t / 1.1); }
    if (jump) yield* this.pounce(g); else { g.hide(); if (!seen || Math.random() < 0.8) return this.quiet(false); yield* this.wait(rand(0.9, 2.2)); const p = this.place(5, 8, 0.05, true), from = p ? p.clone().add(new V3(0, 1.9, 0)) : this.ahead(3.4); g.show(from.x, from.z, 0); yield* this.pounce(g, from); }
    g.hide(); this.gulp(); this.quiet(false); this.nextScare = Math.max(this.nextScare, this.t + rand(35, 55));
  }
  *sSteps() {   // something heavy is walking behind you. It stops when you turn round, and there's nobody there
    const back = this.flat.clone().negate(); let d = rand(8, 10.5), next = 0.1, t = 0, n = 0; const here = () => { const p = this.me.clone().addScaledVector(back, d); p.y = groundAt(p.x, p.z); return p; }, was = this.me.clone();
    while (t < 12) { const dt = yield; t += dt; next -= dt; const to = here().add(new V3(0, 1.5, 0)).sub(this.me).normalize(); if (n > 1 && to.dot(this.fwd) > 0.45) { yield* this.wait(0.16); play((this.lv?.foot || 'snow') + 2, { at: here(), vol: 1, ref: 3 }); if (Math.random() < 0.45) { yield* this.wait(rand(1.6, 2.6)); play('breath', { at: this.me.clone().addScaledVector(this.flat, -1), vol: 1.1, ref: 1.6 }); } return; }
      if (next <= 0) { const v = this.me.distanceTo(was) / 0.6; was.copy(this.me); next = lerp(0.62, 0.36, clamp(v / 4)); d = Math.max(1.7, d - 0.62); const p = here().addScaledVector(new V3(-back.z, 0, back.x), n++ % 2 ? 0.25 : -0.25); play(pick(['stomp0', 'stomp1', 'stomp2']), { at: p, vol: lerp(1.5, 1, clamp(d / 9)), ref: 3, vary: 0.08 }); play((this.lv?.foot || 'snow') + n % 3, { at: p, vol: 0.9, ref: 2.5 }); if (d < 4) this.buzz(0.12, 30); if (d <= 1.7 && n > 14) break; } }
    yield* this.wait(1.1); play('whisper', { at: this.me.clone().addScaledVector(back, 0.7), vol: 1.4, ref: 1.4 });   // (you never looked)
  }
  *sRunner() {   // one of the Lost comes running out of the dark, straight at you. It stops. It isn't one of the Lost
    const L = this.lost, g = this.ghost, far = this.lv ? [14, 11, 8, 6].find(k => this.clear(this.me, this.me.clone().addScaledVector(this.flat, k + 0.5))) : 14; if (!far) return yield* this.sBlackout(); const p = this.me.clone().addScaledVector(this.flat, far); let d = far, st = 0; L.root.visible = true; this.loud('giggle', 1, { at: p, ref: 6 });
    while (d > 4.3) { const dt = yield; d = this.steer(p, dt * 9.5, dt); L.pose(p.x, p.z, this.faceTo(p, this.me), dt, 10); if ((st -= dt) <= 0) { st = 0.13; play(pick(this.lv ? ['wood0', 'wood1', 'stomp1'] : ['snow0', 'snow1', 'stomp1']), { at: p.clone(), vol: 1.2, ref: 3, rate: 1.4 }); } } this.quiet(true); st = 0; while (st < 0.5) { const dt = yield; st += dt; this.steer(p, 0, dt); L.pose(p.x, p.z, this.faceTo(p, this.me), dt, 0); }
    L.root.visible = false; g.show(p.x, p.z, this.faceTo(p, this.me)); yield* this.pounce(g, p.clone().add(new V3(0, 0.8, 0))); g.hide(); this.gulp(); this.quiet(false);
  }
  *sBlackout() {   // your torch goes. then it comes back
    play('pop', { bus: 'scare', vol: 1 }); this.headGoal = 0; this.setMood('dark', 16); this.quiet(true); yield* this.wait(rand(1.3, 2)); play('whisper', { at: this.me.clone().addScaledVector(this.flat, -0.8), vol: 1.2, ref: 1 }); yield* this.wait(rand(1.4, 2.4)); const g = this.ghost; g.show(this.me.x, this.me.z, 0); this.headGoal = 1; this.head = 1; this.setMood('face', 99); yield* this.pounce(g, this.ahead(2.6)); g.hide(); this.setMood('dark', 99); this.gulp(4); yield* this.wait(0.6); this.setMood('calm', 2.2); this.quiet(false);
  }
  *sBang() { const a = rand(6.28), p = this.me.clone().add(new V3(Math.cos(a) * 2.5, 1, Math.sin(a) * 2.5)); this.loud('crack', 1, { at: p, ref: 5 }); this.loud('boom', 0.55); yield* this.wait(0.35); play('crows', { at: p.add(new V3(0, 5, 0)), vol: 1.3, ref: 6 }); yield* this.wait(1.5); yield* Math.random() < 0.5 ? this.sBehind() : this.sRush(); }
  *sLog() { const g = this.ghost, e = this.f.logEnds.slice().sort((a, b) => b.clone().sub(this.me).normalize().dot(this.fwd) - a.clone().sub(this.me).normalize().dot(this.fwd))[0]; if (this.me.distanceTo(e) > 6.5) return; this.seen.log = 1; g.show(e.x, e.z, 0); g.bulbs = 0.6; this.quiet(true); let t = 0; while (t < 0.55) { g.headAt = e.clone(); g.yaw = this.faceTo(e, this.me); t += yield; } yield* this.pounce(g, e); g.hide(); this.gulp(); this.quiet(false); }   // at the end of the log, looking in. Then not at the end of the log
  *sWell() {   // two eyes, down there. Then all of him
    const g = this.ghost, w = this.f.well; let t = 0; const put = (y, dt) => { g.headAt = w.clone().add(new V3(0, y, 0)); g.yaw = this.faceTo(w, this.me); return t + dt; }; g.show(w.x, w.z, 0); g.bulbs = 0; this.quiet(true); while (t < 0.55) t = put(-0.9, yield);
    g.bulbs = 1; g.jawGoal = 1; g.shake = 0.6; this.scream(); t = 0; while (t < 0.12) t = put(lerp(-0.9, 0.6, t / 0.12), yield); yield* this.pounce(g, g.headAt, t); g.hide(); this.gulp(); this.quiet(false);
  }
  // THE COPIES: everything stops. Everyone you're with is standing round you, saying the last thing they said. Then they come for you.
  *sMimic() {
    const F = this.friends, real = F.playing.filter(p => !p.dead && !p.out); this.frozen = true; gorilla.velocity.set(0, 0, 0); F.held = true; F.hush(true); play('pop', { bus: 'scare', vol: 1 }); this.headGoal = 0; this.setMood('dark', 16); for (const k of ['wind', 'drone', 'heaven', 'hum']) this.loops[k]?.gain(0, 0.15); this.box?.gain(0, 0.15); this.msg.hide(); this.said = null;
    const cast = this.cast = real.length ? real.map(p => ({ ape: p.ape, clip: p.mouth.muted ? null : p.mouth.memory.clip() })) : [0, 1, 2].map(i => { const ape = this.copies[i] ||= new Ape(this.scene, this.skin); ape.show(false); return { ape, clip: i ? null : mic.memory.clip() }; });   // (alone? then they're all you)
    yield* this.wait(0.6); const me = headWorld(), f = forward(true), base = Math.atan2(f.x, f.z), n = cast.length, wide = Math.min(walk.on ? 1.5 * Math.atan(Math.tan(0.66) * innerWidth / innerHeight) : 2.7, 0.75 * (n - 1));   // (all of them where you can see them)
   
    cast.forEach((c, i) => { const a = base + (n === 1 ? 0.12 : (i / (n - 1) - 0.5) * wide); let r = 3.3 + (i % 2) * 0.5; for (; r > 1.3; r -= 0.25) { const x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r, p = new V3(x, groundAt(x, z), z); if (Math.abs(p.y + 0.6 - me.y) > 1.6) p.y = me.y - 0.62; c.at = p; if (!closest(p.clone().add(new V3(0, 0.55, 0)), 0.3) && this.clear(me, p.clone().add(new V3(0, 0.62, 0)))) break; } c.from = new V3(rand(-9, 9), 0.5, rand(-9, 9)).add(c.at); c.look = c.from.clone(); c.yaw = this.faceTo(c.at, c.from); c.ape.quiet = true; c.ape.wear('calm'); c.ape.show(true); c.tilt = 0; });
    const hold = (dt, t) => { const h = headWorld(); for (const c of cast) c.ape.stand(c.at, c.look, dt, { tilt: c.tilt, yaw: c.yaw, t: t || 0 }); return h; }; hold(0.02); this.headGoal = 1; this.head = 1; this.setMood('grey', 60);
    let t = 0; while (t < 1.15) { t += yield; hold(0.02); } play('creak', { at: cast[0].at, vol: 1.1, ref: 4, rate: 1.5 }); t = 0; while (t < 0.5) { const dt = yield; t += dt; for (const c of cast) c.look.lerp(headWorld(), 1 - Math.exp(-16 * dt)); hold(dt); }   // they were all looking somewhere else
    cast.forEach((c, i) => { const at = c.at.clone().add(new V3(0, 0.62, 0)); c.wait = i * 0.32; if (c.clip) c.v = speak(c.clip, at, { rate: 0.95, wait: c.wait }); else { c.v = null; play(pick(['whisper', 'giggle']), { at, vol: 1.3, ref: 2.5, rate: 0.85 + i * 0.06, wait: c.wait, bus: 'scare' }); } });
    const secs = clamp(Math.max(...cast.map(c => c.wait + (c.v ? c.v.secs : 2.4))), 2.4, 6.4); t = 0; let sour = false;
    while (t < secs) { const dt = yield; t += dt; const h = headWorld(); for (const c of cast) { c.look.copy(h); const on = t > c.wait && t < c.wait + (c.v ? c.v.secs : 2.4); c.ape.wear(t > secs * 0.72 ? 'evil' : on && Math.sin(t * 19 + c.wait * 9) > -0.2 ? 'talk' : 'calm'); c.tilt = t > secs * 0.72 ? rand(-0.05, 0.05) : 0; } if (!sour && t > secs * 0.72) { sour = true; for (const c of cast) c.v?.droop(0.45, secs * 0.28); play('riser', { bus: 'scare', vol: 0.5 }); } hold(dt); }
    for (const c of cast) c.v?.stop(); t = 0; play('crack', { bus: 'scare', vol: 0.9 }); cast.forEach((c, i) => { c.tilt = (i % 2 ? 1 : -1) * 0.6; }); while (t < 0.5) { const dt = yield; t += dt; for (const c of cast) c.look.copy(headWorld()); hold(dt); }
    this.scream(); t = 0; const end = NOTE + 0.15;
    while (t < end) { const dt = yield; t += dt; const h = headWorld(), F2 = forward(), R = new V3(-F2.z, 0, F2.x).normalize(); cast.forEach((c, i) => { const s = Math.min(1, Math.max(0, t - Math.min(i, 5) * 0.05) / 0.22), from = c.at.clone().add(new V3(0, 0.62, 0)), side = i === 0 ? 0 : (i % 2 ? 1 : -1) * (0.26 + Math.floor((i - 1) / 2) * 0.24), to = h.clone().addScaledVector(F2, 0.42 + Math.min(i, 3) * 0.07).addScaledVector(R, side).add(new V3(0, i ? 0.06 * (i % 3) : -0.01, 0)), at = from.lerp(to, s * s).add(new V3(0, Math.sin(s * Math.PI) * 0.5, 0)); if (s >= 1) at.add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.016)); const d = h.clone().sub(at).normalize(), yaw = Math.atan2(-d.x, -d.z), hq = new Q().setFromEuler(new THREE.Euler(Math.asin(clamp(d.y, -1, 1)), yaw, c.tilt * (1 - s * 0.6) + rand(-1, 1) * 0.05 * s, 'YXZ')), r = new V3(Math.cos(yaw), 0, -Math.sin(yaw)); c.ape.pose(at, hq, [-1, 1].map(q => at.clone().addScaledVector(d, 0.2 + s * 0.12).addScaledVector(r, q * 0.27).add(new V3(0, 0.02 + (1 - s) * 0.2, 0))), [-1, 1].map(q => new Q().setFromEuler(new THREE.Euler(0.9, yaw + q * 0.3, 0, 'YXZ'))), dt, yaw); }); }
    this.veil.a = 1; this.veil.to(1, 30); this.unmimic(); yield* this.wait(0.25); this.setMood('calm', 99); this.veil.to(0, 5);
  }
  unmimic() { const F = this.friends; for (const c of this.cast) { c.v?.stop(); c.ape.quiet = false; c.ape.wear('calm'); } for (const a of this.copies) a.show(false); this.cast = null; F.held = false; F.hush(false); this.frozen = false; this.headGoal = 1; this.loops.wind?.gain(this.lv?.wind ?? 0.9, 1.5); this.loops.drone?.gain(this.lv?.drone ?? 0.4, 2); if (this.lv) this.setMood('calm', 3); this.loops.heaven?.gain(1, 2); }
  prox(me) {   // things that happen in certain places, once a night
    if (this.phase !== 'calm' || this.co || this.reading > this.t || this.t - this.lastLoud < 7) return; const w = this.f.well; if (!this.seen.well && me.distanceTo(w) < 2.2) { this.seen.well = 1; this.gone(this.noel); this.run(this.sWell()); }
    const s = this.f.swings[0].position; if (!this.seen.swing && Math.hypot(me.x - s.x, me.z - s.z) < 6.5) { this.seen.swing = 1; play('giggle', { at: s, vol: 1, ref: 4 }); }
  }
}

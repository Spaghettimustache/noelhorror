// ===== MAP 3: THE SPELLING BEE. CLASS 1 again, and he's the teacher. He says a word, you type it. Ten right and you can go home.
// There are three candles under the blackboard. Get one wrong (or take too long) and one goes out, and he's closer when the lights come back. No candles: he gets you.
// A hundred words (wordlist.js): the first five are easy, the last five aren't, and none comes twice until you've had them all.
// With friends it's one word for everybody: whoever spells it first gets it, and whoever gets it wrong costs you all a candle.
import * as THREE from '../vendor/three.module.min.js';
import { V3, clamp, lerp, damp, rand, pick, smooth } from './util.js';
import { mat, finish, canvas } from './gfx.js';
import { BEE } from './maps.js';
import { Buf, M, box, tube } from './build.js';
import { play, need } from './audio.js';
import { headWorld, handWorld, teleport, walk } from './locomotion.js';
import { EASY, WORDS } from './wordlist.js';

export const COUNT = 10, CANDLES = 3; const LONGEST = 14, CHALK = '#eef2e6', YEL = '#ffe07a', PINK = '#ff8d80', GREEN = '#9be8a0';
const store = { get() { try { return JSON.parse(localStorage.getItem('noel.words')) || []; } catch { return []; } }, set(v) { try { localStorage.setItem('noel.words', JSON.stringify(v)); } catch { } } };
const $ = id => document.getElementById(id), clean = s => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '').slice(0, LONGEST);
const BZ = -16.6, BX = -22.25;   // the middle of the blackboard, and just in front of it
const SEATS = [[-17.9, -16.4], [-17.9, -17.5], [-17.9, -15.3], [-17.9, -14.2], [-15.6, -16.4], [-15.6, -17.5], [-15.6, -15.3], [-15.6, -14.2]];
const HIS = [[-19.9, -15.1, 0.72, 1.05], [-19.9, -15.1, 0.72, 1.05], [-20.7, -14.55, 1.05, 0.7], [-21.75, -13.95, 1.3, 0.35]];   // where he stands with 0, 1, 2 and 3 candles left: x, z, how tall, how far he leans
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
export class Bee {
  constructor(g) {
    this.g = g; const S = g.school; this.root = S.root; this.c = { ...S.c, spawn: { pos: new V3(SEATS[0][0], 0.05, SEATS[0][1]), yaw: Math.PI / 2 } }; const own = this.own = new THREE.Group(); this.root.add(own);
    this.torch = 0.35; this.wind = 0.3; this.drone = 0.6; this.grace = 99; this.foot = 'wood'; this.stay = 'you keep your words. try again.'; this.taunts = ['SEE ME AFTER CLASS', 'YOU CAN\'T SPELL', 'WRONG AGAIN', 'STAY BEHIND']; this.home = 'YOU CAN SPELL'; this.scares = ['Rush'];
    const room = { mono: 0, tint: [1, 1, 1], fog: [0.1, 0.06, 0.09], glow: [0.5, 0.26, 0.12], d: 0.045, amb: [0.25, 0.195, 0.25], low: [0.17, 0.12, 0.13], sun: [2.1, 1.05, 0.42], sky: [1, 1, 1] }; this.moods = { calm: room };
    this.cv = canvas(1216, 512, () => { }); this.tx = finish(this.cv, false); this.tx.magFilter = THREE.LinearFilter; const bd = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.6), mat({ map: this.tx, emit: 0.34 })); bd.position.set(BX, 1.95, BZ); bd.rotation.y = Math.PI / 2; own.add(bd);
    this.bar = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.035), mat({ color: [1, 0.95, 0.8], emit: 0.7 })); this.bar.position.set(BX + 0.01, 1.27, BZ); this.bar.rotation.y = Math.PI / 2; own.add(this.bar);
    const wax = new Buf(); this.flames = [-1, 0, 1].map((k, i) => {   // three candles on the ledge where the chalk goes
      const z = BZ - k * 0.42, h = [0.17, 0.21, 0.15][i], x = -22.2; tube(wax, [new V3(x, 1.1, z), new V3(x, 1.1 + h * 0.9, z), new V3(x, 1.1 + h, z)], [0.042, 0.036, 0.028], 8, { col: [0.93, 0.87, 0.72], col2: [1, 0.95, 0.8] }); for (const [a, l] of [[0.6, 0.07], [2.4, 0.1], [4.4, 0.05]]) tube(wax, [new V3(x + Math.cos(a) * 0.034, 1.1 + h * 0.97, z + Math.sin(a) * 0.034), new V3(x + Math.cos(a) * 0.043, 1.1 + h - l, z + Math.sin(a) * 0.043)], [0.008, 0.013], 5, { col: [1, 0.95, 0.8] }); tube(wax, [new V3(x, 1.1 + h, z), new V3(x + 0.004, 1.125 + h, z)], [0.004, 0.003], 4, { col: [0.08, 0.06, 0.05] });
      const b = new Buf(); tube(b, [new V3(0, 0, 0), new V3(0, 0.022, 0), new V3(0, 0.05, 0), new V3(0, 0.1, 0)], [0.006, 0.017, 0.013, 0.001], 7, { col: [1, 0.62, 0.16], col2: [1, 0.95, 0.6] }); const f = new THREE.Mesh(b.geometry(), mat({ vcol: true, keep: true, emit: 1.5, fogK: 0.2 })); f.position.set(x, 1.112 + h, z); const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), mat({ keep: true, map: g.T.glow, color: [1, 0.6, 0.22], emit: 0.9, blend: true, add: true, fogK: 0.2 })); glow.position.set(0.05, 0.04, 0); glow.rotation.y = Math.PI / 2; f.add(glow); own.add(f); return { o: f, k: 1, on: true };
    }); own.add(new THREE.Mesh(wax.geometry(true), mat({ vcol: true, smooth: true, emit: 0.25, gloss: 0.4 })));
    own.traverse(o => { o.userData.noShadow = true; }); this.keyboard(g.scene); this.pad(); this.onPad = () => { }; Object.assign(this, { n: 0, word: 0, got: 0, left: CANDLES, typed: '', secs: 30, wordAt: 0, said: null, dark: 0, killAt: 0, winAt: 0, waiting: 0 });
  }
  get text() { return WORDS[this.word][0]; }
  get asking() { return this.g.phase === 'calm' && !this.said && !this.killAt && !this.winAt && this.g.t >= this.wordAt; }
  // ---- which words
  choose(got) {   // (only the host's game does this)
    const from = got < COUNT / 2 ? [0, EASY.length] : [EASY.length, WORDS.length], all = Array.from({ length: from[1] - from[0] }, (_, i) => i + from[0]); let used = store.get(), free = all.filter(i => !used.includes(i)); if (!free.length) { used = used.filter(i => i < from[0] || i >= from[1]); free = all.filter(i => i !== this.word); } const w = pick(free); store.set([...used, w]); return { word: w, secs: this.time(w) };
  }
  time(w) { const vr = !walk.on || this.g.friends.playing.some(p => p.vr); return Math.round((18 + WORDS[w][0].length * 1.6) * (vr ? 1.6 : 1)); }   // (poking keys in a headset is slower)
  fine(w) { return !!w && Number.isInteger(w.word) && !!WORDS[w.word] && Number.isInteger(w.n) && w.got >= 0 && w.got <= COUNT && w.left >= 0 && w.left <= CANDLES && w.secs > 0; }
  fresh() { return { map: BEE, n: 1, got: 0, left: CANDLES, ...this.choose(0) }; }
  state(to) { return { to, map: BEE, n: this.n, got: this.got, left: this.left || CANDLES, word: this.word, secs: this.secs, el: this.g.t - this.wordAt, world: this.g.world }; }
  // ---- starting
  reset(w) {
    const g = this.g; g.quit(); for (const d of g.school.digits) d.dispose(); g.school.digits = []; if (!this.fine(w)) w = g.boss ? this.fresh() : { n: 0, got: 0, left: CANDLES, word: 0, secs: 30 };
    Object.assign(this, { n: w.n, got: w.got, left: w.left, word: w.word, secs: w.secs, typed: '', said: null, killAt: 0, winAt: 0, waiting: 0, dark: 0, wordAt: g.t + 5.5, again: 0, nextOdd: g.t + rand(9, 16) }); need('w-' + this.text);
    this.c.door.goal = this.c.door.open = 0; g.outs = new Set(); g.outAt = 0; g.finaleAt = 0; g.said = null; g.after = null; g.reading = 0; g.bag = []; g.notes = 0; g.noel.hide(); g.page.hide(); g.msg.hide(); g.setMood('calm', 99); g.head = g.headGoal = 1; g.arms.mark('digits', [], 1); this.flames.forEach((f, i) => { f.on = i < this.left; f.k = f.on ? 1 : 0; }); this.draw();
  }
  begin(w) {
    const g = this.g; this.reset(w); if (Number.isFinite(w?.el)) this.wordAt = g.t - w.el; g.phase = g.world = 'calm'; g.start = g.t; g.deaths = 0; g.arms.root.visible = true; g.spawn(); g.veil.a = 1; g.veil.to(0, 0.9); g.board(); g.nextMimic = g.nextScare = 1e9; for (const n of ['w-_good', 'w-_wrong', 'w-_time']) need(n);
    g.loops.wind = play('wind', { loop: true, bus: 'amb', vol: this.wind }); g.loops.drone = play('drone', { loop: true, bus: 'amb', vol: this.drone }); this.stand(); this.draw();
  }
  sync(w, back) { if (!back || !this.fine(w)) return; if (w.n === this.n && w.word === this.word) return; Object.assign(this, { n: w.n, got: w.got, left: w.left, word: w.word, secs: w.secs, typed: '', said: null, killAt: 0, winAt: 0, waiting: 0, wordAt: this.g.t - (w.el || 0) }); need('w-' + this.text); this.stand(); this.draw(); }
  seat() {   // everybody has their own place, and stays in it
    const g = this.g, F = g.friends, ids = F.on ? [F.id, ...[...F.peers.values()].filter(p => p.playing && p.map === BEE).map(p => p.id)].sort((a, b) => a - b) : [0], [x, z] = SEATS[Math.max(0, ids.indexOf(F.on ? F.id : 0)) % SEATS.length]; teleport(new V3(x, 0.05, z), Math.atan2(-(BX - x), -(BZ + (innerWidth < innerHeight ? 0.75 : 0.45) - z))); if (walk.on) walk.pitch = 0.28; this.kb.set = false;
  }
  stand() { const n = this.g.noel, me = this.g.me || headWorld(), [x, z, h, l] = HIS[this.left]; n.show(x, z, this.g.faceTo({ x, z }, me)); n.legH = n.legGoal = h; n.lean = n.leanGoal = l; n.bulbs = 1; n.reach = n.reachGoal = this.left < 2 ? 0.35 : 0; }
  // ---- what the others' games say. true = dealt with
  hear(m) {
    const g = this.g; if (m.e === 'take') { if (g.boss && m.n === this.n && this.asking) this.mark(clean(m.text), m.from); } else if (m.e === 'note') this.verdict(m); else if (!['spot', 'seen', 'chase', 'calm', 'finale', 'mimic'].includes(m.e)) return false; return true;
  }
  mark(text, by, late = false) {   // (only the host's game) right or wrong, and what's next
    const ok = !late && text === this.text, got = this.got + (ok ? 1 : 0), left = this.left - (ok ? 0 : 1); this.g.tell('note', { n: this.n, ok, by, late, text, got, left, ...(got < COUNT ? this.choose(got) : { word: this.word, secs: this.secs }) });
  }
  verdict(m) {
    const g = this.g, t = g.t; if (m.n !== this.n || !this.fine(m)) return; const mine = m.by === g.friends.id, was = this.text, by = !m.late && !mine ? g.friends.nameOf(m.by) : '';
    this.said = { ok: !!m.ok, word: was, text: clean(m.text), late: !!m.late, by, next: m, until: t + (m.ok ? 2.6 : m.left ? 4.6 : 7.4) }; this.waiting = 0; this.n++; this.got = m.got; this.left = m.left; need('w-' + WORDS[m.word][0]);
    if (m.ok) { play('berry', { vol: 0.9 }); play('w-_good', { at: g.noel.headPos(), vol: 1, ref: 6, wait: 0.35 }); g.buzz(0.5, 60); if (this.got >= COUNT) this.winAt = t + 2.8; }
    else {   // the lights go, a candle goes, and he isn't where he was
      play('crack', { vol: 0.8 }); play(m.late ? 'w-_time' : 'w-_wrong', { at: g.noel.headPos(), vol: 1.1, ref: 7, wait: 0.15 }); g.buzz(0.8, 160); this.flames.forEach((f, i) => { f.on = i < this.left; }); this.dark = t + 1.15; this.moveAt = t + 0.75; play('stomp0', { at: g.noel.pos.clone(), vol: 1, ref: 4, wait: 0.55 }); play('stomp1', { at: new V3(HIS[this.left][0], 0, HIS[this.left][1]), vol: 1.1, ref: 4, wait: 0.85 });
      if (!this.left) { this.killAt = t + 2; this.dark = t + 9; play('giggle', { at: g.noel.headPos(), vol: 0.8, ref: 5, wait: 1.1 }); }
    } this.draw();
  }
  rest() { }
  away() { $('bee').hidden = true; this.up = false; this.kb.g.visible = false; for (const s of this.kb.sticks) s.visible = false; }   // (you're on another map now)
  // ---- typing. It comes from the keys on the screen, a real keyboard, or the one in front of you in a headset
  type(k) {
    const g = this.g; if (k === 'again') return this.speak(); if (!this.asking || this.waiting > g.t) return; if (k === 'back') { if (!this.typed) return; this.typed = this.typed.slice(0, -1); play('stone', { vol: 0.35, rate: 0.8 }); } else if (k === 'done') { if (this.typed.length < 2) return; this.submit(); } else if (/^[a-z]$/.test(k) && this.typed.length < LONGEST) { this.typed += k; play('stone', { vol: 0.4, vary: 0.12, rate: 1.25 }); } this.draw();
  }
  submit() { const g = this.g; if (g.boss) return this.mark(this.typed, g.friends.id); this.waiting = g.t + 1.5; g.friends.send('take', { n: this.n, text: this.typed }); }
  key(e) {   // true: that key was for the spelling bee
    if (e.ctrlKey || e.metaKey || e.altKey) return false; const k = e.key; if (k === 'Enter') { if (!e.repeat) this.type('done'); } else if (k === 'Backspace') this.type('back'); else if (k === 'Tab' || k === ' ') { if (!e.repeat) this.type('again'); } else if (/^[a-zA-Z]$/.test(k)) { if (!e.repeat) this.type(k.toLowerCase()); } else return false; return true;
  }
  speak() { const g = this.g, t = g.t, n = g.noel; if (!this.asking || t < (this.quietTill || 0)) return; this.quietTill = t + 1.2; const w = this.text; need('w-' + w).then(() => { if (this.asking && this.text === w) play('w-' + w, { at: n.visible ? n.headPos() : new V3(BX, 1.8, BZ), vol: 1.35, ref: 8 }); }); this.talk = t + 0.9; }
  // ---- every frame, wherever you are
  update(dt, view, menu) {
    const g = this.g, t = g.t, c = this.c; c.name.visible = false; c.door.open = 0; c.door.beam.visible = false; const off = menu ? t < this.blink : t < this.dark, low = [0.12, 0.3, 0.62, 1][menu ? 3 : this.left];
    for (const l of c.lamps) { let k = l.dead || off ? 0 : low; if (k && (l.bad || (!menu && this.left < 2))) k *= Math.sin(t * 13 + l.s) * Math.sin(t * 5.3 + l.s * 3) > 0.5 ? 0.2 : 1; l.k = damp(l.k, k, 26, dt); l.o.visible = Math.hypot(l.at.x - view.x, l.at.z - view.z) < 20; l.m.uniforms.uColor.value.setRGB(0.1 + l.k * 1.1, 0.1 + l.k * 1.02, 0.09 + l.k * 0.8); }
    this.flames.forEach((f, i) => { f.k = damp(f.k, f.on ? 1 : 0, 14, dt); f.o.visible = f.k > 0.03; const w = 1 + 0.14 * Math.sin(t * 9 + i * 2) * Math.sin(t * 14.3 + i); f.o.scale.set(f.k, f.k * w, f.k); f.o.rotation.x = 0.1 * Math.sin(t * 3.1 + i * 1.7); });
    const T = this.asking ? clamp(1 - (t - this.wordAt) / this.secs) : 0; this.bar.visible = !menu && T > 0; this.bar.scale.x = Math.max(0.001, T); this.bar.material.uniforms.uColor.value.setRGB(1, T < 0.3 ? 0.25 : 0.95, T < 0.3 ? 0.18 : 0.8); this.kb.g.visible = !menu && !walk.on && g.phase === 'calm'; this.screen(T, menu);
  }
  lights(me) { const c = this.c, t = this.g.t, n = this.flames.reduce((s, f) => s + f.k, 0) / 3, fl = 0.86 + 0.14 * Math.sin(t * 11) * Math.sin(t * 6.3), L = c.lamps.filter(l => l.k > 0.05).map(l => [l.at, [1.05 * l.k, 0.92 * l.k, 0.66 * l.k], l.r]); if (n > 0.02) L.push([new V3(-21.9, 1.5, BZ), [1.9 * n * fl, 0.95 * n * fl, 0.32 * n * fl], 6.5]); return L; }
  fits(x, z) { return this.g.school.fits(x, z); }
  // ---- playing
  play(dt, me) {
    const g = this.g, t = g.t, n = g.noel; g.prompt = null; g.press = false; walk.jump = false; if (g.co) { const r = g.co.next(dt); if (r.done) g.co = null; } if (g.lv !== this || g.phase !== 'calm') return; g.frozen = true;   // (that could have been the end of it: you may be on the next map by now)
   
    if (this.moveAt && t > this.moveAt) { this.moveAt = 0; this.stand(); }
    if (n.visible) { n.yaw = g.faceTo(n.pos, me); n.jawGoal = t < (this.talk || 0) ? 0.55 : this.left < 2 ? 0.25 : 0; } if (this.killAt) { if (t > this.killAt) { this.killAt = 0; n.hide(); g.die(); } return; }
    if (this.said) { if (t < this.said.until) return; if (this.winAt) { if (g.boss && t > this.winAt) { this.winAt = t + 5; g.tell('win', { outs: [g.friends.id, ...g.friends.playing.map(p => p.id)] }); } return; } const w = this.said.next; this.said = null; this.word = w.word; this.secs = w.secs; this.typed = ''; this.wordAt = t + 0.5; this.again = 0; this.dark = 0; if (!this.left) { this.left = CANDLES; for (const f of this.flames) f.on = true; } if (!n.visible) this.stand(); this.draw(); }
    if (!this.asking) return; const el = t - this.wordAt;
    if (!this.again) { this.again = t + 3.4; this.draw(); this.speak(); } else if (this.again > 0 && t > this.again) { this.again = -1; if (this.typed.length < 3) this.speak(); }   // (he says it twice. After that you have to ask)
    if (el > this.secs - 6) g.heart(dt, lerp(130, 84, clamp((this.secs - el) / 6))); if (g.boss && el > this.secs + 0.4) return this.mark(this.typed, 0, true);
    if (t > this.nextOdd) { this.nextOdd = t + rand(14, 26); const a = rand(6.28), [s, v] = pick([['creak', 0.8], ['whisper', 0.6], ['wood1', 0.9], ['breath', 0.7], ['paper', 0.7]]); play(s, { at: s === 'breath' ? n.headPos() : me.clone().add(new V3(Math.cos(a) * 6, 1, Math.sin(a) * 6)), vol: v, ref: 3, vary: 0.08 }); }
    if (!walk.on) this.poke(dt);
  }
  shut() { }
  quit() { }
  // ---- the blackboard
  draw() {
    const g = this.cv.getContext('2d'), W = 1216, H = 512, s = this.said, menu = this.g.phase === 'menu'; g.fillStyle = '#1d3a30'; g.fillRect(0, 0, W, H); let r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(220,235,225,${R() * 0.045})`; g.fillRect(R() * W, R() * H, 60 + R() * 260, 6 + R() * 30); }
    const put = (t, x, y, size, col = CHALK, al = 'center', most = W - 90, f = '"Reenie Beanie", cursive') => { g.font = `${size}px ${f}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = col; g.globalAlpha = 0.95; g.fillText(t, x, y, most); g.globalAlpha = 0.3; g.fillText(t, x + 1.5, y + 1.5, most); g.globalAlpha = 1; }; this.tx.needsUpdate = true;
    if (menu) { put('NOEL', W / 2, 190, 330, CHALK, 'center', W - 120); put('spelling bee', W / 2, 390, 120, YEL); return; }
    put(`${this.got} of ${COUNT}`, W - 40, 56, 76, YEL, 'right');
    if (s) {
      put(s.ok ? pick(['good', 'yes', 'that is right']) : s.late ? 'too slow' : 'wrong', 40, 56, 84, s.ok ? GREEN : PINK, 'left'); if (s.by) put(s.ok ? `${s.by} got it` : `${s.by} spelled it`, W / 2, 128, 64, CHALK);
      if (s.ok) put(s.word, W / 2, 270, 190, GREEN); else { if (s.text && s.text !== s.word) { put(s.text, W / 2, 190, 110, PINK); const w = Math.min(W - 90, g.measureText(s.text).width) / 2 + 20; g.strokeStyle = PINK; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(W / 2 - w, 204); g.lineTo(W / 2 + w, 176); g.stroke(); } put(s.word, W / 2, 330, 190, CHALK); } return;
    }
    if (this.g.t < this.wordAt - 0.6) { put('spelling bee', W / 2, 150, 170, YEL); put('he says a word. you spell it', W / 2, 280, 92); put('three wrong and he gets you', W / 2, 375, 92, PINK); return; }
    put(this.word < EASY.length ? 'easy' : 'hard', 40, 56, 76, this.word < EASY.length ? GREEN : PINK, 'left'); put(WORDS[this.word][1], W / 2, 158, 84);
    const n = this.word < EASY.length ? Math.max(this.text.length, this.typed.length) : Math.max(8, this.typed.length), cell = Math.min(118, (W - 90) / n), x0 = W / 2 - cell * n / 2; g.strokeStyle = 'rgba(238,242,230,.6)'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < n; i++) { if (this.word < EASY.length || i <= this.typed.length) { g.globalAlpha = i === this.typed.length ? 1 : 0.6; g.beginPath(); g.moveTo(x0 + i * cell + 9, 372 + (i % 2) * 3); g.lineTo(x0 + (i + 1) * cell - 9, 371 - (i % 3) * 2); g.stroke(); g.globalAlpha = 1; } if (this.typed[i]) put(this.typed[i], x0 + (i + 0.5) * cell, 312, Math.min(116, cell * 1.15), '#fffdf2', 'center', cell * 1.1, '"Special Elite", monospace'); }
  }
  // ---- the keys on a screen
  pad() {
    const box = $('beeKeys'); if (!box) return; const add = (row, k, label, name, cls) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (name) b.setAttribute('aria-label', name); if (cls) b.className = cls; b.dataset.k = k; row.append(b); };
    ROWS.forEach((r, i) => { const row = document.createElement('div'); if (i === 2) add(row, 'again', 'Again', 'Say it again', 'wide'); for (const k of r) add(row, k, k.toUpperCase()); if (i === 2) add(row, 'back', '\u2190', 'Delete', 'wide'); box.append(row); }); const row = document.createElement('div'); add(row, 'done', 'Spell it', '', 'done'); box.append(row);
    box.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 110); this.type(b.dataset.k); }); box.addEventListener('click', e => { if (e.detail === 0) { const b = e.target.closest('button'); if (b) this.type(b.dataset.k); } });   // (detail 0: pressed without a finger or a mouse)
  }
  screen(T, menu) {   // the words, the candles and the clock on the page. (Only what changed)
    const g = this.g, up = !menu && walk.on && g.phase === 'calm'; if (up !== this.up) { this.up = up; $('bee').hidden = !up; this.onPad(); } if (!up) return; const s = this.said, ready = this.asking; const now = [this.typed, this.word, this.got, this.left, ready, s?.word, s?.ok].join(); $('beeTime').firstElementChild.style.transform = `scaleX(${T.toFixed(3)})`; $('beeTime').classList.toggle('late', T < 0.3); if (now === this.was) return; this.was = now;
    $('beeCount').textContent = `${this.got} of ${COUNT}`; [...$('beeCandles').children].forEach((c, i) => c.classList.toggle('on', i < this.left)); $('beeClue').textContent = s ? s.ok ? 'Right!' : 'It was' : ready ? WORDS[this.word][1] : 'Listen'; const w = $('beeWord'); w.className = s ? s.ok ? 'good' : 'bad' : '';
    const letters = [...(s ? s.word : this.typed)], n = !s && ready && this.word < EASY.length ? Math.max(this.text.length, letters.length) : Math.max(1, letters.length + (s ? 0 : 1)); w.replaceChildren(...Array.from({ length: n }, (_, i) => { const b = document.createElement('b'); b.textContent = letters[i] || ''; if (!s && i === letters.length) b.className = 'next'; return b; })); $('beeKeys').classList.toggle('wait', !ready);
  }
  // ---- the keys in a headset: a board of them in front of you, and a stick of chalk in each hand to poke them with
  keyboard(scene) {
    const P = 0.07, keys = []; ROWS.forEach((r, j) => [...r].forEach((k, i) => keys.push({ k, t: k.toUpperCase(), x: (i - (r.length - 1) / 2) * P + (j === 1 ? 0 : 0), y: 0.075 - j * P, w: P * 0.9 }))); keys.push({ k: 'again', t: 'AGAIN', x: -0.31, y: 0.075 - 2 * P, w: P * 1.5, red: 0 }, { k: 'back', t: 'DELETE', x: 0.31, y: 0.075 - 2 * P, w: P * 1.5 }, { k: 'done', t: 'SPELL IT', x: 0, y: 0.075 - 3 * P, w: P * 4.6, red: 1 });
    const g = new THREE.Group(), cv = canvas(1024, 560, () => { }), tx = finish(cv, false); tx.magFilter = THREE.LinearFilter; const b = new Buf(); box(b, M(0, 0, -0.012), 0.8, 0.4375, 0.02, { col: [0.3, 0.17, 0.09] }); g.add(new THREE.Mesh(b.geometry(), mat({ vcol: true, emit: 0.2 }))); const face = new THREE.Mesh(new THREE.PlaneGeometry(0.768, 0.42), mat({ map: tx, emit: 0.75, fogK: 0 })); face.position.z = 0.001; g.add(face);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat({ keep: true, color: [1, 0.85, 0.4], emit: 1, blend: true, add: true, opacity: 0, fogK: 0 })); hit.position.z = 0.003; g.add(hit); const sticks = [0, 1].map(() => { const q = new Buf(); tube(q, [new V3(0, 0, -0.02), new V3(0, 0, -0.14)], [0.009, 0.008], 7, { col: [1, 1, 0.95] }); const m = new THREE.Mesh(q.geometry(true), mat({ vcol: true, smooth: true, emit: 0.5, fogK: 0 })); m.frustumCulled = false; scene.add(m); return m; });
    g.visible = false; for (const m of [...g.children, ...sticks]) m.userData.noShadow = true; scene.add(g); this.kb = { g, cv, tx, keys, hit, sticks, armed: [false, false], lit: 0, set: false, at: new V3(), was: null }; for (const m of sticks) m.visible = false;
  }
  paint() {
    const K = this.kb, now = this.typed + '|' + this.asking; if (now === K.was) return; K.was = now; const g = K.cv.getContext('2d'), S = 1024 / 0.768, X = x => 512 + x * S, Y = y => 280 - y * S; g.fillStyle = '#1d3a30'; g.fillRect(0, 0, 1024, 560); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fffdf2'; g.font = '72px "Special Elite", monospace'; g.fillText((this.typed || (this.asking ? '' : 'listen')) + (this.asking ? '_' : ''), 512, 62, 960);
    for (const k of K.keys) { const w = k.w * S, h = 0.063 * S, x = X(k.x) - w / 2, y = Y(k.y) - h / 2; g.fillStyle = k.red ? '#a01109' : '#e9dfc4'; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 12) : g.rect(x, y, w, h); g.fill(); g.fillStyle = k.red ? '#fff4de' : '#1c100e'; g.font = `${k.t.length > 1 ? k.red ? 46 : 27 : 54}px "Special Elite", monospace`; g.fillText(k.t, X(k.x), Y(k.y) + 5, w - 10); } K.tx.needsUpdate = true;
  }
  poke(dt) {
    const K = this.kb, h = headWorld(), yaw = this.yawTo(), to = new V3(h.x - Math.sin(yaw) * 0.4, Math.max(0.24, h.y - 0.27), h.z - Math.cos(yaw) * 0.4), d = K.at.distanceTo(to); if (!K.set) { K.at.copy(to); K.set = true; } else if (d > 0.2) K.go = true; if (K.go) { K.at.lerp(to, 1 - Math.exp(-5 * dt)); if (d < 0.02) K.go = false; }   // (it stays where it is until you've really moved)
    K.g.position.copy(K.at); K.g.rotation.set(-0.82, yaw, 0, 'YXZ'); K.g.updateMatrixWorld(true); this.paint(); K.lit = damp(K.lit, 0, 9, dt); K.hit.material.uniforms.uOpacity.value = K.lit * 0.6;
    for (const i of [0, 1]) {
      const at = handWorld(i), s = K.sticks[i], p = K.g.worldToLocal(at.clone()); s.visible = p.z < 0.4 && Math.abs(p.x) < 0.6 && Math.abs(p.y) < 0.45; s.position.copy(at); s.quaternion.copy(K.g.quaternion); p.z -= 0.14;   // (the chalk always points straight at the keys, however you hold your hand)
      if (p.z > 0.022) { K.armed[i] = true; continue; } if (p.z > 0.004 || p.z < -0.12 || !K.armed[i]) continue; K.armed[i] = false;   // (it has to come off the keys before it can press another)
      const k = K.keys.find(k => Math.abs(p.x - k.x) < k.w / 2 + 0.003 && Math.abs(p.y - k.y) < 0.035); if (!k) continue; K.hit.position.set(k.x, k.y, 0.003); K.hit.scale.set(k.w, 0.063, 1); K.lit = 1; this.g.buzz(0.45, 25, i); this.type(k.k);
    }
  }
  yawTo() { const h = headWorld(); return Math.atan2(-(BX - h.x), -(BZ - h.z)); }
  // ---- behind the menu: the lights blink, and he's somewhere else
  menu() { this.reset(); this.left = CANDLES; for (const f of this.flames) f.on = true; this.kb.g.visible = false; for (const s of this.kb.sticks) s.visible = false; this.at = 0; this.blink = 0; this.nextBlink = this.g.t + 6; this.draw(); this.show(); document.body.classList.remove('out', 'clawed'); }
  show() { const n = this.g.noel, cam = new V3(-16.4, 1.3, BZ), [x, z, h, l] = [[-21.8, -18.95, 1.35, 0.3], [-20.6, -18.5, 1.2, 0.5], [-19.6, -17.95, 0.95, 0.9]][this.at % 3]; n.show(x, z, this.g.faceTo({ x, z }, cam)); n.legH = n.legGoal = h; n.lean = n.leanGoal = l; n.tiltGoal = 0.35; n.bulbs = 1; }
  menuStep() { const t = this.g.t; if (t > this.nextBlink && !matchMedia('(prefers-reduced-motion: reduce)').matches) { this.blink = t + 0.7; this.nextBlink = t + rand(6, 9); this.swap = t + 0.35; } if (this.swap && t > this.swap) { this.swap = 0; this.at++; this.show(); } }
}

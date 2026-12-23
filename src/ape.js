// ===== A PLAYER: egg head with a doll's face, a round body with no legs, thick arms, and hands with a thumb and two fingers.
// The skins are drawn here, in blocks, on one small sheet each: body | arm | hand, then the three faces: quiet | talking | not them any more.
import * as THREE from '../vendor/three.module.min.js';
import { V3, Q, UP, clamp, lerp, smooth, damp, deltaAngle, rng, vnoise } from './util.js';
import { mat, finish, canvas } from './gfx.js';
import { Buf, M, tube, blob } from './build.js';
const DN = new V3(0, -1, 0), S = 128, W = S * 3, H = S * 2, AT = { body: [0, 0], arm: [S, 0], hand: [S * 2, 0], calm: [0, S], talk: [S, S], evil: [S * 2, S] };
export const span = (m, a, b) => { const v = b.clone().sub(a), l = v.length() || 1e-4; m.position.copy(a); m.quaternion.setFromUnitVectors(DN, v.divideScalar(l)); m.scale.set(1, l, 1); };
export function elbow(a, b, half, pole) { const d = b.clone().sub(a), L = d.length() || 1e-4, h = Math.sqrt(Math.max(0, half * half - L * L / 4)); return a.clone().addScaledVector(d, 0.5).addScaledVector(pole.clone().addScaledVector(d, -pole.dot(d) / (L * L)).normalize(), h); }

// ---- the skins. c: colours from dark to light, belly: the front, face: the head, how: the pattern
export const SKINS = [
  { name: 'Scribble', c: ['#c9bf9d', '#ded5b4', '#e9e2c8'], belly: ['#e9e2c8', '#f3eedb'], face: '#ece5cd', how: 'words', ink: '#a81b14' },
  { name: 'Pine', c: ['#0d3a2b', '#155440', '#1e7355', '#2c9068'], belly: ['#a9a877', '#d6d3a2', '#e9e6bf'], face: '#dcd8b4', how: 'streak' },
  { name: 'Birch', c: ['#15161a', '#8f8d8a', '#d8d6d0', '#f0eee8'], belly: ['#b7b4ac', '#efede6'], face: '#e8e5dc', how: 'bark' },
  { name: 'Soot', c: ['#08080b', '#121218', '#1d1e26', '#2a2c36'], belly: ['#3d404b', '#5a5e6b', '#7d8290'], face: '#c9c7c4', how: 'camo' },
  { name: 'Candy', c: ['#b3151b', '#d3222a', '#f1ece2'], belly: ['#efe9dc', '#fbf8f0'], face: '#f0e6d8', how: 'stripe' },
  { name: 'Frost', c: ['#234a7c', '#3f78b3', '#79aedb', '#c4e2f2'], belly: ['#bcd9e8', '#e8f5fa'], face: '#dcebf0', how: 'camo' },
  { name: 'Ginger', c: ['#6b3a18', '#83491f', '#955627'], belly: ['#8d5023', '#a5632f'], face: '#a4632f', how: 'icing', ink: '#f4ecdc' },
  { name: 'Ember', c: ['#1c0c08', '#54160b', '#b3340f', '#f08a24'], belly: ['#7a1f0c', '#e06a1a', '#f5b04a'], face: '#d9b48c', how: 'streak' },
];
function paint(g, x0, y0, s, kind, seed) {
  const r = rng(seed), put = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x0 + x, y0 + y, w, h); }, step = a => v => a[clamp(Math.floor(v * a.length), 0, a.length - 1)], c = step(s.c), bl = step(s.belly);
  for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
    const n = vnoise(x / 16, y / 16, seed, 8) * 0.6 + vnoise(x / 5, y / 5, seed + 9, 0) * 0.4, stretch = v => clamp((v - 0.5) * 2 + 0.5, 0, 0.999); let col;
    if (s.how === 'streak') col = c(stretch(vnoise(x / 3, y / 18, seed, 0) * 0.7 + r() * 0.3)); else if (s.how === 'camo') col = c(stretch(vnoise(Math.floor(x / 6) * 0.9, Math.floor(y / 4) * 0.6, seed) * 0.8 + n * 0.2)); else if (s.how === 'bark') { const b = vnoise(x / 22, y / 3.2, seed); col = b > 0.72 ? s.c[0] : b > 0.66 ? s.c[1] : r() < 0.3 ? s.c[2] : s.c[3]; } else if (s.how === 'stripe') { const k = ((x + y) % 32 + 32) % 32; col = k < 15 ? (r() < 0.35 ? s.c[0] : s.c[1]) : s.c[2]; } else col = c(stretch(n));
    put(x, y, 2, 2, col);
    if (kind === 'body') { const u = (x - 64) / 25, v = (y - 70) / 47, e = u * u * (v < 0 ? 1 + 0.35 * v : 1) + v * v; if (e < 1 + (r() - 0.5) * 0.16) put(x, y, 2, 2, bl(stretch(vnoise(x / 4, y / 3, seed + 4) * 0.7 + r() * 0.3))); }
  }
  if (s.how === 'words' && kind !== 'face') { g.save(); g.beginPath(); g.rect(x0, y0, S, S); g.clip(); g.fillStyle = s.ink; for (let i = 0; i < (kind === 'body' ? 26 : 22); i++) { g.save(); g.translate(x0 + r() * S, y0 + r() * S); g.rotate((r() - 0.5) * 0.7 + (r() < 0.2 ? 1.5 : 0)); g.font = `700 ${9 + r() * 9}px "Special Elite", monospace`; g.fillText('NOEL', -12, 4); g.restore(); } g.restore(); }
  if (s.how === 'icing') { g.strokeStyle = s.ink; g.lineWidth = 3; for (const y of kind === 'body' ? [14, 112] : [16, 104]) { g.beginPath(); for (let x = 0; x <= S; x += 4) g[x ? 'lineTo' : 'moveTo'](x0 + x, y0 + y + (x / 4 % 2 ? 4 : -4)); g.stroke(); } if (kind === 'body') for (const y of [48, 68, 88]) { put(60, y, 8, 8, s.ink); put(62, y + 2, 4, 4, '#a81b14'); } }
}
function face(g, x0, y0, s, how, seed) {   // (the middle of the sheet is the front of the head)
  const r = rng(seed), put = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x0 + Math.round(x), y0 + Math.round(y), w, h); }, evil = how === 'evil', ice = s.how === 'icing';
  put(0, 0, S, S, s.face); for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) { const v = vnoise(x / 9, y / 9, seed, 0) * 0.6 + r() * 0.4; if (v < 0.36) put(x, y, 2, 2, `rgba(60,40,24,${evil ? 0.3 : 0.17})`); else if (v > 0.74) put(x, y, 2, 2, 'rgba(255,255,245,.25)'); }
  if (s.how === 'words') { g.fillStyle = s.ink; for (const [x, y, a, z] of [[8, 40, -0.3, 13], [92, 36, 0.25, 14], [98, 78, -0.2, 12], [4, 84, 0.3, 13], [50, 24, 0.05, 13], [110, 104, 0.4, 11], [24, 112, 0, 11]]) { g.save(); g.translate(x0 + x, y0 + y); g.rotate(a); g.font = `700 ${z}px "Special Elite", monospace`; g.fillText('NOEL', 0, 0); g.restore(); } }
  if (['streak', 'camo', 'bark', 'stripe'].includes(s.how)) for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) { const d = Math.abs(x - 64), hood = 33 - Math.max(0, y - 74) * 0.42 + (vnoise(x / 4, y / 4, seed + 2) - 0.5) * 7, top = 23 + (vnoise(x / 4, 3, seed) - 0.5) * 7; if (d > hood || y < top) { const v = vnoise(x / 5, y / 7, seed + 7) * 0.7 + r() * 0.3; put(x, y, 2, 2, s.how === 'stripe' ? ((x + y) % 32 < 15 ? s.c[1] : s.c[2]) : s.c[clamp(Math.floor((v - 0.2) * 1.6 * s.c.length), 0, s.c.length - 1)]); } }   // (a hood in the body's colours)
  const ink = ice ? s.ink : '#100b0c';
  for (const q of [-1, 1]) {   // the eyes: two holes with something small shining a long way in
    const cx = 64 + q * 12.5, cy = 57, rx = evil ? 9.5 : 7, ry = evil ? 10.5 : 7.6; for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) { const e = (x / rx) ** 2 + ((y + (evil ? 0 : q * x * 0.12)) / ry) ** 2; if (e < 1 + (r() - 0.5) * 0.22) put(cx + x, cy + y, 1, 1, '#0a0708'); else if (e < 1.5 && r() < 0.5) put(cx + x, cy + y, 1, 1, 'rgba(30,14,12,.5)'); }
    if (evil) { for (let i = 0; i < 6; i++) { let x = cx - 7 + r() * 14; const n = 10 + r() * 26; for (let y = 6; y < n; y++) put(x += (r() - 0.5) * 0.7, cy + y, 1 + (r() < 0.3), 1, '#0a0708'); } } else { put(cx + q * -1 + 1, cy - 3, 3, 3, '#f4efe2'); put(cx - 7, cy - 13, 14, 2, 'rgba(40,24,18,.45)'); }
  }
  if (evil) { for (let x = -34; x <= 34; x++) { const t = x / 34, up = 78 - t * t * 13, lo = up + 26 * Math.sqrt(1 - t * t) + 1; put(64 + x, up, 1, lo - up, '#14060a'); const k = ((x + 40) % 7) / 7, len = (0.5 - Math.abs(k - 0.5)) * 2 * 10 * Math.sqrt(1 - t * t * 0.8); put(64 + x, up, 1, len, '#e4d6ae'); const k2 = ((x + 43) % 7) / 7; put(64 + x, lo - (0.5 - Math.abs(k2 - 0.5)) * 2 * 8 * Math.sqrt(1 - t * t), 1, (0.5 - Math.abs(k2 - 0.5)) * 2 * 8 * Math.sqrt(1 - t * t), '#d9c897'); } for (const q of [-1, 1]) for (let i = 0; i < 9; i++) put(64 + q * (34 + i), 65 - i * 0.8, 1, 2, '#3a0c0c'); }
  else if (how === 'talk') { for (let y = 0; y < 15; y++) { const w = Math.sin((y + 1.5) / 17 * Math.PI) * 11; put(64 - w, 80 + y, Math.round(w * 2), 1, '#14060a'); } for (let x = -7; x < 8; x += 4) put(64 + x, 81, 3, 3, '#ddd0a8'); }
  else { for (let i = -4; i <= 4; i++) { const t = i / 4; put(64 + t * 18 - 2, 85 - t * t * 8 - (i === 0 ? 0 : 0), 4, 4, ink); } for (let x = -18; x <= 18; x++) if (r() < 0.8) put(64 + x, 86.5 - (x / 18) ** 2 * 8, 1, 1, ink); }   // a smile made of coal
  if (!ice) { g.strokeStyle = 'rgba(30,18,16,.7)'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { let x = x0 + 44 + r() * 40, y = y0 + 22 + r() * 14, a = 1 + r(); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 1.6; g.lineTo(x += Math.cos(a) * 4, y += Math.sin(a) * 4); } g.stroke(); } }
}
const sheets = [];
export function skin(i) {
  i = clamp(i | 0, 0, SKINS.length - 1); return sheets[i] ||= (() => { const s = SKINS[i], tx = finish(canvas(W, H, g => {
    paint(g, ...AT.body, s, 'body', 11 + i * 7); paint(g, ...AT.arm, s, 'arm', 12 + i * 7); paint(g, ...AT.hand, s, 'hand', 13 + i * 7); for (const h of ['calm', 'talk', 'evil']) face(g, ...AT[h], s, h, 21 + i * 7);
    g.fillStyle = '#fff'; g.fillRect(AT.hand[0], AT.hand[1], 6, 6); }), false); return { tx, m: mat({ map: tx, vcol: true, smooth: true }) }; })();
}
export const swatch = (i, c) => { const g = c.getContext('2d'), s = SKINS[i], t = canvas(W, H, q => { face(q, ...AT.calm, s, 'calm', 21 + i * 7); }); g.imageSmoothingEnabled = false; g.drawImage(t.image || t, AT.calm[0] + 30, AT.calm[1] + 24, 68, 78, 0, 0, c.width, c.height); g.fillStyle = '#b3150f'; const u = c.width / 68; g.beginPath(); g.arc(c.width / 2, c.height * 0.585, 6 * u, 0, 7); g.fill(); };

// ---- the shape (one copy for everybody)
const sheet = (g, [x, y]) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const a = clamp(u.getX(i)), b = clamp(u.getY(i)); u.setXY(i, (x + 1.5 + a * (S - 3)) / W, 1 - (y + 1.5 + (1 - b) * (S - 3)) / H); } return g; };
function soften(g) { const p = g.attributes.position, n = g.attributes.normal, m = new Map(), k = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const v = m.get(k(i)) || new V3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); m.set(k(i), v); } for (let i = 0; i < p.count; i++) { const v = m.get(k(i)).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; }
function lathe(b, rows, sides) {   // rows: [y, half width, half depth, how far back] from the bottom up; the front is -Z, in the middle of the sheet
  const y0 = rows[0][0], y1 = rows[rows.length - 1][0], at = (r, k) => { const a = k / sides * Math.PI * 2; return new V3(Math.sin(a) * r[1], r[0], Math.cos(a) * r[2] + (r[3] || 0)); };
  for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < sides; k++) { const A = rows[j], B = rows[j + 1], v0 = (A[0] - y0) / (y1 - y0), v1 = (B[0] - y0) / (y1 - y0); b.quad(at(A, k), at(A, k + 1), at(B, k + 1), at(B, k), [k / sides, v0], [(k + 1) / sides, v0], [(k + 1) / sides, v1], [k / sides, v1]); }
}
const white = [1 - 0.02, 1 - 0.02];   // (a plain white corner of the hand sheet, for things with a colour of their own)
function plain(b, from) { for (let i = from / 3 * 2; i < b.u.length; i += 2) { b.u[i] = 0.01; b.u[i + 1] = 0.99; } }
function headGeo(which) {
  const b = new Buf(), rows = []; for (let j = 0; j <= 12; j++) { const f = j / 12 * Math.PI, y = -Math.cos(f), jaw = lerp(0.8, 1, smooth(-1, 0.25, y)), r = Math.max(0.02, Math.sin(f)) * jaw; rows.push([0.012 + y * 0.158, r * 0.113, r * 0.128, 0.028 + (y < 0 ? y * 0.012 : 0)]); }
  lathe(b, rows, 18); return b;
}
function headParts(which) { const g = sheet(headGeo().geometry(), AT[which]), b = new Buf(); blob(b, M(0, -0.012, -0.108), 0.019, 0.019, 0.019, 1, { col: [0.72, 0.05, 0.04] }); plain(b, 0); const n = b.geometry(), u = n.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (AT.hand[0] + 3) / W, 1 - 3 / H); return soften(join([g, n])); }
function join(gs) { const o = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['uv', 2], ['color', 3], ['normal', 3]]) { const all = []; for (const g of gs) all.push(...g.attributes[k].array); o.setAttribute(k, new THREE.Float32BufferAttribute(all, n)); } o.computeBoundingSphere(); return o; }
function bodyGeo() { const b = new Buf(); lathe(b, [[-0.5, 0.012, 0.01, 0], [-0.485, 0.075, 0.06], [-0.44, 0.128, 0.1, -0.004], [-0.36, 0.158, 0.122, -0.008], [-0.27, 0.166, 0.122, -0.006], [-0.18, 0.17, 0.112], [-0.105, 0.158, 0.096, 0.004], [-0.06, 0.112, 0.08, 0.008], [-0.03, 0.068, 0.066, 0.012], [0.04, 0.058, 0.06, 0.016]], 14); return soften(sheet(b.geometry(), AT.body)); }
const limb = (r0, r1, end, seed) => { const b = new Buf(); tube(b, [new V3(0, end ? 0.05 : 0.09, 0), new V3(0, -0.12, 0), new V3(0, -0.5, 0), new V3(0, -0.86, 0), new V3(0, -1.03, 0)], [r0 * 0.8, r0, lerp(r0, r1, 0.45) * 1.06, r1, r1 * 0.86], 9, { seed, uv: [1, 0.85] }); return soften(sheet(b.geometry(), AT.arm)); };
function handGeo(s) {   // fingers along -Z, palm down. A thumb and two fingers, and that's all
  const b = new Buf(), o = { uv: [1, 3] }; tube(b, [new V3(0, 0, 0.085), new V3(0, 0.003, 0.03), new V3(0, 0.005, -0.03), new V3(0, 0.002, -0.062)], [0.04, 0.056, 0.06, 0.052], 9, o);
  for (const q of [-1, 1]) tube(b, [new V3(q * 0.027, 0.004, -0.045), new V3(q * 0.034, 0.008, -0.095), new V3(q * 0.037, 0, -0.14), new V3(q * 0.036, -0.008, -0.158)], [0.03, 0.0285, 0.024, 0.011], 8, { ...o, col: W1, col2: [0.86, 0.84, 0.82] });
  tube(b, [new V3(-s * 0.03, -0.002, 0.03), new V3(-s * 0.072, -0.004, -0.004), new V3(-s * 0.092, -0.01, -0.044), new V3(-s * 0.094, -0.014, -0.06)], [0.03, 0.028, 0.022, 0.01], 8, { ...o, col2: [0.86, 0.84, 0.82] });
  const g = b.geometry(), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.72); g.computeVertexNormals(); return soften(sheet(g, AT.hand));
}
const W1 = [1, 1, 1]; let shape = null;
const shapes = () => shape ||= { body: bodyGeo(), heads: { calm: headParts('calm'), talk: headParts('talk'), evil: headParts('evil') }, up: limb(0.066, 0.056, 0, 3), low: limb(0.058, 0.046, 1, 5), hands: [handGeo(-1), handGeo(1)], eyes: (() => { const b = new Buf(); for (const s of [-1, 1]) blob(b, M(s * 0.058, 0.03, -0.094), 0.0085, 0.0085, 0.0085, 1); return b.geometry(); })() };
let hot = null;
export class Ape {
  constructor(scene, look = 0, { self = false, name = '' } = {}) {
    const G = shapes(); this.scene = scene; this.self = self; this.root = new THREE.Group(); scene.add(this.root); this.sk = skin(look); const add = g => { const o = new THREE.Mesh(g, this.sk.m); o.frustumCulled = false; this.root.add(o); return o; };
    this.head = add(G.heads.calm); this.body = add(G.body); this.a = [0, 1].map(i => ({ up: add(G.up), low: add(G.low), hand: add(G.hands[i]) })); this.head.visible = !self; this.eyes = new THREE.Mesh(G.eyes, hot ||= mat({ keep: true, color: [2.2, 0.16, 0.08], emit: 1, fogK: 0.4 })); this.eyes.visible = false; this.head.add(this.eyes);
    this.face = 'calm'; this.yaw = null; this.at = new V3(); this.vel = new V3(); this.lean = new V3(); if (name) this.tag(name);
  }
  look(i) { this.sk = skin(i); for (const o of [this.head, this.body, ...this.a.flatMap(a => [a.up, a.low, a.hand])]) o.material = this.sk.m; }
  wear(f) { if (f === this.face) return; this.face = f; this.head.geometry = shapes().heads[f]; this.eyes.visible = f === 'evil'; }
  tag(name) { if (this.label) { this.root.remove(this.label); this.label.material.uniforms.map.value.dispose(); } this.label = null; if (!name) return; const tx = finish(canvas(256, 48, (g, w, h) => { g.font = '30px "Special Elite", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(name, w / 2, h / 2 + 2); g.fillStyle = '#e6dcc0'; g.fillText(name, w / 2, h / 2 + 2); }), false); this.label = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.1125), mat({ map: tx, blend: true, emit: 0.85, fogK: 0.8 })); this.label.frustumCulled = false; this.root.add(this.label); }
  // head: where the eyes are; hands: where the palms are (all in the world)
  pose(head, headQ, hands, handQ, dt, bodyYaw) {
    const f = new V3(0, 0, -1).applyQuaternion(headQ), want = bodyYaw ?? (Math.hypot(f.x, f.z) > 0.25 ? Math.atan2(-f.x, -f.z) : this.yaw ?? 0); this.yaw = this.yaw === null || bodyYaw !== undefined ? want : this.yaw + deltaAngle(this.yaw, want) * (1 - Math.exp(-9 * dt));
    if (dt > 0) { const v = head.clone().sub(this.at).divideScalar(dt); if (v.length() > 25) v.set(0, 0, 0); this.vel.lerp(v, 1 - Math.exp(-8 * dt)); } this.at.copy(head);
    const R = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), F = new V3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); this.head.position.copy(head); this.head.quaternion.copy(headQ);
    const neck = head.clone().add(new V3(0, -0.105, 0.03).applyQuaternion(headQ)); if (this.self) neck.copy(head).addScaledVector(F, -0.09).add(new V3(0, -0.17, 0)); this.body.position.copy(neck);
    this.lean.lerp(new V3(clamp(this.vel.x * 0.07, -0.35, 0.35), 0, clamp(this.vel.z * 0.07, -0.35, 0.35)), 1 - Math.exp(-6 * dt)); const up = new V3(this.lean.x, 1, this.lean.z).normalize(); this.body.quaternion.setFromUnitVectors(UP, up).multiply(new Q().setFromAxisAngle(UP, this.yaw));   // (it swings behind you when you run)
    for (const i of [0, 1]) { const s = i ? 1 : -1, a = this.a[i], q = handQ[i], sh = new V3(s * 0.142, -0.1, 0.004).applyQuaternion(this.body.quaternion).add(neck), h = hands[i], w = h.clone().add(new V3(0, 0, 0.07).applyQuaternion(q)); a.hand.position.copy(h); a.hand.quaternion.copy(q); const L = w.distanceTo(sh), e = elbow(sh, w, Math.max(0.31, L * 0.505), new V3(0, -0.45, 0).addScaledVector(R, s * 0.75).addScaledVector(F, -0.6)); span(a.up, sh, e); span(a.low, e, w); }
  }
  // standing on its knuckles at p (the ground), looking at `to`. t makes it breathe; tilt rolls its head
  stand(p, to, dt, { t = 0, tilt = 0, h = 0.66, yaw } = {}) {
    const y = yaw ?? Math.atan2(-(to.x - p.x), -(to.z - p.z)), F = new V3(-Math.sin(y), 0, -Math.cos(y)), R = new V3(Math.cos(y), 0, -Math.sin(y)), head = p.clone().add(new V3(0, h + Math.sin(t * 1.6) * 0.008, 0)).addScaledVector(F, 0.04), d = to.clone().sub(head);
    const hq = new Q().setFromEuler(new THREE.Euler(clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.7, 0.7), Math.atan2(-d.x, -d.z), tilt, 'YXZ')), hands = [-1, 1].map(s => p.clone().addScaledVector(R, s * 0.27).addScaledVector(F, 0.16 + s * 0.05).add(new V3(0, 0.035, 0))), q = [-1, 1].map(s => new Q().setFromEuler(new THREE.Euler(-0.1, y + s * -0.25, 0, 'YXZ'))); this.pose(head, hq, hands, q, dt, y); return head;
  }
  label2(cam) { if (!this.label) return; const d = cam.distanceTo(this.at); this.label.visible = d < 13 && this.face !== 'evil' && !this.quiet; this.label.position.copy(this.at).add(new V3(0, 0.29, 0)); this.label.lookAt(cam); this.label.scale.setScalar(0.8 + d * 0.09); }
  show(v) { this.root.visible = v; }
  dispose() { this.tag(''); this.scene.remove(this.root); }
}

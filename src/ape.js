// ===== A PLAYER: a round-topped head sitting straight on the shoulders, a wooden puppet's face with a jaw that drops,
// a round body with no legs, thick arms, and hands with a thumb and two fingers.
// The skins are drawn here, in blocks, on one small sheet each: body | arm | hand, then the three faces: quiet | talking | not them any more.
import * as THREE from '../vendor/three.module.min.js';
import { V3, Q, UP, clamp, lerp, smooth, damp, deltaAngle, rng, vnoise } from './util.js';
import { mat, finish, canvas } from './gfx.js';
import { Buf, M, tube, blob } from './build.js';
const DN = new V3(0, -1, 0), S = 128, FW = S * 2, W = FW * 3, H = S * 2, AT = { body: [0, 0], arm: [S, 0], hand: [S * 2, 0], calm: [0, S], talk: [FW, S], evil: [FW * 2, S] };
const WIDE = 0.123, SEEN = 0.277, TALL = SEEN * 1.15, TOP = SEEN * 0.43;   // the head, in metres: half as wide as this twice, this much of it above the shoulders, all of it, and how far the top is above the eyes
export const span = (m, a, b) => { const v = b.clone().sub(a), l = v.length() || 1e-4; m.position.copy(a); m.quaternion.setFromUnitVectors(DN, v.divideScalar(l)); m.scale.set(1, l, 1); };
export function elbow(a, b, half, pole) { const d = b.clone().sub(a), L = d.length() || 1e-4, h = Math.sqrt(Math.max(0, half * half - L * L / 4)); return a.clone().addScaledVector(d, 0.5).addScaledVector(pole.clone().addScaledVector(d, -pole.dot(d) / (L * L)).normalize(), h); }

// ---- the skins. c: colours from dark to light, belly: the front, face: the head, how: the pattern
export const SKINS = [
  { name: 'Scribble', c: ['#c9bf9d', '#ded5b4', '#e9e2c8'], belly: ['#e9e2c8', '#f3eedb'], face: '#ece5cd', how: 'words', ink: '#a81b14' },
  { name: 'Pine', iris: '#3f7a52', c: ['#0d3a2b', '#155440', '#1e7355', '#2c9068'], belly: ['#a9a877', '#d6d3a2', '#e9e6bf'], face: '#dcd8b4', how: 'streak' },
  { name: 'Birch', iris: '#6d7076', c: ['#15161a', '#8f8d8a', '#d8d6d0', '#f0eee8'], belly: ['#b7b4ac', '#efede6'], face: '#e8e5dc', how: 'bark' },
  { name: 'Soot', iris: '#8f7a3c', c: ['#08080b', '#121218', '#1d1e26', '#2a2c36'], belly: ['#3d404b', '#5a5e6b', '#7d8290'], face: '#c9c7c4', how: 'camo' },
  { name: 'Candy', iris: '#9b1c20', c: ['#b3151b', '#d3222a', '#f1ece2'], belly: ['#efe9dc', '#fbf8f0'], face: '#f0e6d8', how: 'stripe' },
  { name: 'Frost', iris: '#3f7fb5', c: ['#234a7c', '#3f78b3', '#79aedb', '#c4e2f2'], belly: ['#bcd9e8', '#e8f5fa'], face: '#dcebf0', how: 'camo' },
  { name: 'Ginger', iris: '#3a2010', lid: '#6b3a18', c: ['#6b3a18', '#83491f', '#955627'], belly: ['#8d5023', '#a5632f'], face: '#a4632f', how: 'icing', ink: '#f4ecdc' },
  { name: 'Ember', iris: '#c4701c', c: ['#1c0c08', '#54160b', '#b3340f', '#f08a24'], belly: ['#7a1f0c', '#e06a1a', '#f5b04a'], face: '#d9b48c', how: 'streak' },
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
const COL = new Map(), rgba = c => { let v = COL.get(c); if (!v) { if (c[0] === '#') { const n = parseInt(c.slice(1), 16); v = [n >> 16, n >> 8 & 255, n & 255, 1]; } else v = c.slice(5, -1).split(',').map(Number); COL.set(c, v); } return v; };
// The face is drawn in millimetres on the head itself: 0,0 is between the eyes, x goes round to the side, y goes up
const FRONT = 0.62, QUART = Math.PI / 2 * WIDE * 1000, MX = QUART * 2 / (FRONT * (FW - 3)), MB = QUART * 2 / ((1 - FRONT) * (FW - 3)), MY = TALL * 1000 / (S - 3), PX = x => FW / 2 + (Math.abs(x) < QUART ? x / MX : Math.sign(x) * (QUART / MX + (Math.abs(x) - QUART) / MB)), XM = p => { const d = p + 0.5 - FW / 2, q = QUART / MX; return Math.abs(d) < q ? d * MX : Math.sign(d) * (QUART + (Math.abs(d) - q) * MB); }, PY = y => 1.5 + (TOP * 1000 - y) / MY;
function face(g, x0, y0, s, how, seed) {
  const r = rng(seed), evil = how === 'evil', ice = s.how === 'icing', ink = '#120b09'; let im = g.getImageData(x0, y0, FW, S), D = im.data;
  const px = (x, y, c) => { if (x < 0 || y < 0 || x >= FW || y >= S) return; const [R, G, B, a] = rgba(c), i = (y * FW + x) * 4; D[i] += (R - D[i]) * a; D[i + 1] += (G - D[i + 1]) * a; D[i + 2] += (B - D[i + 2]) * a; D[i + 3] = 255; }, flush = () => g.putImageData(im, x0, y0), again = () => { im = g.getImageData(x0, y0, FW, S); D = im.data; };
  const fill = (xa, ya, xb, yb, f) => { for (let y = Math.floor(PY(yb)); y <= PY(ya); y++) for (let x = Math.floor(PX(xa)); x <= PX(xb); x++) { const c = f(XM(x), TOP * 1000 - (y - 1) * MY); if (c) px(x, y, c); } };   // f(x, y) in mm gives the colour, or nothing
  const disc = (cx, cy, rx, ry, c, rough = 0.12) => fill(cx - rx - 6, cy - ry - 6, cx + rx + 6, cy + ry + 6, (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 + (r() - 0.5) * rough && (typeof c === 'function' ? c(x, y) : c));
  // painted wood: grain running down, dirt in it
  const dirt = evil ? 'rgba(58,34,18,.34)' : 'rgba(58,34,18,.2)'; for (let x = 0; x < FW; x++) { const a = XM(x) / (WIDE * 1000), sa = Math.sin(a), ca = Math.cos(a), gx = XM(x) / 6.3; for (let y = 0; y < S; y++) { px(x, y, s.face); const v = vnoise(gx, y / 22, seed, 0) * 0.65 + r() * 0.35, d = vnoise(sa * 3, y / 13 + ca * 1.6, seed + 5, 0); if (v < 0.33) px(x, y, dirt); else if (v > 0.72) px(x, y, 'rgba(255,250,235,.22)'); if (d > 0.66) px(x, y, `rgba(70,44,26,${((d - 0.62) * 1.5).toFixed(2)})`); } }
  if (s.how === 'words') { flush(); g.fillStyle = s.ink; for (const [x, y, a, z] of [[-28, 82, 0.06, 15], [-182, 52, -0.12, 19], [-176, -22, 0.1, 17], [-168, -92, -0.1, 14], [92, 46, 0.12, 18], [96, -36, -0.1, 17], [88, -100, 0.08, 14], [-372, 64, 0.05, 24], [-384, -30, -0.08, 26], [206, 60, -0.1, 22], [214, -44, 0.1, 24]]) { const back = Math.abs(x) > QUART; g.save(); g.beginPath(); g.rect(x0, y0, FW, S); g.clip(); g.translate(x0 + PX(x), y0 + PY(y)); g.scale(MY / (back ? MB : MX), 1); g.rotate(a); g.font = `700 ${z}px "Special Elite", monospace`; g.fillText('NOEL', 0, 0); g.restore(); } again(); }
  if (['streak', 'camo', 'bark', 'stripe'].includes(s.how)) fill(-386, -205, 386, 125, (x, y) => { const w = (vnoise(x / 13, y / 11, seed + 2) - 0.5) * 22, th = x / (WIDE * 1000); if (((x + w * 0.5) / 98) ** 2 + ((y + 22 + w) / 112) ** 2 < 1) return null; if (s.how === 'stripe') return ((x * 0.766 + y) % 74 + 74) % 74 < 36 ? s.c[1] : s.c[2]; const v = vnoise(Math.sin(th) * 9 + 20, y / (s.how === 'streak' ? 30 : 13) + Math.cos(th) * 6, seed + 7) * 0.7 + r() * 0.3; return s.c[clamp(Math.floor((v - 0.2) * 1.6 * s.c.length), 0, s.c.length - 1)]; });   // (a hood in the body's colours)
  // worn paint on the cheeks
  for (const q of [-1, 1]) fill(q * 70 - 26, -66, q * 70 + 26, -20, (x, y) => { const e = Math.hypot((x - q * 70) / 22, (y + 43) / 20); return e < 1 && r() < 1.05 - e * 0.55 ? `rgba(${ice ? '240,170,160' : '168,52,44'},${evil ? 0.2 : 0.42})` : null; });
  // the eyes: glass, too round, never quite looking the same way
  for (const q of [-1, 1]) {
    const cx = q * 43, cy = 6; disc(cx, cy, evil ? 35 : 29, evil ? 36 : 31, ice ? s.ink : '#2a1710', 0.2); disc(cx, cy, 24, 26, (x, y) => evil ? '#050304' : Math.hypot(x - cx, y - cy) > 21 ? '#b9ab8f' : r() < 0.1 ? '#d9cdb4' : '#f4eee0', 0);
    if (!evil) { const ex = cx + (q < 0 ? 2 : 5), ey = cy + (q < 0 ? 0 : -3); disc(ex, ey, 11, 11, s.iris || '#5a4a34', 0); disc(ex, ey, 7, 7.5, '#070505', 0); fill(ex - 7, ey + 3, ex - 3, ey + 6, () => '#ffffff'); fill(cx - 27, cy + 13, cx + 27, cy + 34, (x, y) => ((x - cx) / 27) ** 2 + ((y - cy) / 29) ** 2 < 1 ? (y < cy + 16 ? ink : s.lid || 'rgba(120,84,58,.95)') : null); }   // (heavy lids)
    fill(cx - 32, 40, cx + 32, 62, (x, y) => Math.abs(y - (55 - ((x - cx) / 32) ** 2 * 12 + (evil ? -q * (x - cx) * 0.28 : 0))) < 2.4 ? ice ? s.ink : 'rgba(40,20,12,.8)' : null);   // brows, one thin stroke each
  }
  // the jaw: a separate piece of wood, with a cut down each side. It drops when they talk. When they're not them any more, it just hangs
  const drop = evil ? 58 : how === 'talk' ? 19 : 0, w = 37, lip = -66, cut = ice ? s.ink : '#1a0d08', hole = '#080304';
  if (drop) fill(-w, lip - drop, w, lip, () => hole);
  if (evil) for (const q of [-1, 1]) fill(q > 0 ? w - 2 : -w - 26, lip - 34, q > 0 ? w + 26 : -w + 2, lip + 26, (x, y) => { const k = (Math.abs(x) - w) / 24; return k < 1 && Math.abs(y - (lip + k * 20)) < (1 - k) * 15 + r() * 3 ? hole : null; });   // (it has torn at the corners)
  const tooth = (x, k) => Math.floor((x + 200) / 12) * 7 % 5 !== k;   // square teeth, some missing
  if (drop) { fill(-w + 2, lip - (evil ? 15 : 8), w - 2, lip, (x, y) => ((x + 200) % 12) > 2.4 && (!evil || (tooth(x, 1) && y > lip - 9 - (Math.floor((x + 200) / 12) * 5 % 4) * 2)) ? (r() < 0.15 ? '#b39f74' : '#ddd0a6') : null); if (evil) fill(-w + 2, lip - drop, w - 2, lip - drop + 13, (x, y) => ((x + 206) % 12) > 2.4 && tooth(x, 3) ? (r() < 0.2 ? '#a08c62' : '#cfc096') : null); }
  fill(-w - 2, lip - drop - 3, w + 2, lip - drop + 1, () => cut); for (const q of [-1, 1]) fill(q * w - 3, -190, q * w + 3, lip + 2, (x, y) => Math.abs(x - q * w) < 2.2 + (evil ? 1.6 : 0) ? cut : null);
  if (!drop) { fill(-w, lip - 14, w, lip - 2, (x, y) => ((x + 200) % 12) > 2.4 && tooth(x, 2) ? 'rgba(236,224,190,.55)' : 'rgba(30,14,8,.55)'); fill(-w, lip - 17, w, lip - 14, () => cut); for (const q of [-1, 1]) fill(q > 0 ? w : -w - 13, lip - 2, q > 0 ? w + 13 : -w, lip + 12, (x, y) => Math.abs(y - (lip + (Math.abs(x) - w) * 0.8)) < 2 ? cut : null); }   // shut: painted teeth, and the corners turned up a little too far
  // cracks. More of them later
  flush(); g.strokeStyle = ice ? 'rgba(50,22,8,.85)' : 'rgba(26,13,9,.85)'; g.lineWidth = 1.3; const crack = (x, y, a, n, wob = 0.9) => { g.beginPath(); g.moveTo(x0 + PX(x), y0 + PY(y)); for (let k = 0; k < n; k++) { const b = a + (r() - 0.5) * wob * 2; x += Math.cos(b) * 9; y += Math.sin(b) * 9; g.lineTo(x0 + PX(x), y0 + PY(y)); } g.stroke(); };
  g.save(); g.beginPath(); g.rect(x0, y0, FW, S); g.clip(); crack(20, 104, -1.75, 11, 0.7); crack(8, 60, -2.6, 4); crack(64, -20, -1.2, 6); if (evil) for (const q of [-1, 1]) for (let k = 0; k < 6; k++) { const a = k * 1.05 + r(); crack(q * 43 + Math.cos(a) * 33, 6 + Math.sin(a) * 34, a, 3 + r() * 4); } g.restore();
}
const sheets = [];
export function skin(i) {
  i = clamp(i | 0, 0, SKINS.length - 1); return sheets[i] ||= (() => { const s = SKINS[i], tx = finish(canvas(W, H, g => {
    paint(g, ...AT.body, s, 'body', 11 + i * 7); paint(g, ...AT.arm, s, 'arm', 12 + i * 7); paint(g, ...AT.hand, s, 'hand', 13 + i * 7); for (const h of ['calm', 'talk', 'evil']) face(g, ...AT[h], s, h, 21 + i * 7); }, { willReadFrequently: true }), false); return { tx, m: mat({ map: tx, vcol: true, smooth: true }) }; })();
}
export const swatch = (i, c) => { const g = c.getContext('2d'), s = SKINS[i], t = canvas(W, H, q => { face(q, ...AT.calm, s, 'calm', 21 + i * 7); }, { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(t.image || t, AT.calm[0] + FW / 2 - 43, AT.calm[1] + 2, 86, 105, 0, 0, c.width, c.height); };

// ---- the shape (one copy for everybody)
const sheet = (g, [x, y], w = S) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) { const a = clamp(u.getX(i)), b = clamp(u.getY(i)); u.setXY(i, (x + 1.5 + a * (w - 3)) / W, 1 - (y + 1.5 + (1 - b) * (S - 3)) / H); } return g; };
function soften(g) { const p = g.attributes.position, n = g.attributes.normal, m = new Map(), k = i => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const v = m.get(k(i)) || new V3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); m.set(k(i), v); } for (let i = 0; i < p.count; i++) { const v = m.get(k(i)).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; }
function lathe(b, rows, sides) {   // rows: [y, half width, half depth, how far back] from the bottom up; the front is -Z, in the middle of the sheet
  const y0 = rows[0][0], y1 = rows[rows.length - 1][0], at = (r, k) => { const a = k / sides * Math.PI * 2; return new V3(Math.sin(a) * r[1], r[0], Math.cos(a) * r[2] + (r[3] || 0)); };
  for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < sides; k++) { const A = rows[j], B = rows[j + 1], v0 = (A[0] - y0) / (y1 - y0), v1 = (B[0] - y0) / (y1 - y0); b.quad(at(A, k), at(A, k + 1), at(B, k + 1), at(B, k), [k / sides, v0], [(k + 1) / sides, v0], [(k + 1) / sides, v1], [k / sides, v1]); }
}
// from the top down: how far (1 = where the shoulders start), then half the width, how far it reaches forward, how far back. A flat front, a chin that tucks under, a rounder back
const HEAD = [[1.15, 0.5, 0.42, 0.52], [1.04, 0.62, 0.5, 0.56], [1, 0.73, 0.62, 0.6], [0.96, 0.81, 0.76, 0.64], [0.9, 0.87, 0.87, 0.7], [0.82, 0.92, 0.945, 0.78], [0.74, 0.957, 0.975, 0.87], [0.62, 1, 0.98, 0.94], [0.5, 1, 0.99, 1], [0.4, 0.985, 0.985, 0.99], [0.3, 0.925, 0.94, 0.94], [0.22, 0.84, 0.87, 0.86], [0.14, 0.71, 0.73, 0.69], [0.08, 0.57, 0.57, 0.53], [0.035, 0.39, 0.38, 0.36], [0.01, 0.2, 0.2, 0.19], [0, 0.01, 0.01, 0.01]], BACK = 0.02;
function headGeo(which) {
  const b = new Buf(), n = 20, rows = HEAD.map(([t, w, f, k]) => [TOP - t * SEEN, w * WIDE, (f + k) / 2 * WIDE, BACK + (k - f) / 2 * WIDE]), y0 = rows[0][0], at = (r, k) => { const a = k / n * Math.PI * 2; return new V3(Math.sin(a) * r[1], r[0], Math.cos(a) * r[2] + r[3]); };
  const uv = (r, k) => { const x = k / n * 2 - 1, m = Math.abs(x); return [0.5 + Math.sign(x) * (m < 0.5 ? m * 2 * FRONT : FRONT + (m - 0.5) * 2 * (1 - FRONT)) / 2, (r[0] - y0) / TALL]; };   // (the front half gets most of the sheet)
  for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < n; k++) { const A = rows[j], B = rows[j + 1]; b.quad(at(A, k), at(A, k + 1), at(B, k + 1), at(B, k), uv(A, k), uv(A, k + 1), uv(B, k + 1), uv(B, k)); }
  return soften(sheet(b.geometry(), AT[which], FW));
}
function bodyGeo() { const b = new Buf(); lathe(b, [[-0.5, 0.012, 0.01, 0], [-0.485, 0.075, 0.06], [-0.44, 0.128, 0.1, -0.004], [-0.36, 0.158, 0.122, -0.008], [-0.27, 0.166, 0.122, -0.006], [-0.18, 0.17, 0.114], [-0.12, 0.163, 0.106, 0.004], [-0.086, 0.15, 0.098, 0.006], [-0.066, 0.13, 0.092, 0.008], [-0.052, 0.1, 0.082, 0.01], [-0.03, 0.075, 0.066, 0.012], [0, 0.05, 0.05, 0.014]], 14); return soften(sheet(b.geometry(), AT.body)); }
const limb = (r0, r1, end, seed) => { const b = new Buf(); tube(b, [new V3(0, end ? 0.05 : 0.09, 0), new V3(0, -0.12, 0), new V3(0, -0.5, 0), new V3(0, -0.86, 0), new V3(0, -1.03, 0)], [r0 * 0.8, r0, lerp(r0, r1, 0.45) * 1.06, r1, r1 * 0.86], 9, { seed, uv: [1, 0.85] }); return soften(sheet(b.geometry(), AT.arm)); };
function handGeo(s) {   // fingers along -Z, palm down. A thumb and two fingers, and that's all
  const b = new Buf(), o = { uv: [1, 3] }; tube(b, [new V3(0, 0, 0.085), new V3(0, 0.003, 0.03), new V3(0, 0.005, -0.03), new V3(0, 0.002, -0.062)], [0.04, 0.056, 0.06, 0.052], 9, o);
  for (const q of [-1, 1]) tube(b, [new V3(q * 0.027, 0.004, -0.045), new V3(q * 0.034, 0.008, -0.095), new V3(q * 0.037, 0, -0.14), new V3(q * 0.036, -0.008, -0.158)], [0.03, 0.0285, 0.024, 0.011], 8, { ...o, col: W1, col2: [0.86, 0.84, 0.82] });
  tube(b, [new V3(-s * 0.03, -0.002, 0.03), new V3(-s * 0.072, -0.004, -0.004), new V3(-s * 0.092, -0.01, -0.044), new V3(-s * 0.094, -0.014, -0.06)], [0.03, 0.028, 0.022, 0.01], 8, { ...o, col2: [0.86, 0.84, 0.82] });
  const g = b.geometry(), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.72); g.computeVertexNormals(); return soften(sheet(g, AT.hand));
}
const W1 = [1, 1, 1]; let shape = null;
const shapes = () => shape ||= { body: bodyGeo(), heads: { calm: headGeo('calm'), talk: headGeo('talk'), evil: headGeo('evil') }, up: limb(0.066, 0.056, 0, 3), low: limb(0.058, 0.046, 1, 5), hands: [handGeo(-1), handGeo(1)], eyes: (() => { const b = new Buf(); for (const s of [-1, 1]) blob(b, M(s * 0.0425, 0.006, -0.094), 0.008, 0.008, 0.008, 1); return b.geometry(); })() };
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
    for (const i of [0, 1]) { const s = i ? 1 : -1, a = this.a[i], q = handQ[i], sh = new V3(s * 0.15, -0.135, 0.004).applyQuaternion(this.body.quaternion).add(neck), h = hands[i], w = h.clone().add(new V3(0, 0, 0.07).applyQuaternion(q)); a.hand.position.copy(h); a.hand.quaternion.copy(q); const L = w.distanceTo(sh), e = elbow(sh, w, Math.max(0.31, L * 0.505), new V3(0, -0.45, 0).addScaledVector(R, s * 0.75).addScaledVector(F, -0.6)); span(a.up, sh, e); span(a.low, e, w); }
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

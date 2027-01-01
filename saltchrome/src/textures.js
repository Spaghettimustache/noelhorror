// ===== Every texture is painted here, by code, while the game loads. Nothing is downloaded.
import * as THREE from 'three';
import { U, tileNoise, norm01, hash, clamp, rng } from './core.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const rep = (t, a = 4) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = a; t.needsUpdate = true; return t; };

// ===== Noise: r = big blotches, g = fine grain, b = cracks, a = where puddles collect (this one is also read by the wheels)
export const PUD = { n: 512, scale: 46, data: null };
export function makeNoise() {
  const n = 512, a = norm01(tileNoise(n, 6, 5, 11)), g = norm01(tileNoise(n, 64, 3, 23, .7)), w = norm01(tileNoise(n, 9, 4, 41, .42)), d = new Uint8Array(n * n * 4);
  const cells = 14, pts = []; for (let i = 0; i < cells * cells; i++) pts.push([(i % cells + hash(i, 5)) / cells, ((i / cells | 0) + hash(i, 6)) / cells]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = y * n + x, u = x / n + (a[k] - .5) * .05, v = y / n + (g[k] - .5) * .02, cx = Math.floor(u * cells), cy = Math.floor(v * cells); let d1 = 9, d2 = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = pts[((cy + j + cells) % cells) * cells + (cx + i + cells) % cells]; let dx = Math.abs(p[0] - u), dy = Math.abs(p[1] - v); if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy; const q = Math.sqrt(dx * dx + dy * dy); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; }
    d[k * 4] = a[k] * 255; d[k * 4 + 1] = g[k] * 255; d[k * 4 + 2] = clamp((d2 - d1) * cells * 14) * 255; d[k * 4 + 3] = w[k] * 255;
  }
  PUD.data = d; U.uNoise.value = rep(new THREE.DataTexture(d, n, n, THREE.RGBAFormat), 8);
}
// Little waves for water and puddles, as a normal map
export function makeWaterN() {
  const n = 256, h = tileNoise(n, 8, 5, 77, .55), d = new Uint8Array(n * n * 4), at = (x, y) => h[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4; d[k] = clamp(.5 + (at(x - 1, y) - at(x + 1, y)) * 5) * 255; d[k + 1] = clamp(.5 + (at(x, y - 1) - at(x, y + 1)) * 5) * 255; d[k + 2] = at(x, y) * 255; d[k + 3] = 255; }
  return rep(new THREE.DataTexture(d, n, n, THREE.RGBAFormat), 8);
}

// ===== Facades: one square = one window bay, one storey high. Each has colour, relief, shine and a mask saying what is glass.
export const L = { stucco: 0, curtain: 1, spandrel: 2, punched: 3, brickwin: 4, arch: 5, ribbon: 6, deco: 7, balcony: 8, factory: 9, corr: 10, fins: 11, shop: 12, shopdoor: 13, rollup: 14, lobby: 15, roof: 16, brick: 17, plaster2: 18, concrete: 19, sign0: 20, ad0: 26, neon: 28 };
const NEON = [['MARISOL', '#ff5a8a'], ['SUNDIAL', '#ffb347'], ['ROOMS', '#4fe0d0'], ['CORALINE', '#ff6b4a'], ['BAR', '#7ad7ff'], ['DANCE', '#c98bff'], ['OYSTERS', '#7dffb0'], ['LANTERN', '#ffd35a']];
export const SIGNS = ['TIDEWATER COFFEE', 'Pilar’s Laundry', 'HALCYON SAVINGS', 'Golden Eel Sushi', 'BRIGHTSIDE PHARMACY', 'Marrow & Sons Hardware', 'LUCKY PELICAN PAWN', 'Sol Marea Records', 'KETTLE STREET NOODLES', 'COBALT GYM', 'The Neon Fern', 'TRES PALOMAS TACOS', 'HARBOR TIRE & BRAKE', 'Quillfeather Books', 'Mister Button, Tailor', 'VELVET MOTH LOUNGE', 'ANCHOR LOANS', 'Plum & Pepper Deli', 'CUTWATER BARBERS', 'Otter Electronics', 'SALTBOX DINER', 'Fernanda’s Flowers', 'PORTSIDE LIQUOR', 'Moonrise Bakery'];
const ADS = [['POMPO', 'the orange one', '#f26a1b', '#fff3da'], ['VESPER GT', 'Late again? Good.', '#141a2b', '#f3c26b'], ['RADIO MAREA', '98.1 all morning', '#d3294b', '#ffe9c9'], ['PELICAN FREIGHT', 'It’ll get there.', '#0f6d74', '#fdf3df']];

function paint(S, draw, seed, nz) {
  const [c0, C] = canvas(S, S), [c1, D] = canvas(S, S), [c2, E] = canvas(S, S), R = rng(seed + 3), hx = v => { const q = Math.round(clamp(v) * 255); return q; };
  const p = {
    C, S, R,
    r(x, y, w, h, o) { // o: c colour, h height, q roughness, t tint, g glass
      x *= S; y *= S; w *= S; h *= S;
      if (o.c) { C.fillStyle = o.c; C.fillRect(x, y, w, h); }
      D.fillStyle = `rgb(${hx(o.h ?? .5)},${hx(o.q ?? .85)},0)`; D.fillRect(x, y, w, h);
      E.fillStyle = `rgb(${hx(o.t ?? 0)},${hx(o.g ?? 0)},0)`; E.fillRect(x, y, w, h);
    },
    arc(x, y, r, o) { for (const [g, f] of [[C, o.c], [D, `rgb(${hx(o.h ?? .5)},${hx(o.q ?? .85)},0)`], [E, `rgb(${hx(o.t ?? 0)},${hx(o.g ?? 0)},0)`]]) { g.fillStyle = f; g.beginPath(); g.arc(x * S, y * S, r * S, Math.PI, 0); g.closePath(); g.fill(); } },
  };
  draw(p);
  const a = C.getImageData(0, 0, S, S).data, b = D.getImageData(0, 0, S, S).data, e = E.getImageData(0, 0, S, S).data, A = new Uint8Array(S * S * 4), B = new Uint8Array(S * S * 4), f = 512 / S;
  const H = (x, y) => b[(((y + S) % S) * S + (x + S) % S) * 4], k = S / 256 * .011;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, o = ((S - 1 - y) * S + x) * 4, n = ((((y * f) | 0) * 512 + ((x * f) | 0)) * 4), g = e[i + 1] / 255, w = 1 - g;
    const dirt = 1 + (nz[n] / 255 - .5) * .22 * w + (nz[n + 1] / 255 - .5) * .13 * w;
    A[o] = clamp(a[i] * dirt, 0, 255); A[o + 1] = clamp(a[i + 1] * dirt, 0, 255); A[o + 2] = clamp(a[i + 2] * dirt, 0, 255); A[o + 3] = e[i];
    const gr = (nz[n + 1] - nz[((((y * f) | 0) * 512 + (((x + 1) % S * f) | 0)) * 4) + 1]) * .0016 * w;
    B[o] = clamp(.5 + (H(x - 1, y) - H(x + 1, y)) * k + gr) * 255; B[o + 1] = clamp(.5 - (H(x, y - 1) - H(x, y + 1)) * k + gr) * 255; B[o + 2] = b[i + 1]; B[o + 3] = e[i + 1];
  }
  return [A, B];
}
const W = '#f2efe9', FR = '#23262b', wall = (p, q = .9) => p.r(0, 0, 1, 1, { c: W, h: .5, q, t: 1 });
const glass = (p, x, y, w, h, c = '#1b2630', d = .2) => p.r(x, y, w, h, { c, h: d, q: .06, g: 1 });
function sash(p, x, y, w, h, fr = '#e9e6df', o = {}) { // a framed window
  p.r(x - .025, y - .025, w + .05, h + .05, { c: fr, h: .42, q: .5 }); glass(p, x, y, w, h);
  if (o.mid) p.r(x, y + h * o.mid - .012, w, .024, { c: fr, h: .36, q: .5 }); if (o.v) p.r(x + w / 2 - .01, y, .02, h, { c: fr, h: .36, q: .5 });
}
function bricks(p, t = 1) {
  const S = p.S, rows = 28, cols = 9; p.r(0, 0, 1, 1, { c: '#b9afa3', h: .42, q: .95, t: .35 * t });
  for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) { const u = (i + (j % 2) * .5) / cols, s = 205 + ((p.R() * 50) | 0); if (i < 0 && !(j % 2)) continue; const g = `rgb(${s},${s - 6},${s - 10})`; p.r(u + .004, j / rows + .004, 1 / cols - .008, 1 / rows - .008, { c: g, h: .52, q: .92, t }); if (i < 0) p.r(u + 1 + .004, j / rows + .004, 1 / cols - .008, 1 / rows - .008, { c: g, h: .52, q: .92, t }); }
}
const DRAW = [
  p => { wall(p); },
  p => { p.r(0, 0, 1, 1, { c: '#2b3036', h: .7, q: .35 }); glass(p, .02, .02, .47, .955, '#22303a', .4); glass(p, .51, .02, .47, .955, '#22303a', .4); p.r(0, .30, 1, .014, { c: '#2b3036', h: .62, q: .35 }); },
  p => { p.r(0, 0, 1, 1, { c: '#c9c7c2', h: .6, q: .4, t: 1 }); glass(p, .025, .06, .95, .60, '#1f2c35', .4); p.r(.49, .06, .02, .60, { c: '#32373d', h: .6, q: .35 }); p.r(0, .70, 1, .015, { c: '#7d7b77', h: .3, q: .5, t: .8 }); },
  p => { wall(p); p.r(.24, .20, .52, .60, { c: '#d9d5cc', h: .62, q: .8, t: .9 }); sash(p, .28, .24, .44, .52, '#e9e6df', { mid: .5 }); p.r(.21, .79, .58, .045, { c: '#efece4', h: .85, q: .7, t: .5 }); },
  p => { bricks(p); p.r(.20, .15, .60, .05, { c: '#d8d0c2', h: .75, q: .8 }); sash(p, .25, .21, .22, .56, '#ddd6c8', { mid: .5 }); sash(p, .53, .21, .22, .56, '#ddd6c8', { mid: .5 }); p.r(.19, .79, .62, .05, { c: '#d8d0c2', h: .85, q: .8 }); },
  p => { bricks(p); p.arc(.5, .36, .27, { c: '#d8cfbf', h: .72, q: .8 }); p.r(.23, .36, .54, .46, { c: '#d8cfbf', h: .72, q: .8 }); p.arc(.5, .36, .21, { c: '#1b2630', h: .2, q: .06, g: 1 }); glass(p, .29, .355, .42, .43); p.r(.49, .15, .02, .64, { c: '#3b2f27', h: .4, q: .5 }); p.r(.29, .54, .42, .02, { c: '#3b2f27', h: .4, q: .5 }); p.r(.2, .8, .6, .05, { c: '#d8cfbf', h: .86, q: .8 }); },
  p => { p.r(0, 0, 1, 1, { c: '#dcdad4', h: .6, q: .88, t: 1 }); glass(p, 0, .26, 1, .46, '#1c262c', .22); for (const x of [0, .333, .666]) p.r(x, .26, .018, .46, { c: '#3a3f44', h: .42, q: .4 }); p.r(0, .72, 1, .03, { c: '#eceae4', h: .85, q: .8, t: .8 }); },
  p => { wall(p, .75); for (let i = 0; i < 4; i++) p.r(.035 + i * .035, 0, .016, 1, { c: '#e2ddd2', h: .72, q: .75, t: 1 }), p.r(.84 + i * .035, 0, .016, 1, { c: '#e2ddd2', h: .72, q: .75, t: 1 }); sash(p, .25, .22, .5, .50, '#fbf7ee', { v: 1 }); p.r(.17, .10, .66, .06, { c: '#fbf7ee', h: .95, q: .6 }); p.r(.17, .75, .66, .04, { c: '#fbf7ee', h: .85, q: .6 }); },
  p => { wall(p); p.r(.12, .14, .76, .82, { c: '#cfcabf', h: .35, q: .8, t: .8 }); sash(p, .16, .18, .68, .76, '#d9dcdc', { v: 1 }); },
  p => { bricks(p); p.r(.08, .14, .84, .70, { c: '#3a4642', h: .4, q: .5 }); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) glass(p, .10 + i * .162, .16 + j * .168, .146, .15, hash(i, j * 7) > .8 ? '#50605e' : '#26343a', .3); },
  p => { p.r(0, 0, 1, 1, { c: W, h: .5, q: .5, t: 1 }); for (let i = 0; i < 16; i++) p.r(i / 16, 0, 1 / 32, 1, { c: i % 2 ? '#e6e3dc' : '#dedad2', h: .8, q: .5, t: 1 }); },
  p => { p.r(0, 0, 1, 1, { c: '#1e262c', h: .3, q: .4 }); glass(p, .02, .04, .96, .92, '#20303a', .25); for (let i = 0; i < 4; i++) p.r(.02 + i * .25, 0, .06, 1, { c: '#e8e4da', h: .95, q: .45, t: 1 }); },
  p => { p.r(0, 0, 1, 1, { c: '#ddd8cd', h: .6, q: .7, t: 1 }); p.r(.05, .27, .90, .70, { c: FR, h: .5, q: .4 }); glass(p, .08, .30, .84, .56, '#18222a', .25); p.r(.49, .30, .02, .56, { c: FR, h: .5, q: .4 }); p.r(.05, .87, .90, .10, { c: '#8f8a80', h: .7, q: .8, t: .4 }); },
  p => { p.r(0, 0, 1, 1, { c: '#ddd8cd', h: .6, q: .7, t: 1 }); p.r(.05, .27, .90, .73, { c: FR, h: .5, q: .4 }); glass(p, .08, .30, .36, .56, '#18222a', .25); p.r(.05, .87, .42, .13, { c: '#8f8a80', h: .7, q: .8, t: .4 }); glass(p, .52, .34, .38, .60, '#1b262e', .3); p.r(.50, .30, .025, .70, { c: '#6b3b24', h: .6, q: .5 }); p.r(.90, .30, .025, .70, { c: '#6b3b24', h: .6, q: .5 }); p.r(.86, .62, .02, .10, { c: '#c9a864', h: .9, q: .25 }); },
  p => { p.r(0, 0, 1, 1, { c: '#ddd8cd', h: .6, q: .8, t: 1 }); p.r(.06, .14, .88, .86, { c: '#9aa0a2', h: .3, q: .45 }); for (let i = 0; i < 18; i++) p.r(.06, .14 + i * .048, .88, .018, { c: '#7c8385', h: .55, q: .45 }); },
  p => { p.r(0, 0, 1, 1, { c: '#c8c2b6', h: .7, q: .35, t: 1 }); glass(p, .03, .05, .94, .92, '#1d2a33', .3); p.r(.49, .05, .02, .92, { c: '#b08a4a', h: .5, q: .25 }); p.r(.03, .28, .94, .02, { c: '#b08a4a', h: .5, q: .25 }); p.r(.44, .55, .015, .2, { c: '#d6b26a', h: .8, q: .2 }); p.r(.545, .55, .015, .2, { c: '#d6b26a', h: .8, q: .2 }); },
  p => { p.r(0, 0, 1, 1, { c: '#b7b3ab', h: .5, q: .95, t: .8 }); p.r(0, .49, 1, .012, { c: '#8e8a83', h: .65, q: .9 }); p.r(.49, 0, .012, 1, { c: '#8e8a83', h: .65, q: .9 }); },
  p => { bricks(p); },
  p => { wall(p, .92); for (let i = 0; i < 6; i++) p.r(0, i / 6, 1, .012, { c: '#dad5ca', h: .4, q: .92, t: 1 }); },
  p => { p.r(0, 0, 1, 1, { c: '#d3d0c9', h: .55, q: .9, t: 1 }); p.r(0, 0, 1, .012, { c: '#aaa69e', h: .3, t: 1 }); p.r(0, 0, .012, 1, { c: '#aaa69e', h: .3, t: 1 }); for (const [x, y] of [[.2, .25], [.8, .25], [.2, .75], [.8, .75]]) p.r(x, y, .025, .025, { c: '#8d8981', h: .25, t: 1 }); },
];
const SC = [['#0e4d52', '#ffeccb'], ['#f4ead6', '#b8322a'], ['#1c2438', '#e9c46a'], ['#8f1d22', '#ffe3b0'], ['#e8f0ea', '#156b4c'], ['#2f3b2a', '#f2e6c4'], ['#f2b632', '#3b1b10'], ['#121316', '#f0884a'], ['#c8431f', '#fff0d4'], ['#1747a6', '#ffffff'], ['#1d1b2c', '#8ef0c0'], ['#f7e2b0', '#a02c1c']];
const FONTS = ['700 {s}px Georgia, serif', '800 {s}px "Arial Narrow", Arial, sans-serif', 'italic 700 {s}px Georgia, serif', '900 {s}px Impact, "Arial Black", sans-serif', '700 {s}px "Trebuchet MS", sans-serif'];
function signLayer(n) { return p => { p.r(0, 0, 1, 1, { c: '#333', h: .5, q: .5 }); for (let i = 0; i < 4; i++) { const k = n * 4 + i, [bg, fg] = SC[k % SC.length], y = i / 4, S = p.S, C = p.C; p.r(0, y, 1, .25, { c: bg, h: .5, q: .42 }); C.strokeStyle = fg; C.lineWidth = S * .006; C.strokeRect(S * .015, S * (y + .02), S * .97, S * .21); C.fillStyle = fg; let s = S * .115; const f = FONTS[k % FONTS.length]; do { s *= .95; C.font = f.replace('{s}', s | 0); } while (C.measureText(SIGNS[k]).width > S * .88); C.textAlign = 'center'; C.textBaseline = 'middle'; C.fillText(SIGNS[k], S / 2, S * (y + .13)); } }; }
function adLayer(n) { return p => { for (let i = 0; i < 2; i++) { const [a, b, bg, fg] = ADS[n * 2 + i], y = i / 2, S = p.S, C = p.C; p.r(0, y, 1, .5, { c: bg, h: .5, q: .5 }); const g = C.createLinearGradient(0, S * y, S, S * (y + .5)); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); C.fillStyle = g; C.fillRect(0, S * y, S, S / 2); C.save(); C.beginPath(); C.rect(0, S * y, S, S / 2); C.clip(); C.fillStyle = fg; C.globalAlpha = .9; C.beginPath(); C.arc(S * .82, S * (y + .27), S * .13, 0, 7); C.fill(); C.fillStyle = bg; for (let q = 0; q < 5; q++) C.fillRect(S * .66, S * (y + .22 + q * .045), S * .4, S * .008 * (q + 1)); C.restore(); C.globalAlpha = 1; C.fillStyle = fg; let s = S * .17; do { s *= .95; C.font = `900 ${s | 0}px Impact, "Arial Black", sans-serif`; } while (C.measureText(a).width > S * .58); C.textAlign = 'left'; C.textBaseline = 'alphabetic'; C.fillText(a, S * .05, S * (y + .26)); C.font = `italic 700 ${S * .055 | 0}px Georgia, serif`; C.fillText(b, S * .055, S * (y + .37)); } }; }

// Eight upright neon signs to a square: letters one above the other, on black
const neonLayer = p => { p.r(0, 0, 1, 1, { c: '#08070a', h: .5, q: .35 }); NEON.forEach(([w, c], i) => { const S = p.S, C = p.C, x = (i + .5) / 8 * S, n = w.length, st = Math.min(S * .115, S * .92 / n), y0 = S / 2 - st * (n - 1) / 2; C.textAlign = 'center'; C.textBaseline = 'middle'; C.font = `900 ${Math.min(st * .98, S * .098) | 0}px "Arial Narrow", Arial, sans-serif`; for (const [bl, col] of [[S * .03, c], [S * .008, c], [0, '#fff']]) { C.shadowColor = c; C.shadowBlur = bl; C.fillStyle = col; if (!bl) C.globalAlpha = .55; [...w].forEach((q, k) => C.fillText(q, x, y0 + k * st)); C.globalAlpha = 1; } C.shadowBlur = S * .02; C.strokeStyle = c; C.lineWidth = S * .005; C.strokeRect(x - S * .054, S * .012, S * .108, S * .976); C.shadowBlur = 0; }); };
export async function makeFacades(S, aniso, tick) {
  const all = [...DRAW]; for (let i = 0; i < 6; i++) all.push(signLayer(i)); all.push(adLayer(0), adLayer(1), neonLayer);
  const N = all.length, A = new Uint8Array(S * S * 4 * N), B = new Uint8Array(S * S * 4 * N);
  for (let i = 0; i < N; i++) { const [a, b] = paint(S, all[i], i, PUD.data); A.set(a, i * S * S * 4); B.set(b, i * S * S * 4); await tick(i / N); }
  const mk = (d, srgb) => { const t = new THREE.DataArrayTexture(d, S, S, N); t.format = THREE.RGBAFormat; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return rep(t, aniso); };
  return { a: mk(A, true), b: mk(B, false) };
}

// ===== Leaves (left half) and a palm frond (right half)
export function makeLeaves() {
  const S = 512, [c, g] = canvas(S, S), R = rng(5);
  for (let i = 0; i < 230; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 108, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, s = R.r(9, 19); g.save(); g.translate(x, y); g.rotate(R() * 6.3); const l = 150 + R() * 100 | 0; g.fillStyle = `rgb(${l * (.78 + R() * .3) | 0},${l},${l * .5 | 0})`; g.beginPath(); g.ellipse(0, 0, s, s * .46, 0, 0, 7); g.fill(); g.restore(); }
  g.strokeStyle = 'rgb(190,200,120)'; g.lineWidth = 6; g.beginPath(); g.moveTo(258, 128); g.lineTo(508, 128); g.stroke();
  for (let i = 0; i < 44; i++) { const x = 262 + i * 5.6, t = i / 44, l = 112 * Math.pow(Math.sin(Math.PI * (.10 + t * .86)), .55); for (const s of [-1, 1]) { const q = 150 + R() * 80 | 0; g.strokeStyle = `rgb(${q * .85 | 0},${q},${q * .45 | 0})`; g.lineWidth = 3.3; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + 10, 128 + s * l * .5, x + 20 + R() * 8, 128 + s * l); g.stroke(); } }
  const d = g.getImageData(0, 0, S, S); // spread colour into the see-through parts, so edges don't turn dark
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3] < 8) { d.data[i] = 150; d.data[i + 1] = 175; d.data[i + 2] = 80; }
  const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), S, S, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// ===== Particles, 4 by 4: 0-3 smoke, 4 soft dot, 5 streak, 6-7 splash, 8-9 flame, 10-11 blood, 12 shard, 13 ring
export function makeParticles() {
  const S = 512, c = 128, out = new Uint8Array(S * S * 4), nz = PUD.data;
  const N = (x, y, k) => nz[(((y * 512 | 0) & 511) * 512 + ((x * 512 | 0) & 511)) * 4 + k] / 255;
  const dr = rng(21), drops = [0, 1].map(() => Array.from({ length: 34 }, () => { const a = dr() * 6.283, d = Math.pow(dr(), .75) * .88; return [Math.cos(a) * d, Math.sin(a) * d, dr.r(.035, .13) * (1.15 - d * .8)]; }));
  for (let k = 0; k < 16; k++) for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) {
    const u = (x + .5) / c * 2 - 1, v = (y + .5) / c * 2 - 1, r = Math.hypot(u, v), an = Math.atan2(v, u), ox = k * .37, o = (((k / 4 | 0) * c + y) * S + (k % 4) * c + x) * 4; let a = 0, l = 1;
    if (k < 4) { const n = N(u * .22 + ox, v * .22 + ox * .6, 0) * .7 + N(u * .5 + ox, v * .5, 0) * .45; a = clamp((1 - r) * 1.55 - (1 - n) * .95 + .22) * clamp((1 - r) * 5); l = .62 + n * .55; }
    else if (k === 4) a = Math.pow(clamp(1 - r), 2);
    else if (k === 5) a = Math.pow(clamp(1 - Math.abs(v)), 2.5) * Math.pow(clamp(1 - Math.abs(u)), .7);
    else if (k < 8) { for (const [p, q, s] of drops[k - 6]) { const d = (u - p) ** 2 + (v - q) ** 2; if (d < s * s) a = Math.max(a, 1 - d / (s * s)); } a = Math.min(1, a * 1.6 + clamp(.42 - r * .5) * (N(u * .4 + ox, v * .4, 1) - .3) * .8); }
    else if (k < 10) { const n = N(u * .20 + ox, v * .20 + ox, 0) * .6 + N(u * .55 + ox, v * .55, 1) * .3 + N(u * 1.2, v * 1.2 + ox, 0) * .2, e = Math.pow(clamp(1 - r), .8); a = clamp((e * 1.5 - (1 - n) * 1.05) * 1.9) * clamp((1 - r) * 4); l = .35 + a * .9 * (.5 + n * .6); }
    else if (k < 12) { const q = .35 + .5 * Math.pow(N(Math.cos(an) * .22 + ox, Math.sin(an) * .22, 1), 1.4); a = clamp((q - r) * 9); l = .75 + .4 * N(u + ox, v, 0); }
    else if (k === 12) a = (Math.abs(u) + Math.abs(v) * .5 < .62 && u + v > -.5) ? 1 : 0;
    else if (k === 13) a = clamp(1 - Math.abs(r - .72) * 6);
    out[o] = out[o + 1] = out[o + 2] = clamp(l * 200, 0, 255); out[o + 3] = a * 255;
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// ===== Marks on the ground, 2 by 2: blood pool, blood spatter, fuel, scorch
export function makeDecals() {
  const S = 512, c = 256, out = new Uint8Array(S * S * 4), nz = PUD.data, N = (x, y, k) => nz[(((y * 512 | 0) & 511) * 512 + ((x * 512 | 0) & 511)) * 4 + k] / 255;
  const R = rng(9), drops = []; for (let i = 0; i < 90; i++) { const a = R() * 6.283, d = Math.pow(R(), .6) * .92; drops.push([Math.cos(a) * d, Math.sin(a) * d, R.r(.012, .06) * (1.25 - d)]); }
  for (let k = 0; k < 4; k++) for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) {
    const u = (x + .5) / c * 2 - 1, v = (y + .5) / c * 2 - 1, r = Math.hypot(u, v), an = Math.atan2(v, u), o = (((k >> 1) * c + y) * S + (k & 1) * c + x) * 4; let a = 0;
    const edge = .5 + .42 * N(Math.cos(an) * .17 + k * .3, Math.sin(an) * .17, 0);
    if (k === 0 || k === 2) a = clamp((edge * .95 - r) * 14);
    else if (k === 1) { a = clamp((edge * .42 - r) * 12); for (const [p, q, s] of drops) { const e = Math.hypot(u - p, v - q); if (e < s) { a = Math.max(a, clamp((s - e) * 60)); } } }
    else a = clamp(1 - r * 1.05) * (.55 + .6 * N(u * .4, v * .4, 0));
    out[o] = out[o + 1] = out[o + 2] = 255; out[o + 3] = clamp(a) * 255;
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ===== Shared maths, random numbers, noise, and the numbers every shader reads.
import * as THREE from 'three';
export const V3 = THREE.Vector3, TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapPi = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.r = (a, b) => a + (b - a) * f(); f.i = n => (f() * n) | 0; f.pick = a => a[(f() * a.length) | 0]; f.b = p => f() < p;
  return f;
}
export const hash = (x, y = 0) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

// Where the sun is: just above the sea, a few degrees off the line of the streets, so light pours down them.
const EL = 12.5 * Math.PI / 180, AZ = 9 * Math.PI / 180;
export const SUN = new V3(Math.cos(EL) * Math.cos(AZ), Math.sin(EL), Math.cos(EL) * Math.sin(AZ)).normalize();

// ===== Uniforms shared by every material
export const U = {
  uTime: { value: 0 }, uSun: { value: SUN }, uSunCol: { value: new THREE.Color(1, .62, .3) },
  uSS: { value: null }, uSSM: { value: new THREE.Matrix4() }, uSSPx: { value: 1 / 4096 }, uSSOn: { value: 0 },
  uNoise: { value: null }, uWet: { value: 1 }, uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 },
  uLive: { value: null }, uLiveOn: { value: 0 }, uSky: { value: null }, uFog: { value: .00062 }, uGlass: { value: 1 },
};

// ===== Quality: four levels. "Auto" picks one and then keeps the frame rate up by changing the resolution.
export const LEVELS = [
  { name: 'Low', px: 1, msaa: 0, ss: 2048, dyn: 1024, refl: 0, live: 0, cube: 64, detail: 90, traffic: 22, crowd: 60, tree: 90, fac: 256, sky: 512, parts: 900, rays: 0, minScale: .5 },
  { name: 'Medium', px: 1.25, msaa: 2, ss: 4096, dyn: 1536, refl: .33, live: 2, cube: 96, detail: 130, traffic: 34, crowd: 110, tree: 130, fac: 256, sky: 512, parts: 1600, rays: 1, minScale: .55 },
  { name: 'High', px: 1.5, msaa: 4, ss: 4096, dyn: 2048, refl: .5, live: 1, cube: 128, detail: 175, traffic: 46, crowd: 170, tree: 180, fac: 512, sky: 1024, parts: 2400, rays: 1, minScale: .6 },
  { name: 'Ultra', px: 2, msaa: 4, ss: 8192, dyn: 3072, refl: .7, live: 1, cube: 256, detail: 230, traffic: 60, crowd: 240, tree: 240, fac: 512, sky: 1024, parts: 3200, rays: 1, minScale: .7 },
];
export const Q = { level: 2, auto: true, ...LEVELS[2] };
export function setLevel(n) { Q.level = n; Object.assign(Q, LEVELS[n]); }

// ===== Noise that tiles
export function tileNoise(size, cells, oct, seed, gain = .5) {
  const out = new Float32Array(size * size); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++, amp *= gain, cells *= 2) {
    const lat = new Float32Array(cells * cells); for (let i = 0; i < lat.length; i++) lat[i] = hash(i, seed + o * 97);
    sum += amp;
    const xi = new Int32Array(size), xj = new Int32Array(size), xf = new Float32Array(size);
    for (let x = 0; x < size; x++) { const u = x / size * cells, a = Math.floor(u); xi[x] = a % cells; xj[x] = (a + 1) % cells; const f = u - a; xf[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < size; y++) {
      const r0 = xi[y] * cells, r1 = xj[y] * cells, fy = xf[y];
      for (let x = 0; x < size; x++) { const a = lat[r0 + xi[x]], b = lat[r0 + xj[x]], c = lat[r1 + xi[x]], d = lat[r1 + xj[x]], t = xf[x]; const p = a + (b - a) * t, q = c + (d - c) * t; out[y * size + x] += (p + (q - p) * fy) * amp; }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
export const norm01 = a => { let lo = 1e9, hi = -1e9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } const k = 1 / (hi - lo || 1); for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) * k; return a; };

// ===== A small event bus, so the parts of the game don't have to know about each other
const subs = {};
export const on = (n, f) => (subs[n] ||= []).push(f);
export const emit = (n, a, b, c) => { for (const f of subs[n] || []) f(a, b, c); };

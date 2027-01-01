// ===== Port Halcyon: the street plan, what stands on every block, how high the ground is, and what you can crash into.
import * as THREE from 'three';
import { U, Q, rng, hash, clamp, lerp, sstep, TAU } from './core.js';
import { Buf, NUL, hex, NONE } from './buf.js';
import { STYLES, KC, rect, sides, cap, parapet, sign, awning } from './kit.js';
import { PUD, L } from './textures.js';
import { patch } from './materials.js';

export const NX = 13, NZ = 13, R = 9.2, SW = 4.2, CURB = .15, CANAL = 3, WATER = -1.7;   // blocks across and down, half a road, pavement, kerb height
export const LANE = [1.95, 5.25];
const r0 = rng(2027), ax = [0], az = [0];
for (let i = 0; i < NX; i++) ax.push(ax[i] + 2 * R + (i === CANAL ? 44 : i === NX - 1 ? 58 : r0.r(64, 98)));
for (let j = 0; j < NZ; j++) az.push(az[j] + 2 * R + r0.r(56, 84));
const offX = ax[NX] / 2, offZ = az[NZ] / 2; for (let i = 0; i <= NX; i++) ax[i] -= offX; for (let j = 0; j <= NZ; j++) az[j] -= offZ;
export { ax, az };
export const EAST = ax[NX] + R, PROM = 9, SHORE = EAST + PROM + 46, WEST = ax[0] - R, NORTH = az[0] - R, SOUTH = az[NZ] + R, RING = 34;
export const bx = i => [ax[i] + R, ax[i + 1] - R], bz = j => [az[j] + R, az[j + 1] - R];
export const kinds = new Map([['8,6', 'plaza'], ['7,9', 'park'], ['10,3', 'park'], ['5,2', 'lot'], ['1,8', 'lot'], ['6,11', 'park'], ['4,8', 'fuel'], ['10,10', 'fuel'], ['1,3', 'yard'], ['2,6', 'yard'], ['0,10', 'yard'], ['11,6', 'lot'], ['2,4', 'lot'], ['4,4', 'lot']]);
export const kindOf = (i, j) => i < 0 || j < 0 || i >= NX || j >= NZ ? 'ring' : i === CANAL ? 'canal' : kinds.get(i + ',' + j) || 'build';
const near = (a, v) => { let lo = 0, hi = a.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= v) lo = m; else hi = m; } return v - a[lo] < a[hi] - v ? lo : hi; };
export const nearX = v => near(ax, v), nearZ = v => near(az, v);
export const cell = (a, v) => { for (let i = 0; i < a.length - 1; i++) if (v < a[i + 1]) return v < a[i] ? -1 : i; return a.length - 1; };
const CX0 = ax[CANAL] + R, CX1 = ax[CANAL + 1] - R;
export const canal = [CX0 + SW, CX1 - SW];

// ===== How high the ground is. Roads are 0, pavements a kerb higher, bridges hump over the canal, the beach runs down to the sea.
export const ramps = [];   // { x, z, dx, dz, len, w, h }: kickers to jump from
export const shut = new Set();   // outside lanes closed to traffic, because there's a ramp in them: 'i,j,d'
const hump = x => { const t = clamp((x - CX0 + 3) / (CX1 - CX0 + 6)); const s = Math.sin(t * Math.PI); return 1.35 * s * s; };
export function groundH(x, z, forWheel = false) {
  let h;
  const i = nearX(x), j = nearZ(z), dx = x - ax[i], dz = z - az[j], inX = Math.abs(dx) <= R, inZ = Math.abs(dz) <= R;
  if (x > EAST) { if (x < EAST + PROM) h = CURB * (forWheel ? clamp((x - EAST) / .22) : 1); else if (z < NORTH - 2 || z > SOUTH + 2) h = CURB; else h = CURB - .1 - (x - EAST - PROM) * .046 - Math.max(0, x - SHORE) * .08; if (h < -7) h = -7; }
  else if (inZ && x > CX0 - 3 && x < CX1 + 3) { h = hump(x); if (Math.abs(dz) > 7.1) h += CURB * (forWheel ? clamp((Math.abs(dz) - 7.1) / .2) : 1); }
  else if (inX && z > NORTH && z < SOUTH || inZ && x > WEST && x < EAST) h = 0;
  else if (x > canal[0] && x < canal[1] && z > NORTH && z < SOUTH) h = -7;
  else { const e = Math.min(inXEdge(dx, x, z), inZEdge(dz)); h = CURB * (forWheel ? clamp(e / .22) : 1); }
  for (const r of ramps) { const px = x - r.x, pz = z - r.z, a = px * r.dx + pz * r.dz; if (a < 0 || a > r.len) continue; if (Math.abs(px * r.dz - pz * r.dx) > r.w / 2) continue; const t = a / r.len; h = Math.max(h, r.h * t * t * (1.6 - .6 * t)); }
  return h;
}
const inXEdge = dx => Math.abs(dx) - R, inZEdge = dz => Math.abs(dz) - R;
export const inWater = (x, z) => (x > canal[0] && x < canal[1] && z > NORTH && z < SOUTH && Math.abs(z - az[nearZ(z)]) > R) || x > SHORE;
export function onRoad(x, z) { return (Math.abs(x - ax[nearX(x)]) <= R && z > NORTH && z < SOUTH) || (Math.abs(z - az[nearZ(z)]) <= R && x > WEST && x < EAST); }
// How wet the ground is here: 0 dry, .5 damp, 1 a puddle. Exactly the same sum as the shader below, so the splash happens where you see the water.
export function puddle(x, z) {
  if (!U.uWet.value) return 0; const n = PUD.n, k = n / PUD.scale, u = x * k - .5, v = z * k - .5, xi = Math.floor(u), zi = Math.floor(v), fx = u - xi, fz = v - zi, g = (a, b) => PUD.data[((b & (n - 1)) * n + (a & (n - 1))) * 4 + 3] / 255;
  const p = lerp(lerp(g(xi, zi), g(xi + 1, zi), fx), lerp(g(xi, zi + 1), g(xi + 1, zi + 1), fx), fz); let e = 0;
  if (x > CX0 && x < CX1) return 0;
  const dx = Math.abs(x - ax[nearX(x)]), dz = Math.abs(z - az[nearZ(z)]); if (dx > R && dz > R) return 0;
  if (dx > R || dz > R) { const a = Math.min(dx, dz); e = sstep(5.5, 9, a) * .13; }
  return sstep(.585, .625, p + e);
}

// ===== Things that don't move: boxes and posts, in a grid so each car only checks what's beside it
const G = 24, grid = new Map(), key = (a, b) => a * 4096 + b;
export const boxes = [], posts = [];
function put(o, x0, z0, x1, z1) { for (let a = Math.floor(x0 / G); a <= Math.floor(x1 / G); a++) for (let b = Math.floor(z0 / G); b <= Math.floor(z1 / G); b++) { const k = key(a, b); let c = grid.get(k); if (!c) grid.set(k, c = { b: [], p: [] }); (o.r !== undefined ? c.p : c.b).push(o); } }
export function addBox(x0, z0, x1, z1, h, y = 0) { const b = { x0, z0, x1, z1, h, y }; boxes.push(b); put(b, x0, z0, x1, z1); return b; }
export function addPost(x, z, r, h, o = {}) { const p = { x, z, r, h, y: groundH(x, z), ...o }; posts.push(p); put(p, x - r, z - r, x + r, z + r); return p; }
let stamp = 0;
export function nearby(x, z, rad, fb, fp) { stamp++; for (let a = Math.floor((x - rad) / G); a <= Math.floor((x + rad) / G); a++) for (let b = Math.floor((z - rad) / G); b <= Math.floor((z + rad) / G); b++) { const c = grid.get(key(a, b)); if (!c) continue; if (fb) for (const o of c.b) if (o.s !== stamp) { o.s = stamp; if (o.x1 > x - rad && o.x0 < x + rad && o.z1 > z - rad && o.z0 < z + rad) fb(o); } if (fp) for (const o of c.p) if (!o.gone && o.s !== stamp) { o.s = stamp; if (Math.abs(o.x - x) < rad + o.r && Math.abs(o.z - z) < rad + o.r) fp(o); } } }
// The first wall along a line (for the camera, and for whether a cop can see you)
export function rayWalls(x, y, z, dx, dy, dz, len) { let best = len; const n = Math.ceil(len / 12), seen = new Set(); for (let i = 0; i <= n; i++) nearby(x + dx * len * i / n, z + dz * len * i / n, 7, b => { if (seen.has(b)) return; seen.add(b); let t0 = 0, t1 = best; for (const [o, d, a, c] of [[x, dx, b.x0, b.x1], [y, dy, b.y, b.y + b.h], [z, dz, b.z0, b.z1]]) { if (Math.abs(d) < 1e-6) { if (o < a || o > c) return; continue; } let p = (a - o) / d, q = (c - o) / d; if (p > q) [p, q] = [q, p]; if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 > t1) return; } if (t0 < best) best = t0; }); return best; }

// ===== What stands where
export const poles = [];
export const buildings = [], props = {}, paths = [], spots = [], park = spots;   // props: name -> [x, y, z, turn, scale, tint]
export const prop = (n, x, z, a = 0, s = 1, y = groundH(x, z), t = 0) => { if (inWay(x, z)) return -1; (props[n] ||= []).push([x, y, z, a, s, t]); return props[n].length - 1; };
const mid = [ax[8] + 30, az[6] + 30];
function styleFor(i, j, rr) {
  const d = Math.hypot((ax[clamp(i, 0, NX)] - mid[0]) / 95, (az[clamp(j, 0, NZ)] - mid[1]) / 85);
  if (i < CANAL) return [rr.pick(['ware', 'ware', 'brick', 'shop', 'ware']), 1 + rr.i(3)];
  if (i >= NX - 1) return [rr.pick(['deco', 'deco', 'apart', 'deco']), 5 + rr.i(9)];
  if (d < 2.3) return [rr.pick(['glass', 'glass', 'glass', 'concrete', 'glass']), Math.round(lerp(46, 18, d / 2.3) * rr.r(.6, 1.15))];
  if (d < 3.6) return [rr.pick(['concrete', 'glass', 'apart', 'brick', 'deco']), 7 + rr.i(12)];
  return [rr.pick(['brick', 'brick', 'apart', 'shop', 'deco', 'brick']), 2 + rr.i(5)];
}
function addBuilding(i, j, x0, z0, x1, z1, blind, st, fl) {
  if (x1 - x0 < 5 || z1 - z0 < 5) return; const b = { i, j, x0, z0, x1, z1, blind, style: st, floors: Math.max(st === 'shop' || st === 'ware' ? 1 : 3, fl), seed: buildings.length + 101 }; buildings.push(b); return b;
}
function fill(i, j, x0, z0, x1, z1, rr) {
  const w = x1 - x0, d = z1 - z0, [s0] = styleFor(i, j, rr);
  if (s0 === 'glass' || s0 === 'concrete') { // towers, with space round them
    const nx = w > 56 ? 2 : 1, nz = d > 50 ? 2 : 1, g = 5; for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const [s, f] = styleFor(i, j, rr), p = rr.r(0, 2.5); addBuilding(i, j, x0 + a * (w + g) / nx + p, z0 + b * (d + g) / nz + p, x0 + (a + 1) * (w + g) / nx - g - p, z0 + (b + 1) * (d + g) / nz - g - p, 0, s, f); } return;
  }
  const alley = d > 44 ? 5.5 : 0, rows = alley ? 2 : 1, rd = (d - alley) / rows; // two rows of neighbours, back to back, with an alley
  for (let r = 0; r < rows; r++) { let x = x0; const z = z0 + r * (rd + alley); while (x < x1 - 5) { const [s, f] = styleFor(i, j, rr); let lw = s === 'ware' ? rr.r(24, 40) : s === 'shop' ? rr.r(12, 20) : rr.r(13, 24); if (x1 - (x + lw) < 11) lw = x1 - x; const first = x === x0, last = x + lw >= x1 - .01; addBuilding(i, j, x, z + (rr.b(.3) ? rr.r(0, 1.2) : 0), x + lw, z + rd, (last ? 0 : 2) | (first ? 0 : 8) | (alley ? (r === 0 ? 1 : 4) : 0), s, f); x += lw; } }
  if (alley) for (let k = 0; k < 4; k++) prop(rr.pick(['dumpster', 'crates', 'bin']), rr.r(x0 + 4, x1 - 4), z0 + rd + rr.r(1.2, 4), rr.i(4) * Math.PI / 2);
}
// A clear run-up, and a clear landing: nothing is planted in the way of a ramp
const inWay = (x, z, m = 1.6) => ramps.some(r => { const px = x - r.x, pz = z - r.z, a = px * r.dx + pz * r.dz, b = Math.abs(px * r.dz - pz * r.dx); return a > -(r.run || 4) && a < r.len + (r.land || 10) && b < r.w / 2 + m; });
export function plan() {
  const street = (i, j, d, s) => { const [fx, fz] = DIR[d]; ramps.push({ x: ax[i] + fx * (R + s) - fz * 5.35, z: az[j] + fz * (R + s) + fx * 5.35, dx: fx, dz: fz, len: 9, w: 3.9, h: 1.75 }); shut.add(i + ',' + j + ',' + d); };
  street(6, 9, 1, 14); street(9, 5, 0, 16); street(11, 8, 3, 14); street(8, 12, 2, 18); street(2, 11, 3, 14); street(5, 2, 0, 16); street(12, 3, 1, 14); street(10, 7, 2, 18);
  for (const [j, d] of [[4, 1], [9, -1], [11, 1]]) ramps.push({ x: EAST + PROM + 21, z: az[j] + 20, dx: 0, dz: d, len: 11, w: 5, h: 2.5, run: 40, land: 45 });
  { const z = (az[4] + az[5]) / 2; ramps.push({ x: canal[0] - 10, z, dx: 1, dz: 0, len: 10, w: 6.4, h: 3, run: 75, land: 75, canal: true }); shut.add('3,5,3'); }
  for (let i = -1; i <= NX; i++) for (let j = -1; j <= NZ; j++) {
    const k = kindOf(i, j), rr = rng(i * 131 + j * 17 + 900);
    if (k === 'ring') { if (i === NX) continue; const x0 = i < 0 ? WEST - RING : bx(i)[0], x1 = i < 0 ? WEST : i === NX - 1 && (j < 0 || j >= NZ) ? EAST + 20 : bx(i)[1] + 2 * R, z0 = j < 0 ? NORTH - RING : j >= NZ ? SOUTH : bz(j)[0], z1 = j < 0 ? NORTH : j >= NZ ? SOUTH + RING : bz(j)[1] + 2 * R; if (i < 0 && (j < 0 || j >= NZ)) { addBuilding(i, j, x0, z0, x1 - (0), z1, 0, 'ware', 1); continue; } if (i === CANAL) { addBuilding(i, j, x0, j < 0 ? z0 : z0 + SW, x1, j < 0 ? z1 - SW : z1, 0, 'concrete', 9); continue; } const [s, f] = styleFor(clamp(i, 0, NX - 1), clamp(j, 0, NZ - 1), rr); const h = i < 0; const st = s === 'shop' ? 'brick' : s; const n = Math.max(1, Math.round((h ? z1 - z0 : x1 - x0) / 27)); for (let q = 0; q < n; q++) { const a = q / n, b = (q + 1) / n; h ? addBuilding(i, j, x0, lerp(z0, z1, a), x1 - SW, lerp(z0, z1, b), 5, st, f + rr.i(4)) : addBuilding(i, j, lerp(x0, x1, a), j < 0 ? z0 : z0 + SW, lerp(x0, x1, b), j < 0 ? z1 - SW : z1, 10, st, f + rr.i(4)); } continue; }
    const [x0, x1] = bx(i), [z0, z1] = bz(j), X0 = x0 + SW, X1 = x1 - SW, Z0 = z0 + SW, Z1 = z1 - SW, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (k === 'build') fill(i, j, X0, Z0, X1, Z1, rr);
    if (k === 'park' || k === 'plaza') { for (let q = 0; q < 26; q++) { const x = rr.r(X0 + 2, X1 - 2), z = rr.r(Z0 + 2, Z1 - 2); if (Math.hypot(x - cx, z - cz) < 13 || Math.abs(x - cx) < 3 || Math.abs(z - cz) < 3) continue; prop(k === 'plaza' || rr.b(.35) ? 'palm' : 'tree', x, z, rr() * TAU, rr.r(.85, 1.35)); } prop('fountain', cx, cz); for (let q = 0; q < 8; q++) { const a = q / 8 * TAU + .39; prop('bench', cx + Math.cos(a) * 10, cz + Math.sin(a) * 10, -a - Math.PI / 2); } }
    if (k === 'lot') { const spots = { push: s => inWay(s[0], s[1], 3.4) || park.push(s) }; for (let q = 0; q < 2; q++) for (let x = X0 + 3; x < X1 - 3; x += 2.9) if (rr.b(.62)) spots.push([x, q ? Z1 - 4 : Z0 + 4, q ? Math.PI : 0]); if (Z1 - Z0 > 34) for (let x = X0 + 6; x < X1 - 6; x += 2.9) if (rr.b(.5)) spots.push([x, cz, rr.b(.5) ? 0 : Math.PI]); }
    if (k === 'fuel') { addBuilding(i, j, X0, Z0, X0 + 16, Z0 + 11, 0, 'shop', 1); for (const a of [-7, 0, 7]) for (const b of [-3.6, 3.6]) prop('pump', cx + 8 + a, cz + 4 + b, 0); fuel.push([cx + 8, cz + 4]); fill(i, j, X0, Z0 + 26, X0 + 17, Z1, rr); }
    if (k === 'yard') { for (let q = 0; q < 26; q++) { const a = rr.i(5), b = rr.i(3), x = X0 + 5 + a * (X1 - X0 - 10) / 4, z = Z0 + 6 + b * (Z1 - Z0 - 12) / 2; const s = stacks.find(s => s.x === x && s.z === z); if (s) { if (s.n < 3) { s.n++; s.c.push(rr.i(8)); } } else stacks.push({ i, j, x, z, n: 1, c: [rr.i(8)] }); } }
    // Along every kerb: lamps, trees, and the usual clutter
    if (k !== 'canal') {
      const P = [[x0, z1, 1, 0, x1 - x0, 0, 1], [x1, z1, 0, -1, z1 - z0, 1, 0], [x1, z0, -1, 0, x1 - x0, 0, -1], [x0, z0, 0, 1, z1 - z0, -1, 0]];
      P.forEach(([px, pz, tx, tz, len, nx, nz], s) => {
        let n = 0; for (let u = 9; u < len - 8; u += 7.2, n++) { const x = px + tx * u - nx * .95, z = pz + tz * u - nz * .95, a = Math.atan2(nx, nz); if (n % 4 === 1) { if (i >= 0 && i < CANAL && s % 2) { if (prop('pole', x, z, a) >= 0) poles.push({ i, s, x, z }); } else prop('lamp', x, z, a); } else if (n % 4 === 3 || rr.b(.25)) prop(i >= NX - 2 || rr.b(.12) ? 'palm' : 'tree', x, z, rr() * TAU, rr.r(.75, 1.15)), hash(x * 3 | 0, z | 0) < .7 && prop('shrub', x + tx * 1.1, z + tz * 1.1, hash(x | 0, z | 0) * TAU, .6 + hash(z | 0, x | 0) * .4); else { const c = rr(); if (c < .16) prop('hydrant', x, z, a); else if (c < .36) prop('bin', x, z, a); else if (c < .5) prop('bench', x - nx * .3, z - nz * .3, a + Math.PI); else if (c < .62) prop('mail', x, z, a); else if (c < .74) prop('news', x, z, a); else if (c < .8 && i > CANAL) prop('shelter', x - nx * 1.0, z - nz * 1.0, a); else if (c < .9) prop('planter', x, z, a); } }
      });
      const m = 2.7; paths.push({ p: [[x0 + m, z0 + m], [x1 - m, z0 + m], [x1 - m, z1 - m], [x0 + m, z1 - m]], loop: true, i, j });
      if (k === 'build' && i > CANAL && rr.b(.5)) for (let q = 0; q < 3; q++) prop('cafe', x0 + SW - .9 + 0, rr.r(z0 + 12, z1 - 12), 0);
    } else for (const [x, s] of [[x0 + SW / 2, -1], [x1 - SW / 2, 1]]) { for (let z = z0 + 6; z < z1 - 4; z += 8) prop((z | 0) % 3 ? 'tree' : 'lamp', x + s * 1.0, z, s < 0 ? -Math.PI / 2 : Math.PI / 2, .8); if (!ramps.some(r => r.canal && r.z > z0 && r.z < z1)) paths.push({ p: [[x - s * .5, z0 + 2], [x - s * .5, z1 - 2]], loop: false, i, j }); }
  }
  // The promenade and the beach
  for (let z = NORTH + 6; z < SOUTH - 6; z += 9) { prop('palm', EAST + 1.4, z, hash(z | 0) * TAU, 1.02 + hash(z | 0, 2) * .55); for (const o of [1.7, 3.2, 4.7, 6.2, 7.5]) if (hash(z | 0, o * 10 | 0) < .78 && Math.abs(z + o - az[7] - 34) > 9) prop('shrub', EAST + 1.35 + hash(z | 0, 50 + o) * .3, z + o, hash(z | 0, 60 + o) * TAU, .75 + hash(z | 0, 70 + o) * .55); if ((z / 9 | 0) % 3 === 0) prop('lamp', EAST + PROM - .8, z + 4, Math.PI / 2 * -1); if (hash(z | 0, 4) < .4) prop('bench', EAST + PROM - 2, z, Math.PI / 2); if (hash(z | 0, 5) < .8) { const x = EAST + PROM + 8 + hash(z | 0, 6) * 24; prop('parasol', x, z, hash(z | 0, 7) * 6, 1, groundH(x, z)); } for (let q = 0; q < 3; q++) { const e = hash(z | 0, 80 + q); if (e < .55) { const x = EAST + PROM + 6 + hash(z | 0, 90 + q) * 30, zz = z + hash(z | 0, 95 + q) * 8 - 4; prop(['towel', 'towelB', 'loungers'][e * 30 % 3 | 0], x, zz, hash(z | 0, 99 + q) * TAU, 1, groundH(x, zz)); } } if ((z / 9 | 0) % 11 === 5) prop('tower', EAST + PROM + 20, z, 0, 1, groundH(EAST + PROM + 20, z)); }
  paths.push({ p: [[EAST + 4.5, NORTH + 4], [EAST + 4.5, SOUTH - 4]], loop: false, i: NX, j: -1 }, { p: [[EAST + 6.6, NORTH + 4], [EAST + 6.6, SOUTH - 4]], loop: false, i: NX, j: -1 });
  paths.splice(-2, 0, { p: [[SHORE - 7, NORTH + 4], [SHORE - 7, SOUTH - 4]], loop: false, i: NX, j: -1 });
  // Traffic signals: one for each way in, on the far corner
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) for (let d = 0; d < 4; d++) { const [fx, fz] = DIR[d], pi = i - fx, pj = j - fz; if (pi < 0 || pj < 0 || pi > NX || pj > NZ) continue; const rx = -fz, rz = fx, x = ax[i] + fx * (R + 1) + rx * (R + 1), z = az[j] + fz * (R + 1) + rz * (R + 1), id = prop('signal', x, z, Math.atan2(-fx, -fz)); signals.push({ i, j, d, x, z, id }); }
  // What you can crash into
  for (const b of buildings) addBox(b.x0, b.z0, b.x1, b.z1, 90);
  for (const s of stacks) addBox(s.x - 6.1, s.z - 1.25, s.x + 6.1, s.z + 1.25, s.n * 2.6);
  for (let j = 0; j <= NZ; j++) { const z = az[j]; for (const s of [-1, 1]) addBox(CX0 - 1, z + s * R - (s > 0 ? .1 : .2), CX1 + 1, z + s * R + (s > 0 ? .2 : .1), 2.4); }
  addBox(EAST - 4, NORTH - 6, SHORE + 60, NORTH - 2, 6); addBox(EAST - 4, SOUTH + 2, SHORE + 60, SOUTH + 6, 6);
}
export const signals = [], fuel = [], stacks = [];
export const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // east, south, west, north

// The ramps themselves: a boarded deck on a timber frame, with a striped lip
export function buildRamps(B) {
  const wood = [KC.wood || hex(0x9a6a3c), hex(0xa87a48), hex(0x8b5f36)], yel = hex(0xf0a81e), blk = hex(0x17181b), wht = hex(0xf2eee4), red = hex(0xd23f22);
  for (const r of ramps) {
    const lx = -r.dz, lz = r.dx, w = r.w / 2, N = 18, H = t => r.h * t * t * (1.6 - .6 * t), g0 = groundH(r.x - r.dx, r.z - r.dz), P = (t, s, y) => [r.x + r.dx * r.len * t + lx * s, y, r.z + r.dz * r.len * t + lz * s], top = t => Math.max(H(t), g0 + .01) + .015, base = t => { const q = P(t, 0, 0); return inWater(q[0], q[2]) ? 0 : 0; };
    for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, a = H(t0), b = H(t1), l = Math.hypot(b - a, r.len / N), n = [-r.dx * (b - a) / l, r.len / N / l, -r.dz * (b - a) / l], lip = i >= N - 2, gap = .012; if (lip) for (let k = 0; k < 8; k++) { const s0 = -w + r.w * k / 8, s1 = -w + r.w * (k + 1) / 8; B.quad(P(t0, s1, top(t0)), P(t0, s0, top(t0)), P(t1, s0, top(t1)), P(t1, s1, top(t1)), n, (k + i) % 2 ? yel : blk, .6); } else B.quad(P(t0 + gap / 2, w, top(t0)), P(t0 + gap / 2, -w, top(t0)), P(t1 - gap / 2, -w, top(t1)), P(t1 - gap / 2, w, top(t1)), n, wood[(i * 7 + 3) % 3], .85); }
    for (const s of [-1, 1]) { const n = [lx * s, 0, lz * s]; for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, A = P(t0, w * s, base(t0) - .3), D = P(t1, w * s, base(t1) - .3), C = P(t1, w * s, top(t1)), E = P(t0, w * s, top(t0)), c = i % 4 < 2 ? wht : red; s > 0 ? B.quad(A, D, C, E, n, c, .7) : B.quad(D, A, E, C, n, c, .7); } }
    { const n = [r.dx, 0, r.dz], A = P(1, w, -.3), D = P(1, -w, -.3), C = P(1, -w, top(1)), E = P(1, w, top(1)); B.quad(D, A, E, C, n, wood[2], .9); B.quad(A, D, C, E, [-n[0], 0, -n[2]], wood[2], .9); for (const s of [-w + .1, 0, w - .1]) B.rod(P(1.004, s, -.3), P(1.004, s, r.h), .07, 6, wood[1], .9); }
  }
}
// ===== The look of all that stone, brick and glass
export function cityMaterial(fac, o = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...o.mat });
  return patch(m, {
    uniforms: { uFA: { value: fac.a }, uFB: { value: fac.b } },
    vPars: `attribute vec4 aCol; attribute vec4 aLay; varying vec4 vCol; flat varying vec4 vLay; varying vec2 vU;${o.vPars || ''}`,
    vMain: `vCol = aCol; vLay = aLay; vU = uv;${o.vMain || ''}`,
    fPars: `precision highp sampler2DArray; uniform sampler2DArray uFA, uFB; varying vec4 vCol; flat varying vec4 vLay; varying vec2 vU; ${o.fPars || ''}
      float hq(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 room(vec2 uv, vec3 V, vec3 N, vec3 T, float seed, out float blind){
        vec2 id = floor(uv), f = fract(uv); float h = hq(id + seed), h2 = hq(id * 1.7 + seed + 3.1); vec3 d = vec3(dot(V, T) / 3.4, V.y / 3.3, max(-dot(V, N), .04) / 4.6);
        vec3 t = (step(vec3(0.), d) - vec3(f, 0.)) / (d + sign(d) * 1e-4 + 1e-6); float k = min(t.x, min(t.y, t.z)); vec3 p = vec3(f, 0.) + d * k;
        vec3 wl = mix(vec3(.34,.28,.22), vec3(.22,.27,.30), h2) * (.6 + .5 * h); vec3 c = k == t.y ? (d.y > 0. ? vec3(.36) : vec3(.12,.085,.06)) : wl;
        if (k == t.z) { float fr = step(.2, fract(h * 7.)) * step(abs(p.x - .5), .22) * step(abs(p.y - .55), .14); c = mix(c, vec3(.35,.18,.10) * (1. + h), fr); float fu = step(p.y, .18 + .2 * hq(id + 9.)) * step(abs(p.x - h), .3); c = mix(c, vec3(.07,.06,.055), fu); }
        c *= mix(1.15, .28, p.z); float lit = step(.80, h); c = mix(c * .32, c * vec3(2.6, 1.75, .95) + vec3(.10,.06,.02), lit);
        blind = step(.55, h2) * step(1. - .75 * fract(h2 * 9.), f.y); return c; }`,
    fMap: `vec3 tint = vCol.rgb * vCol.rgb; float lay = vLay.x, rgh = vCol.a, mtl = vLay.w / 255., gls = 0.; vec3 emi = vec3(0.), nT = vec3(0., 0., 1.); vec3 Nw = normalize(vWN), Vw = normalize(vWP - cameraPosition);
      vec3 T = abs(Nw.y) > .9 ? vec3(1., 0., 0.) : normalize(cross(vec3(0., 1., 0.), Nw));
      ${o.fFade || ''}
      if (lay < 200.) {
        vec4 A = texture(uFA, vec3(vU, lay)), B = texture(uFB, vec3(vU, lay)); diffuseColor.rgb = A.rgb * mix(vec3(1.), tint, A.a); rgh = B.b; if (lay > 27.5) { float fk = step(.035, fract(sin(floor(uTime * 9.) + vLay.y) * 43.7)); emi = A.rgb * A.rgb * 5.5 * mix(.25, 1., fk); } gls = smoothstep(.4, .6, B.a); nT.xy = (B.rg * 2. - 1.) * 1.6;
        if (gls > .01) { float bl; vec3 rm = room(vU, Vw, Nw, T, vLay.y, bl); vec3 cur = mix(vec3(.62,.55,.46), vec3(.40,.44,.48), hq(floor(vU) + 5.)) * (.85 + .15 * step(.5, fract(vU.y * 22.)));
          vec3 gt = mix(vec3(.20,.235,.26), tint * .36, .5); diffuseColor.rgb = mix(diffuseColor.rgb, gt, gls); mtl = gls; emi = rm * .55 * gls * (1. - bl); 
          diffuseColor.rgb = mix(diffuseColor.rgb, cur * .62, bl * gls * .8); mtl = mix(mtl, .12, bl * gls); rgh = mix(rgh, .28, bl * gls); float wob = texture2D(uNoise, vWP.xz * .021 + vWP.y * .027).r - .5; nT.xy += wob * .05 * gls; }
      } else diffuseColor.rgb = tint;
      vec4 n1 = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y * 1.3) * .031), n2 = texture2D(uNoise, vec2((vWP.x + vWP.z) * .23, vWP.y * .017));
      diffuseColor.rgb *= mix(1., (.80 + .40 * n1.r) * (.86 + .24 * n2.r), (1. - gls) * step(abs(Nw.y), .9)); diffuseColor.rgb *= mix(vec3(1.), vec3(.62,.58,.54), (1. - gls) * (1. - smoothstep(.0, 1.3, vWP.y - .1)) * n1.r);
      float cav = mix(.42, 1., smoothstep(-1., 17., vWP.y));${o.fMap || ''}`,
    fRough: 'roughnessFactor = clamp(rgh, .04, 1.);', fMetal: 'metalnessFactor = mtl;',
    fNormal: 'if (lay < 200.) { vec3 Bt = cross(Nw, T); normal = normalize((viewMatrix * vec4(normalize(T * nT.x + Bt * nT.y + Nw), 0.)).xyz); }',
    fEmis: 'totalEmissiveRadiance += emi;', fAO: 'reflectedLight.indirectDiffuse *= cav; reflectedLight.indirectSpecular *= mix(cav, 1., .35 + .4 * gls);',
    after: o.after,
  });
}
// Shell and detail for a list of buildings
export function buildShell(list) { const S = new Buf(4096); for (const b of list) b.top = STYLES[b.style](S, NUL, b, rng(b.seed)); return S; }
export function buildDetail(D, b) { STYLES[b.style](NUL, D, b, rng(b.seed)); }
export function extraShells(S, i, j) { // things on a block that aren't buildings
  const k = kindOf(i, j); if (k === 'fuel') { const [x0] = bx(i), [z0, z1] = bz(j), cx = (x0 + bx(i)[1]) / 2 + 8, cz = (z0 + z1) / 2 + 4, t = hex(0xe9b54a); S.box(cx - 12, 5, cz - 8, cx + 12, 5.9, cz + 8, KC.white, .5); S.box(cx - 12.1, 5.3, cz - 8.1, cx + 12.1, 5.6, cz + 8.1, t, .5); for (const a of [-8, 8]) for (const b of [-3.6, 3.6]) S.cyl(cx + a, .1, cz + b, 5, .22, .22, 10, KC.white, .4, .3, false); for (const b of [-3.6, 3.6]) S.box(cx - 9.5, .15, cz + b - .7, cx + 9.5, .32, cz + b + .7, KC.conc, .9); sign(S, { ox: cx - 12, oz: cz + 8.1, tx: 1, tz: 0, nx: 0, nz: 1, l: 24 }, 1, 6, 5.05, 5.85, .15, rng(3), 12); }
  const CC = [0xb5452c, 0x1f5f7a, 0x3f6b4a, 0xc98a2b, 0x7a2f2a, 0xa9adae, 0x274a72, 0xd0632b].map(hex);
  for (const s of stacks) if (s.i === i && s.j === j) for (let q = 0; q < s.n; q++) { const y = .12 + q * 2.6, c = CC[s.c[q]], x0 = s.x - 6.1, x1 = s.x + 6.1, z0 = s.z - 1.22, z1 = s.z + 1.22; for (const f of sides(rect(x0, z0, x1, z1))) S.quad([f.ox, y, f.oz], [f.ox + f.tx * f.l, y, f.oz + f.tz * f.l], [f.ox + f.tx * f.l, y + 2.55, f.oz + f.tz * f.l], [f.ox, y + 2.55, f.oz], [f.nx, 0, f.nz], c, .55, L.corr, [0, 0, f.l / 2.4, 1], 0); S.box(x0, y + 2.5, z0, x1, y + 2.56, z1, c, .6, 0, 'd'); }
  if (k === 'canal') { const [z0, z1] = bz(j), c = hex(0xa7a196); for (const [x, n] of [[canal[0], 1], [canal[1], -1]]) { S.quad(n > 0 ? [x, -5, z1] : [x, -5, z0], n > 0 ? [x, -5, z0] : [x, -5, z1], n > 0 ? [x, .15, z0] : [x, .15, z1], n > 0 ? [x, .15, z1] : [x, .15, z0], [n, 0, 0], c, .9, L.concrete, [0, 0, (z1 - z0) / 4, 1.3], 4); S.box(n > 0 ? x - .35 : x, .1, z0, n > 0 ? x : x + .35, .42, z1, c, .85, 0, 'd'); } }
  if (i === CANAL && j >= 0 && j <= NZ) { const z = az[j], c = hex(0xc4bba8), n = 10; for (const s of [-1, 1]) { for (let q = 0; q < n; q++) { const a = lerp(CX0 - 1, CX1 + 1, q / n), b = lerp(CX0 - 1, CX1 + 1, (q + 1) / n), ha = hump(a), hb = hump(b), zz = z + s * R, zi = zz - s * .22, face = (Z, dir, lo, hi) => { const A = [a, ha + lo, Z], B = [b, hb + lo, Z], C = [b, hb + hi, Z], D = [a, ha + hi, Z]; dir > 0 ? S.quad(A, B, C, D, [0, 0, 1], c, .85) : S.quad(B, A, D, C, [0, 0, -1], c, .85); }; face(zz, s, -1.0, 1.0); face(zi, -s, 0, 1.0); const p = [a, ha + 1, Math.max(zz, zi)], r = [b, hb + 1, Math.max(zz, zi)], u = [b, hb + 1, Math.min(zz, zi)], v = [a, ha + 1, Math.min(zz, zi)]; S.quad(p, r, u, v, [0, 1, 0], c, .85); if (q % 3 === 0) S.box(a - .2, ha, Math.min(zz, zi) - .06, a + .2, ha + 1.25, Math.max(zz, zi) + .06, c, .85); } S.quad([CX0, WATER - 3, z + s * (R - .4)], [CX1, WATER - 3, z + s * (R - .4)], [CX1, .2, z + s * (R - .4)], [CX0, .2, z + s * (R - .4)], [0, 0, s], hex(0x3a3733), .9); } }
}

// ===== The ground: tarmac with its own paint, kerbs, paving, grass, sand. One mesh per 3 by 3 blocks. aG = (across, along, length, what it is)
class GBuf { constructor() { this.p = []; this.n = []; this.g = []; this.i = []; } quad(a, b, c, d, n, ga, gb, gc, gd) { const k = this.p.length / 3; for (const [v, g] of [[a, ga], [b, gb], [c, gc], [d, gd]]) { this.p.push(...v); this.n.push(...n); this.g.push(...g); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(this.g, 4)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g; } }
const UP = [0, 1, 0];
export function buildGround(i0, i1, j0, j1) {
  const B = new GBuf(), flat = (x0, z0, x1, z1, y, k, L = 0) => B.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], UP, [x0, z1, L, k], [x1, z1, L, k], [x1, z0, L, k], [x0, z0, L, k]);
  const curb = (x0, z0, x1, z1, y = CURB) => { const e = .16; for (const f of sides(rect(x0, z0, x1, z1))) { const a = [f.ox, f.oz], b = [f.ox + f.tx * f.l, f.oz + f.tz * f.l], g = [0, 0, 0, 3]; B.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0] - f.nx * .03, y, b[1] - f.nz * .03], [a[0] - f.nx * .03, y, a[1] - f.nz * .03], [f.nx, .2, f.nz], g, g, g, g); B.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0] - f.nx * e, y + .002, b[1] - f.nz * e], [a[0] - f.nx * e, y + .002, a[1] - f.nz * e], UP, g, g, g, g); } };
  for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
    if (i >= 0 && j >= 0 && i <= NX && j <= NZ) {
      flat(ax[i] - R, az[j] - R, ax[i] + R, az[j] + R, 0, 1);
      if (i < NX) { const [x0, x1] = bx(i), z = az[j], L = x1 - x0, n = i === CANAL ? 16 : 1, k = i === CANAL ? .4 : 0; for (let q = 0; q < n; q++) { const a = lerp(x0, x1, q / n), b = lerp(x0, x1, (q + 1) / n), ha = n > 1 ? hump(a) : 0, hb = n > 1 ? hump(b) : 0, W = n > 1 ? 7.1 : R, nn = [-(hb - ha), b - a, 0], l = Math.hypot(...nn); B.quad([a, ha, z + W], [b, hb, z + W], [b, hb, z - W], [a, ha, z - W], nn.map(v => v / l), [W, a - x0, L, k], [W, b - x0, L, k], [-W, b - x0, L, k], [-W, a - x0, L, k]); if (n > 1) for (const s of [-1, 1]) { const zi = z + s * W, zo = z + s * R, g = [0, 0, 0, 2], h = CURB; const z1 = Math.max(zi, zo), z0 = Math.min(zi, zo); B.quad([a, ha + h, z1], [b, hb + h, z1], [b, hb + h, z0], [a, ha + h, z0], UP, [a, z1, 0, 2], [b, z1, 0, 2], [b, z0, 0, 2], [a, z0, 0, 2]); s > 0 ? B.quad([b, hb, zi], [a, ha, zi], [a, ha + h, zi], [b, hb + h, zi], [0, 0, -1], [0, 0, 0, 3], [0, 0, 0, 3], [0, 0, 0, 3], [0, 0, 0, 3]) : B.quad([a, ha, zi], [b, hb, zi], [b, hb + h, zi], [a, ha + h, zi], [0, 0, 1], [0, 0, 0, 3], [0, 0, 0, 3], [0, 0, 0, 3], [0, 0, 0, 3]); } } }
      if (j < NZ) { const [z0, z1] = bz(j), x = ax[i], L = z1 - z0; B.quad([x - R, 0, z1], [x + R, 0, z1], [x + R, 0, z0], [x - R, 0, z0], UP, [R, L, L, 0], [-R, L, L, 0], [-R, 0, L, 0], [R, 0, L, 0]); }
    }
    const k = kindOf(i, j); if (k === 'ring') continue; const [x0, x1] = bx(i), [z0, z1] = bz(j), X0 = x0 + SW, X1 = x1 - SW, Z0 = z0 + SW, Z1 = z1 - SW, y = CURB, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (k === 'canal') { curb(x0, z0, X0, z1); curb(X1, z0, x1, z1); flat(x0 + .16, z0 + .16, X0, z1 - .16, y, 2); flat(X1, z0 + .16, x1 - .16, z1 - .16, y, 2); continue; }
    curb(x0, z0, x1, z1); const e = .16; flat(x0 + e, z0 + e, x1 - e, Z0, y, 2); flat(x0 + e, Z1, x1 - e, z1 - e, y, 2); flat(x0 + e, Z0, X0, Z1, y, 2); flat(X1, Z0, x1 - e, Z1, y, 2);
    if (k === 'park') { for (const [a, b, c, d] of [[X0, Z0, cx - 1.6, cz - 1.6], [cx + 1.6, Z0, X1, cz - 1.6], [X0, cz + 1.6, cx - 1.6, Z1], [cx + 1.6, cz + 1.6, X1, Z1]]) flat(a, b, c, d, y, 4); flat(cx - 1.6, Z0, cx + 1.6, Z1, y, 5); flat(X0, cz - 1.6, cx - 1.6, cz + 1.6, y, 5); flat(cx + 1.6, cz - 1.6, X1, cz + 1.6, y, 5); }
    else flat(X0, Z0, X1, Z1, y, k === 'plaza' ? 9 : k === 'lot' ? 7 : k === 'yard' ? 8 : k === 'fuel' ? 8 : 5);
  }
  return B.geo();
}
export function buildEdges() { // ring pavement, promenade and beach
  const B = new GBuf(), flat = (x0, z0, x1, z1, y0, y1, k, n = 1) => { for (let q = 0; q < n; q++) { const a = lerp(x0, x1, q / n), b = lerp(x0, x1, (q + 1) / n), ha = lerp(y0, y1, q / n), hb = lerp(y0, y1, (q + 1) / n); B.quad([a, ha, z1], [b, hb, z1], [b, hb, z0], [a, ha, z0], UP, [a, z1, 0, k], [b, z1, 0, k], [b, z0, 0, k], [a, z0, 0, k]); } }, g = [0, 0, 0, 3];
  flat(WEST - RING, NORTH - RING, WEST, SOUTH + RING, CURB, CURB, 2); flat(WEST, NORTH - RING, EAST, NORTH, CURB, CURB, 2); flat(WEST, SOUTH, EAST, SOUTH + RING, CURB, CURB, 2);
  B.quad([WEST, 0, SOUTH], [WEST, 0, NORTH], [WEST, CURB, NORTH], [WEST, CURB, SOUTH], [1, 0, 0], g, g, g, g); B.quad([WEST, 0, NORTH], [EAST, 0, NORTH], [EAST, CURB, NORTH], [WEST, CURB, NORTH], [0, 0, 1], g, g, g, g); B.quad([EAST, 0, SOUTH], [WEST, 0, SOUTH], [WEST, CURB, SOUTH], [EAST, CURB, SOUTH], [0, 0, -1], g, g, g, g); B.quad([EAST, 0, NORTH - 2], [EAST, 0, SOUTH + 2], [EAST, CURB, SOUTH + 2], [EAST, CURB, NORTH - 2], [-1, 0, 0], g, g, g, g);
  flat(EAST, NORTH - RING, EAST + PROM, SOUTH + RING, CURB, CURB, 9); const x0 = EAST + PROM; flat(x0, NORTH - RING, SHORE, SOUTH + RING, groundH(x0 + .01, 0), groundH(SHORE, 0), 6, 4); flat(SHORE, NORTH - RING, SHORE + 40, SOUTH + RING, groundH(SHORE, 0), groundH(SHORE + 40, 0), 6, 3);
  return B.geo();
}
export function groundMaterial(waterN) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  return patch(m, {
    uniforms: { uWet: U.uWet, uRefl: U.uRefl, uReflM: U.uReflM, uReflOn: U.uReflOn, uWN: { value: waterN }, uSky: U.uSky },
    vPars: 'attribute vec4 aG; varying vec4 vG; varying vec4 vRP; uniform mat4 uReflM;', vMain: 'vG = aG;', vAfter: 'vRP = uReflM * vec4(vWP, 1.);',
    fPars: `varying vec4 vG; varying vec4 vRP; uniform float uWet, uReflOn; uniform sampler2D uRefl, uWN; uniform samplerCube uSky;
      float ln(float x, float w){ float a = fwidth(x) + 1e-4; return (1. - smoothstep(w - a * .5, w + a * .5, abs(x))) * min(1., w * 2.5 / a); }
      float bnd(float x, float a, float b){ float f = fwidth(x) + 1e-4; return smoothstep(a - f * .5, a + f * .5, x) * (1. - smoothstep(b - f * .5, b + f * .5, x)); }`,
    fMap: `float kind = floor(vG.w + .45), brg = step(.2, fract(vG.w)) * step(kind, .5); vec2 P = vWP.xz; float dist = length(vWP - cameraPosition), rgh = .9, wetK = 0., gN = 0.; vec3 c;
      vec4 nA = texture2D(uNoise, P * .0137), nB = texture2D(uNoise, P * .11), nC = texture2D(uNoise, P * .83); float near = 1. - smoothstep(25., 70., dist);
      float pn = texture2D(uNoise, P / ${PUD.scale.toFixed(1)}).a, edge = 0.;
      if (kind < 1.5) {
        float g = mix(.5, nC.g, near); c = vec3(.098,.094,.094) * (.72 + .5 * nA.r + .35 * (g - .5)); c = mix(c, vec3(.135,.127,.12), smoothstep(.55, .8, nB.r) * .5); rgh = .82 + .16 * g; gN = .30;
        float crack = 1. - texture2D(uNoise, P * .031).b; c *= 1. - .55 * crack * smoothstep(.45, .7, nA.r) * near;
        if (kind < .5) { float u = vG.x, v = vG.y, L = vG.z, au = abs(u), e = u > 0. ? L - v : v; edge = smoothstep(5.5, 9., au) * .13;
          c *= 1. - .16 * exp(-pow((mod(au - .3, 3.3) - 1.65) / .5, 2.)) * step(au, 6.9); c *= 1. + .12 * exp(-pow((abs(mod(au - .3, 3.3) - 1.65) - .85) / .25, 2.)) * step(au, 6.9);
          float ends = min(v, L - v), in_ = step(5.2, ends); vec3 yl = vec3(.78,.47,.06), wt = vec3(.74,.71,.66); float wear = .30 + .70 * smoothstep(.30, .52, nB.r * .5 + nC.g * .5);
          float y = (ln(au - .16, .055)) * in_; float w = ln(au - 3.6, .06) * in_ * max(step(ends, 17.), bnd(mod(v, 8.), 0., 3.)); w = max(w, ln(au - 6.95, .05) * in_ * (brg > .5 ? 1. : bnd(mod(v, 6.2), 0., 1.2)));
          w = max(w, bnd(e, 4.55, 5.05) * bnd(au, .3, 6.9)); w = max(w, bnd(ends, 1.0, 4.0) * bnd(mod(au + .35, 1.3), 0., .68) * step(au, 8.7));
          float s = e - 12., lx = min(abs(au - 1.95), abs(au - 5.25)); w = max(w, bnd(s, 0., 2.) * ln(lx, .09)); w = max(w, bnd(s, -.95, .1) * (1. - smoothstep(-.02, .02, lx - .42 * (s + .95))));
          c = mix(c, yl, y * wear); c = mix(c, wt, w * wear); rgh = mix(rgh, .55, max(y, w) * wear); float oil = exp(-pow((au - 5.25) / .5, 2.)) * smoothstep(26., 6., e) + exp(-pow((au - 1.95) / .5, 2.)) * smoothstep(20., 6., e); c *= 1. - .28 * clamp(oil, 0., 1.) * nB.r; }
        wetK = 1. - brg; }
      else if (kind < 2.5) { vec2 q = P / 1.45; vec2 f = abs(fract(q) - .5), w = fwidth(q); float j = 1. - (1. - smoothstep(.485 - w.x, .5, f.x)) * (1. - smoothstep(.485 - w.y, .5, f.y)); float id = fract(sin(dot(floor(q), vec2(12.98, 78.2))) * 4375.5); c = vec3(.36,.335,.30) * (.74 + .30 * nA.r + .18 * id + .22 * (nC.g - .5)); c *= 1. - .5 * j; c *= 1. - .35 * smoothstep(.6, .72, nB.r); rgh = .9; gN = .4; wetK = .22; }
      else if (kind < 3.5) { c = vec3(.40,.375,.34) * (.75 + .4 * nB.r); rgh = .85; }
      else if (kind < 4.5) { c = mix(vec3(.085,.125,.032), vec3(.17,.20,.055), nB.r) * (.7 + .6 * nC.g); c = mix(c, vec3(.22,.17,.08), smoothstep(.62, .78, nA.r) * .6); rgh = .96; gN = 1.6; }
      else if (kind < 5.5) { vec2 q = P / vec2(.62, .31); q.x += .5 * mod(floor(q.y), 2.); vec2 f = abs(fract(q) - .5), w = fwidth(q); float j = max(smoothstep(.47 - w.x, .5, f.x), smoothstep(.45 - w.y, .5, f.y)); float id = fract(sin(dot(floor(q), vec2(12.98, 78.2))) * 4375.5); c = mix(vec3(.30,.19,.14), vec3(.36,.28,.22), id) * (.75 + .4 * nA.r); c *= 1. - .45 * j * near; rgh = .86; gN = .3; wetK = .3; }
      else if (kind < 6.5) { c = vec3(.82,.66,.45) * (.84 + .22 * nB.r + .10 * (nC.g - .5)) * (1. - .10 * smoothstep(.45, .75, nA.r)); float wetS = smoothstep(${(SHORE - 9).toFixed(1)}, ${(SHORE - 1).toFixed(1)}, P.x + nA.r * 5.); c *= mix(1., .52, wetS); rgh = mix(.97, .32, wetS); gN = .85 * (1. - wetS * .7); }
      else if (kind < 7.5) { c = vec3(.085,.08,.08) * (.75 + .5 * nA.r + .3 * (nC.g - .5)); rgh = .88; gN = .5; wetK = .75; c = mix(c, vec3(.66,.63,.58), ln(mod(P.x, 2.9) - 1.45, .05) * .55 * nB.r * 1.6); }
      else if (kind < 8.5) { vec2 q = P / 4.; vec2 f = abs(fract(q) - .5), w = fwidth(q); float j = max(smoothstep(.49 - w.x, .5, f.x), smoothstep(.49 - w.y, .5, f.y)); c = vec3(.27,.255,.235) * (.7 + .45 * nA.r + .2 * (nC.g - .5)); c *= 1. - .5 * j; c = mix(c, c * .45, smoothstep(.62, .74, nB.r) * .6); rgh = .88; gN = .5; wetK = .6; }
      else { float wv = sin(P.y * 1.1 + sin(P.x * 1.15) * 1.5); float a = fwidth(wv) + .02; c = mix(vec3(.10,.095,.095), vec3(.60,.555,.49), smoothstep(-a, a, wv)); vec2 q = P * 9.; c *= .82 + .22 * nB.r + .16 * (fract(sin(dot(floor(q), vec2(12.98, 78.2))) * 4375.5) - .5) * near; rgh = .62; gN = .25; wetK = .25; }
      float ww = wetK * uWet, pud = smoothstep(.585, .625, pn + edge - (1. - wetK) * .16) * step(.01, ww), damp = smoothstep(.36, .60, pn + edge) * ww; 
      c *= mix(1., .50, max(damp, pud)); rgh = mix(rgh, mix(.60, .30, damp), step(.01, ww) * damp); rgh = mix(rgh, .045, pud); diffuseColor.rgb = c;
      float hN = nC.g + nB.g; vec2 dn = vec2(dFdx(hN), dFdy(hN)); float cav = .62 + .38 * smoothstep(${(EAST - 30).toFixed(1)}, ${(EAST + 14).toFixed(1)}, vWP.x);`,
    fRough: 'roughnessFactor = rgh;',
    fNormal: `{ vec3 Nw = normalize(vWN); vec2 g1 = vec2(texture2D(uNoise, P * .83 + vec2(.004, 0.)).g - nC.g, texture2D(uNoise, P * .83 + vec2(0., .004)).g - nC.g) * gN * near * 1.3 * (1. - pud);
      vec2 rp = (texture2D(uWN, P * .35 + uTime * vec2(.021, .013)).rg + texture2D(uWN, P * .21 - uTime * vec2(.015, .019)).rg - 1.) * .055 * pud; vec3 nn = normalize(Nw + vec3(-g1.x + rp.x, 0., -g1.y + rp.y)); normal = normalize((viewMatrix * vec4(nn, 0.)).xyz); }`,
    fMaps: `#include <lights_fragment_maps>
      { vec3 V = normalize(cameraPosition - vWP), nw = normalize((vec4(normal, 0.) * viewMatrix).xyz); float F = .025 + .975 * pow(abs(1. - max(dot(V, normalize(mix(vec3(0., 1., 0.), nw, .6))), 0.)), 5.); float shine = max(pud, damp * .55 * step(.01, ww));
        if (shine > .01) { vec3 rf; if (uReflOn > .5) { vec2 uv = vRP.xy / vRP.w + nw.xz * .35 * (1. - vec2(0., .5)); uv += (nC.g - .5) * .03 * (1. - pud); rf = textureLod(uRefl, uv, mix(3.2, 0., pud)).rgb; } else rf = textureLod(uSky, reflect(-V, nw), mix(4., 1., pud)).rgb * (.35 + .65 * smoothstep(.05, .4, reflect(-V, nw).y));
          radiance = mix(radiance, vec3(0.), shine); totalEmissiveRadiance += rf * F * shine * mix(.75, 1.15, pud); } }`,
    fAO: 'reflectedLight.indirectDiffuse *= cav; reflectedLight.indirectSpecular *= cav;',
  });
}

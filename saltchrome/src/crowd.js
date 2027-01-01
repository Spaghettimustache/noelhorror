// ===== The crowd: what people do. (people.js holds their bodies and moves.) They look where they're going, wait for the lights, run, and fall.
import * as THREE from 'three';
import { U, Q, rng, TAU, clamp, damp, lerp, wrapPi, hash, emit, on } from './core.js';
import { loadPeople, beginPeople, putPerson, stride, cast } from './people.js';
import { paths, groundH, onRoad, nearby, bx, bz, NX, NZ, SW, EAST, PROM, SHORE, NORTH, SOUTH, kindOf, R as RH, CANAL } from './city.js';
import { Body, hitGround, hitWalls } from './physics.js';
import { cars } from './vehicle.js';
import { fx, bloodPool, bloodSpat } from './fx.js';
import { phase } from './traffic.js';

const R = rng(616), MAXP = 260;
export const peds = [];
// Who can turn up, and the shirts they have: a wash of colour over the real clothes (skin is left alone), and how strong the colours are
const TINT = [[1, 1, 1, 1], [1, 1, 1, 1], [1.05, .97, .88, .9], [.78, .86, 1.08, .8], [1.12, .80, .72, .85], [.70, .92, .88, .8], [.62, .62, .66, .4], [1.12, 1.06, .82, .9], [.95, .78, .98, .8], [1.15, 1.12, 1.08, .35]];
let men = [], women = []; export const loadCrowd = async (scene, tick) => { await loadPeople(scene, tick); men = cast.filter(c => c.role === 'm'); women = cast.filter(c => c.role === 'f'); };
export const who = role => cast.findIndex(c => c.role === role);
export function makePed(x, z, yaw = 0) { const c = R.pick(R.b(.5) ? men : women), seed = R(); return { x, z, y: groundH(x, z), yaw, v: 0, tv: R.r(1.1, 1.65), ph: R() * 6, g: 0, fl: 0, md: 0, seed, av: c.i, tint: R.pick(TINT), act: seed < .3 ? 'talk' : seed < .55 ? 'look' : '', h: R.r(.95, 1.05), st: 'walk', t: 0, path: null, u: 0, dir: R.b(.5) ? 1 : -1, off: R.r(-1.05, 1.05), m: new Float32Array(16), body: null, far: 0, hp: 1 }; }
// Paths
const plen = p => { if (p.len) return p.len; let l = 0; p.seg = []; const n = p.p.length; for (let i = 0; i < (p.loop ? n : n - 1); i++) { const a = p.p[i], b = p.p[(i + 1) % n], q = Math.hypot(b[0] - a[0], b[1] - a[1]); p.seg.push([l, q, a, b]); l += q; } return p.len = l; };
const at = (p, u, o) => { const L = plen(p); u = p.loop ? (u % L + L) % L : clamp(u, 0, L - .01); for (const [s, l, a, b] of p.seg) if (u < s + l) { const t = (u - s) / l; o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = (b[0] - a[0]) / l; o[3] = (b[1] - a[1]) / l; return o; } return o; };
const O = [0, 0, 0, 0]; let first = true, spT = 0; const byIJ = new Map();
let hood = [], hx = 1e9, hz = 1e9; function place(x, z, r0, r1, dx, dz) { // somewhere to appear
  if (Math.abs(x - hx) + Math.abs(z - hz) > 20) { hx = x; hz = z; hood = paths.filter(p => { const a = p.p[0], b = p.p[p.p.length > 2 ? 2 : 1]; return a[0] < x + r1 && b[0] > x - r1 && a[1] < z + r1 && b[1] > z - r1; }); }
  const near = hood; if (!near.length) return null; for (let k = 0; k < 6; k++) { const sea = x > EAST - 95 && R.b(.62), p = sea ? paths[paths.length - 1 - R.i(3)] : R.pick(near), L = plen(p), u = L > 500 ? clamp(z - p.p[0][1] + R.r(-r1, r1), 0, L) : R() * L; at(p, u, O); const q = Math.hypot(O[0] - x, O[1] - z), ah = ((O[0] - x) * dx + (O[1] - z) * dz) / (q || 1); if (q < r0 || q > r1 || (r0 > 8 && ah > .3 && q < 62)) continue; const n = makePed(O[0], O[1]); n.path = p; n.u = u; n.st = 'walk'; if (sea && R.b(.34)) { n.st = 'idle'; n.x = EAST + PROM + R.r(3, 34); n.beach = true; n.yaw = R() * TAU; } else if (R.b(.13)) { n.st = 'idle'; n.t = R.r(4, 20); n.md = R.b(.5) ? 1 : 0; } return n; } return null;
}
export const hurt = { n: 0 };
export function knock(n, vx, vy, vz, how) { // off their feet
  if (n.st === 'down') { if (n.body) { n.body.v[0] += vx * .4; n.body.v[1] += vy * .5; n.body.v[2] += vz * .4; n.rest = 0; } return; } const b = n.body = new Body(75, .2, .84, .15, 0); b.p = [n.x, n.y + .92, n.z]; b.yaw(n.yaw); b.v = [vx, vy, vz]; const s = Math.hypot(vx, vz); b.w = [vz / (s || 1) * Math.min(9, s * .55) + R.r(-1, 1), R.r(-4, 4), -vx / (s || 1) * Math.min(9, s * .55) + R.r(-1, 1)]; b.mu = .55; b.e = .08; b.pts = [[0, .86, 0], [.2, .5, .1], [-.2, .5, -.1], [.2, 0, .12], [-.2, 0, -.12], [.12, -.86, .1], [-.12, -.86, .1], [.16, .5, -.12], [-.16, .5, .12]]; b.rad = 1; n.st = 'down'; n.t = 0; n.rest = 0; n.dead = s > 7.5 || how === 'boom'; hurt.n++; emit('hurt', n, s);
  fx.blood(n.x, n.y + 1.05, n.z, vx, vz, Math.min(34, 8 + s * 1.7) | 0); if (s > 6) bloodSpat(n.x + vx * .06, n.z + vz * .06, R.r(.6, 1.2)); scare(n.x, n.z, 26);
}
export function scare(x, z, r, all) { for (const n of peds) if (n.st !== 'down') { const d = Math.hypot(n.x - x, n.z - z); if (d < r && (all || R.b(1.15 - d / r))) { n.st = 'flee'; n.t = R.r(4, 9); n.fx = x; n.fz = z; n.md = R.b(.3) ? 2 : 0; n.tv2 = R.r(4.2, 6); if (R.b(.12)) emit('scream', n); } } }
on('explode', (x, z, s) => { scare(x, z, 60, true); for (const n of peds) { const dx = n.x - x, dz = n.z - z, d = Math.hypot(dx, dz); if (d < 9 * s) knock(n, dx / (d + .2) * 11, 7, dz / (d + .2) * 11, 'boom'); } });
on('crash', e => { if (e.dv > 3.5) scare(e.x, e.z, 14 + e.dv * 1.4); });
on('copflip', c => scare(c.x, c.z, 40));
// For traffic: how far ahead is somebody standing in the road?
export function ahead(x, z, r, cx, cz, fx_, fz_, w) { let best = 99; for (const n of peds) { const dx = n.x - x, dz = n.z - z; if (dx * dx + dz * dz > (r + 5) ** 2 || n.dead && n.t > 2) continue; const ax = n.x - cx, az = n.z - cz, l = ax * fx_ + az * fz_; if (l > 0 && l < 14 && Math.abs(ax * fz_ - az * fx_) < w && l < best) best = l; } return best; }
export function spawnRunner(x, z, fromX, fromZ) { if (peds.length >= MAXP - 2) return; const n = makePed(x, z); n.st = 'flee'; n.t = 9; n.fx = fromX; n.fz = fromZ; n.tv2 = R.r(4.5, 6); n.extra = true; peds.push(n); return n; }
export const resetCrowd = () => { peds.length = 0; first = true; };
const M = new Float32Array(16);
// Somebody off their feet: rolls, bounces, comes to rest, and either stays there or gets up again
export function tumble(n, dt) {
  const b = n.body; if (n.rest < .7) {
    const h = dt / 2; for (let i = 0; i < 2; i++) { b.force(0, -9.81 * b.m, 0, 0, 0, 0); b.step(h); const c = hitGround(b, (j, x, y, z) => { if (j * b.im > 2 && R.b(.5)) { fx.blood(x, y + .05, z, b.v[0], b.v[2], 4); if (R.b(.5)) bloodSpat(x, z, R.r(.3, .8)); } }); if (c) { const q = Math.exp(-h * 3.4); b.w[0] *= q; b.w[1] *= q; b.w[2] *= q; const s = Math.exp(-h * 1.5); b.v[0] *= s; b.v[2] *= s; } hitWalls(b); }
    const sp = Math.hypot(...b.v), sw = Math.hypot(...b.w); n.fl = damp(n.fl, 1, 9, dt); n.ph += sw * dt * .7; n.x = b.p[0]; n.z = b.p[2]; if (sp < .3 && sw < .6) n.rest += dt; else n.rest = 0; if (n.t > 9) n.rest = 1; if (n.rest >= .7) { if (n.dead) bloodPool(n.x, n.z, R.r(.9, 1.5), 6); else n.up = R.r(2.5, 6); }
  } else if (!n.dead && (n.up -= dt) < 0) { n.st = 'flee'; n.t = 8; n.fx = n.x + R.r(-1, 1); n.fz = n.z + R.r(-1, 1); n.tv2 = 3; n.body = null; n.y = groundH(n.x, n.z); pose(n); return; }
  b.matrix(M); for (let i = 0; i < 12; i++) n.m[i] = M[i] * n.h; n.m[12] = M[12] - M[4] * .92; n.m[13] = M[13] - M[5] * .92; n.m[14] = M[14] - M[6] * .92; n.m[15] = 1;
}
function runOver(n, mov) { const b = n.body; if (!b) return; for (const [c, vx, vz, s] of mov) { if (s < 3 || n.run > U.uTime.value) continue; const e = c.m.elements, dx = n.x - e[12], dz = n.z - e[14]; if (Math.abs(dx * e[8] + dz * e[10]) < c.t.H && Math.abs(dx * e[0] + dz * e[2]) < c.t.W && b.p[1] < 1) { n.run = U.uTime.value + 1; b.v[1] += 1.6; b.v[0] += vx * .25; b.v[2] += vz * .25; n.rest = 0; fx.blood(n.x, .3, n.z, vx, vz, 9); bloodSpat(n.x, n.z, .9); emit('thud', n.x, n.z, .5); } } }
export function stepCrowd(dt, f, extra) {
  const want = Math.min(Q.crowd, MAXP - 6); spT -= dt; if (spT < 0) { spT = .1; for (let i = peds.length - 1; i >= 0; i--) { const n = peds[i], dx = n.x - f.x, dz = n.z - f.z, d = Math.hypot(dx, dz), ah = (dx * f.dx + dz * f.dz) / (d || 1); if (d > 125 || (d > 60 && ah < -.2 && (n.st !== 'down' || n.t > 12)) || (n.st === 'down' && n.t > 45 && d > 40)) peds.splice(i, 1); } let k = first ? 900 : 14; while (k-- > 0 && peds.length < want) { const n = place(f.x, f.z, first ? 5 : 32, 112, f.dx, f.dz); if (n) peds.push(n); } first = false; }
  const mov = []; for (const c of cars) if (c.speed > .7 && Math.abs(c.x - f.x) < 140 && Math.abs(c.z - f.z) < 140) { const v = c.body ? [c.body.v[0], c.body.v[2]] : [Math.sin(c.yaw) * c.v, Math.cos(c.yaw) * c.v]; mov.push([c, v[0], v[1], Math.hypot(v[0], v[1])]); }
  for (const n of peds) {
    if (n.st === 'down') { n.t += dt; tumble(n, dt); runOver(n, mov); continue; } n.t -= dt;
    let tx = 0, tz = 0, sp = 0; n.fl = damp(n.fl, 0, 6, dt);
    // Look out!
    if (!(n.look > U.uTime.value)) { n.look = U.uTime.value + .12; for (const [c, vx, vz, s] of mov) { const dx = n.x - c.x, dz = n.z - c.z, d2 = dx * dx + dz * dz; if (d2 > 900 || s < 4) continue; const l = (dx * vx + dz * vz) / s, lat = (dx * vz - dz * vx) / s; if (l < 0 || l > s * 1.25 + 3 || Math.abs(lat) > c.t.W + .9) continue; if (c.mode === 'lane' && onRoad(n.x, n.z) && l > 7) continue; const sd = lat >= 0 ? 1 : -1; n.st = 'dodge'; n.t = .55; n.dx = vz / s * sd; n.dz = -vx / s * sd; n.fx = c.x; n.fz = c.z; n.md = 0; if (R.b(.2)) emit('scream', n); break; } }
    if (n.st === 'dodge') { tx = n.dx; tz = n.dz; sp = 5.6; if (n.t < 0) { n.st = 'flee'; n.t = R.r(2, 5); n.tv2 = R.r(4, 5.5); } }
    else if (n.st === 'flee') { const dx = n.x - n.fx, dz = n.z - n.fz, d = Math.hypot(dx, dz) || 1; tx = dx / d; tz = dz / d; if (n.path && !n.extra) { at(n.path, n.u, O); const s = (O[2] * tx + O[3] * tz) >= 0 ? 1 : -1; n.dir = s; n.u += s * n.tv2 * dt; if (n.path.loop) { at(n.path, n.u + s * 2, O); const ex = O[0] - n.x, ez = O[1] - n.z, q = Math.hypot(ex, ez) || 1; if (q < 14) { tx = ex / q; tz = ez / q; } } } sp = n.tv2; if (n.t < 0) { n.st = 'walk'; n.md = 0; n.extra = false; if (n.path) { let bu = n.u, bd = 1e9; for (let u = 0; u < plen(n.path); u += 3) { at(n.path, u, O); const q = Math.hypot(O[0] - n.x, O[1] - n.z); if (q < bd) { bd = q; bu = u; } } n.u = bu; } else { n.st = 'idle'; n.t = 60; } } }
    else if (n.st === 'idle') { if (n.t < 0 && !n.beach && n.path) { n.st = 'walk'; n.md = 0; } }
    else if (n.st === 'cross') { const dx = n.cx - n.x, dz = n.cz - n.z, d = Math.hypot(dx, dz); if (n.hold) { const ph = phase.of(n.ni, n.nj, n.nd); if (ph === 2) n.hold = false; } else { sp = n.tv * 1.12; tx = dx / (d || 1); tz = dz / (d || 1); if (d < .6) { n.path = n.np; n.u = n.nu; n.st = 'walk'; n.t = R.r(8, 40); } } }
    else { // walk along the pavement
      const p = n.path; at(p, n.u, O); if (!p.loop) { const L = plen(p); if (n.u <= .1) n.dir = 1; else if (n.u >= L - .1) n.dir = -1; } const gx = O[0] - O[3] * n.off, gz = O[1] + O[2] * n.off, ex = gx - n.x, ez = gz - n.z; sp = n.tv; tx = O[2] * n.dir + ex * .8; tz = O[3] * n.dir + ez * .8; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; if (ex * ex + ez * ez < 9) n.u += n.dir * n.tv * dt; else { tx = ex; tz = ez; const q = Math.hypot(tx, tz); tx /= q; tz /= q; }
      if (n.t < 0 && p.loop && p.i >= 0) { n.t = R.r(1, 3); cross(n, p); }
    }
    if (sp > 0) { const wy = Math.atan2(tx, tz); n.yaw += wrapPi(wy - n.yaw) * Math.min(1, dt * (sp > 3 ? 12 : 6)); }
    n.v = damp(n.v, sp, sp > 3 ? 7 : 5, dt); n.x += Math.sin(n.yaw) * n.v * dt; n.z += Math.cos(n.yaw) * n.v * dt; const far = Math.abs(n.x - f.x) + Math.abs(n.z - f.z) > 110; if (n.v > 2.5 || !far && (n.id = (n.id || 0) + 1) % 6 === 0) nearby(n.x, n.z, .3, o => { if (o.h < 1 || n.y > o.y + o.h) return; const a = n.x - o.x0 + .3, b = o.x1 + .3 - n.x, c = n.z - o.z0 + .3, d = o.z1 + .3 - n.z, m = Math.min(a, b, c, d); if (m <= 0) return; if (m === a) n.x -= a; else if (m === b) n.x += b; else if (m === c) n.z -= c; else n.z += d; }, o => { const dx = n.x - o.x, dz = n.z - o.z, d = Math.hypot(dx, dz), r = Math.min(o.r, 1.2) + .28; if (d < r && d > 1e-3 && o.k !== 'fountain') { n.x += dx / d * (r - d); n.z += dz / d * (r - d); } });
    n.y = damp(n.y, groundH(n.x, n.z), 18, dt); n.g = damp(n.g, n.v < .2 ? 0 : n.v < 2.4 ? clamp(n.v / 1.3, .4, 1.15) : clamp(1 + (n.v - 2) / 3, 1, 2), 8, dt); n.ph += dt * n.v * TAU / stride(n);
    // Hit by a car
    for (const [c, vx, vz, s] of mov) { const dx = n.x - c.x, dz = n.z - c.z; if (dx * dx + dz * dz > 14 || Math.abs(c.y - n.y) > 1.3) continue; const e = c.m.elements, lz = dx * e[8] + dz * e[10], lx = dx * e[0] + dz * e[2]; if (Math.abs(lx) > c.t.W + .2 || Math.abs(lz) > c.t.H + .2) continue; if (s > 2.8) { const hi = clamp(s * .16, .6, 5.5); knock(n, vx * .82 + R.r(-1, 1), hi, vz * .82 + R.r(-1, 1)); emit('thud', n.x, n.z, clamp(s / 14, .3, 1)); emit('pedhit', c, n, s); } else { const sx = Math.sign(lx) || 1; n.x += e[0] * sx * dt * 3; n.z += e[2] * sx * dt * 3; } break; }
    if (n.st === 'down') continue; pose(n);
  }
  drawCrowd(f, extra);
}
export function drawCrowd(f, extra = []) {
  beginPeople(); for (const n of extra) { if (!n.body) pose(n); putPerson(n, 0); } for (const n of peds) { const dx = n.x - f.x, dz = n.z - f.z, d = dx * dx + dz * dz; if (d > 200 && dx * f.dx + dz * f.dz < -6) continue; putPerson(n, Math.sqrt(d)); }
}
export function pose(n) { const c = Math.cos(n.yaw) * n.h, s = Math.sin(n.yaw) * n.h, m = n.m; m[0] = c; m[1] = 0; m[2] = -s; m[3] = 0; m[4] = 0; m[5] = n.h; m[6] = 0; m[7] = 0; m[8] = s; m[9] = 0; m[10] = c; m[11] = 0; m[12] = n.x; m[13] = n.y; m[14] = n.z; m[15] = 1; }
function cross(n, p) { // over the road to the next block, on the crossing, when the lights say so
  if (!byIJ.size) for (const q of paths) if (q.loop) byIJ.set(q.i + ',' + q.j, q); const [x0, x1] = bx(p.i), [z0, z1] = bz(p.j), m = 2.7, C = [[x0 + m, z0 + m], [x1 - m, z0 + m], [x1 - m, z1 - m], [x0 + m, z1 - m]]; let c = -1; for (let i = 0; i < 4; i++) if (Math.hypot(C[i][0] - n.x, C[i][1] - n.z) < 3.2) c = i; if (c < 0) return; const right = c === 1 || c === 2, low = c >= 2, opt = [[right ? 1 : -1, 0], [0, low ? 1 : -1]], [di, dj] = R.pick(opt), q = byIJ.get((p.i + di) + ',' + (p.j + dj)); if (!q) return; const [a0, a1] = bx(q.i), [b0, b1] = bz(q.j); n.np = q; n.cx = di > 0 ? a0 + m : di < 0 ? a1 - m : C[c][0]; n.cz = dj > 0 ? b0 + m : dj < 0 ? b1 - m : C[c][1]; n.ni = p.i + (right ? 1 : 0); n.nj = p.j + (low ? 1 : 0); n.nd = di ? 0 : 1; const L = plen(q); let bu = 0, bd = 1e9; for (let u = 0; u < L; u += 2) { at(q, u, O); const d = Math.hypot(O[0] - n.cx, O[1] - n.cz); if (d < bd) { bd = d; bu = u; } } n.nu = bu; n.st = 'cross'; n.hold = true; n.off = R.r(-1.05, 1.05); n.yaw = Math.atan2(n.cx - n.x, n.cz - n.z);
}

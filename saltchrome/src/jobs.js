// ===== Something to do: parcels to run across town, jumps worth money, and a garage that doesn't ask questions
import * as THREE from 'three';
import { U, clamp, rng, emit, on } from './core.js';
import { ax, az, NX, NZ, R as RH, CANAL, EAST, PROM, fuel, groundH, nearX, nearZ, kindOf } from './city.js';
import { me } from './player.js';
import { law, calm } from './police.js';
import { freeMesh } from './cars.js';
import { cars } from './vehicle.js';

const R = rng(Date.now() & 65535);
export const purse = { cash: 0, best: 0, jobs: 0, jump: 0, flips: 0 };
export const job = { st: 'none', x: 0, z: 0, t: 0, full: 1, pay: 0, what: '', where: '' };
const GOODS = ['a cello in its case', 'somebody’s wedding cake', 'a crate of mangoes', 'three jukebox speakers', 'an ice sculpture', 'a sleeping parrot', 'the last box of flares', 'a signed surfboard', 'a bag of loose pearls', 'film reels for the Rialto'];
export function district(x, z) { return x > EAST - 90 ? 'Seawall' : x < ax[0] + 20 || x < ax[CANAL] - 90 ? 'Cooper’s Wharf' : x < ax[CANAL + 1] + 40 ? 'Canalside' : Math.hypot((x - ax[8]) / 170, (z - az[6]) / 150) < 1 ? 'Glass Mile' : z < az[4] ? 'Northlight' : z > az[9] ? 'Marrow Hill' : 'Orchard Row'; }
let ring, beam;
export function loadJobs(scene) {
  const mk = (c, r, h) => { const g = new THREE.CylinderGeometry(r, r, h, 40, 1, true); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, c: { value: new THREE.Color(...c) }, k: { value: 1 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform vec3 c; uniform float uTime, k; void main(){ float s = .55 + .45 * step(.5, fract(v.x * 20. + uTime * .35)); float a = pow(1. - v.y, ${h > 10 ? '3.' : '1.6'}); gl_FragColor = vec4(c * a * ${h > 10 ? '.55' : 's * 1.7'} * k, 1.); }` })); m.visible = false; m.frustumCulled = false; m.renderOrder = 945; scene.add(m); return m; };
  ring = mk([1.6, .75, .25], 3.6, 1.5); beam = mk([1.3, .6, .22], .9, 60);
}
const show = (x, z, c) => { const y = groundH(x, z); for (const m of [ring, beam]) { m.visible = true; m.position.set(x, y, z); m.material.uniforms.c.value.setRGB(...c); } };
function corner(min, max) { for (let k = 0; k < 200; k++) { const i = R.i(NX + 1), j = R.i(NZ + 1), s = R.b(.5), x = ax[i] + (s ? 5.3 : 0), z = az[j] + (s ? 0 : 5.3), t = R.r(18, 34) * (R.b(.5) ? 1 : -1), px = s ? x : x + t, pz = s ? z + t : z; if (px < ax[0] || px > ax[NX] || pz < az[0] || pz > az[NZ]) continue; if (!s && (kindOf(px > ax[i] ? i : i - 1, j) === 'canal')) continue; const d = Math.hypot(px - me.x, pz - me.z); if (d > min && d < max) return [px, pz]; } return [ax[6], az[6] + 24]; }
export function offer() { const [x, z] = corner(110, 260); Object.assign(job, { st: 'fetch', x, z, what: R.pick(GOODS), where: district(x, z), t: 0 }); show(x, z, [.35, 1.35, 1.25]); emit('job'); }
export function drop() { job.st = 'none'; ring.visible = beam.visible = false; emit('job'); }
export function earn(n, why, sub = '') { purse.cash += n; if (purse.cash > purse.best) purse.best = purse.cash; emit('say', (n < 0 ? '−$' : '+$') + Math.abs(n).toLocaleString('en-US'), why + sub, n < 0 ? 'bad' : 'cash'); }
on('jumped', (d, t, r) => { const m = Math.round(d), n = Math.round(m * 6 + (r > 5 ? 200 : 0)); if (m > purse.jump) purse.jump = m; earn(n, `${m} m jump`, r > 5 ? ', with a flip' : ''); });
on('copflip', (c, by) => { if (by === me.car) purse.flips++; });
let fixT = 0;
export function stepJobs(dt) {
  if (job.st !== 'none') {
    const d = Math.hypot(me.x - job.x, me.z - job.z), k = 1 + .25 * Math.sin(U.uTime.value * 3); ring.material.uniforms.k.value = k; beam.material.uniforms.k.value = clamp((d - 12) / 60, .0, 1);
    if (job.st === 'fetch' && d < 5.2 && me.speed < 9) { const [x, z] = corner(300, 780), D = Math.abs(x - me.x) + Math.abs(z - me.z); job.st = 'run'; job.x = x; job.z = z; job.where = district(x, z); job.full = job.t = Math.round(14 + D / 13.5); job.pay = Math.round((180 + D * .75) / 10) * 10; show(x, z, [1.6, .7, .22]); emit('job'); emit('say', 'Parcel aboard', `Take ${job.what} to ${job.where}`, 'good'); }
    else if (job.st === 'run') { job.t -= dt; if (d < 5.2 && me.speed < 9) { const tip = Math.round(job.pay * .6 * clamp(job.t / job.full) / 10) * 10; purse.jobs++; job.st = 'done'; earn(job.pay + tip, 'Delivered', tip ? `, $${tip} of it for being quick` : ''); ring.visible = beam.visible = false; job.t = 4; } else if (job.t <= 0) { emit('say', 'Too late', 'They’ve sent somebody else', 'bad'); job.st = 'done'; job.t = 4; ring.visible = beam.visible = false; emit('job'); } }
    else if (job.st === 'done') { job.t -= dt; if (job.t < 0) offer(); }
  }
  // Garages at the fuel stations
  const c = me.car; me.garage = null; if (c) for (const [x, z] of fuel) { const d = Math.hypot(me.x - x, me.z - z); if (d < 13) { me.garage = true; if (me.speed < 2.2 && (c.hp < 96 || c.own || law.heat > 0)) { fixT += dt; if (fixT > 1.1) { fixT = 0; if (law.seen && law.heat > 0) { emit('say', '', 'Not while they’re watching', 'bad'); fixT = -3; break; } const cost = Math.min(purse.cash, 150); repair(c); if (law.heat > 0) calm(); if (cost) earn(-cost, 'Repaired and resprayed'); else emit('say', 'Fixed', 'This one’s on the house', 'good'); emit('fixed', c); } } else fixT = 0; } }
}
export function repair(c) { freeMesh(c); c.hp = 100; c.leak = 0; c.fuel = 1; c.burn = 0; c.dead = false; c.st[1] = 1; c.st[2] = .03; for (const w of c.wh) { w[3] = 0; w[4] = 0; } const P = [[.78, .10, .008], [.012, .11, .16], [.62, .34, .02], [.02, .05, .20], [.42, .008, .015], [.75, .76, .80], [.24, .03, .20]]; if (c.type !== 'cop' && c.type !== 'taxi') { let n; do n = P[R.i(P.length)]; while (n[0] === c.col[0]); c.col = n; } }
// Down the streets to the parcel, for the map: the corners you'd turn at
export function route() { if (job.st !== 'fetch' && job.st !== 'run') return null; const i0 = nearX(me.x), j0 = nearZ(me.z), i1 = nearX(job.x), j1 = nearZ(job.z), onV = Math.abs(me.x - ax[i0]) < RH + 3, endV = Math.abs(job.x - ax[i1]) < RH, pts = [[me.x, me.z]]; if (onV) pts.push([ax[i0], me.z]); else pts.push([me.x, az[j0]]); if (onV && endV) { if (i0 !== i1) { const j = Math.abs(az[j0] - me.z) < 14 || true ? pickJ(j0, j1) : j0; pts.push([ax[i0], az[j]], [ax[i1], az[j]]); } } else if (onV && !endV) pts.push([ax[i0], az[j1]]); else if (!onV && endV) pts.push([ax[i1], az[j0]]); else if (j0 !== j1) pts.push([ax[i1], az[j0]], [ax[i1], az[j1]]); pts.push(endV ? [ax[i1], job.z] : [job.x, az[j1]], [job.x, job.z]); return pts; }
const pickJ = (a, b) => { const z = me.z; let best = a, bd = 1e9; for (let j = Math.min(a, b); j <= Math.max(a, b); j++) { const d = Math.abs(az[j] - z) + Math.abs(az[j] - job.z); if (d < bd - 1) { bd = d; best = j; } } return best; };

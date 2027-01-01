// ===== You: at the wheel, on foot, and the camera that follows
import * as THREE from 'three';
import { U, clamp, lerp, sstep, damp, wrapPi, TAU, rng, emit, on } from './core.js';
import { groundH, nearby, rayWalls, inWater, onRoad, nearX, nearZ, ax, az, R as RH, EAST, PROM, SHORE, WEST, NORTH, SOUTH, CANAL, bx } from './city.js';
import { Car, cars } from './vehicle.js';
import { CARS } from './cars.js';
import { makePed, who, knock, tumble, spawnRunner, pose } from './crowd.js';
import { stride } from './people.js';
import { setLane, nearestLane, paint, clearKerb } from './traffic.js';
import { I, hit } from './input.js';
import { fx } from './fx.js';

const Rr = rng(9091);
export const me = { mode: 'foot', car: null, ped: null, x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, speed: 0, hp: 100, near: null, air: null, down: 0, enter: 0, out: 0, last: null, jumpV: 0, py: 0 };
export const clock = { s: 1, want: 1, auto: 0, meter: 1, use: true, manual: false };   // slow motion
export const cam = { mode: 0, yaw: 0, pitch: .1, ox: 0, oy: 0, idle: 9, shake: 0, fov: 60, d: 7, pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fy: 1, roll: 0, kick: 0, sens: 1, invert: false };
const CAMS = ['Chase camera', 'Far camera', 'Bonnet camera'];

export function startCar(x, z, yaw, type = 'vesper', col = [.78, .10, .008]) { const c = new Car(type, col, 'dyn'); c.place(x, z, yaw); c.wake(); cars.push(c); take(c); c.st[2] = .12; cam.yaw = yaw; return c; }
export function take(c) { c.wake(); c.asleep = false; c.assist = true; c.keep = true; c.driver = true; c.was = 'mine'; if (c.park) { c.park.car = null; c.park.used = 1; c.park = null; } me.car = c; me.last = c; me.mode = 'car'; me.near = null; me.air = null; }
export function init(x, z) { me.ped = makePed(x, z); Object.assign(me.ped, { av: who('player'), tint: [1, 1, 1, 1], act: '', h: 1, seed: .36, me: true }); }

// Step away from a car and leave it where it is
function letGo(c) { c.assist = false; c.keep = false; c.driver = false; c.control(0, 0, 0, false); c.boost = 1; c.airctl = null; c.horn = 0; c.lamps = 0; c.age = 0; me.mode = 'foot'; me.car = null; me.air = null; }
// Standing on your own two feet, ready to go
export function stand(x, z, yaw) { const p = me.ped; if (me.car) letGo(me.car); Object.assign(p, { x, z, y: groundH(x, z), yaw, v: 0, g: 0, fl: 0, md: 0, body: null, dead: false, st: 'me' }); me.mode = 'foot'; me.near = null; me.air = null; me.py = 0; me.jumpV = 0; me.x = x; me.z = z; me.y = p.y; me.yaw = yaw; me.vx = me.vz = me.speed = 0; cam.yaw = yaw; cam.ox = cam.oy = 0; cam.pitch = .1; cam.snap = true; }
function leave(fast) {
  const c = me.car, b = c.body, p = me.ped, e = c.m.elements, s = Math.hypot(b.v[0], b.v[2]); let side = 1; const W = c.t.W + .55, free = q => { const x = c.x + e[0] * W * q, z = c.z + e[2] * W * q; let ok = !inWater(x, z); nearby(x, z, .35, o => { if (c.y < o.y + o.h) ok = false; }); return ok; }; if (!free(1) && free(-1)) side = -1;
  letGo(c); p.x = c.x + e[0] * W * side; p.z = c.z + e[2] * W * side; p.y = Math.max(groundH(p.x, p.z), c.y < 5 && c.y > -.5 ? c.y : 0); p.yaw = c.yaw; p.v = 0; p.body = null; p.st = 'me'; p.fl = 0; p.g = 0; p.dead = false; me.py = 0; me.jumpV = 0; cam.ox = 0; cam.oy = 0;
  if (s > 4.5 || fast) fall(b.v[0] + e[0] * 2 * side, 1.6 + (fast ? 3 : 0), b.v[2] + e[2] * 2 * side); emit('door', c); return p;
}
function fall(vx, vy, vz) { const p = me.ped, s = Math.hypot(vx, vz); p.st = 'me'; knock(p, vx, vy, vz); p.dead = false; me.hp -= Math.max(0, s - 3.5) * 3.2; me.down = 0; if (me.hp <= 0) { p.dead = true; emit('out', 'hurt'); } }
function findCar() { const p = me.ped; let best = null, bd = 3.1; for (const c of cars) { if (c.dead || c.up < .4 || Math.abs(c.y - p.y) > 1.6) continue; const e = c.m.elements, dx = p.x - c.x, dz = p.z - c.z, lx = dx * e[0] + dz * e[2], lz = dx * e[8] + dz * e[10], d = Math.hypot(Math.max(0, Math.abs(lx) - c.t.W), Math.max(0, Math.abs(lz) - c.t.H * .55)); if (d < bd) { bd = d; best = c; } } return best; }
function getIn(c) {
  const driven = c.mode === 'lane' || (c.driver && !c.dead), e = c.m.elements, cop = c.type === 'cop'; if (driven) { const s = 1, x = c.x + e[0] * (c.t.W + .7) * s, z = c.z + e[2] * (c.t.W + .7) * s; spawnRunner(x, z, c.x, c.z); emit('scream', { x, z }); emit('crime', cop ? 1.3 : .45, cop ? 'You took a patrol car' : 'Car taken'); } else if (cop) emit('crime', .8, 'You took a patrol car'); c.ai = false; c.siren = false; c.st[3] = 0; c.hp = Math.max(c.hp, 20); emit('taken', c); take(c); cam.ox = 0; cam.oy = 0; me.enter = .3; emit('door', c); emit('say', c.t.name, '', 'car');
}
on('pedhit', (c, n, s) => { if (c === me.car && c) emit('crime', n.dead ? .7 : .4, 'Somebody got hurt'); });
on('crash', e => { const c = e.car; if (c !== me.car || !c) return; const k = clamp((e.dv - 1.5) / 12); cam.shake = Math.max(cam.shake, k * 1.15); me.hurt = Math.max(me.hurt || 0, k); if (e.dv > 7) { me.hp -= (e.dv - 7) * 1.9; if (me.hp <= 0) emit('out', 'hurt'); } if (e.o && e.dv > 2.2 && c.sp0 > 6 && c.sp0 > (e.o.sp0 || 0) * .8) emit('crime', e.o.type === 'cop' ? .55 : .12, e.o.type === 'cop' ? 'You hit a patrol car' : 'Collision'); });
on('explode', (x, z, s, self) => { const d = Math.hypot(me.x - x, me.z - z); cam.shake = Math.max(cam.shake, clamp(1.5 - d / 40, 0, 1.3)); if (self && self === me.car) { me.hp = 0; emit('out', 'boom'); } else if (me.mode === 'foot' && d < 9 && !me.ped.body) { const dx = me.ped.x - x, dz = me.ped.z - z; fall(dx / (d + .2) * 12, 6, dz / (d + .2) * 12); } });
on('copflip', (c, by) => { if (by === me.car || c === me.car) { slowmo(1.25, .22); } });
export function slowmo(t, s = .3) { if (!clock.use) return; clock.auto = Math.max(clock.auto, t); clock.as = s; }

// Real time in, game time out
export function stepClock(dt) {
  clock.auto -= dt; let w = 1; const man = I.slow && clock.meter > .02 && !(clock.lock && I.slow); if (!I.slow) clock.lock = false; clock.manual = man; if (man) { w = .3; clock.meter -= dt * .22; if (clock.meter <= .02) clock.lock = true; } else clock.meter = Math.min(1, clock.meter + dt * (me.speed > 22 ? .10 : .045)); if (clock.auto > 0) w = Math.min(w, clock.as || .3); clock.s = damp(clock.s, w, w < clock.s ? 11 : 5, dt); if (Math.abs(clock.s - 1) < .004) clock.s = 1; return dt * clock.s;
}

export function stepPlayer(dt, rdt, ctl) {
  const p = me.ped; me.hurt = damp(me.hurt || 0, 0, 2.4, rdt); if (me.hp > 0) me.hp = Math.min(100, me.hp + rdt * (me.hp < 40 ? 1.2 : .5));
  if (me.mode === 'car') {
    const c = me.car, b = c.body; c.asleep = false; c.still = 0; if (ctl) { c.control(I.thr, I.brk, I.str, I.hand); c.boost = 1.22; c.airctl = c.air > .1 ? [I.hand && I.thr > 0 ? 1 : I.thr < 0 ? -1 : 0, -I.str] : null; if (I.horn !== me.hw) { me.hw = I.horn; if (I.horn && c.type === 'cop') { c.siren = !c.siren; c.st[3] = c.siren ? 4 : 0; } } c.horn = I.horn && c.type !== 'cop' ? .1 : 0; } else c.control(0, .6, 0, false); c.lamps = 1;
    me.x = c.x; me.z = c.z; me.y = c.y; me.yaw = c.yaw; me.vx = b.v[0]; me.vz = b.v[2]; me.speed = Math.hypot(b.v[0], b.v[2]);
    // In the air
    if (!c.ground && !c.sunk && c.air > .12) { const a = me.air ||= { x: c.x, z: c.z, t: 0, h: 0, y: b.p[1], s: me.speed, r: 0, up: 1 }; a.t += dt; a.h = Math.max(a.h, b.p[1] - groundH(c.x, c.z) - c.cg); a.r += Math.hypot(b.w[0], b.w[2]) * dt; if (a.t > .26 && a.h > .7 && a.s > 11 && !a.sm) { a.sm = true; if (clock.auto < .1) slowmo(1.7, .26); }  }
    else if (me.air && c.ground > 1) { const a = me.air; me.air = null; const d = Math.hypot(c.x - a.x, c.z - a.z); if (a.t > .55 && d > 9 && c.up > .6) emit('jumped', d, a.t, a.r); if (clock.auto > .25) clock.auto = .25; } else if (me.air && c.up < .3 && c.scrape) me.air = null;
    if (ctl) { if (hit.has('enter') && !(me.enter > 0)) { if (!c.sunk) { leave(); me.enter = .35; } } if (hit.has('flip') && (c.up < .55 || me.speed < 3)) { const y = groundH(c.x, c.z); b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.p[1] = y + c.cg + .9; b.yaw(c.yaw); c.flip = 0; for (let i = 0; i < 4; i++) c.pt[i] = 0; emit('clank', c.x, c.z, .5); } if (c.up < .3 && c.flip > 1.1 && me.speed < 2 && !me.told) { me.told = 5; emit('say', '', 'Upside down. Press R to roll it back over', 'tip'); } }
    if (c.drown && c.sunk > 3.2) { emit('out', 'wet'); }
  } else {
    p.st = 'me'; if (p.body) { tumble(p, dt); me.down += dt; me.x = p.x; me.z = p.z; me.y = p.body ? p.body.p[1] - .5 : p.y; me.vx = p.body ? p.body.v[0] : 0; me.vz = p.body ? p.body.v[2] : 0; me.speed = Math.hypot(me.vx, me.vz); if (p.body && !p.dead && p.rest >= .7) p.up = Math.min(p.up, .5); if (!p.body) { p.st = 'me'; p.fl = .4; p.v = 0; } if (inWater(p.x, p.z) && me.y < -1.4 && p.x < SHORE) emit('out', 'wet'); }
    else {
      p.fl = damp(p.fl, 0, 6, dt); let f = ctl ? I.fwd : 0, s = ctl ? I.side : 0; const l = Math.hypot(f, s), want = l > .12 ? (I.run ? 6.4 : 2.0 + 1.6 * Math.min(1, l)) : 0; if (want) { const cy = cam.yaw, a = Math.atan2(Math.sin(cy) * f - Math.cos(cy) * s, Math.cos(cy) * f + Math.sin(cy) * s); p.yaw += wrapPi(a - p.yaw) * (1 - Math.exp(-11 * dt)); } p.v = damp(p.v, want, want > p.v ? 6 : 10, dt); const ox = p.x, oz = p.z; p.x += Math.sin(p.yaw) * p.v * dt; p.z += Math.cos(p.yaw) * p.v * dt;
      nearby(p.x, p.z, .4, o => { if (p.y > o.y + o.h - .05) return; const a = p.x - o.x0 + .33, b = o.x1 + .33 - p.x, c = p.z - o.z0 + .33, d = o.z1 + .33 - p.z, m = Math.min(a, b, c, d); if (m <= 0) return; if (m === a) p.x -= a; else if (m === b) p.x += b; else if (m === c) p.z -= c; else p.z += d; }, o => { if (p.y > o.y + o.h) return; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), r = o.r + .3; if (d < r && d > 1e-3) { p.x += dx / d * (r - d); p.z += dz / d * (r - d); } });
      let g = groundH(p.x, p.z), on_ = null; for (const c of cars) { const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > 12) continue; const e = c.m.elements, lx = dx * e[0] + dz * e[2], lz = dx * e[8] + dz * e[10], W = c.t.W + .28, H = c.t.H + .28; if (Math.abs(lx) > W || Math.abs(lz) > H || p.y > c.y + c.t.top - .1) { continue; } const v = c.body ? c.body.v : [Math.sin(c.yaw) * c.v, 0, Math.cos(c.yaw) * c.v], sp = Math.hypot(v[0], v[2]); if (sp > 3 && c !== me.last || sp > 5) { fall(v[0] * .85, clamp(sp * .16, .8, 5), v[2] * .85); emit('thud', p.x, p.z, clamp(sp / 14, .3, 1)); cam.shake = .5; return; } const px = W - Math.abs(lx), pz = H - Math.abs(lz); if (px < pz) { const q = Math.sign(lx) * px; p.x += e[0] * q; p.z += e[2] * q; } else { const q = Math.sign(lz) * pz; p.x += e[8] * q; p.z += e[10] * q; } on_ = c; }
      if (inWater(p.x, p.z) && p.x < SHORE - 1 || p.x > SHORE + 9 || p.z < NORTH - 1.6 && p.x > EAST - 5 || p.z > SOUTH + 1.6 && p.x > EAST - 5) { p.x = ox; p.z = oz; p.v = 0; g = groundH(ox, oz); } if (g - p.y > .7) { p.x = ox; p.z = oz; g = groundH(ox, oz); }
      if (hit.has('jump') && ctl && p.y <= g + .05) { me.jumpV = 4.4; } me.jumpV -= 12.5 * dt; p.y += me.jumpV * dt; if (p.y <= g) { if (me.jumpV < -9) fall(Math.sin(p.yaw) * 3, 0, Math.cos(p.yaw) * 3); p.y = me.jumpV <= 0 && g - p.y < .5 ? (g - p.y > .02 ? damp(p.y, g, 25, dt) : g) : g; if (me.jumpV < 0) me.jumpV = 0; if (g - p.y < .02) p.y = g; }
      p.g = damp(p.g, p.v < .2 ? 0 : p.v < 3 ? clamp(p.v / 1.4, .4, 1.25) : clamp(1 + (p.v - 2) / 3.2, 1, 2), 9, dt); p.ph += dt * p.v * TAU / stride(p); me.x = p.x; me.z = p.z; me.y = p.y; me.yaw = p.yaw; me.vx = Math.sin(p.yaw) * p.v; me.vz = Math.cos(p.yaw) * p.v; me.speed = p.v;
      me.near = findCar(); if (ctl && hit.has('enter') && me.near && !(me.enter > 0)) getIn(me.near);
    }
  }
  me.enter = Math.max(0, me.enter - rdt); me.told = Math.max(0, (me.told || 0) - rdt) || 0; if (ctl && hit.has('cam')) { cam.mode = (cam.mode + 1) % 3; emit('say', '', CAMS[cam.mode], 'tip'); }
}
// Put you back on the pavement near a point, with a working car at the kerb beside you
export function respawn(x, z, home) {
  const i = clamp(nearX(x), 1, ax.length - 2), j = clamp(nearZ(z), 1, az.length - 2); if (me.car) letGo(me.car); const px = home ? x : ax[i] - 7.9, pz = home ? z : az[j] + RH + 16, yaw = home ? Math.PI : 0; clearKerb(px, pz, yaw); me.ped.body = null; me.ped.dead = false; me.ped.st = 'me'; me.hp = 100; me.air = null; clock.auto = 0;
  startCar(px, pz, yaw, me.last ? me.last.type === 'cop' ? 'marlin' : me.last.type : 'vesper', me.last && me.last.type !== 'cop' ? me.last.col : undefined); stand(home ? px + 3.4 : px - 3.4, home ? pz + 2 : pz - 2, yaw);
}

// ===== The camera
const D = new THREE.Vector3(), F = new THREE.Vector3(), M4 = new THREE.Matrix4();
export function stepCamera(c3, dt, rdt) {
  const inv = cam.invert ? -1 : 1, mx = I.lx * .0026 * cam.sens, my = I.ly * .0022 * cam.sens * inv; I.lx = I.ly = 0; if (mx || my) cam.idle = 0; else cam.idle += rdt; cam.shake = damp(cam.shake, 0, 3.4, rdt); let fov = 60;
  if (me.mode === 'car') {
    const c = me.car, b = c.body, sp = me.speed, vf = c.vf || 0; cam.ox = clamp(wrapPi(cam.ox - mx), -Math.PI, Math.PI); cam.oy = clamp(cam.oy + my, -.35, .95); if (cam.idle > 1.5) { cam.ox = damp(cam.ox, 0, 3, rdt); cam.oy = damp(cam.oy, 0, 3, rdt); }
    if (cam.mode === 2 && c.up > .1) { const e = c.m.elements, t = c.t; c3.position.set(0, t.belt + .16, t.H * .30).applyMatrix4(c.m); F.set(Math.sin(-cam.ox) * 10, t.belt - .15 - cam.oy * 6, t.H * .3 + Math.cos(cam.ox) * 10 * (I.back ? -1 : 1)).applyMatrix4(c.m); c3.up.set(e[4], e[5], e[6]); c3.lookAt(F); c3.up.set(0, 1, 0); fov = 68 + 20 * sstep(8, 58, sp); cam.yaw = c.yaw; cam.fy = c.y + 1; }
    else {
      const beta = Math.abs(vf) > 5 ? clamp(wrapPi(Math.atan2(b.v[0], b.v[2]) - c.yaw), -1.1, 1.1) : 0, ty = c.yaw + (vf > 5 ? beta * .62 : 0), k = c.up < .5 || me.air ? .8 : lerp(2.2, 5.2, sstep(1, 22, sp)); cam.yaw = wrapPi(cam.yaw + wrapPi(ty - cam.yaw) * (1 - Math.exp(-k * lerp(dt, rdt, .35)))); const far = cam.mode === 1 ? 1.55 : 1, L = c.t.H; const want = (L * 1.25 + 3.0 + sstep(4, 55, sp) * 1.7) * far; cam.d = damp(cam.d, want, 4, rdt); cam.fy = me.air ? damp(cam.fy, c.y + .95, 7, rdt) : damp(cam.fy, c.y + .95, 16, dt); F.set(c.x, cam.fy, c.z); if (cam.snap) { cam.fy = c.y + .95; cam.yaw = c.yaw; }
      const yaw = cam.yaw + cam.ox + (I.back ? Math.PI : 0), pt = .155 * (cam.mode === 1 ? 1.4 : 1) + cam.oy - (me.air ? .06 : 0), cp = Math.cos(pt); D.set(-Math.sin(yaw) * cp, Math.sin(pt), -Math.cos(yaw) * cp); follow(c3, cam.d, 0); F.y += .42; F.addScaledVector(D, -2.4); look(c3, F, clamp(-(c.steer || 0) * sp * .0011, -.022, .022)); fov = 57 + 23 * sstep(9, 60, sp);
    }
  } else {
    const p = me.ped, b = p.body; cam.yaw = wrapPi(cam.yaw + cam.ox - mx); cam.ox = 0; cam.oy = clamp(cam.oy + my, -.5, 1.1); if (p.v > .5 && cam.idle > 1.2 && !b) cam.yaw = wrapPi(cam.yaw + wrapPi(p.yaw - cam.yaw) * (1 - Math.exp(-1.1 * rdt)) * (Math.abs(wrapPi(p.yaw - cam.yaw)) < 2.4 ? 1 : 0)); cam.d = damp(cam.d, cam.mode === 1 ? 5.4 : 3.5, 5, rdt); cam.fy = damp(cam.fy, (b ? b.p[1] - .1 : p.y + 1.42), 14, rdt); const yaw = cam.yaw + (I.back ? Math.PI : 0), pt = .10 + cam.oy, cp = Math.cos(pt); F.set(p.x, cam.fy, p.z); if (!b) { F.x -= Math.cos(yaw) * .42; F.z += Math.sin(yaw) * .42; } D.set(-Math.sin(yaw) * cp, Math.sin(pt), -Math.cos(yaw) * cp); follow(c3, cam.d, .1); look(c3, F, 0); fov = 58 + (p.v > 5 ? 6 : 0);
  }
  if (cam.shake > .01) { const s = cam.shake * .11, t = U.uTime.value * 31 + performance.now() * .031; c3.position.x += Math.sin(t * 1.7) * s; c3.position.y += Math.sin(t * 2.3 + 1) * s; c3.position.z += Math.sin(t * 1.9 + 2) * s; c3.rotation.z += Math.sin(t * 1.3) * s * .12; }
  fov -= (1 - clock.s) * 9; cam.fov = cam.snap ? fov : damp(cam.fov, fov, 5, rdt); const asp = c3.aspect; const f = asp < 1 ? 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.min(1.45, 1 / asp * .92)) * 180 / Math.PI : cam.fov; if (Math.abs(c3.fov - f) > .01) { c3.fov = f; c3.updateProjectionMatrix(); } cam.snap = false; c3.updateMatrixWorld();
}
function follow(c3, d, r) { let q = d; const w = rayWalls(F.x, F.y, F.z, D.x, D.y, D.z, d + .4); if (w < d + .4) q = Math.max(.9, w - .35); const hx = D.x * D.x + D.z * D.z + 1e-6; nearby(F.x + D.x * d, F.z + D.z * d, d * .6, null, o => { if (o.r < .29 || o.r > 1.7 || o.h > 5) return; const t = ((o.x - F.x) * D.x + (o.z - F.z) * D.z) / hx; if (t < 2.6 || t > d + .8 || F.y + D.y * t > groundH(o.x, o.z) + o.h + .25 || Math.hypot(F.x + D.x * t - o.x, F.z + D.z * t - o.z) > o.r + .4) return; q = Math.min(q, Math.max(1.6, t - o.r - .5)); }); cam.hold = cam.snap ? q : q < (cam.hold ?? q) ? q : damp(cam.hold ?? q, q, 5, 1 / 60); c3.position.copy(F).addScaledVector(D, cam.hold); const g = groundH(c3.position.x, c3.position.z) + .32; if (c3.position.y < g) c3.position.y = g; }
function look(c3, t, roll) { c3.up.set(0, 1, 0); c3.lookAt(t); cam.roll = damp(cam.roll, roll, 4, 1 / 60); c3.rotateZ(cam.roll); }

// ===== Traffic: cars follow lanes, stop at lights, change lane, turn corners, queue, get annoyed and use the horn
import { Q, U, rng, hash, clamp, damp, lerp, wrapPi, emit, on } from './core.js';
import { ax, az, NX, NZ, R, LANE, DIR, CANAL, spots, groundH, nearX, nearZ, shut, ramps } from './city.js';
import { Car, cars } from './vehicle.js';
import { CARS, COLORS } from './cars.js';

const rr = rng(404), CY = 27, YEL = 2.4;
export const phase = { dirty: true, t: 0, of(i, j, d) { let t = (U.uTime.value + hash(i, j) * CY) % CY; if (d % 2) t = (t + CY / 2) % CY; return t < CY / 2 - YEL - 1.1 ? 2 : t < CY / 2 - 1.1 ? 1 : 0; } };
const exists = (i, j, d) => { const a = i + DIR[d][0], b = j + DIR[d][1]; return i >= 0 && j >= 0 && i <= NX && j <= NZ && a >= 0 && b >= 0 && a <= NX && b <= NZ; };
const len = (i, j, d) => d % 2 ? Math.abs(az[j + DIR[d][1]] - az[j]) - 2 * R : Math.abs(ax[i + DIR[d][0]] - ax[i]) - 2 * R;
const lanePos = (L, s, off, o) => { const [fx, fz] = DIR[L.d]; o[0] = ax[L.i] + fx * (R + s) - fz * off; o[1] = az[L.j] + fz * (R + s) + fx * off; return o; };
const pickCar = () => { const a = rr(); return a < .30 ? 'taxi' : a < .47 ? 'marlin' : a < .60 ? 'minnow' : a < .72 ? 'tortuga' : a < .81 ? 'burro' : a < .88 ? 'pelican' : a < .94 ? 'vesper' : a < .955 ? 'kestrel' : 'cop'; };
export const paint = (type, r = rr) => (COLORS[type] || (type === 'vesper' || type === 'kestrel' ? COLORS.hero : COLORS.any))[r.i((COLORS[type] || (type === 'vesper' || type === 'kestrel' ? COLORS.hero : COLORS.any)).length)];
function next(L) { // where to go at the end of this lane
  const i = L.i + DIR[L.d][0], j = L.j + DIR[L.d][1], op = L.k ? [L.d, L.d, L.d, (L.d + 1) % 4] : [L.d, L.d, L.d, (L.d + 3) % 4], ok = op.filter(d => exists(i, j, d)); const d = ok.length ? rr.pick(ok) : [(L.d + 1) % 4, (L.d + 3) % 4].filter(d => exists(i, j, d))[0]; return { i, j, d, k: shut.has(i + ',' + j + ',' + d) ? 0 : d === L.d ? L.k : (d === (L.d + 1) % 4 ? 1 : 0), turn: d === L.d ? 0 : d === (L.d + 1) % 4 ? 1 : -1 };
}
const P = [0, 0], P0 = [0, 0], P1 = [0, 0];
function join(c) { const a = c.lane, b = c.nx; lanePos(a, len(a.i, a.j, a.d), LANE[a.k] + (c.lat || 0) + (c.pull || 0), P0); lanePos(b, 0, LANE[b.k], P1); const [fx, fz] = DIR[a.d]; let cx, cz, l; if (!b.turn) { cx = (P0[0] + P1[0]) / 2; cz = (P0[1] + P1[1]) / 2; l = 2 * R; } else { const along = (P1[0] - P0[0]) * fx + (P1[1] - P0[1]) * fz; cx = P0[0] + fx * along; cz = P0[1] + fz * along; l = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]) * 1.13; } c.con = { a: [...P0], c: [cx, cz], b: [...P1], l, turn: b.turn }; }
export function setLane(c, L, s) { c.mode = 'lane'; c.lane = L; c.s = s; c.nx = next(L); c.con = null; c.lat = 0; c.yo = 0; c.v0 = c.v0b = rr.r(10.5, 16); c.pull = 0; c.wait = 0; c.lc = rr.r(3, 12); c.acc = 0; c.px = c.pz = 0; }
function where(c) { // position and heading from the lane
  if (c.con) { const q = c.con, t = clamp(c.s / q.l), u = 1 - t; c.x = u * u * q.a[0] + 2 * u * t * q.c[0] + t * t * q.b[0]; c.z = u * u * q.a[1] + 2 * u * t * q.c[1] + t * t * q.b[1]; const dx = u * (q.c[0] - q.a[0]) + t * (q.b[0] - q.c[0]), dz = u * (q.c[1] - q.a[1]) + t * (q.b[1] - q.c[1]); return Math.atan2(dx, dz); }
  lanePos(c.lane, c.s, LANE[c.lane.k] + c.lat + (c.pull || 0), P); c.x = P[0]; c.z = P[1]; const [fx, fz] = DIR[c.lane.d]; return Math.atan2(fx, fz);
}
// Parked cars: fixed places; the cars themselves only exist when you're near
const parks = []; let builtParks = false;
function makeParks() {
  builtParks = true; for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) for (const d of [0, 1]) { if (!exists(i, j, d) || (d === 0 && i === CANAL)) continue; const l = len(i, j, d); for (const s of [0, 1]) { const D = s ? d + 2 : d, L = s ? { i: i + DIR[d][0], j: j + DIR[d][1], d: D } : { i, j, d }; if (d === 1 && i === 0 && s === 0) continue; for (let u = 11; u < l - 11; u += 6.3) if (hash(i * 97 + j, u * 10 + s * 3 + d) < .50) { lanePos(L, u, 8.05, P); if (ramps.some(q => Math.abs((P[0] - q.x) * q.dz - (P[1] - q.z) * q.dx) < q.w / 2 + 2.6 && (P[0] - q.x) * q.dx + (P[1] - q.z) * q.dz > -(q.canal ? 30 : 5) && (P[0] - q.x) * q.dx + (P[1] - q.z) * q.dz < q.len + (q.canal ? 70 : 26))) continue; parks.push([P[0], P[1], Math.atan2(DIR[D][0], DIR[D][1]) + (hash(u | 0, i + j) - .5) * .05]); } } }
  for (const s of spots) parks.push([...s]); parks.forEach((p, i) => { const r = rng(i + 5000); let t = r.pick(['marlin', 'minnow', 'tortuga', 'marlin', 'burro', 'minnow', 'vesper', 'pelican', 'tortuga', 'marlin']); if (i % 47 === 3) t = 'kestrel'; p.type = t; p.col = paint(t, r); p.car = null; p.used = 0; });
}
// Keep a stretch of kerb free for your own car
export function clearKerb(x, z, yaw) { const s = Math.sin(yaw), k = Math.cos(yaw), near = c => { const a = (c[0] - x) * s + (c[1] - z) * k, b = (c[0] - x) * k - (c[1] - z) * s; return Math.abs(b) < 2.6 && a > -11 && a < 25; }; if (!builtParks) makeParks(); for (const p of parks) if (near(p)) { if (p.car && p.car.mode === 'parked') p.car.remove(); p.car = null; p.used = 1; } for (const c of [...cars]) if (!c.keep && near([c.x, c.z])) { if (c.park) { c.park.car = null; c.park = null; } c.remove(); } }
export function updateParks(x, z) { if (!builtParks) makeParks(); const r = Q.tree * .95, r2 = r * r, o2 = (r + 25) ** 2; for (const p of parks) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < r2) { if (!p.car && !p.used) { const c = p.car = new Car(p.type, p.col, 'parked'); c.park = p; c.place(p[0], p[1], p[2]); c.st[0] = 0; cars.push(c); } } else if (d > o2) { if (p.car) { if (p.car.mode === 'parked') p.car.remove(); p.car = null; } p.used = 0; } } }
on('woken', c => { if (c.park) { c.park.car = null; c.park.used = 1; c.park = null; } });

export const tally = { lane: 0 };
let spawnT = 0, first = true;
export function stepTraffic(dt, f, people) { // f: focus { x, z, dx, dz, car, foot }
  phase.t -= dt; if (phase.t < 0) { phase.t = .3; phase.dirty = true; }
  const T = []; for (const c of cars) if (c.mode === 'lane') T.push(c); tally.lane = T.length; const obs = []; for (const c of cars) if (c.mode !== 'parked') obs.push(c);
  const sir = obs.filter(o => o.siren && o.body && !o.dead);
  for (const c of T) {
    let yl = 0; if (!c.siren) for (const o of sir) { const dx = c.x - o.x, dz = c.z - o.z; if (dx * dx + dz * dz < 3200) { yl = 1; break; } }
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), H = c.t.H, W = c.t.W; let gap = 99, lv = 0, who = null;
    for (const o of obs) { if (o === c) continue; const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 1600) continue; const lz = dx * fx + dz * fz; if (lz < 0) continue; const lx = Math.abs(dx * fz - dz * fx), oy = o.yaw - c.yaw, cw = Math.abs(Math.cos(oy)), sw = Math.abs(Math.sin(oy)); if (lx > W + o.t.W * cw + o.t.H * sw + .22) continue; if (o.mode === 'lane' && c.con && o.con && c.wait > 5) continue; const g = lz - H - (o.t.H * cw + o.t.W * sw); if (g < gap) { gap = g; who = o; const ov = o.body ? o.body.v[0] * fx + o.body.v[2] * fz : o.v * Math.cos(oy); lv = Math.max(0, ov); } }
    if (f.foot) { const dx = f.x - c.x, dz = f.z - c.z, lz = dx * fx + dz * fz, lx = Math.abs(dx * fz - dz * fx); if (lz > 0 && lz < 26 && lx < W + .5 && lz - H - .4 < gap) { gap = lz - H - .4; lv = 0; who = 'you'; } }
    const pd = people(c.x + fx * (H + 4), c.z + fz * (H + 4), 4.5, c.x, c.z, fx, fz, W + .45); if (pd < 99 && pd - H < gap) { gap = pd - H - .4; lv = 0; who = 'ped'; }
    let v0 = c.v0, L = c.con ? c.con.l : len(c.lane.i, c.lane.j, c.lane.d); if (c.con && c.con.turn) v0 = c.con.turn > 0 ? 5 : 7.5; else if (!c.con && c.nx.turn && L - c.s < 24) v0 = Math.min(v0, 5 + (L - c.s) * .3); if (c.v0 && c.siren) v0 *= 1.4;
    let red = false; if (!c.con) { const stop = L - 5.2 - H - c.s; if (stop > -1.5) { const ph = phase.of(c.nx.i, c.nx.j, c.lane.d), can = c.v * c.v / 2 / 4.6 < stop; if (ph === 0 || (ph === 1 && can) || (ph === 2 && c.nx.turn < 0 && stop < 6 && oncoming(c, T))) { if (stop < gap) { gap = Math.max(.05, stop); lv = 0; who = 'light'; red = true; } } } }
    const ss = 1.9 + c.v * 1.15 + c.v * (c.v - lv) / 7.2; let a = 2.6 * (1 - (c.v / v0) ** 4 - (Math.max(ss, 1.9) / Math.max(gap, .3)) ** 2); a = clamp(a, -9.5, 2.6); if (gap < .4) a = -9.5; c.acc = damp(c.acc, a, 7, dt); c.v = Math.max(0, c.v + a * dt); if (gap < 1 && c.v < .35) c.v = 0;
    c.wait = c.v < .5 ? c.wait + dt : 0; c.brk = c.acc < -.8 || c.v < .3 ? 1 : 0;
    // The horn: stuck behind you, a wreck, or somebody asleep at a green light
    c.hornT = (c.hornT ?? rr.r(1, 3)) - dt; if (c.wait > 1.3 && c.hornT < 0 && !red && who !== 'light') { const you = who === f.car || who === 'you'; if (you || (who && who.body) || (c.wait > 3 && rr.b(.35)) || (who === 'ped' && rr.b(.3))) { c.horn = rr.r(.15, you ? 1.1 : .5); emit('horn', c, c.horn); } c.hornT = you ? rr.r(.9, 2.4) : rr.r(2, 6.5); }
    // Changing lane
    c.lc -= dt; let blink = c.con && c.con.turn ? (c.con.turn > 0 ? 2 : 1) : !c.con && c.nx.turn && L - c.s < 34 ? (c.nx.turn > 0 ? 2 : 1) : 0;
    if (!c.con && c.lc < 0 && c.s > 10 && L - c.s > 26 && Math.abs(c.lat) < .2 && c.v > 1 && !shut.has(c.lane.i + ',' + c.lane.j + ',' + c.lane.d)) { const slow = gap < 22 && lv < c.v0 * .7 && who !== 'light'; c.lc = rr.r(2, 5); if (slow || rr.b(.18)) { const k = 1 - c.lane.k; if (!T.some(o => o !== c && !o.con && o.lane.i === c.lane.i && o.lane.j === c.lane.j && o.lane.d === c.lane.d && o.lane.k === k && o.s > c.s - 13 && o.s < c.s + 13) && !(f.car && Math.abs(f.car.x - c.x) < 14 && Math.abs(f.car.z - c.z) < 14)) { c.lat = LANE[c.lane.k] - LANE[k]; c.lane = { ...c.lane, k }; c.nx = next(c.lane); c.lc = rr.r(8, 20); c.bl = c.lat > 0 ? 1 : 2; } } }
    c.v0b ??= c.v0; if (yl && !c.con) c.v0 = Math.min(c.v0b, 4.5); else c.v0 = c.v0b; const lat0 = c.lat + (c.pull || 0), pw = yl && !c.con ? (c.lane.k ? .75 : 1.0) : 0, pr = (c.pull || 0); if (!c.con || pr) c.pull = pr + clamp(pw - pr, -1.1 * dt, 1.3 * dt) * (c.v > .3 ? 1 : 0); if (c.lat) { const st = Math.min(1.5, .4 + c.v * .12) * dt * Math.min(1, .25 + Math.abs(c.lat)); c.lat = Math.abs(c.lat) <= st ? 0 : c.lat - Math.sign(c.lat) * st; blink = c.bl || blink; } c.yo = damp(c.yo, 0, 2.5, dt); c.st[3] = (blink & 3) | (c.siren ? 4 : 0);
    c.s += c.v * dt; if (c.s > L) { c.s -= L; if (c.con) { c.lane = { i: c.nx.i, j: c.nx.j, d: c.nx.d, k: c.nx.k }; c.con = null; c.lat = 0; c.nx = next(c.lane); } else { join(c); c.lat = 0; } }
    const y0 = c.yaw, vl = dt > 0 ? (c.lat + (c.pull || 0) - lat0) / dt : 0, yaw = where(c) - Math.atan2(vl, Math.max(c.v, 3)) + c.yo; const yr = dt > 0 ? wrapPi(yaw - y0) / dt : 0; c.yaw = yaw; c.pitch = damp(c.pitch, clamp(-c.acc * .0085, -.03, .055), 6, dt); c.roll = damp(c.roll, clamp(yr * c.v * .011, -.07, .07), 5, dt);
    const g0 = groundH(c.x + Math.sin(yaw) * 1.4, c.z + Math.cos(yaw) * 1.4), g1 = groundH(c.x - Math.sin(yaw) * 1.4, c.z - Math.cos(yaw) * 1.4); c.y = (g0 + g1) / 2; const pt = c.pitch; c.pitch = pt - Math.atan2(g0 - g1, 2.8); c.pose(); c.pitch = pt; for (let i = 0; i < 4; i++) { const w = c.wh[i]; w[1] += c.v * dt / c.t.r; w[0] = i < 2 ? clamp(yr * 2.7 / Math.max(c.v, 2), -.5, .5) : 0; }
  }
  // Shaken but still drivable: find the lane again and carry on
  for (const c of cars) if (c.was === 'lane' && c.body && !c.assist && !c.ai && c.hp > 62 && c.up > .95 && c.still > 2.6 && !c.leak && !c.wh.some(w => w[3] || Math.abs(w[4]) > .12)) { const l = nearestLane(c.x, c.z, c.yaw); if (l && Math.abs(l.lat) < 2 && Math.abs(l.a) < .5) { c.body = null; c.asleep = false; setLane(c, l.L, l.s); c.lat = l.lat; c.yo = l.a; c.v = 0; for (const w of c.wh) w[2] = 0; } else c.still = -4; }
  // Bring in cars from out of sight, let go of the ones left behind
  spawnT -= dt; if (spawnT < 0) {
    spawnT = .12; for (const c of [...cars]) { if (c.assist || c.keep || c.mode === 'parked') continue; const dx = c.x - f.x, dz = c.z - f.z, d = Math.hypot(dx, dz), ah = (dx * f.dx + dz * f.dz) / (d || 1); if (d > 265 || c.was !== 'mine' && ((d > 125 && ah < -.1) || (c.body && c.age > 25 && d > 95 && ah < .2))) c.remove(); }
    let tries = first ? 600 : 12, have = cars.reduce((n, c) => n + (c.mode === 'lane' ? 1 : 0), 0); while (tries-- > 0 && have < Q.traffic) {
      const i = clamp(nearX(f.x) + rr.i(7) - 3, 0, NX), j = clamp(nearZ(f.z) + rr.i(7) - 3, 0, NZ), d = rr.i(4); if (!exists(i, j, d)) continue; const L = { i, j, d, k: shut.has(i + ',' + j + ',' + d) ? 0 : rr.i(2) }, s = rr.r(6, len(i, j, d) - 14); lanePos(L, s, LANE[L.k], P); const dx = P[0] - f.x, dz = P[1] - f.z, D = Math.hypot(dx, dz), ah = (dx * f.dx + dz * f.dz) / D; if (first ? D < 16 || D > 210 : D > 240 || D < (ah > .25 ? 155 : 80)) continue; if (cars.some(o => o.mode !== 'parked' && (o.x - P[0]) ** 2 + (o.z - P[1]) ** 2 < 170)) continue; const ty = pickCar(), c = new Car(ty, paint(ty), 'lane'); setLane(c, L, s); c.v = c.v0 * .7; c.yaw = where(c); cars.push(c); c.pose(); have++; }
    first = false;
  }
}
export const resetTraffic = () => { for (const c of [...cars]) if (!c.keep) { if (c.park) c.park.car = null; c.remove(); } first = true; };
const oncoming = (c, T) => { const od = (c.lane.d + 2) % 4; return T.some(o => o !== c && ((!o.con && o.lane.d === od && o.nx.i === c.nx.i && o.nx.j === c.nx.j && o.nx.turn >= 0 && len(o.lane.i, o.lane.j, od) - o.s < 26 && o.v > 2) || (o.con && o.lane.d === od && o.nx.i === c.nx.i && o.nx.j === c.nx.j && o.nx.turn === 0 && o.s < o.con.l * .7))) && c.wait < 14; };
export function nearestLane(x, z, yaw) { let best = null; const fx = Math.sin(yaw), fz = Math.cos(yaw), d = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 0 : 2) : (fz > 0 ? 1 : 3), [dx, dz] = DIR[d]; const i = d % 2 ? nearX(x) : (() => { for (let q = 0; q < NX; q++) if (x > ax[q] && x < ax[q + 1]) return d === 0 ? q : q + 1; return -1; })(), j = d % 2 ? (() => { for (let q = 0; q < NZ; q++) if (z > az[q] && z < az[q + 1]) return d === 1 ? q : q + 1; return -1; })() : nearZ(z); if (i < 0 || j < 0 || !exists(i, j, d)) return null; const s = (x - ax[i]) * dx + (z - az[j]) * dz - R, off = (x - ax[i]) * -dz + (z - az[j]) * dx; if (s < 2 || s > len(i, j, d) - 8) return null; for (const k of shut.has(i + ',' + j + ',' + d) ? [0] : [0, 1]) { const lat = off - LANE[k]; if (!best || Math.abs(lat) < Math.abs(best.lat)) best = { L: { i, j, d, k }, s, lat, a: wrapPi(yaw - Math.atan2(dx, dz)) }; } return best; }
export { exists, len, lanePos, where };

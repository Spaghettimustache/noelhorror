// ===== MAP 1: THE WOODS. One big dead tree in the middle with a door in it, a camp where you wake up, and eight places in
// the trees where a lantern might be burning. (Same woods every time; which four places have the lanterns changes.)
import * as THREE from '../vendor/three.module.min.js';
import { V3, UP, rng, fbm, vnoise, smooth, clamp, lerp } from './util.js';
import { mat, makeTextures, finish, canvas, bakeShadows } from './gfx.js';
import { paintSky, skyDome, skyEye } from './sky.js';
import { Buf, M, box, tube, blob } from './build.js';
import { solid, buildWorld, SURF } from './physics.js';

export const SUN = new V3(0.26, 0.37, -0.93).normalize();   // just up, behind the big tree when you're looking from the camp
const CELL = 2, N = 84, HALF = N * CELL / 2, EDGE = 54, CHUNK = 28;
export const OUT = 65;   // past this you've left the woods (you haven't)
const ring = (deg, r) => [Math.sin(deg * Math.PI / 180) * r, Math.cos(deg * Math.PI / 180) * r];   // (0 = south, where the camp is)
export const CAMP = { pos: ring(0, 43), r: 6 };
const PLACES = [['shack', 42, 40, 5], ['graves', 82, 36, 7], ['swings', 122, 42, 5], ['snowmen', 160, 33, 6.5], ['pond', 202, 41, 9], ['stand', 240, 35, 5], ['well', 280, 43, 4.5], ['log', 320, 34, 6]]
  .map(([name, deg, r, size]) => ({ name, pos: ring(deg, r), r: size, yaw: deg * Math.PI / 180 }));
const FLAT = [{ pos: [0, 0], r: 8 }, CAMP, ...PLACES];
const R = rng(2412);

// ---- the ground
const rough = (x, z) => (fbm(x / 20 + 50, z / 20 + 50, 11, 4) - 0.5) * 5.5 + (fbm(x / 5, z / 5, 12, 2) - 0.5) * 0.5;
for (const f of FLAT) f.y = rough(...f.pos) * 0.6;
function heightRaw(x, z) {
  let h = rough(x, z); const d = Math.hypot(x, z);
  for (const f of FLAT) { const k = smooth(f.r + 7, f.r, Math.hypot(x - f.pos[0], z - f.pos[1])); if (k > 0) h = lerp(h, f.y, k); }
  if (d > EDGE) h += Math.min(17, (d - EDGE) * 2.1) + fbm(x / 6, z / 6, 14, 3) * Math.min(4, (d - EDGE) * 0.7);
  return h;
}
const H = new Float32Array((N + 1) * (N + 1));
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = heightRaw(i * CELL - HALF, j * CELL - HALF);
let ground = null; export const useGround = f => { ground = f; };   // (another map's ground; null = these woods)
export function groundAt(x, z) {
  if (ground) return ground(x, z);
  const u = clamp((x + HALF) / CELL, 0, N - 0.001), v = clamp((z + HALF) / CELL, 0, N - 0.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (N + 1) + i;
  const h00 = H[k], h10 = H[k + 1], h01 = H[k + N + 1], h11 = H[k + N + 2]; return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
}
// ---- the trails: from the camp to the big tree, and from there out to each place
const TRAILS = [CAMP, ...PLACES].map((p, n) => { const pts = [], [x, z] = p.pos, L = Math.hypot(x, z); for (let i = 0; i <= 12; i++) { const t = i / 12, w = Math.sin(t * Math.PI) * (vnoise(t * 3.3, n * 7.7, 5) - 0.5) * 13; pts.push([x * t - z / L * w, z * t + x / L * w]); } return pts; });
function trailDist(x, z) { let b = 99; for (const t of TRAILS) for (let i = 0; i < t.length - 1; i++) { const [ax, az] = t[i], [bx, bz] = t[i + 1], dx = bx - ax, dz = bz - az, k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); b = Math.min(b, Math.hypot(x - ax - dx * k, z - az - dz * k)); } return b; }

export function buildForest(scene) {
  const T = makeTextures(), mats = {
    ground: mat({ map: T.ground, vcol: true, smooth: true, bump: 0.05, gloss: 0.22 }), dirt: mat({ map: T.dirt, vcol: true, smooth: true, bump: 0.03 }), rock: mat({ map: T.rock, vcol: true, smooth: true, bump: 0.05, gloss: 0.12 }), bark: mat({ map: T.bark, vcol: true, smooth: true, bump: 0.05 }), birch: mat({ map: T.birch, vcol: true, smooth: true, bump: 0.02, gloss: 0.08 }), plank: mat({ map: T.plank, vcol: true, bump: 0.02, gloss: 0.05 }),
    needles: mat({ map: T.needles, vcol: true, cut: 0.5, double: true, thru: 0.9 }), grass: mat({ map: T.grass, vcol: true, cut: 0.5, double: true, sway: 0.05, thru: 1 }), snow: mat({ map: T.snow, vcol: true, smooth: true, bump: 0.03, gloss: 0.2, thru: 0.15 }), cloth: mat({ map: T.cloth, vcol: true, double: true, thru: 0.7 }), ice: mat({ map: T.ice, vcol: true, gloss: 1 }), paint: mat({ vcol: true, smooth: true, gloss: 0.15 }),
  };
  const buckets = new Map(), obstacles = [], trees = [], live = { T, mats };
  const bucket = (key, x, z) => { const k = `${key}|${Math.floor(x / CHUNK)}|${Math.floor(z / CHUNK)}`; if (!buckets.has(k)) buckets.set(k, new Buf()); return buckets.get(k); };
  const put = (key, x, z, draw, slip = null, surf = SURF.WOOD) => { const b = bucket(key, x, z), from = b.n; draw(b); if (slip !== null) solid(b, from, b.n, slip, surf); };
  const block = (x, z, r) => obstacles.push({ x, z, r });

  // ground
  const vert = (i, j) => new V3(i * CELL - HALF, H[j * (N + 1) + i], j * CELL - HALF);
  const hAt = (i, j) => H[clamp(j, 0, N) * (N + 1) + clamp(i, 0, N)], bump = (i, j) => new V3(hAt(i - 1, j) - hAt(i + 1, j), 2 * CELL, hAt(i, j - 1) - hAt(i, j + 1)).normalize();
  const shade = v => { const t = trailDist(v.x, v.z), k = (0.72 + fbm(v.x / 9, v.z / 9, 33, 3) * 0.5) * lerp(0.4, 1, smooth(0.3, 2.4, t)); return [k, k * lerp(0.93, 1, smooth(0.3, 2.4, t)), k * lerp(0.82, 1, smooth(0.3, 2.4, t))]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1), mx = a.x + 1, mz = a.z + 1, far = Math.hypot(mx, mz), cliff = far > EDGE + 1.5; if (far > OUT + 16) continue;
    const W = v => [v.x / 5, v.z / 5], ca = shade(a), cb = shade(b), cc = shade(c), cd = shade(d);
    put(cliff ? 'rock' : 'ground', mx, mz, B => { B.tri(a, d, b, W(a), W(d), W(b), ca, cd, cb, [bump(i, j), bump(i, j + 1), bump(i + 1, j)]); B.tri(b, d, c, W(b), W(d), W(c), cb, cd, cc, [bump(i + 1, j), bump(i, j + 1), bump(i + 1, j + 1)]); }, cliff ? 1 : 0, cliff ? SURF.STONE : SURF.SNOW);
  }

  // trees
  const log = (pts, radii, key, x, z, o = {}, solidly = true) => put(key, x, z, b => tube(b, pts, radii, o.sides || 6, { uv: [2, 0.4], jag: 0.18, seed: Math.floor(R() * 1e6), ...o }), solidly ? 0 : null);
  function limb(base, dir, len, r, key, x, z, depth = 0, solidly = true) {
    const p = [base], d = dir.clone(); for (let i = 0; i < 3; i++) { p.push(p[i].clone().addScaledVector(d, len / 3)); d.add(new V3((R() - 0.5) * 0.6, R() * 0.5 - 0.12, (R() - 0.5) * 0.6)).normalize(); }
    log(p, [r, r * 0.75, r * 0.5, r * 0.18], key, x, z, { sides: r > 0.09 ? 5 : 3 }, solidly);
    if (depth > 0) for (let i = 1; i < 3; i++) limb(p[i], d.clone().add(new V3((R() - 0.5) * 2, R() * 0.8, (R() - 0.5) * 2)).normalize(), len * 0.5, r * 0.45, key, x, z, depth - 1, false);
  }
  function trunk(x, z, h, r, key, lean = 0.05) {
    const y = groundAt(x, z), a = R() * 6.28, p = []; for (let i = 0; i <= 4; i++) { const t = i / 4; p.push(new V3(x + Math.cos(a) * h * lean * t * t + (i && i < 4 ? (R() - 0.5) * 0.25 : 0), y - 0.4 + (h + 0.4) * t, z + Math.sin(a) * h * lean * t * t)); }
    log(p, [r * 1.35, r, r * 0.78, r * 0.5, r * 0.12], key, x, z, { sides: 7 }); block(x, z, r + 0.1); trees.push({ x, z, r, h }); return p;
  }
  const onTrunk = (p, h) => { const t = clamp(h) * 4, i = Math.min(3, Math.floor(t)); return p[i].clone().lerp(p[i + 1], t - i); };
  function pine(x, z) {
    const h = 9 + R() * 6, r = 0.24 + R() * 0.22, p = trunk(x, z, h, r, 'bark', 0.03), low = 3.1 + R() * 1.6, tone = 0.6 + R() * 0.5; trees[trees.length - 1].low = groundAt(x, z) + low - 0.8;   // (where its needles start)
    for (let i = 0, n = 2 + Math.floor(R() * 4); i < n; i++) { const a = R() * 6.28, k = (0.9 + R() * (low - 0.6)) / h; limb(onTrunk(p, k), new V3(Math.cos(a), 0.12, Math.sin(a)), 0.7 + R() * 1.1, 0.05 + R() * 0.035, 'bark', x, z); }
    for (let i = 0, n = 8; i < n; i++) {
      const t = i / (n - 1), c = onTrunk(p, (low + (h - low - 0.6) * t) / h), rad = lerp(2.5, 0.5, Math.pow(t, 0.85)) * (0.8 + R() * 0.35), top = c.clone().add(new V3(0, lerp(1.35, 1.2, t), 0)), sides = 7, off = R(), k = tone * (0.75 + R() * 0.4);
      put('needles', x, z, b => { const e = []; for (let s = 0; s < sides; s++) { const a = (s + off) / sides * 6.283, q = rad * (0.75 + R() * 0.45); e.push(new V3(c.x + Math.cos(a) * q, c.y - 0.15 - R() * 0.65, c.z + Math.sin(a) * q)); } for (let s = 0; s < sides; s++) b.tri(top, e[(s + 1) % sides], e[s], [(s + 0.5) * 0.6, 0.98], [(s + 1) * 0.6, 0.02], [s * 0.6, 0.02], [k, k, k], [k * 0.75, k * 0.75, k * 0.75]); });
    }
  }
  function bare(x, z, key) {
    const h = 6 + R() * 6, p = trunk(x, z, h, 0.18 + R() * 0.24, key, 0.12);
    for (let i = 0, n = 5 + Math.floor(R() * 5); i < n; i++) { const a = R() * 6.28 + i * 2.4, k = 0.16 + 0.78 * (i / n) + R() * 0.05; limb(onTrunk(p, k), new V3(Math.cos(a), 0.35 + R() * 0.4, Math.sin(a)).normalize(), (1.3 + R() * 1.6) * (1.2 - k * 0.7), 0.05 + 0.06 * (1 - k) + R() * 0.02, key, x, z, k > 0.3 ? 1 : 0); }
  }
  const spots = [], tooNear = (x, z, g) => spots.some(s => Math.hypot(s[0] - x, s[1] - z) < g);
  for (let tries = 0; tries < 9000 && spots.length < 470; tries++) {
    const d = Math.sqrt(R()) * (EDGE + 6), a = R() * 6.283, x = Math.cos(a) * d, z = Math.sin(a) * d, gap = 2.3 + vnoise(x / 13, z / 13, 88) * 3.4;
    if (FLAT.some(f => Math.hypot(x - f.pos[0], z - f.pos[1]) < f.r + 0.6) || trailDist(x, z) < 1.25 || tooNear(x, z, gap)) continue;
    spots.push([x, z]); const k = R(); k < 0.56 ? pine(x, z) : bare(x, z, k < 0.8 ? 'bark' : 'birch');
  }
  // undergrowth: dead grass, rocks, fallen logs
  for (let i = 0; i < 2600; i++) { const d = Math.sqrt(R()) * (EDGE + 2), a = R() * 6.283, x = Math.cos(a) * d, z = Math.sin(a) * d; if (trailDist(x, z) < 1 || (Math.abs(x) < 3.2 && z > 1 && z < 12) || Math.hypot(x - PLACES[4].pos[0], z - PLACES[4].pos[1]) < 9 || Math.hypot(x - PLACES[0].pos[0], z - PLACES[0].pos[1]) < 3.3) continue;
    const y = groundAt(x, z) - 0.05, s = 0.35 + R() * 0.55, h = s * (0.5 + R() * 0.4), k = 0.5 + R() * 0.6, q = R() * 3; put('grass', x, z, b => { for (const t of [q, q + 1.57]) { const c = Math.cos(t) * s / 2 * 1.5, e = Math.sin(t) * s / 2 * 1.5; b.quad(new V3(x - c, y, z - e), new V3(x + c, y, z + e), new V3(x + c, y + h, z + e), new V3(x - c, y + h, z - e), [0, 0], [1, 0], [1, 1], [0, 1], [k, k, k]); } }); }
  for (let i = 0; i < 70; i++) { const d = 9 + Math.sqrt(R()) * 45, a = R() * 6.283, x = Math.cos(a) * d, z = Math.sin(a) * d; if (trailDist(x, z) < 1.6 || tooNear(x, z, 1.4) || FLAT.some(f => Math.hypot(x - f.pos[0], z - f.pos[1]) < f.r)) continue;
    const s = 0.3 + R() * 0.9; put('rock', x, z, b => blob(b, M(x, groundAt(x, z) + s * 0.15, z, R(), R() * 6, 0), s, s * 0.7, s * 1.1, 1, { jag: 0.35, seed: i, uv: 2, col: [0.8, 0.85, 0.95] }), 0, SURF.STONE); block(x, z, s); }
  for (let i = 0; i < 16; i++) { const d = 12 + R() * 38, a = R() * 6.283, x = Math.cos(a) * d, z = Math.sin(a) * d; if (trailDist(x, z) < 3.2 || FLAT.some(f => Math.hypot(x - f.pos[0], z - f.pos[1]) < f.r + 3)) continue; const w = R() * 6.28, L = 2 + R() * 2, r = 0.2 + R() * 0.14; const e = s => { const X = x + Math.cos(w) * L * s, Z = z + Math.sin(w) * L * s; return new V3(X, groundAt(X, Z) + r * 0.7, Z); }; log([e(-1), e(0).add(new V3(0, 0.05, 0)), e(1)], [r, r * 0.95, r * 0.7], 'bark', x, z, { sides: 7 }); }

  // ---- things made of planks, in a place's own space (x right, z out from the big tree)
  const at = (p, yaw = p.yaw || 0) => { const m = M(p.pos[0], p.y, p.pos[1], 0, yaw, 0); return { m, w: (x, y, z) => new V3(x, y, z).applyMatrix4(m), x: p.pos[0], z: p.pos[1] }; };
  const plank = (S, x, y, z, w, h, d, o = {}) => put(o.key || 'plank', S.x, S.z, b => box(b, S.m.clone().multiply(M(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0)), w, h, d, { uv: o.uv || 1, col: o.col || [0.85, 0.85, 0.9] }), o.air ? null : o.slip || 0, o.surf ?? SURF.WOOD);
  const stump = (S, x, z, h = 0.42, r = 0.24) => { const c = S.w(x, 0, z); c.y = groundAt(c.x, c.z); log([c.clone().add(new V3(0, -0.2, 0)), c.clone().add(new V3(0, h, 0))], [r * 1.2, r], 'bark', S.x, S.z, { sides: 8 }); block(c.x, c.z, r); return c.add(new V3(0, h, 0)); };
  const text = (S, x, y, z, w, h, ry, lines, o = {}) => {   // painted on a board
    const c = canvas(384, Math.round(384 * h / w), (g, W, HH) => { if (!o.clear) { g.fillStyle = '#4a3a2c'; g.fillRect(0, 0, W, HH); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '150,120,90'},${R() * 0.22})`; g.fillRect(R() * W, R() * HH, 20 + R() * 60, 1 + R() * 2); } } g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => { g.font = `${l[1]}px "Reenie Beanie", cursive`; g.fillStyle = l[2] || '#e8dfc8'; g.fillText(l[0], W / 2, HH * (i + 0.55) / lines.length, W * 0.92); }); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat({ map: finish(c, false) })); m.matrixAutoUpdate = false; m.matrix.copy(S.m).multiply(M(x, y, z, o.rx || 0, ry, 0)); scene.add(m); return m;
  };

  const solid2 = (S, x, y, z, w, h, d) => put('hidden', S.x, S.z, b => box(b, S.m.clone().multiply(M(x, y, z)), w, h, d), 0);

  // THE CAMP: you wake up here. A tent, a fire that's nearly out, and a sign somebody left.
  { const S = at(CAMP, 0), Y = new V3();
    const tent = (x, z, yaw) => { const m = S.m.clone().multiply(M(x, 0, z, 0, yaw, 0)); put('cloth', S.x, S.z, b => { const P = (a, c, d) => new V3(a, c, d).applyMatrix4(m); for (const s of [-1, 1]) b.quad(P(s * 1.1, 0, 1.4), P(s * 1.1, 0, -1.4), P(0, 1.35, -1.4), P(0, 1.35, 1.4), [0, 0], [3, 0], [3, 2], [0, 2]); b.tri(P(-1.1, 0, -1.4), P(1.1, 0, -1.4), P(0, 1.35, -1.4), [0, 0], [2, 0], [1, 1.5]); }, 0, SURF.WOOD); };
    tent(-2.9, 1.6, 0.7); tent(3, 2.4, -0.9); block(S.x - 2.9, S.z + 1.6, 1.2); block(S.x + 3, S.z + 2.4, 1.2);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; put('rock', S.x, S.z, b => blob(b, S.m.clone().multiply(M(Math.cos(a) * 0.55, 0.04, 1.2 + Math.sin(a) * 0.55, a)), 0.15, 0.12, 0.15, 0, { jag: 0.4, seed: i }), 0, SURF.STONE); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.4; log([S.w(Math.cos(a) * 0.42, 0.02, 1.2 + Math.sin(a) * 0.42), S.w(0, 0.32, 1.2)], [0.055, 0.03], 'bark', S.x, S.z, { sides: 5, col: [0.3, 0.26, 0.24] }); }
    for (const [x, z, r] of [[-1.5, 0.5, 0.3], [1.6, 0.9, -0.5]]) log([S.w(x - 0.1, 0.16, z - 0.7), S.w(x + r * 0.2, 0.16, z + 0.7)], [0.17, 0.16], 'bark', S.x, S.z, { sides: 7 });
    live.fire = S.w(0, 0.22, 1.2);
    const B = { ...S, m: S.m.clone().multiply(M(-1.75, 0, -2.7, 0, 0.55, 0)) };   // (the sign: off to the left, turned to you)
    for (const x of [-0.75, 0.75]) plank(B, x, 0.55, 0, 0.09, 1.2, 0.09, { rz: x * 0.05 }); plank(B, 0, 0.8, 0, 1.7, 0.85, 0.05);
    text(B, 0, 0.8, 0.055, 1.62, 0.78, 0, [['4 lanterns. 4 notes.', 50], ['then the door in the big tree', 40], ['YELLOW lights are ours', 42, '#f2c14e'], ["don't go to the RED ones", 44, '#ff4a36']]);
    plank(B, 0, 0.22, 0.01, 1.3, 0.24, 0.05); live.board = B.m.clone().multiply(M(0, 0.22, 0.045));   // (and under it, the room's code)
    block(S.x - 1.75, S.z - 2.7, 0.9); }

  // THINGS THAT SHOULDN'T BE OUT HERE: doors with nothing behind them, somebody's toys, a telly that's still on
  { const C = { rose: [0.92, 0.5, 0.62], mint: [0.42, 0.8, 0.66], yel: [0.95, 0.72, 0.2], blue: [0.28, 0.46, 0.92], red: [0.88, 0.14, 0.14], white: [0.92, 0.9, 0.88], green: [0.36, 0.74, 0.2], lil: [0.66, 0.5, 0.9] }, dark = mat({ keep: true, color: [0, 0, 0], emit: 1 }), beside = (n, t, off) => { for (let k = 0; k < 40; k++) for (const s of [1, -1]) { const tr = TRAILS[n], u = clamp(t + (k % 2 ? -1 : 1) * k * 0.012, 0.12, 0.9) * 12, i = Math.floor(u), a = tr[i], b = tr[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), px = lerp(a[0], b[0], u - i), pz = lerp(a[1], b[1], u - i), x = px - dz / L * off * s, z = pz + dx / L * off * s; if (trailDist(x, z) > off * 0.8 && !tooNear(x, z, 1.5) && Math.hypot(x, z) > 9 && !FLAT.some(f => Math.hypot(x - f.pos[0], z - f.pos[1]) < f.r)) return at({ pos: [x, z], y: groundAt(x, z) - 0.06 }, Math.atan2(px - x, pz - z)); } return null; };
    const paint = (S, x, y, z, w, h, d, col, o = {}) => plank(S, x, y, z, w, h, d, { key: 'paint', col, ...o });
    for (const [n, t, c, ajar] of [[0, 0.62, 'rose', 0.5], [2, 0.5, 'yel', 0], [4, 0.6, 'blue', 0.9], [6, 0.5, 'mint', 0.35], [8, 0.55, 'red', 0]]) { const S = beside(n, t, 2); if (!S) continue; for (const s of [-1, 1]) paint(S, s * 0.5, 1.05, 0, 0.1, 2.1, 0.16, C.white); paint(S, 0, 2.13, 0, 1.1, 0.1, 0.16, C.white); const D = { ...S, m: S.m.clone().multiply(M(-0.45, 0, 0.05, 0, -ajar, 0)) }; paint(D, 0.45, 1.05, 0, 0.88, 2.04, 0.05, C[c]); for (const y of [0.55, 1.5]) for (const x of [0.25, 0.65]) paint(D, x, y, 0.026, 0.28, 0.72, 0.012, C[c].map(v => v * 0.8), { air: true }); put('paint', S.x, S.z, b => blob(b, D.m.clone().multiply(M(0.8, 1.02, 0.06)), 0.035, 0.035, 0.035, 1, { col: [1.1, 0.8, 0.3] }), null);
      const o = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.06), dark); o.matrixAutoUpdate = false; o.matrix.copy(S.m).multiply(M(0, 1.05, -0.03)); scene.add(o); const back = new THREE.Mesh(o.geometry, dark); back.matrixAutoUpdate = false; back.matrix.copy(S.m).multiply(M(0, 1.05, -0.04, 0, Math.PI, 0)); scene.add(back); solid2(S, 0, 1.05, -0.035, 0.9, 2.06, 0.02); block(S.x, S.z, 0.65); }
    const toys = (S, list) => { for (const [x, z, s, c, ry, y = 0] of list) { const g = S.w(x, 0, z), h = groundAt(g.x, g.z) - S.m.elements[13]; paint(S, x, h + s / 2 + y, z, s, s, s, C[c], { ry }); } }; { const S = beside(5, 0.55, 2.3); if (S) { toys(S, [[-0.5, 0, 0.6, 'blue', 0.3], [0.3, 0.2, 0.6, 'red', -0.4], [-0.1, 0.05, 0.5, 'yel', 0.8, 0.6], [0.95, 0.5, 0.42, 'green', 1.1]]); block(S.x, S.z, 1); } }
    { const S = beside(3, 0.5, 1.9); if (S) { const c = S.w(0, 0, 0); stump(S, 0, 0, 0.5, 0.3); paint(S, 0, 0.76, 0, 0.66, 0.5, 0.44, [0.16, 0.12, 0.12]); for (const s of [-1, 1]) put('paint', S.x, S.z, b => tube(b, [S.w(s * 0.04, 1, 0), S.w(s * 0.3, 1.45, -0.05)], [0.008, 0.005], 4, { col: [0.6, 0.6, 0.6] }), null); const r = rng(5), tv = finish(canvas(64, 48, (g, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 80 + r() * 120 | 0; g.fillStyle = `rgb(${v},${v},${v + 12})`; g.fillRect(x, y, 1, 1); } g.fillStyle = '#101018'; g.fillRect(20, 14, 5, 9); g.fillRect(39, 14, 5, 9); g.strokeStyle = '#101018'; g.lineWidth = 3; g.beginPath(); g.arc(32, 22, 15, 0.45, Math.PI - 0.45); g.stroke(); }), false), o = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.38), mat({ map: tv, emit: 0.95, fogK: 0.6 })); o.matrixAutoUpdate = false; o.matrix.copy(S.m).multiply(M(0, 0.77, 0.224)); scene.add(o); live.tv = c.add(new V3(0, 0.8, 0)); } }
    // the swings had colours once, and one balloon is still up, over the graves
    { const S = at(FLAT.find(f => f.name === 'graves')), b0 = S.w(-1.6, 0, 1.6); b0.y = groundAt(b0.x, b0.z); const top = b0.clone().add(new V3(0.1, 2.5, 0)); put('paint', S.x, S.z, b => tube(b, [b0, b0.clone().lerp(top, 0.5).add(new V3(0.07, 0, 0.03)), top], [0.004, 0.004, 0.004], 3, { col: [0.8, 0.8, 0.8] }), null); put('paint', S.x, S.z, b => blob(b, new THREE.Matrix4().makeTranslation(top.x, top.y + 0.28, top.z), 0.25, 0.31, 0.25, 2, { col: [0.95, 0.06, 0.08] }), null); } }

  const anchors = {};   // where the lantern stands in each place
  const P = Object.fromEntries(PLACES.map(p => [p.name, p]));
  // THE SHACK: three rooms' worth of cold in one room
  { const S = at(P.shack), w = 4.2, d = 3.4, h = 2.3, t = 0.12;
    plank(S, 0, 0.04, 0, w, 0.1, d); for (const s of [-1, 1]) plank(S, s * w / 2, h / 2, 0, t, h, d); plank(S, 0, h / 2, d / 2, w, h, t);
    plank(S, -w / 2 + 0.75, h / 2, -d / 2, 1.5, h, t); plank(S, w / 2 - 0.75, h / 2, -d / 2, 1.5, h, t); plank(S, 0, h - 0.3, -d / 2, 1.3, 0.6, t);
    for (const s of [-1, 1]) plank(S, s * w / 4, h + 0.42, 0, w / 2 + 0.35, 0.1, d + 0.7, { rz: -s * 0.38, col: [0.7, 0.75, 0.85] });
    for (const z of [-d / 2, d / 2]) put('plank', S.x, S.z, b => { const q = [S.w(-w / 2, h, z), S.w(w / 2, h, z), S.w(0, h + 0.82, z)], u = [[0, 0], [4, 0], [2, 1]]; b.tri(...q, ...u); b.tri(q[1], q[0], q[2], u[1], u[0], u[2]); }, 0);
    plank(S, 0.9, 0.52, 0.95, 1.4, 0.07, 0.75); for (const x of [0.3, 1.5]) plank(S, x, 0.28, 0.95, 0.08, 0.45, 0.6); plank(S, -1.35, 0.3, 0.8, 1, 0.45, 1.6, { key: 'cloth' }); plank(S, -0.72, 1.05, -d / 2 - 0.42, 0.06, 1.95, 0.85, { ry: 0.25 });
    for (const x of [-1.6, 0, 1.6]) block(S.w(x, 0, d / 2).x, S.w(x, 0, d / 2).z, 0.7); anchors.shack = S.w(0.9, 0.56, 0.95); }
  // THE GRAVES
  { const S = at(P.graves);
    for (let i = 0; i < 15; i++) { const x = (i % 5 - 2) * 2.2 + (R() - 0.5) * 0.7, z = (Math.floor(i / 5) - 1) * 2.7 + (R() - 0.5) * 0.7; if (i === 7) continue; const l = (R() - 0.5) * 0.4;
      if (R() < 0.55) { plank(S, x, 0.5, z, 0.12, 1.3, 0.1, { rz: l, rx: l * 0.5 }); plank(S, x - l * 0.3, 0.8, z, 0.62, 0.12, 0.1, { rz: l, rx: l * 0.5 }); } else plank(S, x, 0.35, z, 0.6, 1, 0.16, { rz: l * 0.6, rx: l * 0.6, key: 'rock', surf: SURF.STONE });
      put('dirt', S.x, S.z, b => blob(b, S.m.clone().multiply(M(x, -0.06, z + 0.85)), 0.42, 0.2, 0.85, 1, { jag: 0.25, seed: i, uv: 2 }), 0, SURF.SNOW); }
    // the open one, with your lantern at its head
    plank(S, 0, 0.75, 0.25, 0.16, 1.9, 0.13); plank(S, 0, 1.25, 0.25, 0.95, 0.16, 0.13); anchors.graves = stump(S, 0.62, 0.35, 0.36, 0.22); put('dirt', S.x, S.z, b => blob(b, S.m.clone().multiply(M(0, -0.08, -1.1)), 0.6, 0.06, 1.1, 1, { uv: 2, col: [0.12, 0.1, 0.1] }));
    text(S, 0, 1.25, 0.18, 0.86, 0.15, Math.PI, [['Y O U', 60, '#cfc6b0']]); }
  // THE SWINGS: one of them is moving
  { const S = at(P.swings), iron = { key: 'paint', col: [0.8, 0.16, 0.14], uv: 3, surf: SURF.STONE };
    for (const x of [-2, 2]) for (const s of [-1, 1]) plank(S, x, 1.25, s * 0.55, 0.09, 2.75, 0.09, { rx: s * 0.42, ...iron }); plank(S, 0, 2.45, 0, 4.2, 0.09, 0.09, iron); live.swings = [];
    for (const x of [-1, 0.95]) { const g = new THREE.Group(), b = new Buf(); box(b, M(0, -1.95, 0), 0.62, 0.05, 0.28, { uv: 2 }); for (const s of [-1, 1]) box(b, M(s * 0.27, -0.97, 0), 0.02, 1.95, 0.02, { col: [0.4, 0.36, 0.34] }); g.add(new THREE.Mesh(b.geometry(), mats.plank)); g.position.copy(S.w(x, 2.42, 0)); g.rotation.y = P.swings.yaw; g.rotation.order = 'YXZ'; scene.add(g); live.swings.push(g); }
    for (const [x, z] of [[-3.3, 1.8], [3.2, -1.9]]) { plank(S, x, 0.3, z, 1.5, 0.07, 0.3, { rz: 0.35, ry: x }); plank(S, x, 0.14, z, 0.15, 0.3, 0.3, iron); }   // little seesaws
    anchors.swings = stump(S, 0, 1.9, 0.4); block(S.w(-2, 0, 0).x, S.w(-2, 0, 0).z, 0.4); block(S.w(2, 0, 0).x, S.w(2, 0, 0).z, 0.4); }
  // THE SNOWMEN: they're only looking
  { const S = at(P.snowmen), g = new Buf(), c = new Buf(), s2 = new Buf(); blob(g, M(0, 0.32, 0), 0.46, 0.4, 0.46, 1, { jag: 0.14, seed: 4, uv: 2 }); blob(g, M(0, 0.86, 0), 0.34, 0.31, 0.34, 1, { jag: 0.14, seed: 5, uv: 2 }); blob(g, M(0, 1.28, 0), 0.24, 0.24, 0.24, 1, { jag: 0.1, seed: 6, uv: 2 });
    for (const s of [-1, 1]) { blob(c, M(s * 0.085, 1.34, -0.2), 0.045, 0.055, 0.04, 0, { col: [0.05, 0.05, 0.05] }); tube(s2, [new V3(s * 0.3, 0.92, 0), new V3(s * 0.62, 1.12, -0.08), new V3(s * 0.8, 1.05, -0.24)], [0.025, 0.018, 0.008], 4); for (const e of [-0.12, 0.12]) tube(s2, [new V3(s * 0.7, 1.09, -0.16), new V3(s * 0.88, 1.16 + e, -0.3)], [0.012, 0.004], 3); }
    for (let i = -4; i <= 4; i++) { const a = i / 4 * 0.75; blob(c, M(Math.sin(a) * 0.17, 1.2 - Math.cos(a * 1.6) * 0.05, -0.22 + Math.abs(a) * 0.07), 0.02, 0.045, 0.02, 0, { col: [0.05, 0.05, 0.05] }); } tube(s2, [new V3(0, 1.27, -0.22), new V3(0, 1.25, -0.5)], [0.035, 0.006], 5, { col: [1.6, 0.7, 0.3] });
    const G3 = [g, c, s2].map(b => b.geometry(true)), mm = [mats.snow, mats.snow, mats.bark]; live.snowmen = [];
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + 0.3, o = new THREE.Group(), p = S.w(Math.cos(a) * 4.6, 0, Math.sin(a) * 4.6); G3.forEach((q, k) => o.add(new THREE.Mesh(q, mm[k]))); o.position.set(p.x, groundAt(p.x, p.z), p.z); o.rotation.y = Math.atan2(p.x - S.x, p.z - S.z) + Math.PI; o.scale.setScalar(0.85 + R() * 0.35); o.userData = { home: o.position.clone(), seen: 0 }; scene.add(o); live.snowmen.push(o); }
    anchors.snowmen = stump(S, 0, 0, 0.4); }
  // THE POND: ice (there's nothing to hold on to), and a boat that never made it across
  { const S = at(P.pond), r = 8.2, n = 22, y = 0.1, e = i => { const a = i / n * 6.283, q = r * (0.86 + vnoise(i * 0.9, 3, 9) * 0.2); return S.w(Math.cos(a) * q, y, Math.sin(a) * q); }, c = S.w(0, y, 0); const uv = v => [v.x / 4, v.z / 4];
    put('ice', S.x, S.z, b => { for (let i = 0; i < n; i++) { const p = e(i), q = e((i + 1) % n), m = c.clone().lerp(p, 0.5), k = c.clone().lerp(q, 0.5); b.tri(c, k, m, uv(c), uv(k), uv(m)); b.tri(m, k, q, uv(m), uv(k), uv(q)); b.tri(m, q, p, uv(m), uv(q), uv(p)); } }, 0.9, SURF.ICE);
    const hull = z => { const t = clamp(Math.abs(z) / 1.5), w = 0.6 * (1 - t * t * 0.85); return { w, y: 0.12 + t * t * 0.18 }; }; const m = S.m.clone().multiply(M(0.4, 0.02, 0.3, 0.05, 0.6, 0.14)), Pt = (x, yy, z) => new V3(x, yy, z).applyMatrix4(m);
    put('plank', S.x, S.z, b => { for (let i = 0; i < 6; i++) { const z0 = -1.5 + i * 0.5, z1 = z0 + 0.5, A = hull(z0), B = hull(z1); for (const s of [-1, 1]) { const q = [Pt(s * A.w * 0.5, A.y, z0), Pt(s * B.w * 0.5, B.y, z1), Pt(s * B.w, B.y + 0.42, z1), Pt(s * A.w, A.y + 0.42, z0)]; b.quad(...q, [0, 0], [1, 0], [1, 1], [0, 1]); b.quad(...q.reverse(), [0, 1], [1, 1], [1, 0], [0, 0]); } b.quad(Pt(-A.w * 0.5, A.y, z0), Pt(-B.w * 0.5, B.y, z1), Pt(B.w * 0.5, B.y, z1), Pt(A.w * 0.5, A.y, z0), [0, 0], [1, 0], [1, 1], [0, 1]); } }, 0);
    put('plank', S.x, S.z, b => box(b, m.clone().multiply(M(0, 0.36, 0)), 1, 0.06, 0.34, {}), 0); anchors.pond = Pt(0, 0.4, 0); }
  // THE STAND: a hunter's platform, with a dead tree fallen against it for a ramp
  { const S = at(P.stand), h = 2.6; for (const x of [-1.1, 1.1]) for (const z of [-1.1, 1.1]) { plank(S, x, h / 2, z, 0.16, h + 0.3, 0.16, { rz: x * 0.04, rx: -z * 0.04 }); block(S.w(x, 0, z).x, S.w(x, 0, z).z, 0.2); }
    plank(S, 0, h, 0, 2.7, 0.12, 2.7); for (const s of [-1, 1]) plank(S, s * 1.3, h + 0.55, 0, 0.07, 0.1, 2.7); for (const s of [-1, 1]) plank(S, s * 0.95, h + 0.55, 1.3, 0.8, 0.1, 0.07); for (const x of [-1.3, 1.3]) for (const z of [-1.3, 1.3]) plank(S, x, h + 0.35, z, 0.09, 0.7, 0.09);
    const a = S.w(0.2, 0, -6.6); a.y = groundAt(a.x, a.z) - 0.2; log([a, S.w(0.1, h * 0.52, -3.9), S.w(0, h - 0.22, -1.25)], [0.5, 0.46, 0.38], 'bark', S.x, S.z, { sides: 8, jag: 0.08 }); for (let i = 0; i < 6; i++) plank(S, 0, 0.45 + i * 0.4, 1.43, 0.8, 0.07, 0.07); for (const s of [-1, 1]) plank(S, s * 0.4, h / 2 + 0.05, 1.47, 0.08, h + 0.3, 0.06);
    const foot = S.w(0, h + 0.06, 1.45); live.ladders = [{ at: foot, into: S.w(0, h + 0.06, 0).sub(foot).setY(0).normalize() }]; anchors.stand = S.w(0.6, h + 0.06, 0.6); }   // (hands climb the rungs; on foot you walk into it)
  // THE WELL
  { const S = at(P.well), n = 10; for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const a = (i + k * 0.5) / n * 6.283; plank(S, Math.cos(a) * 0.85, 0.12 + k * 0.24, Math.sin(a) * 0.85, 0.56, 0.24, 0.26, { ry: -a + Math.PI / 2, key: 'rock', surf: SURF.STONE, uv: 1.5, col: [0.6 + R() * 0.3, 0.7, 0.75] }); }
    put('dirt', S.x, S.z, b => tube(b, [S.w(0, 0.05, 0), S.w(0, 0.09, 0)], [0.8, 0.8], 10, { col: [0, 0, 0] }), 0); for (const s of [-1, 1]) plank(S, s * 0.95, 1.05, 0, 0.12, 2.1, 0.12); for (const s of [-1, 1]) plank(S, 0, 2.2, s * 0.42, 2.3, 0.07, 0.98, { rx: s * 0.6 }); log([S.w(-0.95, 1.6, 0), S.w(0.95, 1.6, 0)], [0.07, 0.07], 'bark', S.x, S.z); block(S.x, S.z, 1.2); live.well = S.w(0, 0.6, 0); anchors.well = stump(S, 0.3, -1.75, 0.4); }
  // THE LOG: hollow, and the lantern's inside
  { const S = at(P.log, P.log.yaw + 0.55), pts = [-3.6, -1.2, 1.2, 3.6].map((z, i) => S.w([0, 0.12, -0.06, 0][i], 0.8, z)); log(pts, [1.12, 1.15, 1.1, 1.02], 'bark', S.x, S.z, { sides: 10, caps: false, jag: 0.1, seed: 5 }); log(pts, [0.98, 1, 0.96, 0.9], 'bark', S.x, S.z, { sides: 10, caps: false, jag: 0.1, seed: 5, inside: true, col: [0.55, 0.5, 0.5] });
    const up = S.w(0, 1.8, -1); limb(up, new V3(0.3, 1, 0.2).normalize(), 2, 0.13, 'bark', S.x, S.z, 1); for (const z of [-2.5, 0, 2.5]) block(S.w(0, 0, z).x, S.w(0, 0, z).z, 1.2); put('dirt', S.x, S.z, b => box(b, S.m.clone().multiply(M(0, 0.02, 0)), 1.2, 0.12, 7.4, { uv: 0.7 }), 0, SURF.SNOW); anchors.log = S.w(0.45, 0.1, 0); live.logEnds = [S.w(0, 0.7, -4.6), S.w(0, 0.7, 4.6)]; }

  // THE BIG TREE: N, O, E and L hang from it, and there's a door where its trunk should be
  { const S = at({ pos: [0, 0], y: FLAT[0].y }, 0), y = S.m.elements[13];
    log([S.w(0, -0.6, 0), S.w(0.1, 2.2, 0), S.w(-0.25, 6, -0.3), S.w(0.35, 10.5, -0.2), S.w(0.1, 15.5, 0.3)], [1.75, 1.15, 0.95, 0.6, 0.12], 'bark', 0, 0, { sides: 11, uv: [5, 0.3], jag: 0.2 }); block(0, 0, 1.7);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.35; if (Math.sin(a) > 0.8) continue; const c = Math.cos(a), s = Math.sin(a), l = 3 + R() * 1.8; log([S.w(c * 0.8, 0.75, s * 0.8), S.w(c * 1.8, 0.3, s * 1.8), S.w(c * l, -0.25, s * l)], [0.42, 0.26, 0.08], 'bark', 0, 0, { sides: 6 }); }
    for (let i = 0; i < 17; i++) { const k = 0.2 + i / 17 * 0.72, a = i * 2.4 + 0.5; limb(S.w(0, 15.5 * k, 0), new V3(Math.cos(a), 0.28 + k * 0.5, Math.sin(a)).normalize(), lerp(5.4, 1.8, k), lerp(0.24, 0.07, k), 'bark', 0, 0, 2); }
    log([S.w(0, 3.9, 0.6), S.w(-0.4, 4.15, 2.1), S.w(-2.9, 4, 3)], [0.3, 0.24, 0.12], 'bark', 0, 0); log([S.w(0, 3.7, 0.6), S.w(0.5, 4.1, 2.1), S.w(2.9, 4.1, 3)], [0.3, 0.24, 0.12], 'bark', 0, 0);
    // the letters: twigs tied together, with little bulbs along them
    const LETTERS = { N: [[[0, 0], [0, 1], [0.62, 0], [0.62, 1]]], O: [[[0.2, 0], [0, 0.25], [0, 0.75], [0.2, 1], [0.45, 1], [0.64, 0.75], [0.64, 0.25], [0.45, 0], [0.2, 0]]], E: [[[0.55, 0], [0, 0], [0, 1], [0.58, 1]], [[0, 0.52], [0.45, 0.52]]], L: [[[0, 1], [0, 0], [0.56, 0]]] };
    live.letters = ['N', 'O', 'E', 'L'].map((ch, i) => {
      const g = new THREE.Group(), tw = new Buf(), bulbs = new Buf(), s = 0.95; for (const st of LETTERS[ch]) for (let k = 0; k < st.length - 1; k++) { const p = st[k].concat(), q = st[k + 1], a = new V3((p[0] - 0.31) * s, p[1] * s - 1.6, 0), b = new V3((q[0] - 0.31) * s, q[1] * s - 1.6, 0), d = b.clone().sub(a); tube(tw, [a.clone().addScaledVector(d, -0.06), a.clone().lerp(b, 0.5).add(new V3((R() - 0.5) * 0.04, (R() - 0.5) * 0.04, 0)), b.clone().addScaledVector(d, 0.06)], [0.045, 0.04, 0.03], 5, { jag: 0.3, seed: k + i * 9 }); for (let u = 0, n = Math.max(2, Math.round(d.length() / 0.17)); u < n; u++) { const c = a.clone().addScaledVector(d, (u + 0.5) / n); blob(bulbs, M(c.x, c.y, 0.055), 0.032, 0.042, 0.032, 0); } }
      for (const x of [-0.2, 0.2]) tube(tw, [new V3(x, -0.6, 0), new V3(x * 0.6, 0.1, 0)], [0.008, 0.008], 3, { col: [1.3, 1.2, 1] });
      const bm = mat({ keep: true, color: [0.2, 0.16, 0.12], emit: 0 }); g.add(new THREE.Mesh(tw.geometry(), mats.bark), new THREE.Mesh(bulbs.geometry(), bm)); g.position.copy(S.w(-1.85 + i * 1.23, 4.05, 2.25 + Math.abs(i - 1.5) * 0.28)); g.rotation.order = 'YXZ'; g.rotation.y = (i - 1.5) * 0.12; scene.add(g); return { g, bulbs: bm, on: 0, pos: g.position.clone().add(new V3(0, -1.1, 0.4)) }; });
    // the door
    for (const s of [-1, 1]) plank(S, s * 0.56, 0.82, 1.72, 0.16, 1.75, 0.5, { col: [0.7, 0.62, 0.6] }); plank(S, 0, 1.74, 1.72, 1.36, 0.18, 0.5, { col: [0.7, 0.62, 0.6] });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 1.66), mat({ keep: true, color: [1.6, 1.35, 0.85], emit: 1, fogK: 0.15 })); glow.position.copy(S.w(0, 0.83, 1.74)); scene.add(glow); const beam = new THREE.Mesh(new THREE.PlaneGeometry(6, 6.5), mat({ keep: true, map: T.glow, color: [1, 0.72, 0.3], emit: 1, blend: true, add: true, fogK: 0.1, opacity: 0 })); beam.position.copy(S.w(0, 0.95, 2.05)); scene.add(beam);
    const slab = new THREE.Group(), sb = new Buf(); for (let i = 0; i < 4; i++) box(sb, M(0.12 + i * 0.25, 0.82, 0), 0.24, 1.6 - (i % 2) * 0.02, 0.07, { uv: 1.1, col: [0.62, 0.3, 0.26] }); for (const v of [0.35, 1.3]) box(sb, M(0.5, v, 0.05), 0.96, 0.1, 0.04, { col: [0.45, 0.4, 0.4] }); blob(sb, M(0.86, 0.8, 0.08), 0.045, 0.045, 0.045, 1, { col: [1.8, 1.5, 0.7] });
    slab.add(new THREE.Mesh(sb.geometry(), mats.plank)); slab.position.copy(S.w(-0.49, 0, 1.92)); scene.add(slab); live.door = { slab, glow, beam, open: 0, pos: S.w(0, 0.7, 1.75), y }; }

  let draws = 0, tris = 0;
  for (const [k, b] of buckets) { if (k.startsWith('hidden')) continue; const mt = mats[k.split('|')[0]], round = 'SMOOTH_N' in mt.defines, g = b.geometry(round); if (!round) g.deleteAttribute('normal'); const m = new THREE.Mesh(g, mt); m.matrixAutoUpdate = false; m.userData.chunk = true; scene.add(m); draws++; tris += b.n / 9; }
  const world = buildWorld(), solids = world.tris; buckets.clear();
  for (const o of [...live.swings, ...live.snowmen, live.door.slab, ...live.letters.map(l => l.g)]) o.traverse(q => { q.userData.noShadow = true; });   // (they move)
  live.shadow = bakeShadows(scene, SUN, [0, 2, 0], 68, 19); live.sky = skyDome(scene, paintSky({ w: 1536, h: 512, seed: 41, sun: SUN, disc: 0.05, streaks: 1, banks: 0.75, top: [0.16, 0.2, 0.46], mid: [0.72, 0.42, 0.52], low: [1, 0.6, 0.38], gold: [1.02, 0.5, 0.15], lit: [1, 0.52, 0.28], dark: [0.4, 0.27, 0.42] }), 106);
  live.skyEyes = [[-0.5, 0.42, -0.76, 21], [0.86, 0.5, -0.2, 18], [0.2, 0.62, 0.78, 24], [-0.92, 0.45, 0.3, 19]].map(([x, y, z, s]) => skyEye(live.sky, new V3(x, y, z).normalize(), 72, s));
  live.places = PLACES.map(p => ({ name: p.name, at: anchors[p.name], centre: new V3(p.pos[0], p.y, p.pos[1]), r: p.r }));
  return Object.assign(live, { world, obstacles, trees, stats: { draws, tris, solids, trees: trees.length }, spawn: { pos: new V3(CAMP.pos[0], CAMP.y + 0.05, CAMP.pos[1] - 0.6), yaw: 0 } });
}

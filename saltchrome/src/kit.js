// ===== The kit. Every building is bashed together from these parts: walls, ledges, balconies, awnings, fire escapes, signs, roof junk.
// S is the far shell (always there). D is the close-up detail, streamed in around you.
import { hex, NONE } from './buf.js';
import { L } from './textures.js';
const BAY = 3.4, FL = 3.3;
const C = { steel: hex(0x5b6066), dark: hex(0x24272b), white: hex(0xf0ece2), conc: hex(0xb9b5ac), roof: hex(0x8d8880), wood: hex(0x7a5433), rust: hex(0x7c4a30), green: hex(0x4c6b3a), alu: hex(0xc4c8cb), black: hex(0x15171a), pot: hex(0xb0623c) };
const PASTEL = [0xf3c9b0, 0xf6e3b8, 0xcfe3d6, 0xf2b8a6, 0xe9d6ea, 0xfaf0dc, 0xbfd9e0, 0xf0d08c, 0xffffff].map(hex), BRICK = [0xa8563c, 0x8f4634, 0xb9704c, 0x7c4636, 0xc49a78, 0xa06a50, 0x6d4a44].map(hex), GLASSY = [0xd9dcde, 0x9aa7b0, 0xb79a72, 0x4c545c, 0xe8e4da, 0x6f8790].map(hex), CONC = [0xcfc8bb, 0xb8b2a6, 0xd9cdb8, 0xa9a7a2].map(hex), WARE = [0x9fb0b0, 0xb8a58a, 0x8a9aa6, 0xa36a4c, 0xc9c2b2, 0x6d8078].map(hex), AWN = [0xb8322a, 0x1f6d63, 0xe0a63a, 0x274b7a, 0xefe6d2, 0x8f1d4d, 0x2e5a34].map(hex);

export const rect = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
const cham = (x0, z0, x1, z1, c) => [[x0 + c, z1], [x1 - c, z1], [x1, z1 - c], [x1, z0 + c], [x1 - c, z0], [x0 + c, z0], [x0, z0 + c], [x0, z1 - c]];
const round = (cx, cz, r, n = 16) => Array.from({ length: n }, (_, i) => { const a = -i / n * Math.PI * 2; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
const frame = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), tx = (q[0] - p[0]) / l, tz = (q[1] - p[1]) / l; return { ox: p[0], oz: p[1], tx, tz, nx: -tz, nz: tx, l, n: Math.max(1, Math.round(l / BAY)) }; };
const sides = poly => poly.map((p, i) => frame(p, poly[(i + 1) % poly.length]));
// A wall: one quad, with the facade square repeated once per window
function wall(S, f, y0, rows, h, lay, col, seed, n = f.n) { const N = [f.nx, 0, f.nz], x1 = f.ox + f.tx * f.l, z1 = f.oz + f.tz * f.l; S.quad([f.ox, y0, f.oz], [x1, y0, z1], [x1, y0 + rows * h, z1], [f.ox, y0 + rows * h, f.oz], N, col, .85, lay, [0, 0, n, rows], seed); }
function shopfronts(S, f, y0, h, col, R, opts) { const w = f.l / f.n; for (let i = 0; i < f.n; i++) { const a = f.ox + f.tx * w * i, b = f.oz + f.tz * w * i; S.quad([a, y0, b], [a + f.tx * w, y0, b + f.tz * w], [a + f.tx * w, y0 + h, b + f.tz * w], [a, y0 + h, b], [f.nx, 0, f.nz], col, .8, opts[(R() * opts.length) | 0], [0, 0, 1, 1], R.i(255)); } }
function cap(S, poly, y, col = C.roof, lay = L.roof) { let cx = 0, cz = 0; for (const p of poly) { cx += p[0]; cz += p[1]; } cx /= poly.length; cz /= poly.length; const k = S.v(cx, y, cz, 0, 1, 0, col, .95, cx / 6, cz / 6, lay, 0, 0), v = poly.map(p => S.v(p[0], y, p[1], 0, 1, 0, col, .95, p[0] / 6, p[1] / 6, lay, 0, 0)); for (let i = 0; i < v.length; i++) S.tri(k, v[i], v[(i + 1) % v.length]); }
const parapet = (S, poly, y, h, col, t = .3) => { for (const f of sides(poly)) S.fbox(f.ox, f.oz, f.tx, f.tz, 0, f.l, y, y + h, -t, .06, col, .85, 0, ''); };
const ledge = (B, f, y, h, d, col, over = 0) => B.fbox(f.ox, f.oz, f.tx, f.tz, -over, f.l + over, y, y + h, 0, d, col, .75, 0, 'b');
const at = (f, u, d) => [f.ox + f.tx * u + f.nx * d, f.oz + f.tz * u + f.nz * d];
function sign(B, f, u0, u1, y0, y1, d, R, k = R.i(24)) { const lay = L.sign0 + (k >> 2), r = 3 - (k & 3), a = at(f, u0, d), b = at(f, u1, d); B.fbox(f.ox, f.oz, f.tx, f.tz, u0 - .04, u1 + .04, y0 - .04, y1 + .04, 0, d - .01, C.dark, .5, 0, 'bf'); B.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [f.nx, 0, f.nz], C.white, .5, lay, [0, r / 4, 1, (r + 1) / 4], 0); }
// A neon blade sign, sticking out from the wall so you read it from down the street
function neon(S, f, u, y0, h, R) { const k = R.i(8), w = h * .15 * 1.35, a = at(f, u, .35), b = at(f, u, .35 + w), t = .09, uv = [k / 8, 0, (k + 1) / 8, 1], sd = R.i(255), tx = f.tx * t, tz = f.tz * t; S.quad([b[0] + tx, y0, b[1] + tz], [a[0] + tx, y0, a[1] + tz], [a[0] + tx, y0 + h, a[1] + tz], [b[0] + tx, y0 + h, b[1] + tz], [f.tx, 0, f.tz], C.white, .4, L.neon, uv, sd); S.quad([a[0] - tx, y0, a[1] - tz], [b[0] - tx, y0, b[1] - tz], [b[0] - tx, y0 + h, b[1] - tz], [a[0] - tx, y0 + h, a[1] - tz], [-f.tx, 0, -f.tz], C.white, .4, L.neon, uv, sd); S.fbox(f.ox, f.oz, f.tx, f.tz, u - t, u + t, y0, y0 + h, .35 + w, .37 + w, C.dark, .5, 0, ''); for (const q of [.15, .85]) S.fbox(f.ox, f.oz, f.tx, f.tz, u - .04, u + .04, y0 + h * q, y0 + h * q + .08, 0, .4, C.dark, .5, 0, 'b'); }
function awning(D, f, u0, u1, y, d, R) { const c = R.pick(AWN), A = at(f, u0, 0), B = at(f, u1, 0), P = at(f, u0, d), Q = at(f, u1, d), n = [f.nx * .5, .86, f.nz * .5]; D.quad([P[0], y - .55, P[1]], [Q[0], y - .55, Q[1]], [B[0], y, B[1]], [A[0], y, A[1]], n, c, .9); D.quad([A[0], y - .02, A[1]], [B[0], y - .02, B[1]], [Q[0], y - .57, Q[1]], [P[0], y - .57, P[1]], [0, -1, 0], c, .9); D.quad([P[0], y - .8, P[1]], [Q[0], y - .8, Q[1]], [Q[0], y - .55, Q[1]], [P[0], y - .55, P[1]], [f.nx, 0, f.nz], R.b(.4) ? C.white : c, .9); }
function ac(D, x, y, z, R) { const w = R.r(.8, 1.7), h = R.r(.7, 1.3), d = R.r(.8, 1.4); D.box(x - w, y + .15, z - d, x + w, y + .15 + h, z + d, C.alu, .45, .4, 'd'); D.cyl(x, y + .15 + h, z, y + .25 + h, d * .7, d * .7, 10, C.dark, .5); for (const s of [-1, 1]) D.box(x + s * w * .8 - .08, y, z - d, x + s * w * .8 + .08, y + .16, z + d, C.dark); }
function tank(D, x, y, z, R) { const r = R.r(1.3, 1.9), b = y + 2.2; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) D.rod([x + a * r * .7, y, z + c * r * .7], [x + a * r * .6, b, z + c * r * .6], .09, 5, C.rust); D.box(x - r * .8, b - .1, z - r * .8, x + r * .8, b, z + r * .8, C.rust); D.cyl(x, b, z, b + r * 1.7, r, r * .96, 14, C.wood, .9); D.cyl(x, b + r * 1.7, z, b + r * 2.4, r * 1.06, .02, 14, C.steel, .6, .3, false); for (const q of [.3, .8, 1.3]) D.cyl(x, b + r * q, z, b + r * q + .06, r * 1.015, r * 1.015, 14, C.dark, .5, .5, false); }
function roofKit(S, D, x0, z0, x1, z1, y, R, o = {}) {
  const w = x1 - x0, d = z1 - z0; if (w < 6 || d < 6) return; const cx = R.r(x0 + w * .3, x1 - w * .3), cz = R.r(z0 + d * .3, z1 - d * .3);
  S.box(cx - 1.8, y, cz - 1.5, cx + 1.8, y + 2.7, cz + 1.5, o.col || C.conc, .9, 0, 'd'); D.fbox(cx - 1.8, cz + 1.5, 1, 0, 1.2, 2.3, y, y + 2.1, 0, .06, C.steel, .5, .3);
  const n = Math.min(9, 2 + (w * d / 70 | 0)); for (let i = 0; i < n; i++) { const x = R.r(x0 + 2, x1 - 2), z = R.r(z0 + 2, z1 - 2), t = R(); if (Math.abs(x - cx) < 3.8 && Math.abs(z - cz) < 3.4) continue; if (t < .55) ac(D, x, y, z, R); else if (t < .75) { D.cyl(x, y, z, y + .9, .22, .22, 8, C.alu, .4, .5, false); D.cyl(x, y + .9, z, y + 1.15, .42, .1, 8, C.alu, .4, .5); } else if (t < .9) { D.rod([x, y, z], [x, y + R.r(2.5, 6), z], .035, 4, C.dark); D.rod([x - .7, y + 2, z], [x + .7, y + 2, z], .025, 4, C.dark); } else D.fbox(x, z, 1, 0, -1.6, 1.6, y + .5, y + .56, -1, 1, hex(0x1b2a4a), .15, .6, ''); }
  if (o.tank && w > 9) tank(S, x0 + w * (cx > x0 + w / 2 ? .22 : .78), y, z0 + d * (cz > z0 + d / 2 ? .26 : .74), R);
}
function escape(D, f, u, y0, rows, R) { // iron fire escape
  const w = 3; for (let r = 0; r < rows; r++) { const y = y0 + r * FL + .1; D.fbox(f.ox, f.oz, f.tx, f.tz, u, u + w, y - .05, y, 0, 1.05, C.black, .6, .4, 'b'); D.fbox(f.ox, f.oz, f.tx, f.tz, u, u + w, y + .92, y + .97, 1.0, 1.05, C.black, .6, .4, ''); for (let i = 0; i <= 8; i++) { const a = at(f, u + w * i / 8, 1.03); D.rod([a[0], y, a[1]], [a[0], y + .95, a[1]], .014, 3, C.black); } if (r < rows - 1) { const s = r % 2, a = at(f, u + (s ? w - .4 : .4), .55), b = at(f, u + (s ? .5 : w - .5), .55); D.rod([a[0] - f.nx * .22, y, a[1] - f.nz * .22], [b[0] - f.nx * .22, y + FL, b[1] - f.nz * .22], .035, 4, C.black); D.rod([a[0] + f.nx * .22, y, a[1] + f.nz * .22], [b[0] + f.nx * .22, y + FL, b[1] + f.nz * .22], .035, 4, C.black); for (let i = 1; i < 9; i++) { const t = i / 9, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; D.rod([x - f.nx * .22, y + FL * t, z - f.nz * .22], [x + f.nx * .22, y + FL * t, z + f.nz * .22], .02, 3, C.black); } } }
}
function balcony(D, f, u0, u1, y, d, kind, col, R) {
  D.fbox(f.ox, f.oz, f.tx, f.tz, u0, u1, y - .16, y, 0, d, col, .8, 0, 'b');
  if (kind === 0) { const g = hex(0x9fc0c0); D.fbox(f.ox, f.oz, f.tx, f.tz, u0, u1, y + .05, y + .95, d - .04, d - .01, g, .08, .75, 'b'); D.fbox(f.ox, f.oz, f.tx, f.tz, u0, u1, y + .95, y + 1.0, d - .07, d, C.alu, .3, .8, ''); }
  else if (kind === 1) { D.fbox(f.ox, f.oz, f.tx, f.tz, u0, u1, y + .95, y + 1.0, d - .05, d, C.dark, .4, .5, ''); const n = Math.max(3, (u1 - u0) / .28 | 0); for (let i = 0; i <= n; i++) { const a = at(f, u0 + (u1 - u0) * i / n, d - .025); D.rod([a[0], y, a[1]], [a[0], y + .96, a[1]], .012, 3, C.dark); } }
  else D.fbox(f.ox, f.oz, f.tx, f.tz, u0, u1, y, y + .9, d - .12, d, col, .85, 0, '');
  if (R.b(.3)) { const a = at(f, u0 + .5, d - .4); D.cyl(a[0], y, a[1], y + .35, .14, .2, 7, C.pot, .9); D.cyl(a[0], y + .33, a[1], y + .95, .30, .08, 6, C.green, .95); }
}
function door(D, f, u, R) { D.fbox(f.ox, f.oz, f.tx, f.tz, u - 1.8, u + 1.8, 3.1, 3.3, 0, 2, C.dark, .4, .4, 'b'); for (const s of [-1.6, 1.6]) { const a = at(f, u + s, 1.85); D.cyl(a[0], .1, a[1], 3.1, .07, .07, 8, C.alu, .25, .9, false); } }
function billboard(S, x, z, y, tx, tz, R) { const nx = -tz, nz = tx, k = R.i(4), w = 8, h = 4, P = (u, v, d) => [x + tx * u + nx * d, y + v, z + tz * u + nz * d]; for (const u of [-2.6, 2.6]) { S.rod(P(u, 0, -.2), P(u, 2.2, -.2), .1, 5, C.steel, .5, .5); S.rod(P(u, 0, -1.6), P(u, 4.6, -.2), .06, 4, C.steel, .5, .5); } S.fbox(x, z, tx, tz, -w / 2, w / 2, y + 2, y + 2 + h, -.3, 0, C.dark, .6, 0, 'f'); S.quad(P(-w / 2, 2, .02), P(w / 2, 2, .02), P(w / 2, 2 + h, .02), P(-w / 2, 2 + h, .02), [nx, 0, nz], C.white, .5, L.ad0 + (k >> 1), [0, k & 1 ? 0 : .5, 1, k & 1 ? .5 : 1]); }

// ===== Styles. b = { x0, z0, x1, z1, floors, blind: which sides touch a neighbour (s e n w) }
const isBlind = (b, i) => b.blind & (1 << i);
export const STYLES = {
  glass(S, D, b, R) {
    const col = R.pick(GLASSY), lay = R.pick([L.curtain, L.spandrel, L.spandrel, L.fins]), base = rect(b.x0, b.z0, b.x1, b.z1), pod = 2, w = b.x1 - b.x0, d = b.z1 - b.z0, seed = R.i(255);
    let y = 0; sides(base).forEach((f, i) => { wall(S, f, 0, 1, 4.6, L.lobby, col, seed, Math.max(1, f.l / 4.6 | 0)); wall(S, f, 4.6, pod, FL, L.ribbon, col, seed); ledge(S, f, 4.5, .35, .5, col); ledge(D, f, 4.6 + pod * FL, .3, .25, col, .25); if (i < 4 && !isBlind(b, i)) { door(D, f, f.l / 2, R); for (let u = 3; u < f.l - 2; u += 6.5) if (Math.abs(u - f.l / 2) > 3) { D.fbox(f.ox, f.oz, f.tx, f.tz, u, u + 2.2, 0, .55, .7, 1.4, C.conc, .8, 0, ''); D.fbox(f.ox, f.oz, f.tx, f.tz, u + .08, u + 2.12, .55, .95, .76, 1.34, C.green, .98, 0, 'd'); } } });
    y = 4.6 + pod * FL; cap(S, base, y); parapet(S, base, y, .7, col);
    let ins = Math.min(w, d) * R.r(.06, .16), left = Math.max(3, b.floors - pod - 1); const shape = R(), tiers = left > 14 ? 1 + R.i(3) : 1; let x0 = b.x0 + ins, x1 = b.x1 - ins, z0 = b.z0 + ins, z1 = b.z1 - ins, poly;
    for (let t = 0; t < tiers; t++) {
      const n = t === tiers - 1 ? left : Math.max(3, left * R.r(.45, .7) | 0); left -= n; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.min(x1 - x0, z1 - z0) / 2;
      poly = shape < .5 ? rect(x0, z0, x1, z1) : shape < .8 ? cham(x0, z0, x1, z1, r * .32) : round(cx, cz, r, 18);
      for (const f of sides(poly)) { wall(S, f, y, n, FL, lay, col, seed + t); if (f.l > 5) for (let k = 0; k <= 2; k++) S.fbox(f.ox, f.oz, f.tx, f.tz, f.l * k / 2 - .14, f.l * k / 2 + .14, y, y + n * FL + .5, 0, .28, col, .4, .3, 'bd'); }
      y += n * FL; cap(S, poly, y); parapet(S, poly, y, 1.1, col); if (t < tiers - 1) { x0 += 2.6; x1 -= 2.6; z0 += 2.6; z1 -= 2.6; if (x1 - x0 < 8 || z1 - z0 < 8) { left = 0; break; } }
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = (x1 - x0) * .28, hd = (z1 - z0) * .28, h = R.r(3, 6.5); for (const f of sides(rect(cx - hw, cz - hd, cx + hw, cz + hd))) wall(S, f, y, 1, h, L.corr, col, 0); cap(S, rect(cx - hw, cz - hd, cx + hw, cz + hd), y + h); if (b.floors > 22) { S.cyl(cx, y + h, cz, y + h + R.r(9, 20), .35, .05, 6, C.white, .4, .5, false); }
    roofKit({ box() { } }, D, x0, z0, x1, z1, y, R); return y + h;
  },
  deco(S, D, b, R) {
    const col = R.pick(PASTEL), trim = R.pick(PASTEL), seed = R.i(255), P = rect(b.x0, b.z0, b.x1, b.z1), n = b.floors - 1, top = 4 + n * FL, c = .9;
    sides(P).forEach((f, i) => {
      const bl = isBlind(b, i); if (bl) { wall(S, f, 0, 1, top, L.plaster2, col, seed, 3); return; }
      shopfronts(S, f, 0, 4, col, R, [L.shop, L.shopdoor, L.shop, L.lobby]); wall(S, f, 4, n, FL, L.deco, col, seed); ledge(S, f, 3.75, .32, .75, trim);
      for (let r = 1; r <= Math.min(n, 9); r++) ledge(D, f, 4 + r * FL - .52, .13, .62, trim);
      const m = f.l / 2, tw = Math.min(2.6, f.l * .16); if (i % 2 === 0 || f.l > 18) { S.fbox(f.ox, f.oz, f.tx, f.tz, m - tw, m + tw, 4, top + 3.2, 0, .55, trim, .75, 0, ''); S.fbox(f.ox, f.oz, f.tx, f.tz, m - tw * .55, m + tw * .55, top + 3.2, top + 5.4, 0, .5, trim, .75, 0, ''); for (const q of [-.55, 0, .55]) D.fbox(f.ox, f.oz, f.tx, f.tz, m + tw * q - .12, m + tw * q + .12, 4.4, top + 5, .55, .78, col, .7, 0, 'b'); }
      for (let k = 0; k < f.n; k++) { const w = f.l / f.n; if (Math.abs((k + .5) * w - m) < tw + 1) { if (Math.abs((k + .5) * w - m) < w * .6) door(D, f, m, R); continue; } if (R.b(.5)) awning(D, f, k * w + .3, (k + 1) * w - .3, 3.5, 1.5, R); if (R.b(.35)) for (let r = 0; r < Math.min(n, 8); r++) balcony(D, f, k * w + .4, (k + 1) * w - .4, 4 + r * FL + .1, 1.15, 2, trim, R); }
      if (f.l > 8 && R.b(.8)) neon(S, f, R.b(.5) ? 1.1 : f.l - 1.1, 4.6, Math.min(9, n * FL * .8), R);
      if (f.l > 9) sign(D, f, .6, Math.min(6, f.l * .4), 4.15, 5.25, .22, R);
    });
    cap(S, P, top); parapet(S, P, top, 1, col); for (const f of sides(P)) ledge(D, f, top + .8, .28, .2, trim, .2); roofKit(S, D, b.x0, b.z0, b.x1, b.z1, top, R, { col }); return top + 3;
  },
  brick(S, D, b, R) {
    const col = R.pick(BRICK), seed = R.i(255), P = rect(b.x0, b.z0, b.x1, b.z1), n = b.floors - 1, top = 4.2 + n * FL, lay = R.pick([L.brickwin, L.brickwin, L.arch]), tr = R.pick([C.white, C.conc, C.dark, hex(0x3f5a52), hex(0x8a6a4a)]);
    sides(P).forEach((f, i) => {
      if (isBlind(b, i)) { wall(S, f, 0, 1, top, L.brick, col, seed, f.n * 1.2 | 0 || 1); return; }
      shopfronts(S, f, 0, 4.2, i % 2 ? col : tr, R, [L.shop, L.shopdoor, L.shop, L.rollup]); wall(S, f, 4.2, n, FL, lay, col, seed); S.fbox(f.ox, f.oz, f.tx, f.tz, 0, f.l, 3.5, 4.3, 0, .22, tr, .7, 0, 'b');
      ledge(S, f, top - .1, .5, .55, tr, .3); ledge(S, f, top + .4, .3, .85, tr, .45); for (let u = .4; u < f.l; u += .95) D.fbox(f.ox, f.oz, f.tx, f.tz, u, u + .26, top - .75, top - .1, 0, .45, tr, .8, 0, 'bt');
      for (let k = 0; k <= f.n; k += 2) D.fbox(f.ox, f.oz, f.tx, f.tz, Math.min(f.l - .4, k * f.l / f.n - .2), Math.min(f.l, k * f.l / f.n + .2), .1, top - .8, 0, .14, col, .9, 0, 'bt');
      sign(D, f, f.l * .1, Math.min(f.l * .9, f.l * .1 + 6), 3.55, 4.25, .3, R); const w = f.l / f.n; for (let k = 0; k < f.n; k++) if (R.b(.45)) awning(D, f, k * w + .2, (k + 1) * w - .2, 3.45, 1.35, R);
      if (n > 1 && f.l > 8 && R.b(.45)) neon(S, f, .8, 4.5, Math.min(6, n * FL * .7), R);
      if (n > 1 && R.b(.65) && f.l > 7) escape(D, f, R.r(.8, f.l - 4), 4.2, Math.min(n, 7), R); if (R.b(.6)) for (let k = 0; k < f.n; k++) for (let r = 0; r < Math.min(n, 6); r++) if (R.b(.14)) D.fbox(f.ox, f.oz, f.tx, f.tz, (k + .3) * w, (k + .62) * w, 4.2 + r * FL + .72, 4.2 + r * FL + 1.12, 0, .42, C.alu, .5, .3, 'b');
      const q = at(f, .3, .12); D.rod([q[0], .1, q[1]], [q[0], top, q[1]], .06, 5, C.steel, .5, .4);
    });
    cap(S, P, top); parapet(S, P, top, .9, col); roofKit(S, D, b.x0, b.z0, b.x1, b.z1, top, R, { col, tank: R.b(.55) }); return top + 2;
  },
  apart(S, D, b, R) {
    const col = R.pick(PASTEL.concat(CONC)), tr = R.pick([C.white, C.conc, C.dark]), seed = R.i(255), P = rect(b.x0, b.z0, b.x1, b.z1), n = b.floors - 1, top = 4 + n * FL, kind = R.i(3);
    sides(P).forEach((f, i) => {
      if (isBlind(b, i)) { wall(S, f, 0, 1, top, L.plaster2, col, seed, 4); return; }
      shopfronts(S, f, 0, 4, col, R, [L.shop, L.lobby, L.shopdoor, L.rollup]); wall(S, f, 4, n, FL, L.balcony, col, seed); ledge(S, f, 3.7, .35, .4, tr); const w = f.l / f.n;
      for (let r = 0; r < n; r++) { if (r > 11) { ledge(D, f, 4 + r * FL - .1, .16, 1.1, tr); continue; } for (let k = 0; k < f.n; k++) if ((k + (kind === 1 ? r : 0)) % 3 !== 2) balcony(D, f, k * w + .12, (k + 1) * w - .12, 4 + r * FL + .12, 1.35, kind, tr, R); }
      if (f.l > 8 && R.b(.5)) neon(S, f, f.l - .9, 4.4, Math.min(7, n * FL * .7), R);
      if (R.b(.7)) sign(D, f, f.l * .3, f.l * .3 + 4.4, 3.0, 4.0, .3, R); door(D, f, f.l * .5, R);
    });
    cap(S, P, top); parapet(S, P, top, 1.1, col); roofKit(S, D, b.x0, b.z0, b.x1, b.z1, top, R, { col }); return top + 3;
  },
  concrete(S, D, b, R) {
    const col = R.pick(CONC), seed = R.i(255), P = R.b(.4) ? cham(b.x0, b.z0, b.x1, b.z1, 2) : rect(b.x0, b.z0, b.x1, b.z1), n = b.floors - 1, top = 4.4 + n * FL, four = P.length === 4;
    sides(P).forEach((f, i) => {
      if (four && isBlind(b, i)) { wall(S, f, 0, 1, top, L.concrete, col, seed, 6); return; }
      wall(S, f, 0, 1, 4.4, f.l < 4 ? L.concrete : L.lobby, col, seed, Math.max(1, f.l / 4.4 | 0)); wall(S, f, 4.4, n, FL, L.ribbon, col, seed); ledge(S, f, 4.2, .4, .8, col); const m = Math.max(2, Math.round(f.l / 7)); if (f.l > 5) for (let k = 0; k <= m; k++) S.fbox(f.ox, f.oz, f.tx, f.tz, f.l * k / m - .3, f.l * k / m + .3, 0, top + .6, 0, .5, col, .85, 0, 'bd');
      for (let r = 1; r <= Math.min(n, 10); r++) ledge(D, f, 4.4 + r * FL - .06, .1, .16, C.conc); if (f.l > 10) { sign(D, f, f.l * .5 - 2.6, f.l * .5 + 2.6, 4.75, 6.05, .62, R); door(D, f, f.l * .5, R); }
    });
    cap(S, P, top); parapet(S, P, top, 1.2, col); roofKit(S, D, b.x0, b.z0, b.x1, b.z1, top, R, {}); return top + 3;
  },
  ware(S, D, b, R) {
    const col = R.pick(WARE), seed = R.i(255), P = rect(b.x0, b.z0, b.x1, b.z1), top = R.r(7, 10.5), saw = R.b(.5), up = R.pick([L.corr, L.factory, L.corr]);
    sides(P).forEach((f, i) => { if (isBlind(b, i)) { wall(S, f, 0, 1, top, L.corr, col, seed); return; } shopfronts(S, f, 0, 4.4, col, R, [L.rollup, L.rollup, L.brick, L.shopdoor]); wall(S, f, 4.4, 1, top - 4.4, up, col, seed); ledge(D, f, 4.3, .2, .2, C.steel); sign(D, f, f.l * .25, f.l * .25 + Math.min(8, f.l * .5), 4.9, 4.9 + Math.min(2, f.l * .12), .2, R); for (let k = 0; k < f.n; k++) { const w = f.l / f.n; if (R.b(.35)) D.fbox(f.ox, f.oz, f.tx, f.tz, k * w + .2, (k + 1) * w - .2, 3.9, 4.0, 0, 1.6, C.steel, .5, .4, 'b'); const a = at(f, k * w, .5); D.cyl(a[0], .1, a[1], 1.05, .11, .11, 7, hex(0xe0b030), .6); } });
    cap(S, P, top); if (saw) { const n = Math.max(2, (b.x1 - b.x0) / 6 | 0), w = (b.x1 - b.x0) / n; for (let i = 0; i < n; i++) { const x = b.x0 + i * w, y = top, h = 2.4; S.quad([x + w, y, b.z1], [x + w, y, b.z0], [x + w, y + h, b.z0], [x + w, y + h, b.z1], [1, 0, 0], col, .4, L.factory, [0, 0, 5, 1], seed); S.quad([x, y, b.z0], [x, y, b.z1], [x + w, y + h, b.z1], [x + w, y + h, b.z0], [-.37, .93, 0], C.steel, .5, L.corr, [0, 0, 6, 1]); for (const [z, s] of [[b.z1, 1], [b.z0, -1]]) { const a = S.v(x, y, z, 0, 0, s, col, .8, 0, 0, NONE, 0, 0), c = S.v(x + w, y, z, 0, 0, s, col, .8, 0, 0, NONE, 0, 0), d = S.v(x + w, y + h, z, 0, 0, s, col, .8, 0, 0, NONE, 0, 0); s > 0 ? S.tri(a, c, d) : S.tri(a, d, c); } } } else { parapet(S, P, top, .7, col); roofKit(S, D, b.x0, b.z0, b.x1, b.z1, top, R, {}); }
    return top + 2.4;
  },
  shop(S, D, b, R) {
    const col = R.pick(PASTEL), P = rect(b.x0, b.z0, b.x1, b.z1), two = b.floors > 1, top = two ? 7.6 : 4.8, seed = R.i(255);
    sides(P).forEach((f, i) => { if (isBlind(b, i)) { wall(S, f, 0, 1, top, L.plaster2, col, seed, 3); return; } shopfronts(S, f, 0, 4, col, R, [L.shop, L.shop, L.shopdoor]); wall(S, f, 4, 1, top - 4, two ? L.punched : L.plaster2, col, seed); ledge(S, f, 3.9, .18, .3, C.white); const w = f.l / f.n; for (let k = 0; k < f.n; k++) if (R.b(.7)) awning(D, f, k * w + .15, (k + 1) * w - .15, 3.6, 1.7, R); sign(D, f, f.l * .12, f.l * .12 + Math.min(6.5, f.l * .7), two ? 6.5 : 4.0, two ? 7.5 : 4.8, .3, R); });
    cap(S, P, top); parapet(S, P, top, .9, col); roofKit(S, D, b.x0, b.z0, b.x1, b.z1, top, R, { col }); if (b.x1 - b.x0 > 10 && R.b(.55)) billboard(S, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, top, ...R.pick([[1, 0], [0, -1], [-1, 0], [0, 1]]), R); return top + 1;
  },
};
export { C as KC, parapet, cap, wall, sides, awning, sign, billboard };

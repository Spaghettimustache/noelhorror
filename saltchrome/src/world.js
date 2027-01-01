// ===== Puts the city together, a slice at a time, so the loading bar moves and the game never stops to think.
import * as THREE from 'three';
import { U, Q, SUN, V3, lerp, hash } from './core.js';
import { Buf } from './buf.js';
import { NX, NZ, ax, az, plan, buildings, buildShell, buildDetail, extraShells, buildGround, buildEdges, buildRamps, cityMaterial, groundMaterial, EAST, WEST, NORTH, SOUTH, SHORE, poles } from './city.js';
import { makeProps, treeShadows } from './props.js';
import { makeBoats } from './boats.js';
import { makeWater } from './water.js';
import { AIR } from './sky.js';
import { HAZE } from './materials.js';

export const W = { chunks: new Map(), shells: [], ready: 0, wanted: 0 };
const S3 = 3;
export async function buildWorld(renderer, scene, tex, tick) {
  plan(); await tick(.05);
  W.mat = cityMaterial(tex.fac); W.dmat = cityMaterial(tex.fac); W.gmat = groundMaterial(tex.waterN);
  const add = (g, m, cast) => { const q = new THREE.Mesh(g, m); q.receiveShadow = true; q.castShadow = false; q.layers.enable(1); q.matrixAutoUpdate = false; scene.add(q); return q; };
  // Far shells: the whole city, always there, in 3 by 3 pieces
  const cells = new Map(); for (const b of buildings) { const k = Math.floor((b.i + 1) / S3) + ',' + Math.floor((b.j + 1) / S3); (cells.get(k) || cells.set(k, []).get(k)).push(b); }
  let n = 0; const tot = Math.ceil((NX + 2) / S3) * Math.ceil((NZ + 2) / S3);
  for (let a = 0; a * S3 < NX + 2; a++) for (let c = 0; c * S3 < NZ + 2; c++) {
    const S = buildShell(cells.get(a + ',' + c) || []); for (let i = a * S3 - 1; i < a * S3 + 2; i++) for (let j = c * S3 - 1; j < c * S3 + 2; j++) if (i <= NX && j <= NZ) extraShells(S, i, j);
    if (S.m) W.shells.push(add(S.geo(), W.mat)); const g = buildGround(a * S3 - 1, a * S3 + 2, c * S3 - 1, c * S3 + 2); if (g.index.count) add(g, W.gmat).layers.disable(1); await tick(.05 + .6 * ++n / tot);
  }
  add(buildEdges(), W.gmat).layers.disable(1); { const B = new Buf(1024); buildRamps(B); const q = add(B.geo(), W.mat); q.castShadow = true; q.frustumCulled = false; }
  for (const b of buildings) { const k = b.i + ',' + b.j; let c = W.chunks.get(k); if (!c) W.chunks.set(k, c = { k, list: [], x0: 1e9, z0: 1e9, x1: -1e9, z1: -1e9, state: 0 }); c.list.push(b); c.x0 = Math.min(c.x0, b.x0); c.x1 = Math.max(c.x1, b.x1); c.z0 = Math.min(c.z0, b.z0); c.z1 = Math.max(c.z1, b.z1); }
  makeProps(scene, W.mat, tex.leaves); await tick(.75);
  W.water = makeWater(scene, tex.waterN); makeBoats(scene, W.mat); makeHorizon(scene); makeWires(scene); await tick(.8);
  await bakeSun(renderer, tex.leaves); await tick(1);
}
// ===== One big shadow map for everything that never moves. It's drawn once, here, and costs nothing while you play.
export async function bakeSun(renderer, leaves) {
  const max = Math.min(Q.ss, renderer.capabilities.maxTextureSize), cam = new THREE.OrthographicCamera(), c = new V3((WEST - 30 + SHORE) / 2, 0, 0); cam.position.copy(c).addScaledVector(SUN, 1400); cam.lookAt(c); cam.updateMatrixWorld();
  const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(), p = new V3(), lo = new V3(1e9, 1e9, 1e9), hi = new V3(-1e9, -1e9, -1e9); for (const x of [WEST - 36, SHORE + 20]) for (const z of [NORTH - 36, SOUTH + 36]) for (const y of [-3, 75]) { p.set(x, y, z).applyMatrix4(inv); lo.min(p); hi.max(p); }
  cam.left = lo.x; cam.right = hi.x; cam.bottom = lo.y; cam.top = hi.y; cam.near = -hi.z - 400; cam.far = -lo.z + 10; cam.updateProjectionMatrix();
  U.uSS.value?.dispose?.(); const dt = new THREE.DepthTexture(max, max, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
  const rt = new THREE.WebGLRenderTarget(max, max, { depthTexture: dt, generateMipmaps: false }), sc = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }' });
  for (const s of W.shells) sc.add(new THREE.Mesh(s.geometry, m)); sc.add(treeShadows(leaves)); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.setRenderTarget(null);
  U.uSS.value = dt; U.uSSM.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse); U.uSSPx.value = 1 / max; U.uSSOn.value = 1;
}
// ===== Hills behind the city, headlands, and ships far out
function makeHorizon(scene) {
  const p = [], ix = [], N = 220, add = (f0, f1, dist, h, base) => { const s = p.length / 3; for (let i = 0; i <= N; i++) { const t = i / N, a = lerp(f0, f1, t), e = Math.sin(t * Math.PI) ** .5; let y = 0, amp = 1; for (let o = 0; o < 5; o++, amp *= .5) y += amp * Math.abs(Math.sin(a * (3.1 * 2 ** o) + o * 1.7 + dist)); y = (y * .5) * h * e; const d = dist * (1 + .06 * Math.sin(a * 5)); p.push(Math.cos(a) * d, base, Math.sin(a) * d, Math.cos(a) * (d + 90), base + y, Math.sin(a) * (d + 90)); if (i) { const k = s + i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } } };
  add(1.25, 5.05, 1500, 210, -6); add(1.5, 4.8, 2300, 420, -6); add(.62, 1.35, 1900, 120, -6); add(5.2, 5.75, 2100, 140, -6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uSun: U.uSun, uFog: U.uFog, uNoise: U.uNoise }, vertexShader: 'varying vec3 vWP, vN; void main(){ vWP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `precision highp float; varying vec3 vWP, vN; uniform sampler2D uNoise; ${AIR} ${HAZE} void main(){ vec3 n = normalize(vN); if (n.y < 0.) n = -n; float k = texture2D(uNoise, vec2(vWP.x + vWP.z, vWP.y * 3.) * .0012).r; vec3 c = mix(vec3(.075,.085,.05), vec3(.16,.13,.08), k) * (.5 + 5. * max(dot(n, uSun), 0.) * vec3(1.,.62,.32)); gl_FragColor = vec4(haze(c, vWP), 1.); }` });
  const h = new THREE.Mesh(g, m); h.frustumCulled = false; h.layers.enable(1); scene.add(h);
  const B = new Buf(256), c = (r, g, b) => [r, g, b]; for (const [x, z, s] of [[SHORE + 900, -520, 1], [SHORE + 1300, 420, 1.3], [SHORE + 620, 640, .8]]) { B.box(x - 7 * s, -2, z - 70 * s, x + 7 * s, 6 * s, z + 70 * s, c(70, 40, 38), .8); B.box(x - 6 * s, 6 * s, z + 48 * s, x + 6 * s, 22 * s, z + 62 * s, c(215, 210, 200), .6); for (let i = 0; i < 9; i++) for (let q = 0; q < 3; q++) if (hash(i, q + x | 0) > .15) B.box(x - 6 * s, (6 + q * 3) * s, z - 62 * s + i * 11.5 * s, x + 6 * s, (8.9 + q * 3) * s, z - 51 * s + i * 11.5 * s, [c(170, 80, 50), c(60, 100, 130), c(190, 160, 80), c(90, 120, 90)][(i + q) % 4], .7); }
  for (let i = 0; i < 9; i++) { const x = SHORE + 90 + hash(i, 1) * 260, z = lerp(NORTH, SOUTH, hash(i, 2)); B.box(x - 1, -2, z - 3.4, x + 1, -.4, z + 3.4, c(240, 236, 226), .4); const k = B.n; for (const s of [1, -1]) { const a = B.v(x, -.2, z - 2.4, s, 0, 0, c(250, 244, 230), .9, 0, 0, 255, 0, 0), b = B.v(x, -.2, z + 2.6, s, 0, 0, c(250, 244, 230), .9, 0, 0, 255, 0, 0), d = B.v(x, 8.5, z + .3, s, 0, 0, c(250, 244, 230), .9, 0, 0, 255, 0, 0); s > 0 ? B.tri(a, d, b) : B.tri(a, b, d); } }
  // The towers of the next town, over the water on both sides
  for (const [a0, a1, n, h0] of [[5.28, 5.74, 64, 1], [.64, 1.04, 48, .75]]) for (let i = 0; i < n; i++) { const t = (i + hash(i, 91)) / n, a = lerp(a0, a1, t), d = 1560 + hash(i, 92) * 260, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 8 + hash(i, 93) * 9, h = (30 + 250 * hash(i, 94) ** 2.2 * Math.sin(Math.PI * t) + 50 * hash(i, 95)) * h0, k = [c(196, 186, 172), c(120, 140, 156), c(214, 202, 186), c(96, 118, 132), c(176, 150, 132)][i % 5]; B.box(x - w, -4, z - w * .8, x + w, h, z + w * .8, k, .5); if (i % 3) B.box(x - w * .6, h, z - w * .5, x + w * .6, h * 1.08 + 5, z + w * .5, k, .5); for (let y = 12; y < h - 4; y += 9) B.box(x - w - .8, y, z - w * .8 - .8, x + w + .8, y + 3.2, z + w * .8 + .8, c(70, 84, 96), .2, .6); }
  const s = new THREE.Mesh(B.geo(), W.mat); s.layers.enable(1); s.frustumCulled = false; scene.add(s);
}
// ===== Power lines over the old town
function makeWires(scene) {
  const p = [], by = new Map(); for (const q of poles) { const k = q.i + ',' + q.s; by.has(k) ? by.get(k).push(q) : by.set(k, [q]); }
  for (const L of by.values()) { L.sort((a, b) => a.z - b.z); for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], d = b.z - a.z; if (d > 62 || d < 4) continue; for (const [o, y] of [[-.85, 9.0], [0, 9.06], [.85, 9.0], [.12, 7.5], [.12, 7.2]]) for (let s = 0; s < 8; s++) for (const t of [s / 8, (s + 1) / 8]) p.push(a.x + o, y - Math.sin(Math.PI * t) * d * (y > 8 ? .018 : .03), lerp(a.z, b.z, t)); } }
  if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSun: U.uSun, uFog: U.uFog }, vertexShader: 'varying vec3 vWP; void main(){ vWP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `precision highp float; varying vec3 vWP; ${AIR} ${HAZE} void main(){ float d = distance(vWP, cameraPosition); gl_FragColor = vec4(haze(vec3(.02,.02,.024), vWP), .95 * smoothstep(190., 30., d)); }` });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 903; scene.add(l);
}
// ===== Streaming: the close-up detail of a block is built when you get near and dropped when you leave. A few thousandths of a second per frame, never more.
let job = null;
export function stream(scene, x, z, budget) {
  const t0 = performance.now(), want = [];
  for (const c of W.chunks.values()) { const dx = Math.max(c.x0 - x, 0, x - c.x1), dz = Math.max(c.z0 - z, 0, z - c.z1), d = Math.hypot(dx, dz); c.d = d; if (d < Q.detail) { if (c.state === 0) want.push(c); } else if (d > Q.detail + 45 && c.state === 2) { scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; c.state = 0; } }
  W.wanted = want.length + (job ? 1 : 0);
  while (performance.now() - t0 < budget) {
    if (!job) { if (!want.length) break; want.sort((a, b) => a.d - b.d); const c = want.shift(); c.state = 1; job = { c, i: 0, D: new Buf(8192) }; }
    if (job.i < job.c.list.length) { buildDetail(job.D, job.c.list[job.i++]); continue; }
    const g = job.D.geo(), m = new THREE.Mesh(g, W.dmat); m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false; scene.add(m); job.c.mesh = m; job.c.state = 2; job = null; W.ready++; if (budget < 50) break;
  }
  return W.wanted;
}

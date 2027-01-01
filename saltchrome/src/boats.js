// ===== Small boats and jet skis working up and down the bay, each with its own white wake
import * as THREE from 'three';
import { U, TAU, hash, lerp } from './core.js';
import { Buf, hex } from './buf.js';
import { SHORE, NORTH, SOUTH, WATER } from './city.js';
import { AIR } from './sky.js';
import { HAZE } from './materials.js';

const wht = hex(0xf4f1ea), dark = hex(0x20262b), tan = hex(0xc08a5c), glass = hex(0x35505c), skin = [hex(0xa9714e), hex(0x6b4430), hex(0xd6a283)];
function hull(B, L, W, H, top, low) { // five ribs from stern to bow, skinned with flat panels
  const ribs = [[0, 1, 1], [.3, 1.04, 1], [.6, .96, 1.06], [.84, .6, 1.2], [1, .03, 1.36]].map(([t, w, h]) => { const z = lerp(-L / 2, L / 2, t), x = W / 2 * w; return [[x, H * h, z], [x * 1.0, H * h * .62, z], [x * .72, -.05 + t * t * t * .5, z - t * .3], [0, -.35 + t * t * t * .75, z - t * .45]]; });
  const face = (a, b, c, d, k, q) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, N = n.map(e => e / l), flip = k !== tan && N[0] * (a[0] + b[0] + c[0] + d[0]) + N[1] * (a[1] + b[1] + c[1] + d[1] - 2) < 0, I = N.map(e => -e); if (k === tan) return B.quad(a, b, c, d, N[1] < 0 ? I : N, k, q); flip ? B.quad(d, c, b, a, I, k, q) : B.quad(a, b, c, d, N, k, q); flip ? B.quad(a, b, c, d, N, wht, .5) : B.quad(d, c, b, a, I, wht, .5); }, m = ([x, y, z]) => [-x, y, z];
  for (let i = 0; i < 4; i++) { const a = ribs[i], b = ribs[i + 1]; for (let j = 0; j < 3; j++) { const k = j === 0 ? top : j === 1 ? wht : low; face(a[j + 1], b[j + 1], b[j], a[j], k, .22); face(m(b[j + 1]), m(a[j + 1]), m(a[j]), m(b[j]), k, .22); } const da = a[0], db = b[0], y = -.12; face([-da[0] * .94, da[1] + y, da[2]], [da[0] * .94, da[1] + y, da[2]], [db[0] * .94, db[1] + y, db[2]], [-db[0] * .94, db[1] + y, db[2]], tan, .6); }
  const r = ribs[0]; face(m(r[2]), r[2], r[0], m(r[0]), wht, .3);
}
const body = (B, x, y, z, k, shirt) => { B.cyl(x, y, z, y + .62, .17, .2, 7, shirt, .9); B.cyl(x, y + .64, z, y + .9, .1, .1, 7, k, .7); B.box(x - .18, y - .02, z - .05, x + .18, y + .14, z + .42, dark, .9); };
const KIND = [
  B => { hull(B, 7.2, 2.5, .95, hex(0x2a6f8c), dark); B.box(-.5, .8, -.5, .5, 1.55, .25, wht, .3); B.box(-.48, 1.55, .1, .48, 2.05, .16, glass, .08, .7); for (const x of [-.75, .75]) for (const z of [-1.3, .5]) B.rod([x, .8, z], [x * .9, 2.5, z * .9], .03, 5, hex(0xc9cdd0), .25, .9); B.box(-.95, 2.5, -1.45, .95, 2.58, .75, wht, .5); B.box(-.9, .8, -2.7, .9, 1.25, -2.2, wht, .6); for (const x of [-.45, .45]) { B.box(x - .2, .55, -4.05, x + .2, 1.45, -3.55, dark, .25, .3); B.box(x - .07, -.4, -3.9, x + .07, .6, -3.65, dark, .4); } body(B, 0, 1.0, -.95, skin[0], hex(0xe7e2d6)); body(B, .5, 1.25, -2.45, skin[2], hex(0xd25a4a)); },
  B => { hull(B, 8.4, 2.35, .85, hex(0xe9573f), wht); B.box(-.85, .72, -.2, .85, 1.0, 1.0, wht, .3); B.quad([-.85, 1.0, .9], [.85, 1.0, .9], [.7, 1.45, .35], [-.7, 1.45, .35], [0, .77, .63], glass, .05, 255, undefined, 0, .7); B.box(-.8, .72, -2.0, .8, 1.15, -1.5, hex(0xf0e6d2), .6); B.box(-.8, .6, -4.1, .8, .95, -2.6, wht, .3); body(B, -.4, .85, -.7, skin[1], hex(0x3a6ea5)); body(B, .4, .85, -.7, skin[2], hex(0xf2c14e)); },
  B => { hull(B, 2.9, 1.0, .5, hex(0x35b5a6), dark); B.box(-.2, .45, -1.1, .2, .85, .3, dark, .7); B.box(-.25, .5, .3, .25, .95, .85, hex(0x35b5a6), .25); B.rod([-.38, 1.05, .35], [.38, 1.05, .35], .03, 5, dark); body(B, 0, .88, -.35, skin[0], hex(0xf07f3c)); },
];
const fleet = Array.from({ length: 16 }, (_, i) => { const k = i % 5 === 4 || i % 5 === 1 ? 2 : i % 2, sp = k === 2 ? 15 : k ? 17 : 9, rx = k === 2 ? 14 + hash(i, 1) * 16 : 18 + hash(i, 1) * 40, rz = k === 2 ? 40 + hash(i, 2) * 40 : 70 + hash(i, 2) * 90; return { k, sp, rx, rz, cx: SHORE + 44 + rx + hash(i, 3) * (k === 2 ? 15 : 55), cz: lerp(NORTH - 30, SOUTH + 30, (i + .5) / 16), a: hash(i, 4) * TAU, d: hash(i, 5) < .5 ? -1 : 1, w: 0 }; });
for (const b of fleet) b.w = b.d * b.sp / Math.sqrt((b.rx * b.rx + b.rz * b.rz) / 2);
let sets, wake; const M = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Qt = new THREE.Quaternion(), P = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
const swell = (x, z, t) => { let h = 0; const d = Math.min(1, Math.max(.12, (x - SHORE) / 60)); for (let i = 0; i < 4; i++) { const kz = .25 - i * .3, l = Math.hypot(1, kz), w = .17 * 1.75 ** i, a = .30 * .58 ** i; h += Math.sin((-x / l + z * kz / l) * w - t * Math.sqrt(9.8 * w) * .75) * a * d; } return h; };
export function makeBoats(scene, mat) {
  sets = KIND.map((f, k) => { const B = new Buf(1024); f(B); const m = new THREE.InstancedMesh(B.geo(), mat, fleet.filter(b => b.k === k).length); m.frustumCulled = false; m.layers.enable(1); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; });
  const g = new THREE.PlaneGeometry(1, 1, 1, 24); g.rotateX(-Math.PI / 2); g.translate(0, 0, -.5);
  wake = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uSun: U.uSun, uFog: U.uFog, uNoise: U.uNoise },
    vertexShader: `varying vec3 vWP; varying vec2 q; void main(){ q = vec2(position.x * 2., -position.z); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vWP = w.xyz; vec3 e = w.xyz + normalize(cameraPosition - w.xyz) * .5; gl_Position = projectionMatrix * viewMatrix * w; vec4 f = projectionMatrix * viewMatrix * vec4(e, 1.); gl_Position.z = f.z / f.w * gl_Position.w; }`,
    fragmentShader: `precision highp float; varying vec3 vWP; varying vec2 q; uniform sampler2D uNoise; uniform float uTime; ${AIR} ${HAZE}
      void main(){ float s = q.y, x = abs(q.x), n = texture2D(uNoise, vWP.xz * .11).g * .6 + texture2D(uNoise, vWP.xz * .37).g * .4; float arm = exp(-pow((x - (.10 + s * .74)) / (.045 + s * .07), 2.)), mid = smoothstep(.10 + s * .34, .0, x) * (.85 - s * .6); float a = (arm * .95 + mid) * smoothstep(1., .35, s) * smoothstep(0., .02, s); a = smoothstep(.30, 1.0, a * (.15 + n * 1.45)); gl_FragColor = vec4(haze(vec3(1.0,.90,.80) * .95, vWP), a * .9); }` }), fleet.length); wake.frustumCulled = false; wake.renderOrder = 902; wake.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(wake);
}
export function updateBoats() {
  const t = U.uTime.value, n = [0, 0, 0]; fleet.forEach((b, i) => {
    const a = b.a + b.w * t, x = b.cx + Math.cos(a) * b.rx, z = b.cz + Math.sin(a) * b.rz, dx = -Math.sin(a) * b.rx * b.d, dz = Math.cos(a) * b.rz * b.d, yaw = Math.atan2(dx, dz), v = Math.hypot(dx, dz) * Math.abs(b.w), h = swell(x, z, t), plane = Math.min(1, v / 14), bob = Math.sin(t * 5.1 + i) * .03 * plane;
    E.set(-.05 - .07 * plane + Math.sin(t * 1.7 + i * 2) * .03, yaw, -b.d * .10 * plane * (b.k === 2 ? 2.2 : 1) * Math.abs(Math.cos(a)) + Math.sin(t * 1.3 + i) * .03); M.compose(P.set(x, WATER + h * .8 + .1 + bob, z), Qt.setFromEuler(E), S1); sets[b.k].setMatrixAt(n[b.k]++, M);
    const L = b.k === 2 ? 26 : 30 + v * 1.8; E.set(0, yaw, 0); M.compose(P.set(x - dx / Math.hypot(dx, dz) * (b.k === 2 ? 1.3 : 4.1), WATER + .22, z - dz / Math.hypot(dx, dz) * (b.k === 2 ? 1.3 : 4.1)), Qt.setFromEuler(E), new THREE.Vector3(L * .42, 1, L)); wake.setMatrixAt(i, M); });
  for (const s of sets) s.instanceMatrix.needsUpdate = true; wake.instanceMatrix.needsUpdate = true;
}

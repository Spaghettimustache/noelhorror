// ===== The look: chunky low-res textures, a torch, a few lanterns, thick fog, and a mood that can drain or bleed the colour
// out of the whole world at once. It's done in each material (not as a post effect), so it costs a headset nothing extra.
import * as THREE from '../vendor/three.module.min.js';
import { fbm, vnoise, rng, clamp, lerp, smooth } from './util.js';

export const LIGHTS = 4;
export const G = {
  uTime: { value: 0 },
  uFogCol: { value: new THREE.Vector3(0.05, 0.07, 0.11) }, uFogD: { value: 0.05 },
  uAmb: { value: new THREE.Vector3(0.3, 0.35, 0.5) },
  uMoonDir: { value: new THREE.Vector3(0.4, 0.75, 0.3).normalize() }, uMoonCol: { value: new THREE.Vector3(0.25, 0.3, 0.42) },
  uHeadPos: { value: new THREE.Vector3() }, uHeadDir: { value: new THREE.Vector3(0, 0, -1) }, uHeadCol: { value: new THREE.Vector3(1, 0.93, 0.78) },
  uLP: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uLC: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector3()) },
  uMono: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
};
const VS = `
varying vec3 vW; varying vec2 vUv; varying vec3 vC; varying vec3 vN;
uniform float uTime, uSway;
void main() {
  vUv = uv; vC = vec3(1.);
  #ifdef USE_COLOR
    vC = color;
  #endif
  vec4 p = vec4(position, 1.); vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p;
  if (uSway > 0.) { float h = uv.y * uSway; w.x += sin(uTime * 1.3 + w.x * .7 + w.z * .4) * h; w.z += cos(uTime * 1.1 + w.z * .6) * h; }
  vW = w.xyz; vN = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const GRADE = `
uniform float uMono; uniform vec3 uTint;
vec3 grade(vec3 c) {
  float l = dot(c, vec3(.36, .5, .14));
  c = mix(c, l * uTint, uMono);
  float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;   // (dither: no bands in the dark)
  return floor(c * 44. + .5 + d) / 44.;
}`;
const FS = `
varying vec3 vW; varying vec2 vUv; varying vec3 vC; varying vec3 vN;
uniform sampler2D map; uniform vec3 uColor; uniform float uEmit, uCut, uFogK, uOpacity;
uniform vec3 uFogCol, uAmb, uMoonDir, uMoonCol, uHeadPos, uHeadDir, uHeadCol; uniform float uFogD;
uniform vec4 uLP[${LIGHTS}]; uniform vec3 uLC[${LIGHTS}];
${GRADE}
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < uCut) discard;
  vec3 a = t.rgb * uColor * vC;
  #ifdef SMOOTH_N
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  #else
    vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));   // flat faces, always towards you
  #endif
  vec3 L = uAmb * (.7 + .3 * n.y) + uMoonCol * max(dot(n, uMoonDir), 0.);
  vec3 d = vW - uHeadPos; float dl = length(d) + 1e-4; vec3 dn = d / dl;
  float cone = smoothstep(.70, .97, dot(dn, uHeadDir));
  L += uHeadCol * cone * (.4 + .6 * max(dot(n, -dn), 0.)) * (1. - smoothstep(2., 26., dl)) / (1. + dl * .09);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 q = uLP[i].xyz - vW; float r = length(q) + 1e-4, k = max(0., 1. - r / uLP[i].w);
    L += uLC[i] * k * k * (.35 + .65 * max(dot(n, q / r), 0.));
  }
  vec3 c = a * mix(L, vec3(1.), uEmit);
  float f = length(vW - cameraPosition) * uFogD * uFogK;
  c = mix(uFogCol, c, exp(-f * f));
  #ifdef KEEP
    gl_FragColor = vec4(c, uOpacity * (uCut < 0. ? t.a : 1.));   // (keeps its colour whatever happens to the world's)
  #else
    gl_FragColor = vec4(grade(c), uOpacity * (uCut < 0. ? t.a : 1.));
  #endif
}`;
export function mat(o = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, defines: { ...(o.smooth && { SMOOTH_N: '' }), ...(o.keep && { KEEP: '' }) },
    uniforms: { ...G, map: { value: o.map || WHITE() }, uColor: { value: new THREE.Color(...(o.color || [1, 1, 1])) }, uEmit: { value: o.emit || 0 },
      uCut: { value: o.blend ? -1 : o.cut || 0 }, uFogK: { value: o.fogK ?? 1 }, uSway: { value: o.sway || 0 }, uOpacity: { value: o.opacity ?? 1 } },
    vertexColors: !!o.vcol, side: o.double ? THREE.DoubleSide : o.back ? THREE.BackSide : THREE.FrontSide,
    transparent: !!o.blend, depthWrite: !o.blend, depthTest: o.depthTest ?? true, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return m;
}
// ===== Textures: drawn here, small on purpose (nearest filtering up close, so you see the pixels)
let _white;
const WHITE = () => _white || (_white = tex(2, 2, () => [1, 1, 1, 1]));
export function finish(c, wrap = true) {
  const t = c instanceof HTMLCanvasElement ? new THREE.CanvasTexture(c) : c;
  t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t;
}
export function canvas(w, h, draw, opts) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', opts), w, h); return c; }
export function tex(w, h, f, after) {   // f(x, y) -> [r, g, b, a] 0..1
  return finish(canvas(w, h, g => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = f(x, y), i = (y * w + x) * 4; im.data[i] = clamp(p[0]) * 255; im.data[i + 1] = clamp(p[1]) * 255; im.data[i + 2] = clamp(p[2]) * 255; im.data[i + 3] = clamp(p[3] ?? 1) * 255; }
    g.putImageData(im, 0, 0); if (after) after(g, w, h);
  }));
}
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export function makeTextures() {
  const T = {}, r = rng(7);
  T.ground = tex(128, 128, (x, y) => {   // old snow over dead leaves
    const big = fbm(x / 32, y / 32, 1, 4, 4), fine = fbm(x / 4, y / 4, 9, 2, 32), sp = r();
    const snow = mixc([0.62, 0.68, 0.76], [0.86, 0.9, 0.95], fine), dirt = mixc([0.17, 0.13, 0.1], [0.36, 0.28, 0.2], fine);
    let c = mixc(dirt, snow, smooth(0.4, 0.56, big + (fine - 0.5) * 0.25)); if (sp > 0.985) c = mul(c, 0.45); return c;
  });
  T.dirt = tex(64, 64, (x, y) => { const n = fbm(x / 8, y / 8, 21, 3, 8), f = r(); return mul(mixc([0.2, 0.15, 0.11], [0.46, 0.38, 0.3], n), 0.7 + f * 0.5); });
  T.rock = tex(64, 64, (x, y) => { const n = fbm(x / 10.67, y / 10.67, 31, 4, 6), c = Math.abs(fbm(x / 16, y / 16, 5, 2, 4) - 0.5) < 0.02 ? 0.4 : 1; return mul([0.5, 0.52, 0.56], (0.45 + n * 0.8) * c); });
  T.bark = tex(64, 128, (x, y) => { const n = fbm(x / 4, y / 32, 41, 3, 16), g = vnoise(x / 2, y / 16, 4, 32); return mul([0.44, 0.35, 0.3], 0.22 + n * 0.85 + (g > 0.72 ? -0.25 : 0)); });
  T.birch = tex(64, 64, (x, y) => { const d = vnoise(x / 8, y / 2, 51, 8 * 4) > 0.74 || vnoise(x / 16, y / 5.333, 53, 12) > 0.8; const n = vnoise(x / 2, y / 2, 3, 32); return d ? mul([0.13, 0.12, 0.12], 0.6 + n) : mul([0.86, 0.85, 0.8], 0.72 + n * 0.32); });
  T.plank = tex(64, 64, (x, y) => { const b = Math.floor(y / 16), n = fbm(x / 16, y / 2, 61 + b * 7, 3, 0), e = y % 16 === 0, j = (x + b * 23) % 64 === 0 && b % 2; return mul([0.5, 0.4, 0.31], e ? 0.18 : j ? 0.3 : 0.4 + n * 0.75 + (b % 2) * 0.06); });
  T.needles = finish(canvas(64, 64, (g, w, h) => {   // a ragged hem of needles: snow on top, holes at the bottom edge
    for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h * 0.8, l = 6 + r() * 12, s = y / h; const k = 0.35 + r() * 0.6; g.strokeStyle = r() < 0.32 - s * 0.35 ? `rgb(${190 * k + 40 | 0},${205 * k + 40 | 0},${215 * k + 40 | 0})` : `rgb(${52 * k | 0},${84 * k | 0},${66 * k | 0})`; g.lineWidth = 1.5; for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(x + o, y); g.lineTo(x + o + (r() - 0.5) * 7, y + l); g.stroke(); } }
    const im = g.getImageData(0, 0, w, h); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 110 ? 255 : 0; g.putImageData(im, 0, 0);
  }));
  T.grass = finish(canvas(64, 32, (g, w, h) => {
    for (let i = 0; i < 46; i++) { const x = 4 + r() * (w - 8), l = 8 + r() * 22, k = 0.5 + r() * 0.7; g.strokeStyle = r() < 0.3 ? `rgb(${190 * k | 0},${200 * k | 0},${205 * k | 0})` : `rgb(${150 * k | 0},${128 * k | 0},${84 * k | 0})`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x, h - l * 0.6, x + (r() - 0.5) * 16, h - l); g.stroke(); }
    const im = g.getImageData(0, 0, w, h); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 100 ? 255 : 0; g.putImageData(im, 0, 0);
  }), false);
  T.fur = tex(64, 64, (x, y) => { const n = fbm(x / 2, y / 10.67, 71, 2, 0), s = r(); return mul([0.1, 0.09, 0.1], 0.25 + n * 1.2 + (s > 0.97 ? 0.8 : 0)); });
  T.ice = tex(64, 64, (x, y) => { const n = fbm(x / 16, y / 16, 81, 4, 4), c = Math.abs(fbm(x / 21.33, y / 21.33, 85, 3, 3) - 0.5) < 0.014; return c ? [0.9, 0.95, 1] : mixc([0.1, 0.16, 0.23], [0.36, 0.48, 0.58], n); });
  T.cloth = tex(32, 32, (x, y) => mul([0.46, 0.47, 0.36], 0.5 + ((x ^ y) & 1) * 0.16 + fbm(x / 8, y / 8, 91, 3, 4) * 0.7));
  T.snow = tex(32, 32, (x, y) => mul([0.84, 0.88, 0.95], 0.72 + fbm(x / 4, y / 4, 95, 3, 8) * 0.4));
  T.glow = tex(64, 64, (x, y) => { const d = Math.hypot(x - 31.5, y - 31.5) / 31.5, a = Math.pow(clamp(1 - d), 2.2); return [1, 1, 1, a]; }); T.glow.magFilter = THREE.LinearFilter; T.glow.wrapS = T.glow.wrapT = THREE.ClampToEdgeWrapping;
  T.flake = tex(8, 8, (x, y) => [1, 1, 1, Math.hypot(x - 3.5, y - 3.5) < 3 ? 1 : 0]);
  return T;
}

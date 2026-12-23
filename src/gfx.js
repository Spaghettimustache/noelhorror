// ===== The look: a sun that's only just up, real shadows, light that comes through things, haze that glows towards the sun, and then the
// colour pushed hard, like an old photo. Plus a torch, a few lanterns, and a mood that can drain or bleed the colour out of the whole world at
// once. It's all done in each material (not as a post effect), so a headset can keep up: the shadows are drawn once, when a map is built.
import * as THREE from '../vendor/three.module.min.js';
import { fbm, vnoise, rng, clamp, lerp, smooth } from './util.js';

export const LIGHTS = 4, CASTS = 3;
const vec = (...v) => ({ value: new THREE.Vector3(...v) });
export const G = {
  uTime: { value: 0 },
  uFogCol: vec(0.05, 0.07, 0.11), uFogSun: vec(0.05, 0.07, 0.11), uFogD: { value: 0.05 },   // (the haze, and the haze when you look at the sun)
  uAmb: vec(0.3, 0.35, 0.5), uLow: vec(0.2, 0.2, 0.3),   // (light from the sky, and light back up off the ground)
  uSunDir: { value: new THREE.Vector3(0.4, 0.75, 0.3).normalize() }, uSunCol: vec(0.25, 0.3, 0.42), uSky: vec(1, 1, 1),
  uSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShOn: { value: 0 },
  uHeadPos: vec(), uHeadDir: vec(0, 0, -1), uHeadCol: vec(1, 0.93, 0.78),
  uLP: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uLC: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector3()) },
  uMono: { value: 0 }, uTint: vec(1, 1, 1), uLite: { value: 0 },   // (lite: for a headset that can't keep up)
  uCast: { value: Array.from({ length: CASTS }, () => new THREE.Vector4(0, -999, 0, 0)) },   // (whoever's walking about: feet, and how tall)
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
  c = max(c, 0.); c = mix(c, 1. - .28 * exp((.72 - c) / .28), step(.72, c)); float l = dot(c, vec3(.36, .5, .14)); c = clamp(mix(vec3(l), c, 1.2), 0., 1.); c = mix(c, c * c * (3. - 2. * c), .45);   // (more colour, blacker blacks, whites that burn out)
  l = dot(c, vec3(.36, .5, .14)); c = mix(c, l * uTint, uMono);
  float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;   // (dither: no bands in the dark)
  return floor(c * 80. + .5 + d) / 80.;
}`;
export const HAZE = `
uniform vec3 uFogCol, uFogSun, uSunDir;
vec3 haze(vec3 d) { float s = max(dot(d, uSunDir), 0.), q = s * s; return mix(uFogCol, uFogSun, min(1., q * q * .62 + pow(s, 30.) * .5)); }`;
const FS = `
varying vec3 vW; varying vec2 vUv; varying vec3 vC; varying vec3 vN;
uniform sampler2D map; uniform vec3 uColor; uniform float uEmit, uCut, uFogK, uOpacity, uThru, uGloss, uBump;
uniform vec3 uAmb, uLow, uSunCol, uHeadPos, uHeadDir, uHeadCol; uniform float uFogD;
uniform vec4 uLP[${LIGHTS}]; uniform vec3 uLC[${LIGHTS}]; uniform highp sampler2DShadow uSh; uniform highp mat4 uShM; uniform float uShOn, uLite; uniform vec4 uCast[${CASTS}];
${GRADE}${HAZE}
float trees(vec3 w) {   // (baked: everything that stands still)
  vec3 s = (uShM * vec4(w, 1.)).xyz * .5 + .5; if (min(s.x, s.y) < .002 || max(s.x, s.y) > .998 || s.z > 1.) return 1.; if (uLite > .5 || distance(w, cameraPosition) > 15.) return texture(uSh, s);
  return (texture(uSh, s + vec3(-.00016, .0003, 0.)) + texture(uSh, s + vec3(.00021, .0002, 0.)) + texture(uSh, s + vec3(.0, -.0005, 0.))) / 3.;
}
float sunlit(vec3 w) {   // is anything between here and the sun?
  if (uShOn < .5) return 1.; float who = 1.; vec2 sd = uSunDir.xz / dot(uSunDir.xz, uSunDir.xz);
  for (int i = 0; i < ${CASTS}; i++) { vec4 k = uCast[i]; if (k.w == 0. || uLite > .5 && i > 0) break; float r = .1 + .08 * k.w, s = dot(k.xz - w.xz, sd), y = w.y + s * uSunDir.y - k.y; vec2 o = w.xz + uSunDir.xz * s - k.xz; who *= 1. - step(r * 1.8, s) * smoothstep(1.15 + s * .06, .75 - min(s * .03, .5), length(o) / (r * (1.25 - .5 * y / max(k.w, .01)))) * smoothstep(-.1, .05, y) * smoothstep(k.w + .06, k.w - .1, y); }
  return who * trees(w);
}
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < uCut) discard;
  vec3 a = t.rgb * uColor * vC, eye = vW - cameraPosition; float de = length(eye) + 1e-4; eye /= de;
  vec3 px = dFdx(vW), py = dFdy(vW);
  #ifdef SMOOTH_N
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  #else
    vec3 n = normalize(cross(px, py));   // flat faces, always towards you
  #endif
  vec3 g = n;
  if (uBump > 0. && uLite < .5) { float h = dot(t.rgb, vec3(.33)), hx = dFdx(h), hy = dFdy(h); if (de < 16.) { vec3 r1 = cross(py, n), r2 = cross(n, px); float k = dot(px, r1); n = normalize(abs(k) * n - (uBump * (1. - de / 16.)) * sign(k) * (hx * r1 + hy * r2)); } }   // (the picture on it is bumpy too)
  float nl = dot(n, uSunDir), at = max(dot(eye, uSunDir), 0.), sh = uEmit < 1. && (nl > -.12 || uThru > 0.) ? sunlit(vW + g * (.1 + .0015 * de)) : 1.;
  float lit = max(nl, 0.) * .9 + .16 * smoothstep(-.12, .28, nl);
  float thru = uThru * (max(-nl, 0.) * .45 + .16 + pow(at, 6.) * (.35 + 1.3 * pow(1. - abs(dot(n, eye)), 2.)));   // (leaves, feathers, cloud: they glow with the sun behind them)
  vec3 L = mix(uLow, uAmb, n.y * .5 + .5) + uSunCol * (lit * sh + thru * mix(.35, 1., sh));
  vec3 d = vW - uHeadPos; float dl = length(d) + 1e-4; vec3 dn = d / dl;
  float cone = smoothstep(.70, .97, dot(dn, uHeadDir));
  L += uHeadCol * cone * (.4 + .6 * max(dot(n, -dn), 0.)) * (1. - smoothstep(2., 26., dl)) / (1. + dl * .09);
  for (int i = 0; i < ${LIGHTS}; i++) { if (uLite > .5 && i > 1) break;
    vec3 q = uLP[i].xyz - vW; float r = length(q) + 1e-4, k = max(0., 1. - r / uLP[i].w); if (k > 0.) L += uLC[i] * k * k * (.35 + .65 * max(dot(n, q / r), 0.));
  }
  vec3 c = a * mix(L, vec3(1.), uEmit);
  if (uGloss > 0. && uLite < .5) { vec3 r = reflect(eye, n); float f = pow(1. - max(dot(n, -eye), 0.), 4.); c += uGloss * (uSunCol * (pow(max(dot(r, uSunDir), 0.), 40.) * 1.1 + pow(max(dot(r, uSunDir), 0.), 7.) * .12) * sh + haze(r) * f * .5); }
  float f = de * uFogD * uFogK;
  c = mix(haze(eye), c, exp(-f * f));
  #ifdef KEEP
    gl_FragColor = vec4(c, uOpacity * (uCut < 0. ? t.a : 1.));   // (keeps its colour whatever happens to the world's)
  #else
    gl_FragColor = vec4(grade(c), uOpacity * (uCut < 0. ? t.a : 1.));
  #endif
}`;
export function mat(o = {}) {   // thru: how much sun comes through it. gloss: how much it shines. bump: how rough the picture on it feels
  const m = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, defines: { ...(o.smooth && { SMOOTH_N: '' }), ...(o.keep && { KEEP: '' }) },
    uniforms: { ...G, map: { value: o.map || WHITE() }, uColor: { value: new THREE.Color(...(o.color || [1, 1, 1])) }, uEmit: { value: o.emit || 0 }, uThru: { value: o.thru || 0 }, uGloss: { value: o.gloss || 0 }, uBump: { value: o.bump || 0 },
      uCut: { value: o.blend ? -1 : o.cut || 0 }, uFogK: { value: o.fogK ?? 1 }, uSway: { value: o.sway || 0 }, uOpacity: { value: o.opacity ?? 1 } },
    vertexColors: !!o.vcol, side: o.double ? THREE.DoubleSide : o.back ? THREE.BackSide : THREE.FrontSide,
    transparent: !!o.blend, depthWrite: !o.blend, depthTest: o.depthTest ?? true, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return m;
}
// ---- shadows: everything that doesn't move, seen from the sun, once
export const gpu = { renderer: null };
export function bakeShadows(root, sun, [cx, cy, cz], R, tall) {
  const r = gpu.renderer; if (!r) return null; const W = Math.min(3072, r.capabilities.maxTextureSize), H = W / 2, el = Math.asin(sun.y), up = R * Math.sin(el) + tall * Math.cos(el), cam = new THREE.OrthographicCamera(-R, R, up, -up, 1, 2 * R + 80);
  cam.position.set(cx, cy, cz).addScaledVector(sun, R + 40); cam.lookAt(cx, cy, cz); cam.updateMatrixWorld(); const depth = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
  const rt = new THREE.WebGLRenderTarget(W, H, { depthTexture: depth, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), cuts = new Map(), swapped = [], hidden = [];
  const shade = (map, cut) => { const k = cut ? map.uuid : ''; if (!cuts.has(k)) cuts.set(k, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 q; uniform sampler2D map; void main(){ ${cut ? 'if (texture2D(map, q).a < .5) discard;' : ''} gl_FragColor = vec4(1.); }` })); return cuts.get(k); };
  root.updateMatrixWorld(true); root.traverse(o => { if (!o.isMesh && !o.isPoints) return; const u = o.material.uniforms; if (o.isPoints || o.material.transparent || o.renderOrder || !u || !u.uEmit || u.uEmit.value >= 1 || o.userData.noShadow) { if (o.visible) { hidden.push(o); o.visible = false; } return; } swapped.push([o, o.material, o.frustumCulled]); o.material = shade(u.map.value, u.uCut.value > 0); o.frustumCulled = false; });
  const was = r.getRenderTarget(), xr = r.xr.enabled, shown = root.visible, dad = root.parent; root.visible = true; r.xr.enabled = false; r.setRenderTarget(rt); r.clear(); r.render(root, cam); r.setRenderTarget(was); r.xr.enabled = xr; root.visible = shown; if (dad && root.parent !== dad) dad.add(root);
  for (const [o, m, f] of swapped) { o.material = m; o.frustumCulled = f; } for (const o of hidden) o.visible = true; for (const m of cuts.values()) m.dispose();
  return { depth, m: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse) };
}
export function useSun(dir, sh) { G.uSunDir.value.copy(dir); G.uShOn.value = sh ? 1 : 0; if (sh) { G.uSh.value = sh.depth; G.uShM.value.copy(sh.m); } }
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
  const T = {}, r = rng(7), hd = (w, h, k, f) => { const t = tex(w * k, h * k, (x, y) => f(x / k, y / k)); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
  T.ground = hd(128, 128, 4, (x, y) => {   // old snow over dead leaves
    const big = fbm(x / 32, y / 32, 1, 5, 4), fine = fbm(x / 4, y / 4, 9, 4, 32), sp = r(), k = smooth(0.4, 0.55, big + (fine - 0.5) * 0.4), leaf = vnoise(x / 1.333, y / 1.333, 77, 96), crust = 0.9 + r() * 0.1;
    const snow = mixc([0.6, 0.64, 0.74], [0.95, 0.96, 1], smooth(0.2, 0.8, fine)), dirt = leaf > 0.66 ? mixc([0.4, 0.22, 0.1], [0.62, 0.4, 0.2], fine) : mixc([0.1, 0.075, 0.06], [0.32, 0.24, 0.17], fine);
    let c = mixc(dirt, mul(snow, crust), k); if (sp > 0.9994) c = mul(c, 0.5); return c;
  });
  T.dirt = hd(64, 64, 4, (x, y) => { const n = fbm(x / 8, y / 8, 21, 5, 8), f = r(); return mul(mixc([0.14, 0.1, 0.075], [0.5, 0.4, 0.31], smooth(0.25, 0.75, n)), 0.8 + f * 0.3); });
  T.rock = hd(64, 64, 4, (x, y) => { const n = fbm(x / 10.67, y / 10.67, 31, 6, 6), c = Math.abs(fbm(x / 16, y / 16, 5, 3, 4) - 0.5) < 0.012 ? 0.4 : 1, moss = smooth(0.52, 0.66, fbm(x / 16, y / 16, 37, 4, 4)); return mul(mixc([0.52, 0.52, 0.54], [0.34, 0.37, 0.2], moss * 0.7), (0.35 + n * 0.95) * c * (0.93 + r() * 0.1)); });
  T.bark = hd(64, 128, 4, (x, y) => { const w = (fbm(x / 8, y / 32, 44, 3, 4) - 0.5) * 7, p = Math.abs(fbm((x + w) / 5.333, y / 21.333, 41, 4, 6) - 0.5) * 2, n = fbm(x / 2, y / 8, 42, 4, 16), q = fbm(x / 16, y / 16, 43, 3, 4), crack = smooth(-0.03, 0.3, p); return mul(mixc(mixc([0.34, 0.27, 0.23], [0.55, 0.44, 0.36], n), [0.42, 0.44, 0.34], smooth(0.52, 0.72, q) * 0.5), (0.42 + 0.62 * crack) * (0.55 + n * 0.7)); });
  T.birch = hd(64, 64, 4, (x, y) => { const e = (fbm(x / 4, y / 4, 55, 3, 16) - 0.5) * 0.24, d = smooth(0.7, 0.78, vnoise(x / 8, y / 2, 51, 8) + e), d2 = smooth(0.76, 0.84, vnoise(x / 16, y / 5.333, 53, 4) + e), n = fbm(x / 2, y / 2, 3, 3, 32); return mixc(mul([0.95, 0.92, 0.86], 0.68 + n * 0.42), mul([0.12, 0.1, 0.1], 0.6 + n), Math.max(d, d2)); });
  T.plank = hd(64, 64, 4, (x, y) => { const Y = Math.floor(y), b = Y >> 4, w = fbm(x / 21.33, y / 5, 63 + b * 5, 2, 0) * 4, n = fbm(x / 16, (y + w) / 1.5, 61 + b * 7, 4, 0), e = smooth(0, 0.9, Math.min(y % 16, 16 - y % 16)), j = Math.abs((x + b * 23) % 64 - 1) < 0.7 && b % 2, knot = Math.hypot((x + b * 31) % 64 - 30, (y % 16 - 8) * 2.2) < 3; return mul([0.56, 0.44, 0.33], (j ? 0.3 : knot ? 0.35 : 0.32 + n * 0.95 + (b % 2) * 0.06) * (0.2 + 0.8 * e)); });
  T.needles = finish(canvas(256, 256, (g, w, h) => {   // boughs hanging down: a stalk each, and needles off both sides of it
    g.lineCap = 'round'; const bough = (x, y, L, k) => { const bend = (r() - 0.5) * 14; for (let i = 0; i < L; i += 1.5) { const t = i / L, px = x + bend * t * t, py = y + i, q = (1 - t * 0.75) * 15 * (0.7 + r() * 0.5); for (const s of [-1, 1]) for (const dx of [0, w, -w]) { if (px + dx < -20 || px + dx > w + 20) continue; const v = k * (0.55 + r() * 0.6), snow = r() < 0.16 * (1 - t) ? 1 : 0; g.strokeStyle = snow ? `rgb(${200 * v + 30 | 0},${205 * v + 30 | 0},${215 * v + 30 | 0})` : `rgb(${70 * v | 0},${98 * v | 0},${62 * v | 0})`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(px + dx, py); g.lineTo(px + dx + s * q, py + q * (0.55 + r() * 0.4)); g.stroke(); } } };
    for (let row = 0; row < 6; row++) for (let i = 0; i < 11; i++) bough((i + r() * 0.8) / 11 * w, -34 + row * 34 + r() * 16, 62 + r() * 34, 0.42 + (row / 6) * 0.75);
    const im = g.getImageData(0, 0, w, h); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 90 ? 255 : 0; g.putImageData(im, 0, 0);
  })); T.needles.magFilter = THREE.LinearFilter; T.needles.minFilter = THREE.LinearMipmapLinearFilter; T.needles.wrapT = THREE.ClampToEdgeWrapping;
  T.grass = finish(canvas(256, 128, (g, w, h) => {
    g.lineCap = 'round'; for (let i = 0; i < 95; i++) { const x = 16 + r() * (w - 32), l = 30 + r() * 88, k = 0.45 + r() * 0.75, b = (r() - 0.5) * 56, c = r() < 0.22 ? [200, 196, 190] : r() < 0.5 ? [168, 128, 76] : [118, 104, 62]; for (let q = 0; q < 6; q++) { const t = q / 6, u = (q + 1) / 6; g.strokeStyle = `rgb(${c.map(v => v * k * (0.55 + 0.6 * t) | 0).join()})`; g.lineWidth = 3.4 * (1 - t) + 0.8; g.beginPath(); g.moveTo(x + b * t * t, h - l * t); g.lineTo(x + b * u * u, h - l * u); g.stroke(); } }
    const im = g.getImageData(0, 0, w, h); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 90 ? 255 : 0; g.putImageData(im, 0, 0);
  }), false); T.grass.magFilter = THREE.LinearFilter; T.grass.minFilter = THREE.LinearMipmapLinearFilter;
  T.fur = tex(64, 64, (x, y) => { const n = fbm(x / 2, y / 10.67, 71, 2, 0), s = r(); return mul([0.1, 0.09, 0.1], 0.25 + n * 1.2 + (s > 0.97 ? 0.8 : 0)); });
  T.ice = hd(64, 64, 4, (x, y) => { const n = fbm(x / 16, y / 16, 81, 5, 4), k = smooth(0.016, 0.003, Math.abs(fbm(x / 21.33, y / 21.33, 85, 4, 3) - 0.5)); return mixc(mixc([0.08, 0.13, 0.2], [0.38, 0.5, 0.6], n), [0.92, 0.96, 1], k); });
  T.cloth = hd(32, 32, 4, (x, y) => mul([0.5, 0.5, 0.38], 0.45 + ((Math.floor(x * 2) ^ Math.floor(y * 2)) & 1) * 0.1 + fbm(x / 8, y / 8, 91, 4, 4) * 0.8));
  T.snow = hd(32, 32, 4, (x, y) => mul([0.9, 0.93, 1], 0.7 + fbm(x / 4, y / 4, 95, 5, 8) * 0.42 + r() * 0.03));
  T.glow = tex(64, 64, (x, y) => { const d = Math.hypot(x - 31.5, y - 31.5) / 31.5, a = Math.pow(clamp(1 - d), 2.2); return [1, 1, 1, a]; }); T.glow.magFilter = THREE.LinearFilter; T.glow.wrapS = T.glow.wrapT = THREE.ClampToEdgeWrapping;
  T.flake = tex(8, 8, (x, y) => [1, 1, 1, Math.hypot(x - 3.5, y - 3.5) < 3 ? 1 : 0]);
  return T;
}

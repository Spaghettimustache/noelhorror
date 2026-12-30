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
  l = dot(c, vec3(.36, .5, .14)); c = mix(c, l * uTint + vec3(0., .4, .06) * l * l * l * max(uTint.r - uTint.g, 0.), uMono);   // (blood in the dark, embers where it's bright)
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
float foot = 0.;   // (dark under whoever's standing here, when there's no sun to do it)
float sunlit(vec3 w) {   // is anything between here and the sun?
  if (uShOn < .5) return 1.; float who = 1.; vec2 sd = uSunDir.xz / dot(uSunDir.xz, uSunDir.xz);
  for (int i = 0; i < ${CASTS}; i++) { vec4 k = uCast[i]; if (k.w == 0. || uLite > .5 && i > 0) break; float r = .1 + .08 * k.w, s = dot(k.xz - w.xz, sd), y = w.y + s * uSunDir.y - k.y; vec2 o = w.xz + uSunDir.xz * s - k.xz; foot = max(foot, clamp(1.24 - length(k.xz - w.xz) / (r * 2.1), 0., 1.) * clamp(1.1 - abs(w.y - k.y) * 2.2, 0., 1.)); who *= 1. - step(r * 1.8, s) * smoothstep(1.15 + s * .06, .75 - min(s * .03, .5), length(o) / (r * (1.25 - .5 * y / max(k.w, .01)))) * smoothstep(-.1, .05, y) * smoothstep(k.w + .06, k.w - .1, y); }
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
  float half1 = nl * .5 + .5, rim = 1. - abs(dot(n, eye)); rim *= rim; rim *= rim * at * at * smoothstep(-.12, .2, nl);   // (even in the shade the side towards the sun is warm, and anything between you and the sun has an edge of fire)
  vec3 L = mix(uLow, uAmb, n.y * .5 + .5) * (.86 + .22 * half1) + uSunCol * (lit * sh + thru * mix(.35, 1., sh) + half1 * half1 * .1); L *= 1. - .45 * foot * (1. - sh);
  vec3 d = vW - uHeadPos; float dl = length(d) + 1e-4; vec3 dn = d / dl;
  float cone = smoothstep(.70, .97, dot(dn, uHeadDir));
  L += uHeadCol * cone * (.4 + .6 * max(dot(n, -dn), 0.)) * (1. - smoothstep(2., 26., dl)) / (1. + dl * .09);
  for (int i = 0; i < ${LIGHTS}; i++) { if (uLite > .5 && i > 1) break;
    vec3 q = uLP[i].xyz - vW; float r = length(q) + 1e-4, k = max(0., 1. - r / uLP[i].w); if (k > 0.) L += uLC[i] * k * k * (.35 + .65 * max(dot(n, q / r), 0.));
  }
  vec3 c = a * mix(L, vec3(1.), uEmit) + uSunCol * (rim * (.12 + .88 * sh) * (1. - uEmit)) * (.1 + .8 * a);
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
// ---- things sit in the ground, not on it: whatever comes up out of the floor is darker at the bottom (and walls are, up under the ceiling). It's
// painted into the corners' own colours when a map is built, so it costs nothing after that. floor(x, z): how high the ground is
export function grounded(meshes, floor, { lift = 0.6, deep = 0.52, tops = [] } = {}) {
  for (const o of meshes) { const P = o.geometry.attributes.position, C = o.geometry.attributes.color; if (!P || !C) continue; const h = [0, 0, 0];
    for (let i = 0; i < P.count; i += 3) { for (let j = 0; j < 3; j++) h[j] = P.getY(i + j) - floor(P.getX(i + j), P.getZ(i + j)); const lo = Math.min(...h), hi = Math.max(...h); if (hi < 0.04 || (lo > lift && !tops.length) || (hi - lo < 0.01 && tops.includes(+hi.toFixed(2)))) continue;   // (not the floor itself, or the ceiling)
      for (let j = 0; j < 3; j++) { let k = lerp(deep, 1, smooth(0, lift, h[j])); if (tops.some(t => Math.abs(h[j] - t) < 0.02)) k *= 0.66; if (hi - lo > 2) k = lerp(1, k, 0.45); if (k < 1) C.setXYZ(i + j, C.getX(i + j) * k, C.getY(i + j) * k, C.getZ(i + j) * k); } } }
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
function wrapped(w, h, x, y, reach, f) { for (const a of [0, -w, w]) for (const b of [0, -h, h]) if (x + a > -reach && x + a < w + reach && y + b > -reach && y + b < h + reach) f(x + a, y + b); }   // (so a picture still tiles)
export function leaf(g, x, y, a, L, [cr, cg, cb], kind = 0) {   // one dead leaf: 0 long, 1 lobed
  g.save(); g.translate(x, y); g.rotate(a); const edge = () => { g.beginPath(); g.moveTo(0, -L); const n = kind ? 7 : 4; for (const s of [1, -1]) for (let i = 1; i <= n; i++) { const t = s > 0 ? i / n : 1 - i / n, w = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04)) * L * (kind ? (i % 2 ? 0.72 : 0.4) : 0.42); g.lineTo(s * w, -L + t * 2 * L); } g.closePath(); };
  g.fillStyle = 'rgba(14,9,12,.7)'; g.translate(L * 0.12, L * 0.14); edge(); g.fill(); g.translate(-L * 0.12, -L * 0.14); g.fillStyle = `rgb(${cr},${cg},${cb})`; edge(); g.fill(); g.save(); edge(); g.clip(); g.fillStyle = 'rgba(20,8,6,.35)'; g.fillRect(0, -L, L, 2 * L); g.restore();
  g.strokeStyle = `rgb(${cr * 1.5 | 0},${cg * 1.5 | 0},${cb * 1.4 | 0})`; g.lineWidth = Math.max(1, L * 0.09); g.beginPath(); g.moveTo(0, -L * 0.8); g.lineTo(0, L * 1.25); if (L > 20) for (const t of [-0.35, 0, 0.35]) for (const s of [-1, 1]) { g.moveTo(0, L * t); g.lineTo(s * L * 0.32, L * (t - 0.24)); } g.stroke(); g.restore();
}
export const LEAF = [[150, 74, 30], [112, 46, 24], [178, 112, 48], [84, 50, 32], [196, 92, 30], [96, 66, 44]];
function fallen(c) {   // leaves lying where the snow's gone, and a few on top of it
  const g = c.getContext('2d'), r = rng(717), W = c.width; for (let i = 0; i < 1500; i++) { const x = r() * W, y = r() * W, a = r() * 6.283, L = 5 + r() * 5, col = LEAF[Math.floor(r() * 6)], k = 0.55 + r() * 0.55, lone = r() < 0.02, kind = r() < 0.4 ? 1 : 0, e = fbm(x / 128, y / 128, 1, 5, 4); if (e > 0.485 && !lone) continue; wrapped(W, W, x, y, 14, (u, v) => leaf(g, u, v, a, L, col.map(q => q * k | 0), kind)); }
}
function iceCracks(g, w, h) {   // long jagged cracks that split, and strings of bubbles
  const r = rng(808); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  const crack = (x, y, a, n, wd) => { for (let i = 0; i < n; i++) { const L = 14 + r() * 34, b = a + (r() - 0.5) * 0.9, x2 = x + Math.cos(b) * L, y2 = y + Math.sin(b) * L, k = wd * (1 - i / n * 0.7); wrapped(w, h, x, y, 60, (u, v) => { g.strokeStyle = `rgb(${90 + k * 45 | 0},0,0)`; g.lineWidth = k; g.beginPath(); g.moveTo(u, v); g.lineTo(u + x2 - x, v + y2 - y); g.stroke(); }); if (wd > 1.4 && r() < 0.3) crack(x2, y2, b + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.8), 3 + r() * 5 | 0, wd * 0.55); x = (x2 + w) % w; y = (y2 + h) % h; } };
  for (let i = 0; i < 9; i++) crack(r() * w, r() * h, r() * 6.283, 9 + r() * 9 | 0, 1.6 + r() * 2.2);
  for (let i = 0; i < 26; i++) { let x = r() * w, y = r() * h; for (let k = 0, n = 3 + r() * 9; k < n; k++) { const q = 1.5 + r() * 5; wrapped(w, h, x, y, 8, (u, v) => { g.fillStyle = 'rgb(0,0,190)'; g.beginPath(); g.arc(u, v, q, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgb(0,0,70)'; g.beginPath(); g.arc(u, v, q * 0.6, 0, 7); g.fill(); g.globalCompositeOperation = 'lighter'; }); x += (r() - 0.5) * 34; y += (r() - 0.5) * 34; } }
}
export function makeTextures() {
  const T = {}, r = rng(7), hd = (w, h, k, f) => { const t = tex(w * k, h * k, (x, y) => f(x / k, y / k)); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
  T.ground = hd(128, 128, 4, (x, y) => {   // old snow over dead leaves
    const big = fbm(x / 32, y / 32, 1, 5, 4), fine = fbm(x / 4, y / 4, 9, 4, 32), sp = r(), e = big + (fine - 0.5) * 0.4, k = smooth(0.455, 0.495, e), crust = 0.93 + r() * 0.07;
    const wind = Math.abs(fbm(x / 16 + fine * 0.2, y / 5.333, 19, 3, 8) - 0.5) * 2, step = Math.floor(clamp(0.25 + wind * 1.5 + (fine - 0.5) * 0.9) * 5) / 5;   // (blown into ridges, and painted in steps)
    const snow = mixc([0.56, 0.61, 0.76], [0.97, 0.97, 1], step * 0.6 + smooth(0.2, 0.8, fine) * 0.4), dirt = mixc([0.09, 0.065, 0.055], [0.34, 0.23, 0.15], fine), lip = smooth(0.49, 0.505, e) * smooth(0.55, 0.52, e), wet = smooth(0.4, 0.45, e) * (1 - k);
    let c = mixc(mul(dirt, 1 - wet * 0.45), mul(mixc(snow, [1, 1, 1], lip * 0.7), crust), k); if (sp > 0.9994) c = mul(c, 0.5); return c;
  }); fallen(T.ground.image);
  T.dirt = hd(64, 64, 4, (x, y) => { const n = fbm(x / 8, y / 8, 21, 5, 8), f = r(); return mul(mixc([0.14, 0.1, 0.075], [0.5, 0.4, 0.31], smooth(0.25, 0.75, n)), 0.8 + f * 0.3); });
  T.rock = hd(64, 64, 4, (x, y) => { const n = fbm(x / 10.67, y / 10.67, 31, 6, 6), c = Math.abs(vnoise(x / 9.143, y / 9.143, 5, 7) + (n - 0.5) * 0.7 - 0.5) < 0.02 ? 0.45 : 1, chip = 0.78 + 0.44 * (Math.floor(vnoise(x / 5.333 + n * 1.5, y / 5.333, 6, 12) * 4) / 3), moss = smooth(0.52, 0.66, fbm(x / 16, y / 16, 37, 4, 4)); return mul(mixc([0.52, 0.52, 0.54], [0.34, 0.37, 0.2], moss * 0.7), (0.35 + n * 0.95) * chip * c * (0.93 + r() * 0.1)); });
  T.bark = hd(64, 128, 4, (x, y) => { const w = (fbm(x / 8, y / 32, 44, 3, 4) - 0.5) * 7, p = Math.abs(fbm((x + w) / 5.333, y / 21.333, 41, 4, 6) - 0.5) * 2, n = fbm(x / 2, y / 8, 42, 4, 16), q = fbm(x / 16, y / 16, 43, 3, 4), crack = smooth(-0.03, 0.3, p); return mul(mixc(mixc([0.34, 0.27, 0.23], [0.55, 0.44, 0.36], n), [0.42, 0.44, 0.34], smooth(0.52, 0.72, q) * 0.5), (0.42 + 0.62 * crack) * (0.55 + n * 0.7)); });
  const plates = Array.from({ length: 48 }, (_, i) => [46, 47, 48].map(q => vnoise(i % 8, i / 8 | 0, q)));
  T.trunk = hd(64, 128, 4, (x, y) => {   // the trees' own bark: long plates with black cracks between them, each lit along one edge
    const wx = x + (fbm(x / 8, y / 16, 44, 3, 8) - 0.5) * 9, wy = y + (fbm(x / 8, y / 8, 45, 2, 8) - 0.5) * 10, cx = wx / 8, cy = wy / 21.333, X = Math.floor(cx), Y = Math.floor(cy); let a = 9, b = 9, id = 0, lx = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const u = ((X + i) % 8 + 8) % 8, v = ((Y + j) % 6 + 6) % 6, q = plates[v * 8 + u], dx = X + i + 0.5 + (q[0] - 0.5) * 0.9 - cx, dy = Y + j + 0.5 + (q[1] - 0.5) * 0.9 - cy, d = Math.hypot(dx, dy * 0.9); if (d < a) { b = a; a = d; id = q[2]; lx = dx; } else if (d < b) b = d; }
    const e = b - a, n = fbm(x / 1.333, y / 8, 42, 3, 48), f = Math.abs(fbm(x / 2.667, y / 32, 49, 2, 24) - 0.5) < 0.05 ? 0.72 : 1, crack = smooth(0.02, 0.2, e + (n - 0.5) * 0.12), rim = smooth(0.12, 0.2, e) * smooth(0.42, 0.24, e) * smooth(-0.1, 0.35, lx), moss = smooth(0.56, 0.7, fbm(x / 16, y / 16, 43, 3, 4));
    return mul(mixc(mixc([0.33, 0.24, 0.2], [0.56, 0.42, 0.33], id), [0.36, 0.42, 0.3], moss * 0.5), (0.13 + 0.87 * crack) * (0.6 + n * 0.62) * f * (0.94 + rim * 0.6));
  });
  T.birch = hd(128, 128, 3, (x, y) => {   // the top half goes all the way up. The bottom half is the piece at head height, and it's looking at you
    const Y = y % 64, e = (fbm(x / 4, Y / 4, 55, 3, 32) - 0.5) * 0.24, n = fbm(x / 2, Y / 2, 3, 3, 64), d = smooth(0.72, 0.79, vnoise(x / 8, Y / 2, 51, 16) + e), d2 = smooth(0.78, 0.85, vnoise(x / 16, Y / 5.333, 53, 8) + e), line = Math.abs(vnoise(x / 10.67, Y / 1, 57, 12) - 0.5) < 0.035 ? 0.82 : 1; let k = Math.max(d, d2), dim = 1;
    if (y >= 64) { const w = (n - 0.5) * 3.2 + e * 9, eye = (ex, ey, rx, ry, t) => { const px = x - ex, py = Y - ey, q = Math.hypot((px * Math.cos(t) + py * Math.sin(t)) / rx, (py * Math.cos(t) - px * Math.sin(t)) / ry) + w * 0.05; return q; };
      const near = smooth(27, 17, Math.hypot(x - 32, (Y - 30) * 0.85)); k *= 1 - near * 0.92;   // (fewer marks, where the face is)
      for (const [ex, ey, rx, ry, t] of [[23.5, 19.5, 5.6, 3.4, 0.38], [41, 18.5, 6, 3.7, -0.3], [96, 24, 7, 4.4, 0.2]]) { const q = eye(ex, ey, rx, ry, t), p = Math.hypot(x - ex - 0.6, (Y - ey - 0.3) * 1.05) + w * 0.2; k = Math.max(k, smooth(1.08, 0.9, q) * (p < 1.9 ? 1 : smooth(0.42, 0.62, q) * 0.95 + 0.25)); dim *= 1 - 0.5 * smooth(0.13, 0.03, Math.abs(q - 1.45)) * (Y < ey ? 1 : 0.5) - 0.28 * smooth(0.1, 0.02, Math.abs(q - 1.85)); }
      const m = eye(32.5 + Math.sin(Y * 0.3) * 0.8, 41, 6.2, 11.5, 0.06), gum = Math.abs(((x + e * 6) % 2.7) - 1.35) < 0.75 && m > 0.62 && m < 0.98 && Math.abs(Y - 41) > 5 ? 0.45 : 1; k = Math.max(k, smooth(1.06, 0.94, m) * gum); dim *= 1 - 0.45 * smooth(0.1, 0.02, Math.abs(m - 1.3)) - 0.25 * smooth(0.08, 0.02, Math.abs(m - 1.6)); }
    return mixc(mul([0.95, 0.91, 0.84], (0.64 + n * 0.46) * line * dim), mul([0.1, 0.075, 0.075], 0.5 + n), k);
  });
  T.plank = hd(64, 64, 4, (x, y) => { const Y = Math.floor(y), b = Y >> 4, w = fbm(x / 21.33, y / 5, 63 + b * 5, 2, 0) * 4, n = fbm(x / 16, (y + w) / 1.5, 61 + b * 7, 4, 0), e = smooth(0, 0.9, Math.min(y % 16, 16 - y % 16)), j = Math.abs((x + b * 23) % 64 - 1) < 0.7 && b % 2, knot = Math.hypot((x + b * 31) % 64 - 30, (y % 16 - 8) * 2.2) < 3; return mul([0.56, 0.44, 0.33], (j ? 0.3 : knot ? 0.35 : 0.32 + n * 0.95 + (b % 2) * 0.06) * (0.2 + 0.8 * e)); });
  T.needles = finish(canvas(256, 256, (g, w, h) => {   // boughs hanging down: a stalk each, and needles off both sides of it
    g.lineCap = 'round'; const bough = (x, y, L, k) => { const bend = (r() - 0.5) * 14; for (let i = 0; i < L; i += 1.5) { const t = i / L, px = x + bend * t * t, py = y + i, q = (1 - t * 0.75) * 15 * (0.7 + r() * 0.5); for (const s of [-1, 1]) for (const dx of [0, w, -w]) { if (px + dx < -20 || px + dx > w + 20) continue; const v = k * (0.55 + r() * 0.6), snow = r() < 0.16 * (1 - t) ? 1 : 0; g.strokeStyle = snow ? `rgb(${200 * v + 30 | 0},${205 * v + 30 | 0},${215 * v + 30 | 0})` : `rgb(${70 * v | 0},${98 * v | 0},${62 * v | 0})`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(px + dx, py); g.lineTo(px + dx + s * q, py + q * (0.55 + r() * 0.4)); g.stroke(); } } };
    for (let row = 0; row < 6; row++) for (let i = 0; i < 11; i++) bough((i + r() * 0.8) / 11 * w, -34 + row * 34 + r() * 16, 62 + r() * 34, 0.42 + (row / 6) * 0.75);
    const im = g.getImageData(0, 0, w, h); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 90 ? 255 : 0; g.putImageData(im, 0, 0);
  })); T.needles.magFilter = THREE.LinearFilter; T.needles.minFilter = THREE.LinearMipmapLinearFilter; T.needles.wrapT = THREE.ClampToEdgeWrapping;
  { const q = rng(77), W = 512, H = 256; T.pine = finish(canvas(W, H, g => {   // two arms of a pine (they grow up the picture, to a point) and a fringe for the dark inside it
    g.lineCap = 'round'; const c = (v, w = 0) => `rgb(${(58 + 60 * w) * v | 0},${(84 + 34 * w) * v | 0},${(56 - 4 * w) * v | 0})`, line = (x, y, X, Y, w, s) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); };
    const twig = (x, y, dx, dy, L, v) => { for (let i = 0; i < L; i += 3) { const t = i / L, n = (1 - t * 0.6) * 15, px = x + dx * i, py = y + dy * i; for (const s of [-1, 1]) line(px, py, px + (dx * 0.75 - dy * s * 0.7) * n * (0.7 + q() * 0.5), py + (dy * 0.75 + dx * s * 0.7) * n * (0.7 + q() * 0.5), 2.6, c(v * (0.6 + q() * 0.55 + t * 0.3), t * t)); } line(x, y, x + dx * (L + 10), y + dy * (L + 10), 2.6, c(v * 1.25, 1)); };
    for (const ox of [96, 288]) {
      for (const v of [0.45, 0.85, 1.25]) for (let i = 0; i < 13; i++) { const t = (i + q() * 0.7) / 13, y = 250 - t * 205, L = (t < 0.4 ? lerp(48, 88, t / 0.4) : lerp(88, 12, (t - 0.4) / 0.6)) * (0.75 + q() * 0.4) * (v > 1 ? 0.8 : 1); for (const s of [-1, 1]) { const a = 0.45 + q() * 0.35 + t * 0.25; twig(ox + s * 2, y, s * Math.cos(a), -Math.sin(a), L * 0.86, v); } }
      line(ox, 256, ox, 30, 5, 'rgb(46,34,28)'); twig(ox, 60, 0, -1, 48, 1.2);
      for (let i = 0; i < 26; i++) { const t = q(), y = 246 - t * 190, x = ox + (q() - 0.5) * lerp(70, 14, t), w = 3 + q() * 7; g.fillStyle = q() < 0.5 ? 'rgb(186,192,210)' : 'rgb(150,160,186)'; g.beginPath(); g.ellipse(x, y, w, w * 0.5, (q() - 0.5) * 1.6, 0, 7); g.fill(); }
    }
    g.save(); g.beginPath(); g.rect(386, 0, 126, H); g.clip(); g.fillStyle = c(0.35); g.fillRect(386, 0, 126, 150); for (let y = 40; y < 210; y += 10) for (let x = 380; x < 516; x += 7) line(x, y, x + (q() - 0.5) * 14, y + 22 + q() * 24, 3, c(0.35 + q() * 0.4)); g.restore();
    const im = g.getImageData(0, 0, W, H); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 90 ? 255 : 0; g.putImageData(im, 0, 0);
  }), false); T.pine.magFilter = THREE.LinearFilter; T.pine.minFilter = THREE.LinearMipmapLinearFilter; }
  T.grass = finish(canvas(512, 256, (g, W, h) => {   // left: dead grass, bent over. right: a bramble, all hooks
    const w = 256, o = rng(78); g.lineCap = 'round'; const stem = (x, y, X, Y, bx, by, wd, c, thorn) => { let px = x, py = y; for (let q = 1; q <= 9; q++) { const t = q / 9, nx = (1 - t) * (1 - t) * x + 2 * t * (1 - t) * bx + t * t * X, ny = (1 - t) * (1 - t) * y + 2 * t * (1 - t) * by + t * t * Y; g.strokeStyle = `rgb(${c.map(v => v * (0.5 + 0.7 * t) | 0).join()})`; g.lineWidth = wd * (1 - t * 0.75) + 1; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); if (thorn) { const L = Math.hypot(nx - px, ny - py) || 1, s = q % 2 ? 1 : -1; g.lineWidth = 2; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx - (ny - py) / L * 8 * s - (nx - px) / L * 5, ny + (nx - px) / L * 8 * s - (ny - py) / L * 5); g.stroke(); } px = nx; py = ny; } };
    for (let i = 0; i < 95; i++) { const x = 16 + r() * (w - 32), l = 30 + r() * 88, k = 0.45 + r() * 0.75, b = (r() - 0.5) * 56, c = r() < 0.22 ? [200, 196, 190] : r() < 0.5 ? [168, 128, 76] : [118, 104, 62], u = (x - 128) / 112, T = l * 2.05 * (1 - u * u * 0.6), X = 128 + (x - 128) * 0.8, lean = b * 0.9 + u * 34; stem(X, h, clamp(X + lean, 6, w - 6), h - T * (o() < 0.25 ? 0.55 : 1), X + lean * 0.15, h - T * (0.75 + o() * 0.35), 4, c.map(v => v * k)); if (o() < 0.13) { g.fillStyle = 'rgb(150,104,58)'; g.beginPath(); g.ellipse(clamp(X + lean, 8, w - 8), h - T, 3.5, 9, u * 0.6, 0, 7); g.fill(); } }
    g.save(); g.beginPath(); g.rect(258, 0, 254, h); g.clip(); for (let i = 0; i < 34; i++) { const x = 384 + (o() - 0.5) * 90, a = (o() - 0.5) * 2.5, L = 95 + o() * 130, X = x + Math.sin(a) * L * 0.95, Y = h - Math.cos(a) * L * (0.55 + o() * 0.5), k = 0.5 + o() * 0.75; stem(x, h, clamp(X, 268, 502), Math.max(12, Y), x + Math.sin(a) * L * 0.35, Math.max(4, h - L * 0.95), 6, (o() < 0.3 ? [150, 84, 62] : [104, 76, 60]).map(v => v * k), true); if (i % 4 === 0) { g.fillStyle = 'rgb(170,30,22)'; g.beginPath(); g.arc(clamp(X, 268, 502), Math.max(14, Y) + 4, 4.5, 0, 7); g.fill(); } } g.restore();
    const im = g.getImageData(0, 0, W, h); for (let i = 3; i < im.data.length; i += 4) im.data[i] = im.data[i] > 90 ? 255 : 0; g.putImageData(im, 0, 0);
  }), false); T.grass.magFilter = THREE.LinearFilter; T.grass.minFilter = THREE.LinearMipmapLinearFilter;
  T.fur = tex(64, 64, (x, y) => { const n = fbm(x / 2, y / 10.67, 71, 2, 0), s = r(); return mul([0.1, 0.09, 0.1], 0.25 + n * 1.2 + (s > 0.97 ? 0.8 : 0)); });
  { const cr = canvas(512, 512, iceCracks).getContext('2d').getImageData(0, 0, 512, 512).data; T.ice = tex(512, 512, (x, y) => { const i = (y * 512 + x) * 4; return [cr[i] / 255, fbm(x / 64, y / 64, 81, 5, 8), cr[i + 2] / 255]; }); }   // (red: cracks. green: cloudy. blue: bubbles. The pond's shader puts them at different depths)
  T.cloth = hd(32, 32, 4, (x, y) => mul([0.5, 0.5, 0.38], 0.45 + ((Math.floor(x * 2) ^ Math.floor(y * 2)) & 1) * 0.1 + fbm(x / 8, y / 8, 91, 4, 4) * 0.8));
  T.snow = hd(32, 32, 4, (x, y) => mul([0.9, 0.93, 1], 0.7 + fbm(x / 4, y / 4, 95, 5, 8) * 0.42 + r() * 0.03));
  T.glow = tex(64, 64, (x, y) => { const d = Math.hypot(x - 31.5, y - 31.5) / 31.5, a = Math.pow(clamp(1 - d), 2.2); return [1, 1, 1, a]; }); T.glow.magFilter = THREE.LinearFilter; T.glow.wrapS = T.glow.wrapT = THREE.ClampToEdgeWrapping;
  T.flake = tex(8, 8, (x, y) => [1, 1, 1, Math.hypot(x - 3.5, y - 3.5) < 3 ? 1 : 0]);
  return T;
}

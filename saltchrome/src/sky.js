// ===== The sky: painted once into a cube when the game loads, so it costs nothing afterwards.
import * as THREE from 'three';
import { U, SUN, hash } from './core.js';

// The colour of the air. The sky, the haze and the water all use this same function, so the horizon always joins up.
export const AIR = /* glsl */`
uniform vec3 uSun;
vec3 airCol(vec3 d){
  float mu = dot(d, uSun), h = max(d.y, 0.);
  float side = pow(.5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 2.8);
  vec3 hor = mix(vec3(.60,.62,.68), vec3(1.55,.92,.46), side);
  vec3 mid = mix(vec3(.30,.47,.70), vec3(.80,.70,.60), side * .80);
  vec3 zen = vec3(.055,.18,.42);
  vec3 c = mix(hor, mid, smoothstep(0., .17, h));
  c = mix(c, zen, smoothstep(.06, .70, h));
  float g = max(mu, 0.);
  c += vec3(1.5,.74,.26) * (pow(g, 6.) * .30 + pow(g, 40.) * .55 + pow(g, 300.) * 1.4);
  return c;
}`;
const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;
// A block of noise that repeats: r = soft lumps, g = small round ones. Cloud shapes are carved out of it.
function cloudNoise() {
  const n = 48, d = new Uint8Array(n * n * n * 2), lat = (f, sd) => { const a = new Float32Array(f * f * f); for (let i = 0; i < a.length; i++) a[i] = hash(i, sd); return (x, y, z) => { const X = x * f, Y = y * f, Z = z * f, x0 = X | 0, y0 = Y | 0, z0 = Z | 0, s = t => t * t * (3 - 2 * t), u = s(X - x0), v = s(Y - y0), w = s(Z - z0), x1 = (x0 + 1) % f, y1 = (y0 + 1) % f, z1 = (z0 + 1) % f, g = (i, j, k) => a[(k * f + j) * f + i], m = (p, q, t) => p + (q - p) * t; return m(m(m(g(x0, y0, z0), g(x1, y0, z0), u), m(g(x0, y1, z0), g(x1, y1, z0), u), v), m(m(g(x0, y0, z1), g(x1, y0, z1), u), m(g(x0, y1, z1), g(x1, y1, z1), u), v), w); }; };
  const A = [lat(4, 1), lat(8, 2), lat(16, 3)], C = [5, 11].map((f, s) => ({ f, p: Array.from({ length: f * f * f }, (_, i) => [hash(i, 20 + s), hash(i, 30 + s), hash(i, 40 + s)]) })), W = ({ f, p }, x, y, z) => { const X = x * f, Y = y * f, Z = z * f, i = X | 0, j = Y | 0, k = Z | 0; let m = 9; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = p[(((k + c + f) % f) * f + (j + b + f) % f) * f + (i + a + f) % f], dx = i + a + q[0] - X, dy = j + b + q[1] - Y, dz = k + c + q[2] - Z, e = dx * dx + dy * dy + dz * dz; if (e < m) m = e; } return 1 - Math.min(1, Math.sqrt(m)); };
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = x / n, b = y / n, c = z / n, w = W(C[0], a, b, c); d[o++] = (A[0](a, b, c) * .42 + A[1](a, b, c) * .20 + A[2](a, b, c) * .08 + w * .42) * 228; d[o++] = (W(C[1], a, b, c) * .7 + w * .3) * 255; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const skyFrag = /* glsl */`
precision highp float; precision highp sampler3D; varying vec3 vD; uniform float uCity; uniform sampler3D uVol; ${AIR} ${NOISE}
// Distances here are in kilometres. Cloud base at 1.1, tops at 2.5
float dens(vec3 p, float fine){ float h = (p.y - 1.1) / 1.4; if (h < 0. || h > 1.) return 0.; float cov = texture(uVol, vec3(p.x * .031 + .17, .37, p.z * .031 + .61)).r;
  float n = texture(uVol, p * vec3(.135, .17, .135) + vec3(.1, 0., .33)).r, sh = smoothstep(0., .10, h) * (1. - smoothstep(.30 + .5 * cov, 1., h)); float k = (n * .72 + cov * .58) * (.55 + .45 * sh) - .605 + .03 * sh; if (k <= 0. || sh <= 0.) return 0.;
  if (fine > .5) k -= (1. - texture(uVol, p * .62).g) * .105 * (1. - .4 * h) + (1. - texture(uVol, p * 1.9).g) * .035; return clamp(k * 7., 0., 1.) * sh; }
void main(){
  vec3 d = normalize(vD); vec3 c = airCol(d); float mu = max(dot(d, uSun), 0.);
  if (d.y > .012) {
    // High, thin streaks
    vec2 q = d.xz / (d.y + .16); float ci = texture(uVol, vec3(q.x * .10 + q.y * .05, .2, q.y * .42)).r * .7 + texture(uVol, vec3(q.x * .35, .7, q.y * 1.3)).r * .35; ci = smoothstep(.50, .86, ci) * smoothstep(.03, .25, d.y);
    c = mix(c, vec3(1.25,.95,.78) * (.72 + .8 * pow(mu, 4.)), ci * .42);
    // Heaped cloud: walk through it, and from each step look back at the sun to see how much light gets in
    float t0 = 1.1 / d.y, t1 = min(2.5 / d.y, t0 + 9.), T = 1.; if (t0 < 34.) {
      const int N = 44; float dt = (t1 - t0) / float(N), t = t0 + dt * h21(gl_FragCoord.xy + d.xy * 91.), at = 0., aw = 0.; vec3 L = vec3(0.);
      float ph = .55 + .9 * pow(mu, 5.) + 3.2 * pow(mu, 42.);
      for (int i = 0; i < N; i++) { vec3 p = d * t; float k = dens(p, 1.); if (k > .002) {
          float s = dens(p + uSun * .07, 1.) * .07 + dens(p + uSun * .20, 0.) * .16 + dens(p + uSun * .46, 0.) * .30 + dens(p + uSun * .95, 0.) * .5; float h = (p.y - 1.1) / 1.4;
          float lit = exp(-s * 9.) * .78 + exp(-s * 2.2) * .22; vec3 e = vec3(2.15,1.32,.80) * lit * ph * (1. - .55 * exp(-k * 7.)) + mix(vec3(.25,.29,.42), vec3(.50,.58,.76), h);
          float a = 1. - exp(-k * dt * 15.); L += T * a * e; at += T * a * t; aw += T * a; T *= 1. - a; if (T < .012) break; } t += dt; }
      if (aw > .001) { float far = 1. - exp(-pow(at / aw / 17., 1.6)); c = c * T + mix(L, airCol(d) * aw, far); }
    }
  }
  if (uCity > .5) {
    // For reflections only: dark street below, and a rough skyline, so glass and paint have something to show
    float az = atan(d.z, d.x) * 9.5; float b = floor(az); float hgt = .05 + .24 * h21(vec2(b, 3.)) * h21(vec2(b, 9.));
    hgt = max(hgt, .045); float facing = max(0., -dot(normalize(d.xz), normalize(uSun.xz)));
    vec3 wall = mix(vec3(.10,.10,.14), vec3(.85,.47,.26), facing * .75) * (.65 + .5 * h21(vec2(b, 1.)));
    float win = step(.42, fract(az * 5.)) * step(.35, fract(d.y * 60.)); wall *= .72 + .5 * win;
    float open = smoothstep(.90, .985, dot(normalize(d.xz), normalize(uSun.xz)));
    c = mix(c, wall, (1. - smoothstep(hgt - .004, hgt + .004, d.y)) * (1. - open));
    vec3 g = mix(vec3(.085,.08,.09), vec3(.42,.25,.14), pow(max(0., dot(normalize(d.xz), normalize(uSun.xz))), 6.));
    c = mix(g, c, smoothstep(-.03, .004, d.y));
  } else if (d.y < 0.) c = airCol(vec3(d.x, 0., d.z));
  gl_FragColor = vec4(c, 1.);
}`;
const vert = `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

export function makeSky(renderer, size) {
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, uniforms: { uSun: U.uSun, uCity: { value: 0 }, uVol: { value: cloudNoise() } } });
  const box = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat), sc = new THREE.Scene(); sc.add(box);
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(.1, 50, rt).update(renderer, sc);
  // The same sky with a street and skyline in it, blurred for every roughness: this lights the whole city
  mat.uniforms.uCity.value = 1;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(sc, 0, .1, 50).texture;
  const rt2 = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(.1, 50, rt2).update(renderer, sc);
  pm.dispose(); mat.uniforms.uVol.value.dispose(); mat.dispose(); box.geometry.dispose();
  // What you see: the painted cube, plus a crisp sun
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { uSky: { value: rt.texture }, uSun: U.uSun },
    vertexShader: `varying vec3 vD; void main(){ vD = (modelMatrix * vec4(position, 0.)).xyz; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(vD, 1.); gl_Position = p.xyww; }`,
    fragmentShader: `precision highp float; varying vec3 vD; uniform samplerCube uSky; uniform vec3 uSun;
    void main(){ vec3 d = normalize(vD); vec3 c = textureCube(uSky, vec3(d.x, d.y, d.z)).rgb; float m = dot(d, uSun); float disc = smoothstep(.99955, .99972, m); c += vec3(46., 27., 12.) * disc; gl_FragColor = vec4(c, 1.); }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = 900; dome.layers.enable(1);
  U.uSky.value = rt.texture;
  return { dome, env, cube: rt.texture, city: rt2.texture };
}

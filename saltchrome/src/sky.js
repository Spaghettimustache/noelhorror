// ===== The sky: painted once into a cube when the game loads, so it costs nothing afterwards.
import * as THREE from 'three';
import { U, SUN } from './core.js';

// The colour of the air. The sky, the haze and the water all use this same function, so the horizon always joins up.
export const AIR = /* glsl */`
uniform vec3 uSun;
vec3 airCol(vec3 d){
  float mu = dot(d, uSun), h = max(d.y, 0.);
  float side = pow(.5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz)), 2.2);
  vec3 hor = mix(vec3(.50,.43,.50), vec3(1.55,.86,.40), side);
  vec3 mid = mix(vec3(.36,.42,.60), vec3(.86,.64,.50), side * .85);
  vec3 zen = vec3(.105,.20,.42);
  vec3 c = mix(hor, mid, smoothstep(0., .20, h));
  c = mix(c, zen, smoothstep(.07, .75, h));
  float g = max(mu, 0.);
  c += vec3(1.5,.74,.26) * (pow(g, 6.) * .30 + pow(g, 40.) * .55 + pow(g, 300.) * 1.4);
  return c;
}`;
const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; mat2 m = mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<6;i++){ s += a*vn(p); p = m*p + 7.3; a *= .5; } return s; }`;

const skyFrag = /* glsl */`
precision highp float; varying vec3 vD; uniform float uCity; ${AIR} ${NOISE}
float dens(vec2 p){ float n = fbm(p); float e = fbm(p * 3.1 + 11.); return smoothstep(.50, .80, n * .82 + e * .26); }
void main(){
  vec3 d = normalize(vD); vec3 c = airCol(d); float mu = max(dot(d, uSun), 0.);
  if (d.y > .005) {
    // High, thin streaks
    vec2 q = d.xz / (d.y + .16); float ci = fbm(vec2(q.x * .55 + q.y * .25, q.y * 2.3) + 3.); ci = smoothstep(.46, .86, ci) * smoothstep(.02, .22, d.y);
    c = mix(c, vec3(1.35,.80,.58) * (.62 + .9 * pow(mu, 4.)), ci * .55);
    // Low, broken cloud, lit from underneath by the sun
    vec2 p = d.xz / (d.y + .10) * .62 + vec2(4.7, 1.3); float k = dens(p);
    if (k > .001) {
      vec2 l = normalize(uSun.xz) * .13; float s = dens(p + l) * .6 + dens(p + l * 2.4) * .4;
      float lit = exp(-s * 2.1); vec3 shade = mix(vec3(.34,.32,.46), vec3(.66,.42,.40), pow(mu, 2.));
      vec3 cl = mix(shade, vec3(1.75,1.0,.60), lit) + vec3(2.3,1.25,.55) * pow(mu, 14.) * lit * .8;
      float a = k * smoothstep(.015, .13, d.y) * .92; c = mix(c, cl, a);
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
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, uniforms: { uSun: U.uSun, uCity: { value: 0 } } });
  const box = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat), sc = new THREE.Scene(); sc.add(box);
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(.1, 50, rt).update(renderer, sc);
  // The same sky with a street and skyline in it, blurred for every roughness: this lights the whole city
  mat.uniforms.uCity.value = 1;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(sc, 0, .1, 50).texture;
  const rt2 = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(.1, 50, rt2).update(renderer, sc);
  pm.dispose(); mat.dispose(); box.geometry.dispose();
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

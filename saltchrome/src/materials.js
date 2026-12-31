// ===== Everything in the city uses these patches: one sun shadow for the whole map (drawn once, at load), and the same golden haze.
import * as THREE from 'three';
import { U } from './core.js';
import { AIR } from './sky.js';

export const SHADOW = /* glsl */`
uniform highp sampler2DShadow uSS; uniform mat4 uSSM; uniform float uSSPx, uSSOn;
float citySun(vec3 wp, vec3 n){
  if (uSSOn < .5) return 1.;
  float gz = (1. - abs(n.y)) * (1. - smoothstep(.05, .5, dot(n, uSun))); vec4 c = uSSM * vec4(wp + n * (.4 + gz * 1.1) + uSun * (.25 + gz * 2.), 1.); vec3 p = c.xyz * .5 + .5;
  if (p.x < .001 || p.y < .001 || p.x > .999 || p.y > .999 || p.z > 1.) return 1.;
  float z = p.z - .0006, e = uSSPx * .9, s = texture(uSS, vec3(p.xy, z));
  s += texture(uSS, vec3(p.xy + vec2(e, e * .4), z)) + texture(uSS, vec3(p.xy + vec2(-e, -e * .4), z)) + texture(uSS, vec3(p.xy + vec2(-e * .4, e), z)) + texture(uSS, vec3(p.xy + vec2(e * .4, -e), z));
  return s * .2;
}`;
export const HAZE = /* glsl */`
uniform float uFog;
vec3 haze(vec3 c, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v); v /= max(d, 1e-3);
  float hk = .0075, a = cameraPosition.y, dy = v.y * d; float low = exp(-max(a, 0.) * hk) * (abs(dy * hk) > 1e-3 ? (1. - exp(-dy * hk)) / (dy * hk) : 1.);
  float mu = max(dot(v, uSun), 0.);
  float f = 1. - exp(-pow(d * uFog, 1.25) * clamp(low, 0., 4.) * (1. + .9 * pow(mu, 5.)));
  return mix(c, airCol(vec3(v.x, max(v.y, 0.), v.z)) * .92, clamp(f, 0., .985));
}`;
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunVis;');
if (!LIGHTS.includes('sunVis')) console.warn('light patch did not apply');

let serial = 0;
// o: { uniforms, vPars, vMain, vAfter, fPars, fMap, fRough, fNormal, fEmis, fEnd, defines }
export function patch(mat, o = {}) {
  const id = 'sc' + serial++; mat.customProgramCacheKey = () => id;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.uTime, uSun: U.uSun, uSS: U.uSS, uSSM: U.uSSM, uSSPx: U.uSSPx, uSSOn: U.uSSOn, uFog: U.uFog, uNoise: U.uNoise }, o.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime;\n${o.vPars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vNormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vMain || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 w_ = vec4(transformed, 1.); vec3 n_ = objectNormal;
        #ifdef USE_INSTANCING
          w_ = instanceMatrix * w_; n_ = mat3(instanceMatrix) * n_;
        #endif
        w_ = modelMatrix * w_; vWP = w_.xyz; vWN = normalize(mat3(modelMatrix) * n_); }\n${o.vAfter || ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime; uniform sampler2D uNoise;\n${AIR}\n${SHADOW}\n${HAZE}\n${o.fPars || ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.fTop || ''}`)
      .replace('#include <color_fragment>', `${o.noColor ? '' : '#include <color_fragment>'}\n${o.fMap || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.fRough || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.fMetal || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.fNormal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.fEmis || ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${o.fPhys || ''}`)
      .replace('#include <lights_fragment_begin>', `float sunVis = citySun(vWP, normalize(vWN));\n${o.fSun || ''}\n${LIGHTS}`)
      .replace('#include <lights_fragment_maps>', o.fMaps || '#include <lights_fragment_maps>')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${o.fAO || ''}`)
      .replace('#include <opaque_fragment>', `${o.fEnd || ''}\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vWP);');
    if (o.after) o.after(s);
  };
  return mat;
}

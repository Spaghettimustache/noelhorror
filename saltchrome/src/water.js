// ===== The sea and the canal, and the mirror that puddles, wet tarmac and water all share
import * as THREE from 'three';
import { U, Q, clamp } from './core.js';
import { AIR } from './sky.js';
import { SHADOW, HAZE } from './materials.js';
import { SHORE, WATER, NORTH, SOUTH, canal } from './city.js';

export function makeWater(scene, waterN) {
  const mk = sea => new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSun: U.uSun, uSS: U.uSS, uSSM: U.uSSM, uSSPx: U.uSSPx, uSSOn: U.uSSOn, uFog: U.uFog, uWN: { value: waterN }, uSky: U.uSky, uRefl: U.uRefl, uReflM: U.uReflM, uReflOn: U.uReflOn, uNoise: U.uNoise },
    vertexShader: `uniform float uTime; uniform mat4 uReflM; varying vec3 vWP; varying vec4 vRP; varying float vH;
      void main(){ vec3 p = (modelMatrix * vec4(position, 1.)).xyz; vH = 0.;
      ${sea ? `float d = clamp((p.x - ${SHORE.toFixed(1)}) / 60., .12, 1.) * (1. - smoothstep(250., 700., distance(p.xz, cameraPosition.xz))); vec2 q = p.xz;
        for (int i = 0; i < 4; i++) { float f = float(i); vec2 k = normalize(vec2(-1., .25 - f * .3)); float w = .17 * pow(1.75, f), a = .30 * pow(.58, f); float ph = dot(q, k) * w - uTime * sqrt(9.8 * w) * .75; vH += sin(ph) * a * d; p.xz += k * cos(ph) * a * d * .9; } p.y += vH;` : ''}
      vWP = p; vRP = uReflM * vec4(p.x, 0., p.z, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `precision highp float; precision highp sampler2DShadow; varying vec3 vWP; varying vec4 vRP; varying float vH; uniform float uTime, uReflOn; uniform sampler2D uWN, uRefl, uNoise; uniform samplerCube uSky; ${AIR} ${SHADOW} ${HAZE}
      void main(){ vec3 V = normalize(cameraPosition - vWP); float dist = distance(cameraPosition, vWP); vec2 P = vWP.xz; float t = uTime;
        vec2 n = (texture2D(uWN, P * .061 + t * vec2(-.018, .007)).rg + texture2D(uWN, P * .143 + t * vec2(-.012, -.021)).rg + texture2D(uWN, P * .43 + t * vec2(.031, -.027)).rg * .8 + texture2D(uWN, P * .013 + t * vec2(-.004, .003)).rg * 1.2 - 2.) * ${sea ? '.40' : '.16'};
        float fl = 1. / (1. + dist * .0042); vec3 N = normalize(vec3(-n.x * fl, 1., -n.y * fl)); vec3 R = reflect(-V, N); R.y = abs(R.y);
        float F = .02 + .98 * pow(abs(1. - max(dot(V, N), 0.)), 5.); F = min(F, .92);
        vec3 deep = vec3(.012,.060,.072), shal = vec3(.05,.21,.20); float dep = ${sea ? `clamp((P.x - ${SHORE.toFixed(1)}) / 55., 0., 1.)` : '.65'}; vec3 body = mix(shal, deep, sqrt(dep)) * 1.25; body += vec3(.10,.17,.09) * max(0., vH + .1) * pow(max(dot(-V, uSun), 0.), 2.) * 2.;
        vec3 rf = textureLod(uSky, R, 1.5).rgb; if (uReflOn > .5) { vec2 uv = vRP.xy / vRP.w + N.xz * ${sea ? '.10' : '.16'}; float e = smoothstep(0., .04, uv.x) * smoothstep(1., .96, uv.x) * smoothstep(1., .96, uv.y) * ${sea ? 'smoothstep(420., 160., dist)' : '1.'}; rf = mix(rf, textureLod(uRefl, uv, 1.).rgb, e); }
        float sv = citySun(vWP, vec3(0., 1., 0.)); vec3 H = normalize(V + uSun); float nh = max(dot(N, H), 0.); float sp = pow(nh, 900.) * 60. + pow(nh, 130.) * 3.2; vec3 c = mix(body * (.35 + .75 * sv), rf, F) + vec3(1.5,.86,.40) * sp * sv;
        ${sea ? `float sh = P.x - ${SHORE.toFixed(1)}; float nz = texture2D(uNoise, P * .05 + t * .01).r, nf = texture2D(uNoise, P * .31).g; float sw = sin(sh * .42 + t * .8 + nz * 6.); float foam = smoothstep(.62, .98, sw) * smoothstep(34., 4., sh) * smoothstep(.35, .62, nf + nz * .4); foam = max(foam, smoothstep(3.2 + nz * 3., .2, sh + 1.2 + sin(t * .55 + nz * 5.) * 1.6) * smoothstep(.28, .5, nf)); foam = max(foam, smoothstep(.46, .72, vH) * smoothstep(.50, .66, nf) * .7); c = mix(c, vec3(1.02,.86,.70) * (.35 + .75 * sv), clamp(foam, 0., 1.) * .85);` : ''}
        gl_FragColor = vec4(haze(c, vWP), ${sea ? `smoothstep(-3.4, 1.8, P.x - ${SHORE.toFixed(1)} + sin(t * .55) * 1.2)` : '1.'}); }`,
    transparent: sea,
  });
  // Near the shore the mesh is fine enough for real waves; further out it's flat
  const g = new THREE.BufferGeometry(), X = [], Z = []; for (let x = SHORE - 6; x < SHORE + 150; x += 2.2) X.push(x); for (let s = 4, x = SHORE + 154; x < SHORE + 5200; x += s, s *= 1.33) X.push(x); for (let z = -5200; z < 5200;) { Z.push(z); z += Math.max(4, (Math.abs(z) - SOUTH) * .4); } const p = [], ix = []; for (const x of X) for (const z of Z) p.push(x, WATER, z); const nz = Z.length; for (let a = 0; a < X.length - 1; a++) for (let b = 0; b < nz - 1; b++) { const k = a * nz + b; ix.push(k, k + 1, k + nz, k + 1, k + nz + 1, k + nz); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const sea = new THREE.Mesh(g, mk(true)); sea.frustumCulled = false; sea.renderOrder = 901; scene.add(sea);
  const cg = new THREE.PlaneGeometry(canal[1] - canal[0], SOUTH - NORTH + 60); cg.rotateX(-Math.PI / 2); const can = new THREE.Mesh(cg, mk(false)); can.position.set((canal[0] + canal[1]) / 2, WATER, 0); scene.add(can);
  return { sea, can };
}

// ===== The mirror: the city seen from below the street, small and cheap (only the things on layer 1)
export function makeMirror() {
  const cam = new THREE.PerspectiveCamera(), rt = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 }); cam.layers.set(1); const pl = new THREE.Plane(), v = new THREE.Vector4(), q = new THREE.Vector4(), bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), F = new THREE.Vector3(), Uu = new THREE.Vector3(), Pn = new THREE.Vector3();
  U.uRefl.value = rt.texture;
  return { rt, cam, size(w, h) { rt.setSize(Math.max(64, w * Q.refl | 0), Math.max(64, h * Q.refl | 0)); },
    render(r, scene, main, hide) {
      if (!Q.refl) { U.uReflOn.value = 0; return; }
      Pn.copy(main.position); F.set(0, 0, -1).applyQuaternion(main.quaternion); Uu.set(0, 1, 0).applyQuaternion(main.quaternion); cam.position.set(Pn.x, -Pn.y, Pn.z); cam.up.set(Uu.x, -Uu.y, Uu.z); cam.lookAt(Pn.x + F.x, -(Pn.y + F.y), Pn.z + F.z); cam.up.set(0, 1, 0);
      cam.projectionMatrix.copy(main.projectionMatrix); cam.updateMatrixWorld(); U.uReflM.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      pl.setFromNormalAndCoplanarPoint(F.set(0, 1, 0), Uu.set(0, .02, 0)).applyMatrix4(cam.matrixWorldInverse); const c = v.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = cam.projectionMatrix.elements; q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); U.uReflOn.value = 0; for (const h of hide) h.visible = false; const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.clear(); r.render(scene, cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = sh; for (const h of hide) h.visible = true; U.uReflOn.value = 1;
    } };
}

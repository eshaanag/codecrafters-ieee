// Shader-pack style rendering: shared lighting environment, custom materials for terrain,
// actors, plants, water, nether-style portals, sky dome, ambient particles and the post pass.
const T = window.THREE;

export function createEnv() {
  return {
    uTime: { value: 0 },
    uSunDir: { value: new T.Vector3(0, 1, 0) },
    uSunColor: { value: new T.Color(1, 0.9, 0.7) },
    uAmbSky: { value: new T.Color(0.4, 0.5, 0.7) },
    uAmbGround: { value: new T.Color(0.2, 0.18, 0.12) },
    uFogColor: { value: new T.Color(0.6, 0.8, 1) },
    uZenith: { value: new T.Color(0.2, 0.4, 0.8) },
    uFogDensity: { value: 0.0085 },
    uTorch: { value: new T.Color(1.4, 0.72, 0.3) },
    uSunSide: { value: 0.5 },
    uHeroGlow: { value: 0 },
    uFogFar: { value: 104 },
  };
}

const COMMON = /* glsl */`
uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbSky; uniform vec3 uAmbGround;
uniform vec3 uFogColor; uniform float uFogDensity; uniform vec3 uTorch; uniform float uSunSide; uniform vec3 uZenith; uniform float uHeroGlow; uniform float uFogFar;
vec3 applyFog(vec3 col, vec3 wp) {
  vec3 v = wp - cameraPosition; float d = length(v); vec3 vd = v / max(d, 0.001);
  float haze = 1.0 - exp(-d * uFogDensity);
  float far = smoothstep(uFogFar * 0.56, uFogFar, d);
  float f = clamp(max(haze, far), 0.0, 1.0);
  float s = pow(max(dot(vd, uSunDir), 0.0), 4.0);
  vec3 fc = uFogColor + uSunColor * s * 0.22;
  return mix(col, fc, f);
}
vec3 faceNormal(float f) {
  f = floor(f + 0.5);
  if (f < 0.5) return vec3(1.0, 0.0, 0.0);
  if (f < 1.5) return vec3(-1.0, 0.0, 0.0);
  if (f < 2.5) return vec3(0.0, 1.0, 0.0);
  if (f < 3.5) return vec3(0.0, -1.0, 0.0);
  if (f < 4.5) return vec3(0.0, 0.0, 1.0);
  return vec3(0.0, 0.0, -1.0);
}
`;
const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const withEnv = (env, extra = {}) => ({ ...env, ...extra });

export function makeWorldMaterial(map, env) {
  return new T.ShaderMaterial({
    uniforms: withEnv(env, { map: { value: map } }),
    vertexShader: /* glsl */`
      attribute vec4 aShade; attribute vec4 aMisc;
      uniform float uTime;
      varying vec2 vUv; varying vec4 vShade; varying vec3 vWorld; varying float vFace; varying float vGlow;
      void main() {
        vec3 p = position; float wind = aMisc.x;
        if (wind > 0.0) {
          float ph = p.x * 0.7 + p.z * 0.9;
          p.x += (sin(uTime * 1.5 + ph) * 0.05 + sin(uTime * 3.1 + ph * 1.7) * 0.02) * wind;
          p.z += cos(uTime * 1.2 + ph * 1.2) * 0.045 * wind;
          p.y += sin(uTime * 2.0 + ph) * 0.018 * wind;
        }
        vUv = uv; vShade = aShade; vFace = aMisc.y * 255.0 / 40.0; vGlow = aMisc.z;
        vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      ${COMMON}
      varying vec2 vUv; varying vec4 vShade; varying vec3 vWorld; varying float vFace; varying float vGlow;
      void main() {
        vec4 t = texture2D(map, vUv);
        if (t.a < 0.5) discard;
        vec3 albedo = t.rgb;
        vec3 N = faceNormal(vFace);
        float ao = vShade.x;
        float vis = mix(vShade.y, vShade.z, uSunSide);
        float ndl = max(dot(N, uSunDir), 0.0);
        vec3 amb = mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5);
        float aoF = mix(0.32, 1.0, ao * ao);
        vec3 light = amb * aoF + uSunColor * ndl * vis * mix(0.7, 1.0, ao);
        light += uTorch * (vShade.w * vShade.w) * 1.5;
        vec3 col = albedo * light;
        col = mix(col, albedo * 2.4, vGlow);
        col = applyFog(col, vWorld);
        gl_FragColor = vec4(col, 1.0);
        ${OUT}
      }`,
  });
}

export function makePlantMaterial(map, env) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: withEnv(env, { map: { value: map } }),
    vertexShader: /* glsl */`
      attribute vec4 aShade; attribute vec4 aMisc;
      uniform float uTime;
      varying vec2 vUv; varying vec4 vShade; varying vec3 vWorld;
      void main() {
        vec3 p = position; float wind = aMisc.x;
        float ph = p.x * 0.9 + p.z * 1.1;
        p.x += (sin(uTime * 1.8 + ph) * 0.1 + sin(uTime * 3.7 + ph * 2.1) * 0.035) * wind;
        p.z += cos(uTime * 1.5 + ph * 1.3) * 0.08 * wind;
        vUv = uv; vShade = aShade;
        vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      ${COMMON}
      varying vec2 vUv; varying vec4 vShade; varying vec3 vWorld;
      void main() {
        vec4 t = texture2D(map, vUv);
        if (t.a < 0.45) discard;
        float dcam = length(vWorld - cameraPosition);
        if (dcam < 1.8 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > dcam / 1.8) discard; // dissolve plants right at the lens
        float vis = mix(vShade.y, vShade.z, uSunSide);
        vec3 amb = mix(uAmbGround, uAmbSky, 0.85);
        vec3 light = amb * mix(0.55, 1.0, vShade.x) + uSunColor * vis * 0.85;
        light += uTorch * (vShade.w * vShade.w) * 1.5;
        // translucency: brighter toward the tip
        vec3 col = t.rgb * light * (0.85 + vUv.y * 0.35);
        col = applyFog(col, vWorld);
        gl_FragColor = vec4(col, 1.0);
        ${OUT}
      }`,
  });
}

export function makeActorMaterial(env) {
  return new T.ShaderMaterial({
    vertexColors: true,
    uniforms: withEnv(env),
    vertexShader: /* glsl */`
      attribute float aGlow;
      varying vec3 vColor; varying vec3 vN; varying vec3 vWorld; varying float vGlow;
      void main() {
        vColor = color; vGlow = aGlow;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec3 vColor; varying vec3 vN; varying vec3 vWorld; varying float vGlow;
      void main() {
        vec3 N = normalize(vN);
        float ndl = max(dot(N, uSunDir), 0.0);
        float wrap = max(dot(N, uSunDir) * 0.5 + 0.5, 0.0);
        vec3 amb = mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5);
        vec3 V = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 light = amb * 1.05 + uSunColor * (ndl * 0.85 + wrap * 0.18) + uSunColor * rim * 0.08 + uTorch * 0.05 + vec3(0.17, 0.2, 0.3) * (1.0 - clamp(dot(uAmbSky, vec3(0.33)) * 3.0, 0.0, 1.0));
        vec3 col = vColor * light;
        col += vColor * uHeroGlow * 0.9;
        col = mix(col, vColor * 2.6, vGlow);
        col = applyFog(col, vWorld);
        gl_FragColor = vec4(col, 1.0);
        ${OUT}
      }`,
  });
}

export function makeWaterMaterial(env) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: withEnv(env, { uDeep: { value: new T.Color(0.02, 0.1, 0.16) } }),
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uDeep; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float wave(vec2 p){ return n(p*1.3 + vec2(uTime*0.35, uTime*0.22)) * 0.6 + n(p*3.1 - vec2(uTime*0.5, -uTime*0.4)) * 0.3 + n(p*7.3 + uTime*0.8) * 0.1; }
      void main() {
        vec2 p = vW.xz;
        float e = 0.08;
        float c = wave(p);
        vec3 nrm = normalize(vec3((wave(p + vec2(e, 0.0)) - c) * 3.0, 1.0, (wave(p + vec2(0.0, e)) - c) * 3.0));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(nrm, V), 0.0), 3.0);
        vec3 R = reflect(-V, nrm);
        vec3 sky = mix(uFogColor, uZenith, clamp(R.y * 1.2, 0.0, 1.0));
        float sunSpec = pow(max(dot(R, uSunDir), 0.0), 180.0) * 5.0;
        vec3 body = uDeep * (uAmbSky * 1.6 + uSunColor * 0.5) + vec3(0.03, 0.12, 0.14) * (0.6 + c);
        vec3 col = mix(body, sky, clamp(0.28 + fres * 0.85, 0.0, 1.0)) + uSunColor * sunSpec;
        col += vec3(0.5, 0.7, 0.8) * smoothstep(0.78, 0.92, c) * 0.18;
        col = applyFog(col, vW);
        gl_FragColor = vec4(col, mix(0.82, 0.96, fres));
        ${OUT}
      }`,
  });
}

// Nether-style portal: pixelated domain-warped purple swirl with bright streaks and sparkles.
export function makePortalMaterial(tint = [1, 1, 1], power = 1) {
  return new T.ShaderMaterial({
    transparent: true, side: T.DoubleSide, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uTint: { value: new T.Vector3(...tint) }, uPower: { value: power }, uSize: { value: new T.Vector2(16, 24) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform float uTime; uniform vec3 uTint; uniform float uPower; uniform vec2 uSize;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += n(p) * a; p *= 2.03; a *= 0.5; } return s; }
      void main() {
        vec2 g = uSize * vec2(1.0, 1.0);
        vec2 q = floor(vUv * g) / g;
        float t = uTime * 0.55;
        vec2 warp = vec2(fbm(q * 3.0 + vec2(0.0, -t * 0.9)), fbm(q * 3.0 + vec2(5.2, t * 0.6)));
        float w = fbm(q * vec2(3.5, 2.2) + warp * 2.2 + vec2(0.0, -t * 1.6));
        float streak = fbm(q * vec2(9.0, 1.6) + vec2(t * 0.25, -t * 2.6));
        float v = smoothstep(0.28, 0.9, w * 0.75 + streak * 0.45);
        vec3 deep = vec3(0.10, 0.0, 0.26), mid = vec3(0.42, 0.08, 0.82), hi = vec3(0.86, 0.50, 1.0);
        vec3 col = mix(deep, mid, smoothstep(0.1, 0.65, v));
        col = mix(col, hi, smoothstep(0.7, 1.0, v));
        float spark = step(0.992, h(q * 31.0 + floor(t * 5.0))) * 1.6;
        col += vec3(0.9, 0.7, 1.0) * spark;
        float edge = 1.0 - smoothstep(0.0, 0.16, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
        col += mid * edge * 0.5;
        col *= uTint * uPower * 1.7;
        gl_FragColor = vec4(col, 0.8 + 0.18 * v);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function makeDome(env) {
  const uniforms = withEnv(env, {
    uMoonDir: { value: new T.Vector3(0, -1, 0) }, uNight: { value: 0 }, uCloudTint: { value: new T.Color(1, 1, 1) }, uCloud: { value: 0.55 }, uOct: { value: 5 },
  });
  const mat = new T.ShaderMaterial({
    uniforms, side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      varying vec3 vDir; uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uFogColor; uniform vec3 uZenith;
      uniform vec3 uMoonDir; uniform float uNight; uniform vec3 uCloudTint; uniform float uCloud; uniform float uOct;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { if (float(i) >= uOct) break; s += n(p) * a; p = p * 2.02 + 7.3; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir); float y = d.y;
        vec3 sky = mix(uFogColor, uZenith, pow(clamp(y, 0.0, 1.0), 0.5));
        float sd = max(dot(d, uSunDir), 0.0);
        sky += uSunColor * (pow(sd, 6.0) * 0.18 + pow(sd, 36.0) * 0.4 + pow(sd, 240.0) * 1.2);
        sky += uSunColor * smoothstep(0.99935, 0.99965, sd) * 9.0;
        float md = dot(d, uMoonDir);
        sky += vec3(0.55, 0.62, 0.85) * pow(max(md, 0.0), 30.0) * 0.12 * uNight;
        float moon = smoothstep(0.9993, 0.9996, md);
        vec2 mc = vec2(h(floor(d.xz * 300.0)), 1.0);
        sky += vec3(0.85, 0.92, 1.1) * moon * (0.85 + 0.25 * mc.x) * 2.4;
        if (uNight > 0.01 && y > 0.0) {
          vec3 g = floor(d * 170.0);
          float s = step(0.9972, h3(g));
          float tw = 0.6 + 0.4 * sin(uTime * 2.0 + h3(g + 3.0) * 40.0);
          sky += vec3(1.0, 0.95, 0.9) * s * tw * uNight * smoothstep(0.02, 0.25, y) * 2.0;
        }
        if (y > 0.0) {
          vec2 cp = d.xz / (y + 0.2) * 1.15 + vec2(uTime * 0.006, uTime * 0.002);
          float c = fbm(cp);
          float dens = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.22, c);
          float lit = fbm(cp + uSunDir.xz * 0.14);
          float edge = clamp((c - lit) * 5.0 + 0.5, 0.0, 1.0);
          vec3 cc = uCloudTint * mix(0.62, 1.05, edge) + uSunColor * edge * 0.3;
          sky = mix(sky, cc, dens * smoothstep(0.0, 0.14, y));
        }
        sky = mix(sky, uFogColor * 0.92, smoothstep(0.0, -0.18, y));
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(100, 28, 16), mat);
  dome.frustumCulled = false;
  dome.renderOrder = 999;
  return { dome, uniforms };
}

// Falling petals / fireflies / portal wisps: GPU-animated points wrapped around the camera.
export function makeAmbient({ count, box, size, fall, sway, colorA, colorB, additive, soft = 0.5 }) {
  const geo = new T.BufferGeometry();
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i += 1) seed[i] = Math.random();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
  const uniforms = {
    uTime: { value: 0 }, uAmount: { value: 0 }, uPx: { value: 800 }, uBox: { value: new T.Vector3(...box) },
    uSize: { value: size }, uFall: { value: fall }, uSway: { value: sway }, uA: { value: new T.Color(colorA) }, uB: { value: new T.Color(colorB) },
    uPulse: { value: additive ? 1 : 0 },
  };
  const mat = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uAmount, uPx, uSize, uFall, uSway, uPulse; uniform vec3 uBox;
      varying float vA; varying float vMix;
      void main() {
        vec3 p = aSeed.xyz * uBox;
        float sp = 0.6 + aSeed.w * 0.8;
        p.y -= uTime * uFall * sp;
        p.x += sin(uTime * (0.5 + aSeed.w) + aSeed.x * 31.0) * uSway;
        p.z += cos(uTime * (0.4 + aSeed.w) + aSeed.z * 29.0) * uSway;
        p.y += uPulse * sin(uTime * 0.7 + aSeed.y * 20.0) * 0.6;
        vec3 rel = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5;
        rel.y = mod(p.y - cameraPosition.y + 1.5 + uBox.y * 0.35, uBox.y) - uBox.y * 0.35 - 1.5 + 1.5;
        vec3 world = cameraPosition + rel;
        vec4 mv = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * uPx / max(-mv.z, 0.5) * (0.7 + aSeed.w * 0.7), 1.0, 28.0);
        float fade = 1.0 - smoothstep(0.55, 1.0, length(rel.xz) / (uBox.x * 0.5));
        vA = fade * (0.55 + 0.45 * sin(uTime * (1.5 + aSeed.w * 2.0) + aSeed.x * 40.0) * uPulse + (1.0 - uPulse) * 0.45);
        vMix = aSeed.w;
        if (aSeed.w > uAmount || mv.z > -0.3) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uA, uB; uniform float uPulse; varying float vA; varying float vMix;
      void main() {
        vec2 c = gl_PointCoord - 0.5; float d = length(c);
        float a = (uPulse > 0.5) ? smoothstep(0.5, 0.0, d) : smoothstep(0.5, 0.25, max(abs(c.x), abs(c.y) * 1.4));
        if (a < 0.02) discard;
        vec3 col = mix(uA, uB, vMix);
        if (uPulse > 0.5) col *= 2.2;
        gl_FragColor = vec4(col, a * vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  void soft;
  return { points, uniforms };
}

// Post: bloom from the RT mip chain, cheap god rays, ACES, grade, vignette, grain.
export function makePostMaterial(rtTexture) {
  return new T.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: rtTexture }, uTime: { value: 0 }, uRes: { value: new T.Vector2(1, 1) },
      uSunUV: { value: new T.Vector2(0.5, 0.5) }, uRays: { value: 0 }, uBloom: { value: 0.5 }, uExposure: { value: 1 },
      uGrade: { value: new T.Vector3(1, 1, 1) }, uSat: { value: 1.12 }, uVignette: { value: 0.32 }, uSunColor: { value: new T.Color(1, 0.9, 0.7) }, uQuality: { value: 1 },
      uWarp: { value: 0 }, uFlash: { value: 0 }, uFlashColor: { value: new T.Color(1, 1, 1) }, uLite: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tScene; uniform float uTime, uRays, uBloom, uExposure, uSat, uVignette, uQuality, uWarp, uFlash, uLite; uniform vec2 uRes, uSunUV; uniform vec3 uGrade, uSunColor, uFlashColor;
      varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        vec3 col;
        if (uWarp > 0.01) {
          vec2 d = vUv - 0.5; vec3 acc = vec3(0.0);
          for (int i = 0; i < 8; i++) { float s = float(i) / 7.0; acc += textureLod(tScene, vUv - d * s * uWarp * 0.24, 0.0).rgb; }
          col = acc / 8.0;
        } else col = texture2D(tScene, vUv).rgb;
        // bloom (mip chain)
        vec3 b = vec3(0.0);
        float wsum = 0.0;
        for (int i = 0; i < 4; i++) {
          if (uLite > 0.5 && i > 1) break;
          float lod = 2.0 + float(i) * 1.2;
          vec3 s = textureLod(tScene, vUv, lod).rgb;
          float w = 1.0 / (1.0 + float(i) * 0.7);
          b += max(s - 0.78, 0.0) * w; wsum += w;
        }
        col += (b / wsum) * uBloom * 1.7;
        // god rays toward the sun
        if (uRays > 0.01 && uQuality > 0.5) {
          vec2 dir = (uSunUV - vUv) / 16.0;
          vec2 p = vUv; float decay = 1.0; vec3 acc = vec3(0.0);
          for (int i = 0; i < 16; i++) {
            p += dir * (0.85 + 0.3 * h(vUv * uRes + float(i)));
            vec3 s = textureLod(tScene, p, 2.0).rgb;
            float l = dot(s, vec3(0.3, 0.55, 0.15));
            acc += s * smoothstep(0.85, 2.4, l) * decay;
            decay *= 0.935;
          }
          col += acc / 16.0 * uRays * uSunColor * 0.9;
        }
        col = mix(col, uFlashColor * 2.2, clamp(uFlash, 0.0, 1.0));
        col *= uExposure * uGrade;
        col = aces(col);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uSat);
        col = pow(col, vec3(0.97));
        vec2 q = vUv - 0.5;
        col *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
        col += (h(vUv * uRes + fract(uTime) * 91.0) - 0.5) * 0.022;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// Rising wisps around a portal opening (local emitter; axis = direction the opening spans).
export function makeWisps(center, axis, width, height, color, count = 46) {
  const geo = new T.BufferGeometry();
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i += 1) seed[i] = Math.random();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
  const uniforms = {
    uTime: { value: 0 }, uPx: { value: 800 }, uC: { value: new T.Vector3(...center) }, uAxis: { value: axis === 'x' ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1) },
    uW: { value: width }, uH: { value: height }, uColor: { value: new T.Color(color) },
  };
  const mat = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uPx, uW, uH; uniform vec3 uC, uAxis; varying float vA;
      void main() {
        float life = fract(aSeed.y + uTime * (0.12 + aSeed.w * 0.16));
        vec3 side = uAxis * ((aSeed.x - 0.5) * uW);
        vec3 depth = (vec3(1.0) - uAxis - vec3(0.0, 1.0, 0.0)) * ((aSeed.z - 0.5) * 0.9 + sin(uTime * 1.3 + aSeed.x * 20.0) * 0.12);
        vec3 p = uC + side + depth + vec3(0.0, (life - 0.5) * uH, 0.0);
        p += uAxis * sin(uTime * 2.0 + aSeed.z * 30.0) * 0.12;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((0.09 + aSeed.w * 0.1) * uPx / max(-mv.z, 0.5), 1.0, 14.0);
        vA = sin(life * 3.14159) * (0.6 + 0.4 * aSeed.w);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA;
        if (a < 0.02) discard;
        gl_FragColor = vec4(uColor * 2.4, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  return { points, uniforms };
}

// Textured character material (same lighting model as actors, with the skin texture + cutout layers).
export function makeSkinMaterial(env, map) {
  return new T.ShaderMaterial({
    uniforms: { ...env, map: { value: map } },
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vN; varying vec3 vWorld;
      void main() {
        vUv = uv;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      ${COMMON}
      varying vec2 vUv; varying vec3 vN; varying vec3 vWorld;
      void main() {
        vec4 t = texture2D(map, vUv);
        if (t.a < 0.5) discard;
        vec3 N = normalize(vN);
        float ndl = max(dot(N, uSunDir), 0.0);
        float wrap = max(dot(N, uSunDir) * 0.5 + 0.5, 0.0);
        vec3 amb = mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5);
        vec3 V = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 light = amb * 1.05 + uSunColor * (ndl * 0.85 + wrap * 0.18) + uSunColor * rim * 0.12 + uTorch * 0.06 + vec3(0.17, 0.2, 0.3) * (1.0 - clamp(dot(uAmbSky, vec3(0.33)) * 3.0, 0.0, 1.0));
        vec3 col = t.rgb * light;
        // lime/cyan accents glow a little (circuit lines, lenses)
        float accent = step(0.62, max(t.g, t.b)) * step(t.r, 0.8) * step(0.55, t.g - t.r * 0.4);
        col += t.rgb * accent * 0.55 + t.rgb * uHeroGlow * 0.9;
        col = applyFog(col, vWorld);
        gl_FragColor = vec4(col, 1.0);
        ${OUT}
      }`,
  });
}

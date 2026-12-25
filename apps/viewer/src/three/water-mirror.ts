// fx.waterMirror: the water as a bright mirror, not a dark silhouette. The city mirrored below the water's level is
// drawn into a texture (three/reflection-layer.ts, its prerender); the water's surface (the basemap's real water
// polygons only) reads it at its own screen position, shifted by the LEAN wave normals (three/lean-water.ts, on the
// animation clock: the same frame at the same second of an export), and mixes it by a Fresnel-shaped term with the sky
// of the moment (a gradient from the horizon to the zenith, slow procedural cloud streaks) and the water's own colour;
// a warm glint where the waves face the low sun.
//
// Evening (the first try: the river read as one glossy field, no building upside down in it). Three shaders now:
// 1. the mirrored sky: a screen quad drawn first into the target, each pixel the sky the mirrored ray from the
//    eye reaches, with the cloud layer's own field (core/clouds.ts, the same cells and hash) where the clouds are on;
// 2. the mirrored facades: shaded by their direction to the sun, darker at the foot (the map's own vertical gradient),
//    a dark roof line, a share of lit windows at night, so each volume reads as one upside-down building;
// 3. the surface: the target through the waves and the small ripples, the shore faded by the terrain's height.
//
// Colour: every uniform made with THREE.Color is linear (three's colour management), so all three shaders end with the
// colorspace include (as smoke-layer.ts and nav-marks-layer.ts do); without it the sky's horizon came out as a dark
// brown blot. In the target the include is the identity (linear in, linear out).
import * as THREE from 'three';
import { waterNoiseGlsl, waveTexture } from './lean-water';
import type { WaterLook } from '../core/water';
import { CELL_M, type Clouds } from '../core/clouds';

export interface WaterUniforms {
  uWaves: { value: THREE.Texture }; uTime: { value: number }; uWaveScale: { value: number };
  uRefl: { value: THREE.Texture | null }; uRes: { value: THREE.Vector2 };
  /** The eye and the direction towards the sun, in the layer's local metres (x east, y north, z up). */
  uEye: { value: THREE.Vector3 }; uSunDir: { value: THREE.Vector3 };
  uSkyTop: { value: THREE.Color }; uSkyHor: { value: THREE.Color }; uWater: { value: THREE.Color }; uSun: { value: THREE.Color };
  uReflect: { value: number }; uDistort: { value: number }; uClouds: { value: number }; uBlur: { value: number }; uOpacity: { value: number };
  /** The surface's ripples, the shore fade and the debug view. */
  uRipple: { value: number }; uRippleSize: { value: number }; uShore: { value: number }; uDebug: { value: number };
  uCalm: { value: number }; uTint: { value: number };
  /** The shallow water's colour, the depth over which it turns to the deep colour, the shore foam */
  uShallow: { value: THREE.Color }; uDepthRange: { value: number }; uFoam: { value: number }; uFoamW: { value: number };
  /** The reflection ADDED as light at a low share, and the depth's clarity (Beer-Lambert, per metre)
   * Third-party code: see THIRD_PARTY.md. */
  uWetAdd: { value: number }; uAbsorb: { value: number };
  /** fx.floodWater (core/flood-water.ts): on, the five colors (depth classes 0..3, then the unknown gray), their
   *  opacities (classes in a vec4, the unknown apart) and (reflection from above, at a grazing view, its cap, the glint's cap). */
  uFlood: { value: number }; uRamp0: { value: THREE.Color }; uRamp1: { value: THREE.Color }; uRamp2: { value: THREE.Color }; uRamp3: { value: THREE.Color }; uRampU: { value: THREE.Color };
  uFloodAlpha: { value: THREE.Vector4 }; uFloodAlphaU: { value: number }; uFloodP: { value: THREE.Vector4 };
  /** The terrain height map (metres in red, alpha 1 where terrain is drawn), its local box (x0, y0, 1/w, 1/h) and size. */
  uHm: { value: THREE.Texture | null }; uHmBox: { value: THREE.Vector4 }; uHmSize: { value: THREE.Vector2 }; uHmOn: { value: number };
  /** The mirrored sky quad: the inverse of the frame's matrix (clip to local metres), the target's size, the water's level. */
  uInvVP: { value: THREE.Matrix4 }; uTargetRes: { value: THREE.Vector2 }; uLevel: { value: number };
  /** The cloud layer's field: on, its cell, coverage, deck altitude, cloud size and opacity, drift (m/s) and wind
   *  (radians, where it blows to), its origin in the layer's local metres, and the clouds' colour. */
  uCloudOn: { value: number }; uCloudCell: { value: number }; uCloudCover: { value: number }; uCloudAlt: { value: number };
  uCloudSize: { value: number }; uCloudOpacity: { value: number }; uCloudDrift: { value: number }; uCloudWind: { value: number };
  uCloudOrigin: { value: THREE.Vector2 }; uCloudColor: { value: THREE.Color };
}

export function waterUniforms(look: WaterLook, time: { value: number }): WaterUniforms {
  const u: WaterUniforms = {
    uWaves: { value: waveTexture() }, uTime: time, uWaveScale: { value: look.scale }, uRefl: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
    uEye: { value: new THREE.Vector3(0, 0, 1000) }, uSunDir: { value: new THREE.Vector3(-0.6, 0.3, 0.1).normalize() },
    uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uWater: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
    uReflect: { value: 0 }, uDistort: { value: 0 }, uClouds: { value: 0 }, uBlur: { value: 0 }, uOpacity: { value: 1 },
    uRipple: { value: 0 }, uRippleSize: { value: 1 }, uShore: { value: 0 }, uDebug: { value: 0 }, uCalm: { value: 1 }, uShallow: { value: new THREE.Color('#7fc4c9') }, uDepthRange: { value: 0 }, uFoam: { value: 0 }, uFoamW: { value: 0.4 }, uWetAdd: { value: 0 }, uAbsorb: { value: 0 }, uTint: { value: 0 },
    uFlood: { value: 0 }, uRamp0: { value: new THREE.Color() }, uRamp1: { value: new THREE.Color() }, uRamp2: { value: new THREE.Color() }, uRamp3: { value: new THREE.Color() }, uRampU: { value: new THREE.Color() },
    uFloodAlpha: { value: new THREE.Vector4(1, 1, 1, 1) }, uFloodAlphaU: { value: 1 }, uFloodP: { value: new THREE.Vector4(0, 0, 0, 0) },
    uHm: { value: null }, uHmBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uHmSize: { value: new THREE.Vector2(1, 1) }, uHmOn: { value: 0 },
    uInvVP: { value: new THREE.Matrix4() }, uTargetRes: { value: new THREE.Vector2(1, 1) }, uLevel: { value: 0 },
    uCloudOn: { value: 0 }, uCloudCell: { value: CELL_M }, uCloudCover: { value: 0 }, uCloudAlt: { value: 1500 }, uCloudSize: { value: 1200 },
    uCloudOpacity: { value: 0.5 }, uCloudDrift: { value: 0 }, uCloudWind: { value: 0 }, uCloudOrigin: { value: new THREE.Vector2() }, uCloudColor: { value: new THREE.Color('#ffffff') },
  };
  applyWaterLook(u, look);
  return u;
}

/** The look's colours and numbers into the uniforms (a story step changes them without a new material). */
export function applyWaterLook(u: WaterUniforms, look: WaterLook) {
  u.uWaveScale.value = look.scale;
  u.uSkyTop.value.set(look.skyTop); u.uSkyHor.value.set(look.skyHorizon); u.uWater.value.set(look.color); u.uSun.value.set(look.sun);
  u.uReflect.value = look.reflect; u.uDistort.value = look.distortion; u.uClouds.value = look.clouds; u.uBlur.value = look.blur; u.uOpacity.value = look.opacity;
  u.uRipple.value = look.ripple; u.uRippleSize.value = Math.max(0.05, look.rippleSize); u.uShore.value = Math.max(0, look.shoreFade);
  u.uDebug.value = look.debug === 'target' ? 1 : look.debug === 'alpha' ? 2 : 0;
  u.uWetAdd.value = Math.min(0.5, Math.max(0, look.wetAdd ?? 0)); u.uAbsorb.value = Math.max(0, look.absorb ?? 0);
  u.uShallow.value.set(look.shallow ?? '#7fc4c9'); u.uDepthRange.value = Math.max(0, look.depthRange ?? 0); u.uFoam.value = Math.min(1, Math.max(0, look.foam ?? 0)); u.uFoamW.value = Math.max(0.05, look.foamWidth ?? 0.4);
  u.uCalm.value = Math.min(1, Math.max(0, look.calm ?? 1)); u.uTint.value = Math.min(1, Math.max(0, look.extent?.depthTint ?? 0));
  // fx.floodWater: only inside an extent (core/official-flood.ts extentLook drops it elsewhere).
  const f = look.extent ? look.flood ?? null : null;
  u.uFlood.value = f ? 1 : 0;
  if (f) {
    [u.uRamp0, u.uRamp1, u.uRamp2, u.uRamp3, u.uRampU].forEach((c, i) => c.value.set(f.ramp[i]));
    u.uFloodAlpha.value.set(f.alpha[0], f.alpha[1], f.alpha[2], f.alpha[3]); u.uFloodAlphaU.value = f.alpha[4];
    u.uFloodP.value.set(f.reflectBase, f.reflect, f.reflectMax, f.glint);
  }
}

/** The cloud layer's field into the mirror: the same cells, coverage, size and drift as core/clouds.ts draws in
 *  the sky, so the water mirrors the clouds that are there; off (mode 'off' or no coverage) leaves the streaks. */
export function applyCloudField(u: WaterUniforms, clouds: Clouds | null, colour: string) {
  const on = !!clouds && clouds.mode !== 'off' && clouds.coverage > 0;
  u.uCloudOn.value = on ? 1 : 0;
  if (!clouds) return;
  u.uCloudCover.value = clouds.coverage; u.uCloudAlt.value = clouds.altitude; u.uCloudSize.value = clouds.size;
  u.uCloudOpacity.value = clouds.opacity; u.uCloudDrift.value = clouds.drift; u.uCloudWind.value = (clouds.wind * Math.PI) / 180;
  u.uCloudColor.value.set(clouds.color || colour);
}

/** The sun's direction in the local frame from its azimuth (degrees from north, clockwise) and altitude (degrees); at
 *  blue hour the sun is under the horizon, the glint then comes from the afterglow just above it (2 degrees). */
export function setSunDir(u: WaterUniforms, azimuthDeg: number, altitudeDeg: number) {
  const az = (azimuthDeg * Math.PI) / 180, alt = (Math.max(2, altitudeDeg) * Math.PI) / 180;
  u.uSunDir.value.set(Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)).normalize();
}

/** The cloud field of core/clouds.ts in GLSL: one cloud per cell that the coverage picks, placed by the cell's hash,
 *  drifting with the wind and wrapped in its cell; here as a soft disc of the cloud's size (the sprites' puffs
 *  approximated). The hash is the same unsigned 32-bit arithmetic (water.test.ts holds the two together). */
const CLOUD_FIELD_GLSL = /* glsl */ `
uint cloudU(int v) { return v >= 0 ? uint(v) : (0u - uint(-v)); }
float cloudHash(int i, int j, int salt) {
  uint h = cloudU(i) * 374761393u + cloudU(j) * 668265263u + cloudU(salt) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float(h ^ (h >> 16)) / 4294967296.0;
}
// p in the cloud layer's local metres; 0..1 how much cloud covers that point of the deck.
float cloudField(vec2 p, float t) {
  float dx = sin(uCloudWind) * uCloudDrift * t, dy = cos(uCloudWind) * uCloudDrift * t;
  int ci = int(floor(p.x / uCloudCell)), cj = int(floor(p.y / uCloudCell));
  float dens = 0.0;
  for (int di = -1; di <= 1; di++) for (int dj = -1; dj <= 1; dj++) {
    int i = ci + di, j = cj + dj;
    if (cloudHash(i, j, 1) > uCloudCover) continue;
    vec2 c = vec2(float(i) * uCloudCell + mod(cloudHash(i, j, 2) * uCloudCell + dx, uCloudCell), float(j) * uCloudCell + mod(cloudHash(i, j, 3) * uCloudCell + dy, uCloudCell));
    float size = uCloudSize * (0.6 + 0.8 * cloudHash(i, j, 5));
    float d = length(p - c) / (size * 0.55);
    dens = max(dens, smoothstep(1.0, 0.3, d) * uCloudOpacity * (0.7 + 0.3 * cloudHash(i, j, 6)));
  }
  return clamp(dens * 1.6, 0.0, 1.0);
}`;

/** The mirrored sky: a quad over the whole target, drawn before the city. Each pixel: the ray from the eye
 *  through it meets the water's plane, the mirrored ray (z flipped) reaches the sky: the horizon's colour when it
 *  leaves flat, the zenith's when it leaves steeply; the clouds where it meets the deck (the cloud layer's field, or
 *  the procedural streaks); the afterglow round the sun's direction. Alpha 1: "sky" is content, not emptiness. */
export function mirrorSkyMaterial(u: WaterUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: false,
    uniforms: u as unknown as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform mat4 uInvVP; uniform vec2 uTargetRes; uniform vec3 uEye; uniform float uLevel; uniform float uTime;
      uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uSun; uniform vec3 uSunDir; uniform float uClouds;
      uniform float uCloudOn; uniform float uCloudCell; uniform float uCloudCover; uniform float uCloudAlt; uniform float uCloudSize;
      uniform float uCloudOpacity; uniform float uCloudDrift; uniform float uCloudWind; uniform vec2 uCloudOrigin; uniform vec3 uCloudColor;
      uniform sampler2D uWaves; uniform float uWaveScale;
      ${waterNoiseGlsl()}
      ${CLOUD_FIELD_GLSL}
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * waterNoise(p); p *= 2.03; a *= 0.5; } return s; }
      void main() {
        vec2 ndc = (gl_FragCoord.xy / uTargetRes) * 2.0 - 1.0;
        vec4 f = uInvVP * vec4(ndc, 1.0, 1.0);
        vec3 d = normalize(f.xyz / f.w - uEye);
        // Where the ray meets the water's plane; above the horizon the sky of that direction is painted anyway.
        float tt = d.z < -1e-4 ? (uLevel - uEye.z) / d.z : -1.0;
        vec2 hit = tt > 0.0 ? uEye.xy + d.xy * tt : uEye.xy;
        vec3 r = vec3(d.x, d.y, abs(d.z));
        float up = clamp(r.z, 0.0, 1.0);
        vec3 sky = mix(uSkyHor, uSkyTop, pow(up, 0.6));
        // The cloud deck where the mirrored ray meets it (the same field as the cloud layer's, or the streaks).
        vec2 deck = hit + r.xy * (max(uCloudAlt - uLevel, 100.0) / max(r.z, 0.04));
        float cloud = uCloudOn > 0.5 ? cloudField(deck - uCloudOrigin, uTime) : smoothstep(0.45, 0.8, fbm(deck * 0.0004 + vec2(uTime * 0.004, 0.0))) * uClouds;
        // A deck seen from flat is thinner than one seen from under.
        cloud *= mix(0.35, 1.0, up);
        sky = mix(sky, uCloudOn > 0.5 ? uCloudColor : mix(uSkyHor, vec3(1.0), 0.35), cloud);
        // The afterglow round the sun's direction (at blue hour: the lit horizon where the sun went down).
        sky += uSun * pow(max(dot(r, uSunDir), 0.0), 48.0) * 0.5;
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** fx.floodWater (core/flood-water.ts floodPixel is the same arithmetic, held together by flood-water.test.ts): the
 *  polygon's official depth class picks the color and the opacity as steps (never blended between classes); the mirror
 *  is ADDED at a low share (after the wet-ground reflection of Threejs-Punk, MIT: written
 *  into the emissive at a low strength, not mixed in as a mirror), rising towards a grazing view and capped; the glint
 *  capped too. Reads `seen`, `n`, `v`, `cosT` of the surface's main(). */
export const FLOOD_SURFACE_GLSL = /* glsl */ `
        if (uFlood > 0.5) {
          vec3 data = vBand < 0.5 ? uRamp0 : vBand < 1.5 ? uRamp1 : vBand < 2.5 ? uRamp2 : vBand < 3.5 ? uRamp3 : uRampU;
          float classAlpha = vBand < 0.5 ? uFloodAlpha.x : vBand < 1.5 ? uFloodAlpha.y : vBand < 2.5 ? uFloodAlpha.z : vBand < 3.5 ? uFloodAlpha.w : uFloodAlphaU;
          float share = clamp(uFloodP.x + (uFloodP.y - uFloodP.x) * pow(1.0 - cosT, 3.0), 0.0, uFloodP.z);
          vec3 fh = normalize(v + uSunDir);
          // Added light as a screen blend: it only lightens, never clips, and keeps the classes' order.
          vec3 light = clamp(seen * share + uSun * min(pow(max(dot(n, fh), 0.0), 180.0) * 0.8, uFloodP.w), 0.0, 1.0);
          vec3 fcol = data + (1.0 - data) * light;
          gl_FragColor = vec4(fcol, classAlpha);
          #include <colorspace_fragment>
          return;
        }`;

export function waterSurfaceMaterial(u: WaterUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true,
    // The surface sits on the terrain's drawn height; the offset keeps it in front of the terrain where the DEM is
    // a little above the water (banks in a 30 m DEM).
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: u as unknown as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */ `
      attribute float aTint; attribute float aBand;
      varying vec3 vPos; varying float vTint; varying float vBand;
      void main() { vPos = (modelMatrix * vec4(position, 1.0)).xyz; vTint = aTint; vBand = aBand; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uWaves; uniform float uTime; uniform float uWaveScale; uniform sampler2D uRefl; uniform vec2 uRes;
      uniform vec3 uEye; uniform vec3 uSunDir;
      uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uWater; uniform vec3 uSun;
      uniform float uReflect; uniform float uDistort; uniform float uClouds; uniform float uBlur; uniform float uOpacity;
      uniform float uRipple; uniform float uRippleSize; uniform float uShore; uniform float uDebug;
      uniform sampler2D uHm; uniform vec4 uHmBox; uniform vec2 uHmSize; uniform float uHmOn;
      uniform float uCalm; uniform float uTint;
      uniform vec3 uShallow; uniform float uDepthRange; uniform float uFoam; uniform float uFoamW;
      uniform float uWetAdd; uniform float uAbsorb;
      uniform float uFlood; uniform vec3 uRamp0; uniform vec3 uRamp1; uniform vec3 uRamp2; uniform vec3 uRamp3; uniform vec3 uRampU;
      uniform vec4 uFloodAlpha; uniform float uFloodAlphaU; uniform vec4 uFloodP;
      varying vec3 vPos; varying float vTint; varying float vBand;
      ${waterNoiseGlsl()}
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * waterNoise(p); p *= 2.03; a *= 0.5; } return s; }
      // The terrain's drawn height under this point (metres), bilinear over the float map; alpha 0 where none is drawn.
      vec2 terrainAt(vec2 p) {
        vec2 st = (p - uHmBox.xy) * uHmBox.zw * uHmSize - 0.5;
        vec2 i = floor(st), f = fract(st);
        ivec2 hi = ivec2(uHmSize) - 1;
        vec4 a = texelFetch(uHm, clamp(ivec2(i), ivec2(0), hi), 0), b = texelFetch(uHm, clamp(ivec2(i) + ivec2(1, 0), ivec2(0), hi), 0);
        vec4 c = texelFetch(uHm, clamp(ivec2(i) + ivec2(0, 1), ivec2(0), hi), 0), d = texelFetch(uHm, clamp(ivec2(i) + ivec2(1, 1), ivec2(0), hi), 0);
        vec4 m = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        return vec2(m.r, m.a);
      }
      void main() {
        // UCalm 0 inside an official flood extent, a flat and still surface (no wave is invented there).
        vec4 w = leanWaves(vPos.xy) * uCalm;
        // Small capillary ripples over the LEAN field, two drifting value-noise layers at uRippleSize metres.
        vec2 rp = vPos.xy / uRippleSize;
        vec2 rip = (vec2(waterNoise(rp + vec2(uTime * 0.9, uTime * 0.4)), waterNoise(rp * 1.37 - vec2(uTime * 0.5, uTime * 0.8))) - 0.5) * uRipple * 0.12 * uCalm;
        vec3 n = normalize(vec3(-w.x - rip.x, -w.y - rip.y, 1.0));
        vec3 v = normalize(uEye - vPos);
        float cosT = clamp(dot(n, v), 0.0, 1.0);
        // The mirror's share (Schlick's shape): the look's reflect sets how much even the view from above mirrors
        // (a bright mirror by choice, more than water's physical 2 %), the grazing view a full mirror.
        float fres = mix(0.55 * uReflect, 1.0, pow(1.0 - cosT, 3.0));
        // The sky the mirrored ray reaches, for the pixels the target does not cover (the mirrored sky off).
        vec3 r = reflect(-v, n);
        float up = clamp(r.z, 0.0, 1.0);
        vec3 sky = mix(uSkyHor, uSkyTop, pow(up, 0.6));
        vec2 cp = (vPos.xy + r.xy / max(r.z, 0.05) * 1200.0) * 0.0004 + vec2(uTime * 0.004, 0.0);
        float cloud = smoothstep(0.45, 0.8, fbm(cp));
        sky = mix(sky, mix(uSkyHor, vec3(1.0), 0.35), cloud * uClouds);
        // The mirror at this pixel (the sky, the clouds and the city), shifted by the wave slope, read from a blurrier
        // mip level where the field's unresolved slope is larger (drei's MeshReflectorMaterial blur, from the wave
        // field instead of a blur pass).
        vec2 uv = gl_FragCoord.xy / uRes;
        float lod = uBlur * clamp(w.z * 40.0, 0.0, 1.0) * 4.0;
        vec4 refl = texture2DLodEXT(uRefl, clamp(uv + n.xy * uDistort, 0.001, 0.999), lod);
        if (uDebug > 0.5) {
          gl_FragColor = uDebug > 1.5 ? vec4(vec3(refl.a), 1.0) : vec4(mix(vec3(1.0, 0.0, 1.0), refl.rgb, refl.a), 1.0);
          #include <colorspace_fragment>
          return;
        }
        vec3 seen = mix(sky, refl.rgb, refl.a);
        ${FLOOD_SURFACE_GLSL}
        // The water itself: the troughs darker, the crests lighter (the slope's energy standing in for the height).
        vec3 water = uWater * (0.85 + 0.3 * clamp(length(w.xy) * 6.0, 0.0, 1.0)) * (1.0 - 0.5 * uTint * vTint);
        // The colour by the depth over the drawn terrain, light in the shallows, and a band of foam where the depth
        // runs out (the shore, the walls), broken by a drifting noise.
        float foamK = 0.0, depthHere = -1.0, depthWeight = 0.0;
        if (uHmOn > 0.5 && (uFoam > 0.0 || uDepthRange > 0.0 || uAbsorb > 0.0)) {
          vec2 tzd = terrainAt(vPos.xy);
          float dep = max(0.0, vPos.z - tzd.x);
          depthHere = dep; depthWeight = tzd.y;
          if (uDepthRange > 0.0) water = mix(water, mix(uShallow, water, smoothstep(0.0, uDepthRange, dep)), tzd.y);
          foamK = uFoam * (1.0 - smoothstep(0.0, uFoamW, dep)) * tzd.y * (0.55 + 0.45 * waterNoise(vPos.xy * 0.9 + vec2(uTime * 0.25, -uTime * 0.18)));
        }
        vec3 col = mix(water, seen, fres);
        col = mix(col, vec3(0.94, 0.96, 0.97), clamp(foamK, 0.0, 1.0));
        // The wet-ground of Threejs-Punk (MIT): the reflection ADDED as light at a low share, a screen blend
        // (it only lightens), on top of our water: "a hint of neon, not a chrome floor".
        if (uWetAdd > 0.0) col = 1.0 - (1.0 - col) * (1.0 - clamp(seen * uWetAdd, 0.0, 1.0));
        // The low sun's glint where a wave's normal halves the angle between the eye and the sun.
        vec3 h = normalize(v + uSunDir);
        col += uSun * pow(max(dot(n, h), 0.0), 180.0) * 0.8;
        // The shore fades out where the drawn terrain rises towards and above the water's level (the depth
        // from the DEM, 30 m here: soft, not exact).
        float alpha = uOpacity;
        if (uShore > 0.0 && uHmOn > 0.5) {
          vec2 tz = terrainAt(vPos.xy);
          float depth = vPos.z - tz.x;
          alpha *= mix(1.0, smoothstep(-uShore, uShore * 0.5, depth), tz.y);
        }
        // the depth's clarity (Beer-Lambert): clear at the shore, denser where it is deep (our depth: the level over the drawn terrain)
        if (uAbsorb > 0.0 && depthHere >= 0.0) alpha *= mix(1.0, 1.0 - exp(-uAbsorb * max(depthHere, 0.05)), depthWeight);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

/** The mirrored city's material in the bright water: the facades in the colour the map draws them (the module's
 *  fill-extrusion colour when it is one colour, else the look's), shaded by the wall's direction to the sun's azimuth,
 *  darker at the foot (as the map's vertical gradient), a dark roof line at the mirrored top, a share of windows lit (a
 *  3 m by 3.2 m grid, the same bays lit every frame), fading to `facadeLow` the deeper they lie under the surface
 *  (`aDepth`, metres: 0 at the shore line). `light` dims the walls by the moment's neutral light. Opaque: alpha 1 marks
 *  "city" in the target. Every shading term at 0 gives the flat mirror of the first try back. */
export function mirrorFacadeMaterial(colour: string, look: WaterLook, sunDir: { value: THREE.Vector3 }, light: { value: number } = { value: 1 }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: true, depthTest: true,
    uniforms: {
      uColor: { value: new THREE.Color(colour) }, uLow: { value: new THREE.Color(look.facadeLow) }, uWindow: { value: new THREE.Color(look.windowColor) },
      uSunDir: sunDir, uLight: light, uShade: { value: look.facadeShade }, uGradient: { value: look.facadeGradient }, uRoof: { value: look.roofLine }, uWindows: { value: look.windows },
    },
    vertexShader: /* glsl */ `
      attribute float aDepth; attribute vec2 aNormal; attribute vec2 aUV; attribute float aH;
      uniform vec3 uSunDir; uniform float uShade;
      varying float vDepth; varying vec2 vUV; varying float vH; varying float vShade;
      void main() {
        vDepth = aDepth; vUV = aUV; vH = aH;
        // The wall towards the sun's side lighter, the one away darker; the rest a hemisphere's share.
        float side = dot(normalize(aNormal), normalize(uSunDir.xy + vec2(1e-5, 0.0)));
        vShade = mix(1.0, 0.74 + 0.36 * side, uShade);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    // The include must stand on its own line (three resolves `#include` per line).
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform vec3 uLow; uniform vec3 uWindow; uniform float uGradient; uniform float uRoof; uniform float uWindows; uniform float uLight;
      varying float vDepth; varying vec2 vUV; varying float vH; varying float vShade;
      float bayHash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        float t = clamp(vUV.y / max(vH, 1.0), 0.0, 1.0);
        // uLight: the moment's neutral light (fx.waterMirror.facadeLight 'moment'), 1 otherwise; the lit windows keep theirs.
        vec3 col = uColor * vShade * uLight;
        col *= mix(1.0, 0.62 + 0.38 * t, uGradient);
        col *= 1.0 - uRoof * 0.6 * smoothstep(0.86, 1.0, t);
        // The windows: 3 m bays, 3.2 m storeys, the pane inside each; lit by the bay's own number.
        vec2 g = vec2(vUV.x / 3.0, vUV.y / 3.2);
        vec2 cell = floor(g), f = fract(g);
        float pane = step(0.3, f.x) * step(f.x, 0.75) * step(0.25, f.y) * step(f.y, 0.72) * step(0.6, vUV.y) * step(t, 0.92);
        float lit = pane * step(1.0 - uWindows, bayHash(cell));
        col = mix(col, uWindow, lit * 0.9);
        col = mix(col, uLow, clamp(vDepth / 60.0, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

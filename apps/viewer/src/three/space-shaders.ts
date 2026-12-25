// The shaders of the space around the globe (space-layer.ts): the halo and skin, the stars, the Moon and the bodies.

export const GLOBE_VERT = /* glsl */ `
uniform float uShell;
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  vNormal = normalize(position);
  vPos = position * uShell;
  gl_Position = projectionMatrix * vec4(vPos, 1.0);
}`;

// The cloud cover at a point of the sphere: NASA's cloud map, turning slowly as one shell. A look, not today's sky.
export const CLOUD_COVER_GLSL = /* glsl */ `
float cloudCover(sampler2D clouds, vec2 uv, float shift) {
  // One pass of the map, the whole shell turning together (the final globe: the wind bands by latitude and
  // the second, blended pass drew streaks and seams that no photograph has).
  return smoothstep(0.18, 0.85, texture2D(clouds, vec2(uv.x - shift, uv.y)).r);
}`;

// The halo: a back-facing shell; its strength follows the height above the planet's edge (brightest where the air
// meets the globe, a thin bright line right at the limb, fading outward), as a crescent: full on the day side,
// almost nothing (uNightRim) on the night side, so the light clearly comes from one side; a warm red-orange band
// where the terminator crosses the limb (uMie, the low sun through the thick air). The old limb term peaked at the
// shell's own silhouette (its outer edge): that was the second, hard-edged ring seen on a small globe.
export const HALO_FRAG = /* glsl */ `
uniform vec3 uCamera;
uniform float uFade;
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  // The shell behind the planet must not show through it: drop the fragment if the ray from the camera hits the unit
  // sphere before reaching it (the planet does not write depth, so the depth test cannot do this).
  vec3 ray = vPos - uCamera;
  float dist = length(ray);
  vec3 dir = ray / dist;
  float b = dot(uCamera, dir);
  float c = dot(uCamera, uCamera) - 1.0;
  float disc = b * b - c;
  if (disc > 0.0) {
    float t = -b - sqrt(disc);
    if (t > 0.0 && t < dist) discard;
  }
  // The original globe's atmosphere, to the letter: fresnel pow 4 on the back shell at 1.03,
  // (0.10, 0.55, 0.75) x fres x 0.18, alpha fres x 0.18.
  vec3 view = normalize(uCamera - vPos);
  float fresnelTerm = 1.0 - clamp(dot(vNormal, view), 0.0, 1.0);
  float fres = fresnelTerm * fresnelTerm * fresnelTerm * fresnelTerm;
  gl_FragColor = vec4(vec3(0.10, 0.55, 0.75) * fres * 0.18, fres * 0.18 * uFade);
}`;

// The skin of the planet: Blue Marble where the sun shines, the night lights where it does not, blended across the
// terminator; a cool fresnel rim on the lit side and a thin warm line where day turns to night. The texture
// coordinates come from the position on the sphere (MapLibre's convention), so there is no UV seam.
export const SKIN_FRAG = /* glsl */ `
uniform sampler2D uDay;
uniform sampler2D uNightLights;
uniform vec3 uSun;
uniform float uFade;
uniform float uFlat;
varying vec3 vNormal;
varying vec3 vPos;
const float PI = 3.141592653589793;
void main() {
  vec3 n = normalize(vPos);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  vec2 uv = vec2(atan(n.x, n.z) / (2.0 * PI) + 0.5, lat / PI + 0.5);
  // The original globe's surface shader, to the letter: the day and the night textures as they are, blended
  // across a soft terminator on the real Sun; nothing else added.
  float light = dot(n, normalize(uSun));
  float blend = uFlat > 0.5 ? 1.0 : smoothstep(-0.2, 0.2, light);
  vec3 colour = mix(texture2D(uNightLights, uv).rgb, texture2D(uDay, uv).rgb, blend);
  gl_FragColor = vec4(colour, uFade);
}`;

// Stars: the HYG naked-eye catalogue as points on a far sphere, pushed to the far plane (they are beyond MapLibre's far
// clip), sized by magnitude, coloured by B-V towards white, a slow twinkle.
// The sky behind the planet: the original globe's star background to the letter, a big sphere seen from
// inside with its picture, a tiny parallax with the camera (the sky all but fixed to the screen), no other handling.
export const SKY_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position * 40.0, 1.0);
  clip.z = clip.w * 0.99999;
  gl_Position = clip;
}`;
export const SKY_FRAG = /* glsl */ `
uniform sampler2D uSky;
uniform float uFade;
varying vec2 vUv;
void main() {
  // The original globe's star background: the picture as it is, on the sphere's own uv, no gain, no floor.
  gl_FragColor = vec4(texture2D(uSky, vUv).rgb * uFade, uFade);
}`;

export const STAR_VERT = /* glsl */ `
attribute float aMag;
attribute float aCi;
uniform float uTime;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
varying float vSize;
vec3 bv(float ci) {
  // blue-white (B-V -0.3) to orange (B-V 1.5)
  float t = clamp((ci + 0.3) / 1.8, 0.0, 1.0);
  return mix(vec3(0.70, 0.82, 1.0), vec3(1.0, 0.78, 0.55), t);
}
void main() {
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position * 40.0, 1.0);
  clip.z = clip.w * 0.99999;
  gl_Position = clip;
  float bright = clamp((6.5 - aMag) / 7.5, 0.0, 1.0);
  float tw = 0.82 + 0.18 * sin(uTime * 1.7 + position.x * 91.0 + position.y * 57.0);
  gl_PointSize = (1.6 + 4.6 * pow(bright, 1.6)) * uPixelRatio;
  vSize = gl_PointSize;
  vColor = mix(vec3(1.0), bv(aCi), 0.55);
  vAlpha = (0.45 + 0.55 * bright) * tw;
}`;
export const STAR_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vColor;
varying float vAlpha;
varying float vSize;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5 && vSize >= 3.0) discard;
  // a bright core and a soft rim, so small stars stay crisp and big ones glow
  float core = smoothstep(0.22, 0.0, r);
  float rim = smoothstep(0.5, 0.0, r) * 0.45;
  // a point of one or two pixels is sampled away from its centre: give it full light, keep the falloff for big ones
  float shape = vSize < 3.0 ? 1.0 : clamp(core + rim, 0.0, 1.0);
  float a = shape * vAlpha * uFade;
  // premultiplied: the map canvas is transparent in space and the browser composites it as premultiplied alpha
  gl_FragColor = vec4(vColor * a, a);
}`;
// The Moon, real direction and phase (lit by the real sun), brought closer than its 60 Earth radii so it can be seen.
export const MOON_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vLocal;
void main() {
  vLocal = normalize(position);
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
export const MOON_FRAG = /* glsl */ `
uniform sampler2D uMoon;
uniform vec3 uSun;
uniform float uFade;
varying vec3 vN;
varying vec3 vLocal;
const float PI = 3.141592653589793;
void main() {
  vec2 uv = vec2(atan(vLocal.x, vLocal.z) / (2.0 * PI) + 0.5, asin(clamp(vLocal.y, -1.0, 1.0)) / PI + 0.5);
  vec3 tex = texture2D(uMoon, uv).rgb;
  float light = clamp(dot(normalize(vN), uSun), 0.0, 1.0);
  vec3 colour = tex * (0.04 + 1.05 * light);
  gl_FragColor = vec4(colour, uFade);
}`;

// The planets and the Sun: bright points in the same celestial frame as the stars, sized by their usual
// brightness, with a soft halo; the Sun is a large warm glow. Drawn like the stars, so the planet hides them.
export const BODY_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
uniform float uPixelRatio;
varying vec3 vColor;
void main() {
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position * 40.0, 1.0);
  clip.z = clip.w * 0.99998;
  gl_Position = clip;
  gl_PointSize = aSize * 3.0 * uPixelRatio;
  vColor = aColor;
}`;
export const BODY_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float core = smoothstep(0.34, 0.18, r);
  float halo = exp(-r * r * 9.0) * 0.55;
  float a = clamp(core + halo, 0.0, 1.0) * uFade;
  gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.5) * a, a);
}`;

// The clouds (NASA's Blue Marble cloud map, a composite: a look, not today's sky): a shell just above the planet, the
// map's brightness as cover, turning slowly eastward, only on the photographic day side (the final globe:
// clouds only where the picture is realistic), reddening at dusk and gone by night.
export const CLOUD_FRAG = /* glsl */ `
uniform sampler2D uClouds;
uniform vec3 uSun;
uniform float uFade;
uniform float uShift;
uniform float uOpacity;
uniform float uMoonLit;
varying vec3 vNormal;
varying vec3 vPos;
const float PI = 3.141592653589793;
void main() {
  vec3 n = normalize(vPos);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  vec2 uv = vec2(atan(n.x, n.z) / (2.0 * PI) + 0.5 - uShift, lat / PI + 0.5);
  // The original globe's clouds: the RGBA cloud map on a shell at 1.01, opacity 0.4, turning slowly; lit by the Sun
  // as a standard material is (a little ambient at night), so over the night side they stay faint and veil the lights
  // no more than before.
  vec4 c = texture2D(uClouds, uv);
  float d = dot(n, normalize(uSun));
  float day = smoothstep(-0.2, 0.2, d);
  vec3 colour = c.rgb * (0.22 + 0.78 * day);
  gl_FragColor = vec4(colour, c.a * uOpacity * uFade * mix(0.4, 1.0, day));
}`;

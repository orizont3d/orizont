// The shaders of the lit city (city-layer.ts): the ink walls, the windows, the traffic and the street lamps.
import { PULSE_GLSL } from './pattern-glsl';
import { AERIAL_GLSL, AERIAL_UNIFORMS_GLSL } from './aerial';

// The ink walls (M6): paper with a screentone laid by the real sun. The wall's normal comes from the derivatives of
// its local position (flat per face); the tone is a screen-space pattern (dots, hatch, cross) in cells of uTone px,
// darker in more steps the more a wall faces away from the sun.
export const INK_VERT = /* glsl */ `varying vec3 vLocal; void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const INK_FRAG = /* glsl */ `
uniform vec3 uSun;       // unit, local frame (x east, y north, z up); z <= 0 = night
uniform vec3 uPaper;
uniform vec3 uInk;
uniform float uCell;
uniform int uPattern;    // 0 dots, 1 hatch, 2 cross
uniform vec3 uThresholds;
varying vec3 vLocal;
void main() {
  vec3 n = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  float d = max(0.0, dot(n, uSun));
  float shade = uSun.z <= 0.0 ? 0.45 : 0.35 + 0.65 * d;
  float steps = step(shade, uThresholds.x) + step(shade, uThresholds.y) + step(shade, uThresholds.z);
  vec2 p = gl_FragCoord.xy / uCell;
  float mark = 0.0;
  if (uPattern == 0) {
    vec2 f = fract(p) - 0.5;
    float r = 0.12 + 0.13 * steps;                      // dots grow with the shade
    mark = 1.0 - smoothstep(r - 0.06, r + 0.06, length(f));
  } else {
    float h = fract((p.x + p.y) * 0.7071);
    mark = step(h, 0.08 + 0.1 * steps);                 // hatch lines thicken with the shade
    if (uPattern == 2 && steps >= 2.0) mark = max(mark, step(fract((p.x - p.y) * 0.7071), 0.1));
  }
  if (steps < 0.5) mark = 0.0;
  gl_FragColor = vec4(mix(uPaper, uInk, mark * 0.85), 1.0);
}`;

export const WINDOW_VERT = /* glsl */ `
attribute float aSeed;
attribute float aLit;
attribute vec4 aEdge;    // along the wall from its corner, the wall's length, its index, the corner pier (m; -1 party wall)
varying vec2 vUv;
varying float vSeed;
varying float vLit;
varying vec4 vEdge;
varying vec3 vWorld;
void main() {
  vUv = uv; vSeed = aSeed; vLit = aLit; vEdge = aEdge; vWorld = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const WINDOW_UNIFORMS_GLSL = /* glsl */ `
uniform float uShare;
uniform float uBounce;     // #169: the warm light bounced from the street onto the walls' feet, 0 = none
uniform float uBounceBand; // its fall-off height (m)
uniform vec3 uBounceColor;
uniform float uRoom;       // #179: interior mapping, the room's depth behind a lit window (m), 0 = off
uniform float uRoomMix;    // how much of the room's shading shows
uniform float uNight;
uniform vec3 uWarm;
uniform vec3 uCool;
uniform vec2 uCell;      // bay width, storey height (m)
uniform vec4 uWin;       // the window in its cell: x0, x1, y0, y1 (0..1)
uniform float uCoolShare;
uniform float uGlow;
uniform float uGlowFalloff;
uniform float uFlicker;
uniform float uFarGain;
`;

// Needs WINDOW_UNIFORMS_GLSL, AERIAL_UNIFORMS_GLSL (uEye) and PULSE_GLSL before it.
export const WINDOW_GLSL = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// A hash without sine (after Dave Hoskins' "Hash without Sine", MIT), the same on every GPU,
// so an export lights the same windows on the AMD and on the NVIDIA card.
float hh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// Four lamp temperatures (2700, 3000, 3500, 4000 K) and a television's blue, picked per window.
vec3 lampColour(float k) {
  if (k < 0.24) return vec3(1.0, 0.706, 0.42);
  if (k < 0.48) return vec3(1.0, 0.773, 0.561);
  if (k < 0.72) return vec3(1.0, 0.843, 0.671);
  if (k < 0.96) return vec3(1.0, 0.894, 0.769);
  return vec3(0.62, 0.78, 1.0);
}
// The bay grid of a wall (after slop-newyork, MIT): whole bays between the corner piers, so no window is cut by
// a corner; the piers stay plain masonry; a party wall (edge.w < 0, walls.ts partyWalls) has none. uv: metres along the
// wall from its corner (x) and above the ground (y); edge: (along, the wall's length, its index, the pier or -1).
// Out: g the cell coordinates, f the place in the cell, inWin the window (box-filtered), inside = the wall holds bays,
// whole = the window's row is complete (a top row that would reach into the last 0.32 m, the coping, is left blind),
// bayW the bay's width (m). Returns the cell's lot (its stable key).
vec2 windowGrid(vec2 uv, vec4 edge, float lit, out vec2 g, out vec2 f, out float inWin, out float inside, out float whole, out float bayW) {
  float pier = min(max(edge.w, 0.0), edge.y * 0.2);
  float inner = edge.y - 2.0 * pier;
  float bays = max(floor(inner / uCell.x + 0.5), 1.0);
  bayW = inner / bays;
  g = vec2((edge.x - pier) / bayW, uv.y / uCell.y);
  inside = step(0.0, g.x) * step(g.x, bays) * step(1.2, inner) * step(0.0, edge.w) * step(0.0, uv.y);
  vec2 cell = floor(g);
  f = fract(g);
  vec2 fw = fwidth(g);
  inWin = filteredPulse(g.x, uWin.x, uWin.y, fw.x) * filteredPulse(g.y, uWin.z, uWin.w, fw.y);
  whole = step((cell.y + uWin.w) * uCell.y, lit - 0.32);
  inWin *= whole * inside;
  return cell + vec2(edge.z * 31.0, 0.0);
}
// The light of the windows at a point of a wall, premultiplied (rgb) with its coverage (a), before the haze; bounce
// is the street's warm light on the wall's foot (#169), 0..1. seed: the building's; lit: the height the windows reach.
vec4 windowLight(vec2 uv, float seed, float lit, vec4 edge, vec3 world, out float bounce) {
  vec2 g, f; float inWin, inside, whole, bayW;
  vec2 lot = windowGrid(uv, edge, lit, g, f, inWin, inside, whole, bayW);
  vec2 cell = floor(g);
  // Lit by flats (two bays share a flat's state) and by building (some buildings livelier than others), the
  // share kept on average; a stable hash (hh).
  float building = 0.55 + 0.9 * hh(vec2(seed * 41.0, 7.3));
  vec2 flatCell = vec2(floor(cell.x / 2.0), cell.y) + vec2(edge.z * 31.0, 0.0); // (flat itself is a GLSL ES 3 keyword)
  float on = step(hh(flatCell + seed * 97.0), uShare * building);
  float k = hh(lot * 1.7 + seed * 13.0);
  float flicker = 1.0 - uFlicker + uFlicker * hh(lot + 3.1);
  // Only about 2 % of the lit windows are bright enough to bloom; the others stay under the bloom's threshold.
  float bright = step(hh(lot * 3.3 + seed * 7.0), 0.02);
  float cap = mix(0.75, 1.0, bright); // 0.5 read too faint
  // the glow around a lit window, on the facade (bloom that respects what hides it): distance to the window rectangle
  vec2 dq = max(uWin.xz - f, f - uWin.yw);
  float dist = length(max(dq, 0.0));
  float glow = on * whole * inside * exp(-dist * uGlowFalloff) * uGlow * (1.0 - inWin) * bright;
  float near = on * inWin + glow;
  // Far away a window is smaller than a pixel: draw the facade's exact mean (the lit share times the window's part of
  // its cell) instead, so the city glows evenly rather than flickering on sampling noise.
  float px = max(length(fwidth(g)), 1e-4);
  float farMix = smoothstep(0.35, 0.9, px);
  float far = uShare * (uWin.y - uWin.x) * (uWin.w - uWin.z) * 0.9;
  float a = min(1.0, mix(near, far * uFarGain, farMix)) * uNight;
  bounce = uBounce * uNight * exp(-max(uv.y, 0.0) / max(uBounceBand, 0.1));
  vec3 c = mix(lampColour(k) * cap, mix(uWarm, uCool, uCoolShare) * 0.5, farMix) * mix(flicker, 1.0, farMix);
  // #179: a room behind each lit window (interior mapping): the view ray from the window's point into a box the bay's
  // width, the storey's height and uRoom deep; the surface it meets shades the light (back wall, sides, floor, a
  // brighter ceiling), darker the deeper. The room is symmetric, so the wall's direction does not matter. Off at 0.
  // (the derivatives outside the branch: inside one they are undefined on some GPUs)
  vec3 nW = normalize(cross(dFdx(world), dFdy(world)));
  if (uRoom > 0.01 && inWin > 0.001) {
    if (dot(nW, uEye - world) < 0.0) nW = -nW;
    vec3 tg = normalize(cross(vec3(0.0, 0.0, 1.0), nW) + vec3(1e-5));
    vec3 rd = normalize(world - uEye);
    vec3 rr = vec3(dot(rd, tg), rd.z, max(-dot(rd, nW), 1e-3));
    vec2 pc = (f - 0.5) * vec2(bayW, uCell.y);
    vec2 hs = 0.5 * vec2(bayW, uCell.y);
    float tx = abs(rr.x) < 1e-4 ? 1e9 : (sign(rr.x) * hs.x - pc.x) / rr.x;
    float ty = abs(rr.y) < 1e-4 ? 1e9 : (sign(rr.y) * hs.y - pc.y) / rr.y;
    float tz = max(uRoom, 0.1) / rr.z;
    float tHit = min(min(tx, ty), tz);
    float room = tHit == tz ? 1.0 : (tHit == tx ? 0.72 : (rr.y > 0.0 ? 1.18 : 0.55));
    room *= mix(1.0, 0.62, clamp(tHit * rr.z / max(uRoom, 0.1), 0.0, 1.0));
    c *= mix(1.0, room, uRoomMix * inWin * (1.0 - farMix));
  }
  return vec4(c * a, a);
}
`;

export const WINDOW_FRAG = /* glsl */ `
${WINDOW_UNIFORMS_GLSL}
varying vec2 vUv;
varying float vSeed;
varying float vLit;
varying vec4 vEdge;
varying vec3 vWorld;
${AERIAL_UNIFORMS_GLSL}
${PULSE_GLSL}
${AERIAL_GLSL}
${WINDOW_GLSL}
void main() {
  if (vUv.y > vLit) discard;
  float bounce;
  vec4 w = windowLight(vUv, vSeed, vLit, vEdge, vWorld, bounce);
  if (w.a + bounce < 0.01) discard;
  // Through the haze a light dims and takes the haze's colour (the same aerial perspective as the volumes).
  float haze = aerialMix(vWorld);
  vec3 c = mix(w.rgb / max(w.a, 1e-4), aerialColor(vWorld), haze);
  float a = w.a * (1.0 - haze);
  bounce *= 1.0 - haze;
  gl_FragColor = vec4(c * a + uBounceColor * bounce, min(1.0, a + 0.3 * bounce));
}`;

// Traffic on the roads (a model, not traffic data). Each road is cut into lanes of 3.3 m on each side of the centre
// line; a car is 4.4 m long in a slot set by the hour's traffic (18 m when quiet, 8 m at the peak), present by the
// traffic share, and the whole flow slows down at the peak (trafficFlow). The motion is a phase accumulated on the
// CPU, so changing the pace never makes the cars jump. By day it is a body in a common
// car colour with dark windows; at night it is a soft light, warm one way and cool the other. The output is
// premultiplied and its alpha fades with the night, so the same blend paints the cars over the road by day and adds
// the lights by night.
export const ROAD_VERT = /* glsl */ `
attribute float aSeed;
attribute float aWidth;
varying vec2 vUv;
varying float vSeed;
varying float vWidth;
void main() {
  vUv = uv; vSeed = aSeed; vWidth = aWidth;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
export const ROAD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uStreamGain;
uniform float uShare;
uniform float uSlot;
uniform float uNight;
uniform vec3 uWarm;
uniform vec3 uCool;
// The wet asphalt (core/wet-streets.ts): each light's reflection stretched down the screen, the
// street lamps' too, and a faint sheen of the sky's glow; all 0 by day and by default (the ribbon as it was).
uniform float uWet;
uniform float uWetLen;
uniform float uWetLamps;
uniform float uLampSpacing;
uniform vec3 uLampColor;
uniform float uSheen;
uniform vec3 uSheenColor;
varying vec2 vUv;
varying float vSeed;
varying float vWidth;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 bodyColour(float h) {
  if (h < 0.28) return vec3(0.86, 0.87, 0.88);   // white
  if (h < 0.50) return vec3(0.55, 0.57, 0.60);   // silver
  if (h < 0.68) return vec3(0.12, 0.13, 0.15);   // black
  if (h < 0.80) return vec3(0.22, 0.30, 0.48);   // blue
  if (h < 0.90) return vec3(0.60, 0.13, 0.12);   // red
  return vec3(0.95, 0.76, 0.18);                 // a yellow cab
}
// The car (by day) or its light (by night) at u metres along the ribbon and sa metres across it (signed, +v side
// positive), premultiplied; vec4(0) where there is none.
vec4 carAt(float u, float sa) {
  // The ribbon's +v side is left of the line's direction: its lanes go against it (driving on the right).
  float dir = sa > 0.0 ? -1.0 : 1.0;
  // The lanes fit the asphalt (laneLayout in roads.ts): after half of a 1 m median, as many lanes of at least 2.75 m as
  // fit, sharing the rest; a car is 1.8 m wide in the middle of its lane.
  float halfW = vWidth * 0.5;
  float across = abs(sa) - 0.5;                    // metres from the median's edge
  if (across < 0.0 || abs(sa) > halfW) return vec4(0.0);
  float lanes = max(1.0, floor((halfW - 0.5) / 2.75));
  float laneW = (halfW - 0.5) / lanes;
  float laneIdx = min(floor(across / laneW), lanes - 1.0);
  float inLane = across - laneIdx * laneW - (laneW - 1.8) * 0.5;   // 0 to 1.8 across the car
  if (inLane < 0.0 || inLane > 1.8) return vec4(0.0);
  float laneSeed = fract(vSeed + laneIdx * 0.37);
  float speed = 9.0 + 5.0 * laneSeed;              // m/s, a city pace
  float slot = uSlot;
  float s = u - dir * uTime * speed + laneSeed * 1000.0;
  float k = floor(s / slot);
  float xm = s - k * slot;                         // metres inside the slot
  float h = hash(vec2(k, laneSeed * 37.0 + dir));
  if (h > uShare) return vec4(0.0);
  float front = dir > 0.0 ? xm : 4.4 - xm;         // metres from the rear, the front at 4.4
  // Day: a sharp body with a windscreen and a rear window.
  float body = step(0.0, front) * step(front, 4.4) * step(0.1, inLane) * step(inLane, 1.7);
  float glass = step(2.5, front) * step(front, 3.2) + step(0.5, front) * step(front, 0.9);
  vec3 day = mix(bodyColour(hash(vec2(k, laneSeed))), vec3(0.05, 0.07, 0.09), min(glass, 1.0) * 0.8);
  // Night: a soft light along the car.
  float glow = smoothstep(-0.5, 0.6, front) * smoothstep(5.6, 2.2, front);
  vec3 night = dir > 0.0 ? uWarm : uCool;
  float a = mix(body * 0.95, glow * smoothstep(0.0, 0.5, inLane) * smoothstep(1.8, 1.3, inLane), uNight);
  if (a < 0.01) return vec4(0.0);
  vec3 c = mix(day, night, uNight);
  return vec4(c * a, a * (1.0 - uNight));
}
// A street lamp's reflection source near the kerb (the same places as lampPoints in roads.ts: one every uLampSpacing
// metres from seed x spacing, both sides on the wide roads, alternating on the narrow ones).
vec3 lampAt(float u, float sa) {
  float halfW = vWidth * 0.5;
  float first = vSeed * uLampSpacing;
  float n = floor((u - first) / uLampSpacing + 0.5);
  if (n < 0.0) return vec3(0.0);
  float du = u - (first + n * uLampSpacing);
  float side = vWidth >= 10.0 ? sign(sa) : (mod(n, 2.0) < 0.5 ? 1.0 : -1.0);
  float dv = sa - side * (halfW - 1.0);
  return uLampColor * exp(-(du * du) / 1.4 - (dv * dv) / 0.8);
}
void main() {
  float halfW = vWidth * 0.5;
  float sa = vUv.y * halfW;
  // The ground's metres for one pixel up and one pixel right on the screen (before any early exit, so the
  // derivatives stay defined): up is where a reflection's light stands, the ratio is how grazing the view is.
  vec2 up = vec2(dFdy(vUv.x), dFdy(vUv.y) * halfW);
  vec2 right = vec2(dFdx(vUv.x), dFdx(vUv.y) * halfW);
  vec4 col = carAt(vUv.x, sa);
  if (uWet > 0.0) {
    float lu = length(up);
    float g = 1.0 - min(1.0, length(right) / max(lu, 1e-6));
    float k = uWet * (0.25 + 0.75 * g * g);          // core/wet-streets.ts wetStrength
    vec2 d = lu > 1e-6 ? up / lu : vec2(1.0, 0.0);
    vec3 wet = vec3(0.0);
    for (int i = 0; i < 6; i++) {                   // WET_TAPS
      float t = uWetLen * (float(i) + 1.0) / 6.0;
      vec2 q = vec2(vUv.x, sa) + d * t;
      float w = exp(-float(i) * 0.45) * 0.55;        // wetTapWeight
      wet += w * carAt(q.x, q.y).rgb * uNight;
      if (uWetLamps > 0.5) wet += w * lampAt(q.x, q.y);
    }
    col.rgb += wet * k + uSheenColor * uSheen * g * g;
  }
  if (col.a < 0.01 && max(col.r, max(col.g, col.b)) < 0.003) discard;
  // One gain on the traffic's light (premultiplied).
  gl_FragColor = col * uStreamGain;
}`;

// Street lamps (a model along the roads, see lampPoints): a warm pool of light on the ground and a bright head at 8 m.
// They switch on one by one at dusk, each at its own darkness (its seed), as photocells do.
export const LAMP_VERT = /* glsl */ `
attribute vec2 aCorner;
attribute float aKind;
attribute float aSeed;
varying vec2 vCorner;
varying float vKind;
varying float vSeed;
void main() {
  vCorner = aCorner; vKind = aKind; vSeed = aSeed;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
export const LAMP_FRAG = /* glsl */ `
uniform float uNight;
uniform vec3 uWarm;
uniform float uPool;
uniform float uBloomPass;  // 1 while the bloom pass draws: the pools (already a glow) stay out, only the heads bloom
varying vec2 vCorner;
varying float vKind;
varying float vSeed;
void main() {
  float on = smoothstep(0.15 + 0.5 * vSeed, 0.2 + 0.5 * vSeed, uNight);
  float r2 = dot(vCorner, vCorner);
  if (r2 > 1.0) discard;
  float a;
  vec3 c = uWarm;
  if (vKind < 0.5) {
    a = uPool * exp(-4.0 * r2) * (1.0 - uBloomPass);  // the pool on the ground
  } else {
    a = exp(-6.0 * r2) + 0.8 * exp(-60.0 * r2);      // the head: a halo and a hot core
    c = mix(uWarm, vec3(1.0, 0.97, 0.9), exp(-60.0 * r2));
  }
  a *= on;
  if (a < 0.003) discard;
  gl_FragColor = vec4(c * a, 0.0);
}`;

// The window on the 1955 drawing over today's drawing. The burnt edge, the sepia and the glass stay as switches.
// Everything on the clip's clock with a fixed seed (no random on a frame), the same in Play and the export; under
// reduced motion the glow does not breathe. Pure here: the uniforms from the circle on the frame, and the fragment
// shader as text (ui/lens-gl.ts runs it).

export interface LensUniforms { center: [number, number]; aspect: number; radius: number; radiusPx: number; time: number; grainT: number; seed: number; ember: number; zoom: number; /** The switches, 0 or 1: the burnt edge (char, ember), the irregular ink edge, the chromatic fringe, the sepia + vignette, the film grain, the glow. */ burn: number; rough: number; fringe: number; sepia: number; grain: number; glow: number; /** The hole's opening 0..1 (cut from the centre at the step's start) and the lower sheet's parallax offset (uv). */ open: number; parallax: [number, number] }
export interface LensLook { edge?: 'clean' | 'burn' | 'ink'; fringe?: boolean; sepia?: boolean; grain?: boolean; glow?: boolean; zoom?: number }
export const OPEN_SECONDS = 0.8, PARALLAX = 0.03;

/** The uniforms for a circle (x, y, r in frame pixels) on a w x h frame `t` seconds into the clip. The centre in
 *  texture space (y up, as the frame is uploaded flipped), the radius in units of the frame's height; `into` seconds
 *  into the step (the opening), `before` the circle 0.1 s earlier (the parallax). */
export function lensUniforms(circle: { x: number; y: number; r: number }, w: number, h: number, t: number, reducedMotion = false, seed = 7, look: LensLook = {}, into = Infinity, before?: { x: number; y: number } | null): LensUniforms {
  return {
    center: [circle.x / w, 1 - circle.y / h], aspect: w / h, radius: circle.r / h, radiusPx: circle.r, time: t,
    grainT: reducedMotion ? 0 : Math.floor(t * 12), seed, ember: reducedMotion ? 0 : 1, zoom: look.zoom ?? 1,
    burn: look.edge === 'burn' ? 1 : 0, rough: (look.edge ?? 'ink') !== 'clean' ? 1 : 0, fringe: look.fringe === false ? 0 : 1, sepia: look.sepia ? 1 : 0, grain: look.grain === false ? 0 : 1, glow: look.glow === false ? 0 : 1,
    open: lensOpen(into), parallax: lensParallax(before ?? null, circle, w, h, reducedMotion),
  };
}
/** The hole cut from the centre over OPEN_SECONDS (eased out: a quick cut that settles). */
export function lensOpen(into: number): number { const x = Math.min(1, Math.max(0, into / OPEN_SECONDS)); return 1 - Math.pow(1 - x, 2); }
/** The lower sheet lags the moving edge by PARALLAX of the move since 0.1 s before (in uv); none at a stop. */
export function lensParallax(before: { x: number; y: number } | null, now: { x: number; y: number }, w: number, h: number, still = false): [number, number] {
  if (!before || still) return [0, 0];
  return [-((now.x - before.x) / w) * PARALLAX || 0, ((now.y - before.y) / h) * PARALLAX || 0];
}

/** Inside the glass at radius `r` (1 = the edge) the old drawing is sampled at `lensSample(r)` of the offset: 1 / zoom
 *  at the centre, 1 at the edge; with zoom 1 the sampling is true everywhere. Pure, as the shader computes it. */
export const lensSample = (r: number, zoom = 1.08) => (1 / zoom) + (1 - 1 / zoom) * Math.min(1, Math.max(0, r * r));

export const LENS_FRAG = `#version 300 es
precision highp float;
uniform sampler2D tToday, tOld;
uniform vec2 uCenter, uParallax; uniform float uAspect, uRadius, uRadiusPx, uTime, uGrainT, uSeed, uEmber, uZoom, uBurn, uRough, uFringe, uSepia, uGrain, uGlow, uOpen;
in vec2 vUv; out vec4 o;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p *= 2.03; a *= .5; } return s; }
void main() {
  vec3 today = texture(tToday, vUv).rgb;
  float R = uRadius * max(uOpen, 1e-3);
  vec2 d = (vUv - uCenter) * vec2(uAspect, 1.);
  float r = length(d) / max(R, 1e-4);                     // 1 = the hole's edge
  float ang = atan(d.y, d.x);
  float e = r + uRough * (fbm(vec2(ang * 3.2, r * 2.) * 1.7 + uSeed) - .5) * .09;   // the irregular edge (noise on the angle)
  float px = 1. / max(uRadiusPx * uOpen, 1.);              // one pixel in units of the radius
  // Outside: a soft cream glow (18 px) breathing a tenth on the clip's clock; the burnt shadow only when asked.
  float glow = uGlow * smoothstep(.998, 1.002, e) * (1. - smoothstep(1., 1. + 18. * px, e)) * (1. + .1 * uEmber * sin(uTime * 2.2));
  if (e > 1. + 22. * px) { o = vec4(mix(today, today * .86, uBurn * (1. - smoothstep(1.12, 1.35, e))) + vec3(.96, .93, .86) * glow * .3, 1.); return; }
  // The sheet beneath: true scale (uZoom 1), aligned to the ground, lagging a little while the portal moves.
  float k = (1. / uZoom) + (1. - 1. / uZoom) * clamp(r * r, 0., 1.);
  vec2 off = (vUv - uCenter) * k + uParallax;
  float ca = uFringe * .006 * r * r;
  vec3 old = vec3(texture(tOld, uCenter + off * (1. + ca)).r, texture(tOld, uCenter + off).g, texture(tOld, uCenter + off * (1. - ca)).b);
  float l = dot(old, vec3(.299, .587, .114));
  old = mix(old, l * vec3(1.06, .86, .62), .45 * uSepia);
  old *= 1. - .30 * uSepia * smoothstep(.55, 1., r);
  old += uGrain * (h(gl_FragCoord.xy + uGrainT * 17.3 + uSeed) - .5) * .045;
  // The inner shadow the top sheet casts on the sheet beneath (light from the top-left): 14 px, ink at a third.
  vec2 n = normalize(d + 1e-6);
  float lit = .5 + .5 * dot(n, normalize(vec2(-.7, .7)));
  float inner = smoothstep(1. - 14. * px, 1., e) * lit * .32;
  old = mix(old, vec3(.29, .28, .25), inner);
  // The burnt edge (char and ember) only when asked.
  float ch = smoothstep(.90, .985, e) * uBurn;
  old = mix(old, vec3(.16, .09, .04), ch * .85);
  float band = smoothstep(.97, .99, e) * (1. - smoothstep(.99, 1.01, e)) * uBurn;
  old += mix(vec3(1., .72, .25), vec3(.8, .2, .05), smoothstep(.97, 1.01, e)) * band * (.55 + .45 * uEmber * (.8 + .2 * sin(uTime * 9. + e * 40.)));
  float m = 1. - smoothstep(1. - .5 * px, 1. + .5 * px, e);
  vec3 c = mix(today, old, m);
  // The paper's cut thickness: a 4 px band just outside the edge, pale where lit (top-left), ink where shaded.
  float thick = smoothstep(1., 1. + .8 * px, e) * (1. - smoothstep(1. + 3.2 * px, 1. + 4.5 * px, e)) * (1. - uBurn);
  c = mix(c, mix(vec3(.29, .28, .25), vec3(.93, .91, .85), lit), thick * .9);
  c += vec3(.96, .93, .86) * glow * .3;
  o = vec4(c, 1.);
}`;

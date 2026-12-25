import { sparkleRate } from './sky-sparkle-layer';
import type { Map as MLMap } from 'maplibre-gl';
import { skyImageAt } from './sky-image-layer';

export const NODE_CLICK = { arrive: 0.25, press: 0.12, spread: 0.6 };

/** The node's ring radius (css px) the pulse starts from, and how far it spreads. */
const RING_FROM = 11, RING_TO = 46;

/** The control screen `u` seconds into its step: the cursor (its offset from the node, px, and its radius), the pulse
 *  ring spreading once from the node at the press, the reticle locking on (larger and faint, then whole, as fx.hud's
 *  reticle does in 300 ms) and the readout pill, there from the press on. */
export function nodeClickAt(u: number): { dx: number; dy: number; r: number; ring: number; ringAlpha: number; reticle: number; reticleAlpha: number; pill: number } {
  const { arrive, press, spread } = NODE_CLICK;
  const k = Math.min(1, Math.max(0, u / arrive)), ease = k * k * (3 - 2 * k);
  const off = 26 * (1 - ease) + 10 * ease;
  const p = u - arrive;
  const r = p > 0 && p < press ? 6 - 2.5 * Math.sin((p / press) * Math.PI) : 6;
  const s = (u - arrive) / spread;
  const out = s > 0 && s < 1 ? 1 - (1 - s) * (1 - s) : 0;
  const ring = s > 0 && s < 1 ? RING_FROM + (RING_TO - RING_FROM) * out : RING_FROM;
  return { dx: off, dy: off * 1.2, r, ring, ringAlpha: s > 0 && s < 1 ? 1 - s : 0, reticle: 1.35 - 0.35 * ease, reticleAlpha: ease, pill: u >= arrive ? 1 : 0 };
}

/** Applies the control screen at `u` (null: everything at rest on the node, as in the live Story and under reduced
 *  motion: the cursor on the node, the reticle whole, the pill shown, no pulse). */
/** The share of the queue shown `u` s into the step: from 0.6 s, over 3 s, eased; whole without motion. */
export const queueShare = (u: number | null) => (u === null ? 1 : (() => { const k = Math.min(1, Math.max(0, (u - 0.6) / 3)); return k * k * (3 - 2 * k); })());

/** The second into the clip's current step, as Play and the export set it each frame (null outside a clip or under
 *  reduced motion), for the layers timed on the step (the street's lead car, three/cars-layer.ts). */
let stepSecond: number | null = null;
export const stepSecondNow = () => stepSecond;

export function setNodeClick(m: MLMap | undefined, u: number | null) {
  stepSecond = u;
  // The checked lines and their labels appear at their own second (all of them without motion).
  const until = u === null ? 1e9 : u;
  for (const [id, shape] of [['fx:story-tcheck', 'line'], ['fx:story-tcheck-dash', 'dash'], ['fx:story-tcheck-dots', 'dots']] as const) if (m?.getLayer(id)) m.setFilter(id, ['all', ['==', ['get', 'kind'], 'tcheck'], ['==', ['get', 'shape'], shape], ['<=', ['get', 'at'], until]]);
  if (m?.getLayer('fx:story-tchecklab')) m.setFilter('fx:story-tchecklab', ['all', ['==', ['get', 'kind'], 'tchecklab'], ['<=', ['get', 'at'], until]]);
  // The bars grow from the ground at their own second (0.6 s, smoothstep), whole without motion; the label over the
  // tallest rises with it (its lift in px, the bar's height on the screen)
  if (m?.getLayer('fx:story-tbar')) m.setPaintProperty('fx:story-tbar', 'fill-extrusion-height', ['*', ['get', 'h'], ['min', 1, ['max', 0, ['/', ['-', until, ['get', 't']], 0.6]]]]);
  if (m?.getLayer('fx:story-tbarlab')) m.setFilter('fx:story-tbarlab', ['all', ['==', ['get', 'kind'], 'tbarlab'], ['<=', ['+', ['get', 'at'], 0.6], until]]);
  for (const k of ['tchecklabfix', 'tchecklead']) if (m?.getLayer(`fx:story-${k}`)) m.setFilter(`fx:story-${k}`, ['all', ['==', ['get', 'kind'], k], ['<=', ['get', 'at'], until]]);
  // The candidate sections breathe (a 1.6 s wave), steady without motion.
  for (const id of ['fx:story-tcheck', 'fx:story-tcheck-dash', 'fx:story-tcheck-dots']) if (m?.getLayer(id)) m.setPaintProperty(id, 'line-opacity', ['case', ['get', 'pulse'], u === null ? 0.95 : 0.55 + 0.4 * (0.5 + 0.5 * Math.sin((2 * Math.PI * u) / 1.6)), 0.95]);
  // Each queue grows on its own timing (g0, gd on its pieces; 0.6 s and 3 s by default), smoothstep, whole without
  // motion
  const k = ['min', 1, ['max', 0, ['/', ['-', u === null ? 1e9 : u, ['get', 'g0']], ['get', 'gd']]]];
  if (m?.getLayer('fx:story-tqueue')) m.setFilter('fx:story-tqueue', ['all', ['==', ['get', 'kind'], 'tqueue'], ['<=', ['get', 'p'], ['+', ['*', k, k, ['-', 3, ['*', 2, k]]], 1e-6]]] as never);
  // The wind stays right under the white lines
  if (m?.getLayer('fx:windgl') && m.getLayer('fx:story-cline')) {
    const order = (m as unknown as { getLayersOrder?: () => string[] }).getLayersOrder?.() ?? [];
    if (order.indexOf('fx:windgl') > order.indexOf('fx:story-cline')) m.moveLayer('fx:windgl', 'fx:story-cline');
  }
  // Each star lights at its own second (`on`), over 0.5 s; a festival's ring spreads once as it lights; a name comes
  // with its star. All lit without motion.
  if (m?.getLayer('fx:story-ccore')) {
    const lit = ['min', 1, ['max', 0, ['/', ['-', until, ['get', 'on']], 0.5]]];
    m.setPaintProperty('fx:story-ccore', 'circle-opacity', ['*', ['get', 'a'], lit] as never);
    m.setPaintProperty('fx:story-chalo', 'circle-opacity', ['*', 0.22, ['get', 'a'], lit] as never);
    // The stars' glow is one of the two main animations: each halo breathes on its own phase (a 2.4 s wave, +-12 %),
    // still under reduced motion
    const breathe = u === null ? 1 : ['+', 1, ['*', 0.12, ['sin', ['+', (2 * Math.PI * u) / 2.4, ['get', 'ph']]]]];
    m.setPaintProperty('fx:story-chalo', 'circle-radius', ['*', ['get', 'halo'], ['+', 0.4, ['*', 0.6, lit]], breathe] as never);
    if (m.getLayer('fx:story-cswirl')) {
      // the strokes turn slowly round the core (a turn in ~40 s, each star from its own phase), and breathe with the halo
      m.setLayoutProperty('fx:story-cswirl', 'icon-rotate', ['+', ['*', 57.3, ['get', 'ph']], u === null ? 0 : u * 9] as never);
      m.setLayoutProperty('fx:story-cswirl', 'icon-size', ['*', ['/', ['get', 'halo'], 32], lit, breathe] as never);
      m.setPaintProperty('fx:story-cswirl', 'icon-opacity', ['*', ['get', 'a'], lit] as never);
    }
    const sp = ['min', 1, ['max', 0, ['/', ['-', until, ['get', 'on']], 0.9]]];
    m.setPaintProperty('fx:story-cring', 'circle-radius', ['+', ['get', 'halo'], ['*', 26, sp]] as never);
    m.setPaintProperty('fx:story-cring', 'circle-stroke-opacity', u === null ? 0 : ['case', ['>', until, ['get', 'on']], ['*', 0.9, ['-', 1, sp]], 0] as never);
    m.setPaintProperty('fx:story-cfestlab', 'text-opacity', lit as never);
    // The outlines discreet, fading in over ~1 s from their second
    if (m.getLayer('fx:story-cworld')) m.setPaintProperty('fx:story-cworld', 'line-opacity', ['*', ['case', ['get', 'ro'], 0.7, 0.45], ['min', 1, ['max', 0, ['/', ['-', until, ['get', 'on']], 1]]]] as never);
    for (const id of ['fx:outline-glow', 'fx:outline']) if (m.getLayer(id) && m.getLayoutProperty(id, 'visibility') !== 'none') m.setLayoutProperty(id, 'visibility', 'none');
    if (m.getLayer('fx:story-csparkdim')) {
      // the twinkle: over the chart always
      const order = (m as unknown as { getLayersOrder?: () => string[] }).getLayersOrder?.() ?? [];
      if (order.indexOf('fx:sky-image') > order.indexOf('fx:story-csparkdim')) m.moveLayer('fx:sky-image', 'fx:story-csparkdim');
      // the wave (0-1) per star: its own phase and rhythm, the big ones slower; the dim disc on its low, the glow on its high
      const wave = ['+', 0.5, ['*', 0.5, ['sin', ['+', ['/', ['*', (u ?? 0) * sparkleRate(), ['get', 'sp']], ['+', 0.6, ['*', 0.25, ['get', 'r']]]], ['get', 'ph']]]]];
      if (m.getLayer('fx:story-csparkdim')) m.setPaintProperty('fx:story-csparkdim', 'circle-opacity', (u === null ? 0 : ['*', 0.85, ['^', ['-', 1, wave], 2]]) as never);
    }
    if (m.getLayer('fx:story-ctraj')) m.setPaintProperty('fx:story-ctraj', 'line-opacity', ['*', 0.75, ['min', 1, ['max', 0, ['/', ['-', until, ['get', 'on']], 1.2]]]] as never);
  }
  if (m && (m.getLayer('fx:windgl') || m.getLayer('fx:distorted-pixels'))) {
    const order0 = (m as unknown as { getLayersOrder?: () => string[] }).getLayersOrder?.() ?? [];
    for (const id of order0) if (!id.startsWith('fx:') && m.getLayer(id)?.type === 'symbol' && m.getLayoutProperty(id, 'visibility') !== 'none') m.setLayoutProperty(id, 'visibility', 'none');
    for (const id of order0) if (/^fx:(outline|outline-glow|mask-line|inner-glow-|landmarks|place-label|poi)/.test(id) && m.getLayoutProperty(id, 'visibility') !== 'none') m.setLayoutProperty(id, 'visibility', 'none');
    const order = (m as unknown as { getLayersOrder?: () => string[] }).getLayersOrder?.() ?? [];
    if (m.getLayer('fx:distorted-pixels') && order[order.length - 1] !== 'fx:distorted-pixels') m.moveLayer('fx:distorted-pixels');
  }
  skyImageAt(m, u);   // The painting shown between its two pixel-block passages
  if (!m || !m.getLayer('fx:story-tclick')) return;
  const c = nodeClickAt(u ?? 1);
  m.setPaintProperty('fx:story-tclick', 'circle-translate', [c.dx, c.dy]);
  m.setPaintProperty('fx:story-tclick', 'circle-radius', c.r);
  m.setPaintProperty('fx:story-tclick-ring', 'circle-radius', c.ring);
  m.setPaintProperty('fx:story-tclick-ring', 'circle-stroke-opacity', c.ringAlpha);
  if (m.getLayer('fx:story-treticle')) { m.setLayoutProperty('fx:story-treticle', 'icon-size', c.reticle); m.setPaintProperty('fx:story-treticle', 'icon-opacity', c.reticleAlpha); }
  if (m.getLayer('fx:story-tpill')) m.setPaintProperty('fx:story-tpill', 'icon-opacity', c.pill);
}

/** The nodes' rings, names and grades off on the ending's fly-out (they piled up on each other as the camera rose);
 *  Play and the export call it each frame with whether the frame is past the steps. */
export function setNodeMarksShown(m: MLMap | undefined, on: boolean) {
  for (const id of ['fx:story-tnode', 'fx:story-tlos', 'fx:story-tlosletter']) if (m?.getLayer(id) && (m.getLayoutProperty(id, 'visibility') ?? 'visible') !== (on ? 'visible' : 'none')) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
}

/** Seconds into the step of the clip at second `t` (the steps' durations in order). */
export function secondInStep(steps: { duration: number }[], t: number): number {
  let start = 0;
  for (let i = 0; i < steps.length; i++) { if (t < start + steps[i].duration || i === steps.length - 1) return t - start; start += steps[i].duration; }
  return 0;
}

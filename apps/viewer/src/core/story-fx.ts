// What a story step draws on the map besides its layers: the focus halo, the distance rings, the callouts and the
// handwritten notes.
// Built as one GeoJSON collection so the map keeps a single source for it.
import type { FeatureCollection, Feature } from 'geojson';
import { cultureFeatures, cultureNow, type CultureFx } from './culture-sky';
import type { StoryStep } from './stories';
import type { Lang, Veduta } from './types';
import { readoutLines, type NodeReadout } from './node-hud';

/** The nodes of a step (fx.trafficNodes). */
export interface TrafficNodesFx { at: [number, number][]; active?: number; click?: boolean; /** The active ring in the node's load class (the only red on the click steps) */ activeColor?: string; landmark?: { at: [number, number]; name: string }; signs?: { at: [number, number]; name: string }[]; readout?: NodeReadout & { side?: 'left' | 'right' };
  /** The level of service beside each node (`text` with the manifest's keys), the strong ones larger. */
  /** `text` per language allowed; `letter` = the grade drawn large inside its ring (`gradeRings`). */
  los?: { at: [number, number]; text: string | Record<Lang, string>; strong?: boolean; letter?: string; /** The name above its ring */ above?: boolean }[];
  /** The other nodes' rings wide enough for a grade letter inside (22 px). */
  gradeRings?: boolean;
  /** Vertical bars standing on the map (a square `size` m a side at `at`, `h` m tall), growing from the ground at `t` s
   *  into the step (0.6 s); one label (`barLabel`) over the tallest. */
  bars?: { at: [number, number]; h: number; color: string; t: number; size?: number }[];
  barLabel?: { at: [number, number]; text: Record<Lang, string>; t: number; lift: number };
  /** A queue drawn on an arm from the stop line outwards (`line`, already cut to its length), growing with the step
   *  (map/node-click.ts sets how much shows). */
  queue?: { line: [number, number][]; color?: string; /** E41: its length written at its far end (keys allowed) */ label?: string; /** When it grows, [start s, seconds] (default [0.6, 3]) */ grow?: [number, number] };
  /** Lines checked against the study, each appearing `at` s into the step, its label at its middle. */
  check?: { line: [number, number][]; label: string | Record<Lang, string>; color?: string; at: number; /** The label's own point, placed by the baker clear of the others and of the lines (pipeline/sources/check_step_24.py), and its short leader from `leaderFrom` */ labelAt?: [number, number]; leaderFrom?: [number, number]; leaderTo?: [number, number]; width?: number; pulse?: boolean; /** 'dash' a broken line, 'dots' a row of beads (another shape than the routes) */ shape?: 'line' | 'dash' | 'dots' }[];
  /** The color of the rings that are not the active one (default: a neutral gray, no accent). */
  ringColor?: string }

/** A circle of `km` around lng/lat as a ring of 72 points. */
function circle(lng: number, lat: number, km: number): [number, number][] {
  const pts: [number, number][] = [];
  const dLat = km / 110.574; const dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= 72; i++) { const a = (i / 72) * 2 * Math.PI; pts.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]); }
  return pts;
}

/** The landmarks of an old view as numbered callouts, the same numbers as on the engraving. */
export function vedutaCallouts(v: Veduta, lang: Lang): Feature[] {
  return v.landmarks.map((l, i) => ({ type: 'Feature', properties: { kind: 'callout', label: `${i + 1} · ${l.name[lang]}`, value: '' }, geometry: { type: 'Point', coordinates: [l.lng, l.lat] } }));
}

export function storyFx(step: StoryStep | undefined, lang: Lang, fill: (text: string) => string, veduta?: Veduta): FeatureCollection {
  const features: Feature[] = [];
  if (!step) return { type: 'FeatureCollection', features };
  if (step.focus) {
    features.push({ type: 'Feature', properties: { kind: 'focus' }, geometry: { type: 'Point', coordinates: step.focus } });
    for (const km of step.rings ?? []) {
      const ring = circle(step.focus[0], step.focus[1], km);
      features.push({ type: 'Feature', properties: { kind: 'ring', km, label: `${km} km` }, geometry: { type: 'LineString', coordinates: ring } });
    }
  }
  for (const a of step.annotations ?? []) {
    features.push({ type: 'Feature', properties: { kind: a.hand ? 'note' : 'callout', n: a.n ?? null, label: a.n ? `${a.n} · ${a.label[lang]}` : a.label[lang], value: a.value ? fill(typeof a.value === 'string' ? a.value : a.value[lang]) : '' }, geometry: { type: 'Point', coordinates: a.at } });
  }
  // Plain markers in the theme's graphic accent, no label (the riddle asks for the names).
  const hook = (step.fx as { hookMarkers?: { at?: [number, number][] } } | undefined)?.hookMarkers;
  for (const at of hook?.at ?? []) features.push({ type: 'Feature', properties: { kind: 'hook' }, geometry: { type: 'Point', coordinates: at } });
  const qm = (step.fx as { quizMap?: { stops: [number, number][]; active?: number; found?: number; names?: Record<Lang, string>[]; legs?: [number, number][][] } } | undefined)?.quizMap;
  if (qm) {
    const found = qm.found ?? 0;
    qm.stops.forEach((at, i) => {
      // the walking route along the streets when the story has it (the walking map's route), else the straight line
      if (i > 0) features.push({ type: 'Feature', properties: { kind: 'leg', done: i < found }, geometry: { type: 'LineString', coordinates: qm.legs?.[i - 1] ?? [qm.stops[i - 1], at] } });
    });
    // the walkthrough's name pill under a stop once it is found (never before its round)
    qm.stops.forEach((at, i) => features.push({ type: 'Feature', properties: { kind: 'stop', n: String(i + 1), state: i === qm.active ? 'active' : i < found ? 'done' : 'todo', name: i < found ? qm.names?.[i]?.[lang] ?? '' : '' }, geometry: { type: 'Point', coordinates: at } }));
  }
  // the development map's amenities round the stop in play (fx.quiz.nearby, OpenStreetMap)
  const near = (step.fx as { quiz?: { nearby?: { kind: string; at?: [number, number] }[] } } | undefined)?.quiz?.nearby ?? [];
  for (const r of near) if (r.at) features.push({ type: 'Feature', properties: { kind: 'near', cat: r.kind }, geometry: { type: 'Point', coordinates: r.at } });
  // `fx.enterMarker`
  const em = (step.fx as { enterMarker?: { at: [number, number]; label: Record<Lang, string> } } | undefined)?.enterMarker;
  if (em) features.push({ type: 'Feature', properties: { kind: 'enter', label: em.label[lang] }, geometry: { type: 'Point', coordinates: em.at } });
  // The point on the stop's building the pointer
  // clicks to open the quiz (`fx.askMarker`)
  const ak = (step.fx as { askMarker?: { at: [number, number] } } | undefined)?.askMarker;
  if (ak) features.push({ type: 'Feature', properties: { kind: 'ask' }, geometry: { type: 'Point', coordinates: ak.at } });
  // Every node's ring (the active one stronger), the clip's cursor on the active node, and one OpenStreetMap landmark
  // as a discrete gray name (under the data, no box). The reticle on the active node, its readout pill beside it (the
  // figures from the manifest's keys through `fill`), and the node's other real OSM signs (`signs`, the roundabout's
  // Profi beside its MOL) drawn like the landmark. The pill stands on the side of the node away from the frame's edge.
  const tn = (step.fx as { trafficNodes?: TrafficNodesFx } | undefined)?.trafficNodes;
  if (tn) {
    tn.at.forEach((at, i) => features.push({ type: 'Feature', properties: { kind: 'tnode', big: !!tn.gradeRings, active: i === tn.active, color: i === tn.active ? (tn.activeColor ?? '#ffffff') : (tn.ringColor ?? '#9aa3ad') }, geometry: { type: 'Point', coordinates: at } }));
    const on = tn.active !== undefined ? tn.at[tn.active] : undefined;
    if (tn.click && on) features.push({ type: 'Feature', properties: { kind: 'tclick' }, geometry: { type: 'Point', coordinates: on } });
    if (tn.click && on) features.push({ type: 'Feature', properties: { kind: 'treticle' }, geometry: { type: 'Point', coordinates: on } });
    if (tn.readout && on) {
      const lines = readoutLines(tn.readout, lang, fill);
      const side = tn.readout.side ?? (on[0] > (step.cam?.[0] ?? on[0]) ? 'left' : 'right');
      features.push({ type: 'Feature', properties: { kind: 'tpill', l1: lines[0], l2: lines[1], l3: lines[2] ?? '', side }, geometry: { type: 'Point', coordinates: on } });
    }
    // the signs stack under the first one (`row`): at the clicks' zoom two shops a hundred meters apart are a few pixels apart
    for (const l of tn.los ?? []) {
      features.push({ type: 'Feature', properties: { kind: 'tlos', label: fill(typeof l.text === 'string' ? l.text : l.text[lang]), strong: !!l.strong, small: !!l.letter, above: !!l.above }, geometry: { type: 'Point', coordinates: l.at } });
      if (l.letter) features.push({ type: 'Feature', properties: { kind: 'tlosletter', label: fill(l.letter) }, geometry: { type: 'Point', coordinates: l.at } });
    }
    const kx = 111320 * Math.cos((46.75 * Math.PI) / 180), ky = 110540;
    for (const b of tn.bars ?? []) {
      const d = (b.size ?? 110) / 2, [x, y] = b.at, dx = d / kx, dy = d / ky;
      features.push({ type: 'Feature', properties: { kind: 'tbar', h: b.h, color: b.color, t: b.t }, geometry: { type: 'Polygon', coordinates: [[[x - dx, y - dy], [x + dx, y - dy], [x + dx, y + dy], [x - dx, y + dy], [x - dx, y - dy]]] } });
    }
    if (tn.barLabel) features.push({ type: 'Feature', properties: { kind: 'tbarlab', label: fill(tn.barLabel.text[lang]), at: tn.barLabel.t, off: [0, -tn.barLabel.lift / 22] }, geometry: { type: 'Point', coordinates: tn.barLabel.at } });
    for (const c of tn.check ?? []) {
      if (c.line.length < 2) continue;
      features.push({ type: 'Feature', properties: { kind: 'tcheck', at: c.at, color: c.color ?? '#e9e4d8', width: c.width ?? 3, pulse: !!c.pulse, shape: c.shape ?? 'line' }, geometry: { type: 'LineString', coordinates: c.line } });
      const labText = fill(typeof c.label === 'string' ? c.label : c.label[lang]);
      if (!labText) continue;   // A line drawn without a label (the routes faint behind the chart)
      if (c.labelAt) {
        features.push({ type: 'Feature', properties: { kind: 'tchecklabfix', at: c.at, label: labText, color: c.color ?? '#e9e4d8' }, geometry: { type: 'Point', coordinates: c.labelAt } });
        if (c.leaderFrom) features.push({ type: 'Feature', properties: { kind: 'tchecklead', at: c.at }, geometry: { type: 'LineString', coordinates: [c.leaderFrom, c.leaderTo ?? c.labelAt] } });
      } else features.push({ type: 'Feature', properties: { kind: 'tchecklab', at: c.at, label: labText, color: c.color ?? '#e9e4d8' }, geometry: { type: 'Point', coordinates: c.line[Math.floor(c.line.length / 2)] } });
    }
    if (tn.queue?.label && tn.queue.line.length > 1) features.push({ type: 'Feature', properties: { kind: 'tchecklab', at: (tn.queue.grow?.[0] ?? 0.6) + (tn.queue.grow?.[1] ?? 3), label: fill(tn.queue.label), color: '#ffffff' }, geometry: { type: 'Point', coordinates: tn.queue.line[tn.queue.line.length - 1] } });
    if (tn.queue && tn.queue.line.length > 1) for (const piece of queuePieces(tn.queue.line, 24)) features.push({ type: 'Feature', properties: { kind: 'tqueue', p: piece.p, g0: tn.queue.grow?.[0] ?? 0.6, gd: tn.queue.grow?.[1] ?? 3, color: tn.queue.color ?? '#ff4fd8' }, geometry: { type: 'LineString', coordinates: piece.coords } });
    [...(tn.landmark ? [tn.landmark] : []), ...(tn.signs ?? [])].forEach((l, row) => features.push({ type: 'Feature', properties: { kind: 'tland', label: l.name, row }, geometry: { type: 'Point', coordinates: l.at } }));
  }
  if (veduta && step.veduta === veduta.id) features.push(...vedutaCallouts(veduta, lang));
  // The city's cultural sky (core/culture-sky.ts): the places and festivals as stars, once their files are loaded
  const cs = (step.fx as { cultureSky?: CultureFx } | undefined)?.cultureSky;
  if (cs) { const d = cultureNow(); if (d) features.push(...(cultureFeatures(cs, d, lang) as Feature[])); }
  return { type: 'FeatureCollection', features };
}

/** A line cut into `n` pieces of equal length, each with `p` the share of the line at its far end, so a filter on `p`
 *  shows the line growing from its start. Pure. */
export function queuePieces(line: [number, number][], n: number): { p: number; coords: [number, number][] }[] {
  const k = Math.cos((line[0][1] * Math.PI) / 180);
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot((line[i][0] - line[i - 1][0]) * k, line[i][1] - line[i - 1][1]));
  const L = cum[cum.length - 1];
  if (!(L > 0)) return [];
  const at = (d: number): [number, number] => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const u = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * u, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * u];
  };
  const out: { p: number; coords: [number, number][] }[] = [];
  for (let j = 0; j < n; j++) {
    const a = (L * j) / n, b = (L * (j + 1)) / n;
    const mid = cum.filter((c) => c > a && c < b).map((c) => line[cum.indexOf(c)]);
    out.push({ p: (j + 1) / n, coords: [at(a), ...mid, at(b)] });
  }
  return out;
}

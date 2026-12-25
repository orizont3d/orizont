import { readNeed } from './reading';

export type EtAct = 'cover' | 'opening' | 'preamble' | 'act1' | 'act2' | 'act3' | 'climax' | 'ending';
export type EtTier = 'still' | 'short' | 'medium' | 'big';
export type EtTransition = 'slide' | 'draw-over' | 'act-pan' | 'page-turn' | 'match-cut' | 'cut';
export interface Lang2 { en: string; ro: string }
export interface EndTitle {
  day?: number | null;
  act: EtAct;
  tier: EtTier;
  beats: number;
  bpm: number;
  /** The act's name: in the alt text and the reading lint only, not drawn on the frame. */
  actLabel?: Lang2;
  /** Every day of the month, on the cover step (the whole grid and ring in every cut). */
  roster?: { day: number; strokes: string | null; communities?: string[] }[];
  stage?: 'edge' | 'globe' | 'question' | 'act';
  phrase?: Lang2 | null;
  drawing?: { strokes: string | null; lngLat?: [number, number]; strokeOrder?: string[]; onTwos?: boolean; storyRef?: string; element?: string; /** the data communities its PUBLISHED credits name (core/constellation.ts ids) */ communities?: string[] };
  box?: { label: Lang2; title?: Lang2 | null; key?: (Lang2 & { source: string; confirmed: boolean }) | null };
  group?: { mode: 'over' | 'montage'; per?: number; read?: boolean; days: GroupDay[] } | null;
  handNumber?: boolean;
  transitionIn: { type: EtTransition; seconds: number };
  matchCutFrom?: number | null;
  alt?: Lang2;
}
export interface GroupDay { day: number; strokes: string | null; label: Lang2; title: Lang2 | null; communities?: string[]; /** seconds this day holds the page */ per?: number }
interface StepLike { duration: number; endTitle?: EndTitle }

/** The pen and the paper (the study's sect. 2.1: ink #2b2420 14.15:1 and #4a3f35 9.48:1 on the cream sheet). */
export const ET_COLORS = { paper: '#fbf6ea', ink: '#2b2420', ink2: '#4a3f35', faint: '#8a8178' } as const;
/** Seconds: the box comes in (fade + rise) after the ruler line, goes out at the scene's end. */
export const ET_TIMING = {
  ruler: 0.25,          // the ruler line under the drawing (the box's top), the scene's first stroke
  boxIn: 0.3,           // The box moves only while it enters (<= 0.3 s), then stands still
  boxAt: 0.2,           // seconds into the scene when the box starts to enter
  boxOut: 0.2,
  drawShare: 0.62,      // the share of a scene the pen draws (the rest held), the study's 60 / 40
  drawMin: 0.9, drawMax: 3.2,
  fps2: 12,             // the line on twos (12 drawings a second); the camera on ones
  oldAlpha: 0.3,        // draw-over: the drawing before fades to this while the new one is traced over it
  lift: 0.6,            // the climax: the drawings rise over this many seconds, then hold still
  sheetIn: 2.4,         // the opening: the sheet's streets traced from the centre out
} as const;

export const isEndTitles = (steps: StepLike[]) => steps.some((s) => !!s.endTitle);
export const onTwos = (t: number) => Math.floor(t * ET_TIMING.fps2 + 1e-6) / ET_TIMING.fps2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const easeInOut = (k: number) => { const x = clamp01(k); return x * x * (3 - 2 * x); };

/** Where the clip is: the step, its start, seconds into it. */
export function sceneAt(steps: StepLike[], time: number): { i: number; start: number; u: number } {
  let start = 0;
  for (let i = 0; i < steps.length; i++) {
    const d = steps[i].duration;
    if (time < start + d || i === steps.length - 1) return { i, start, u: Math.max(0, time - start) };
    start += d;
  }
  return { i: 0, start: 0, u: 0 };
}

/** How long the pen draws in a scene of `dur` seconds. */
export const drawSeconds = (dur: number) => Math.max(ET_TIMING.drawMin, Math.min(ET_TIMING.drawMax, dur * ET_TIMING.drawShare));

/** A day scene at `u` seconds: the pan before it (act-pan), then the ruler, the pen (0..1 of the day's lines, on
 *  twos), the box's alpha and rise, the drawing before it fading (draw-over). Pure. */
export function dayPhase(et: EndTitle, dur: number, u: number, still = false) {
  const pan = et.transitionIn.type === 'act-pan' ? et.transitionIn.seconds : 0;
  const over = et.transitionIn.type === 'draw-over' ? et.transitionIn.seconds : 0;
  const v = Math.max(0, u - pan);
  // The colour washes spread after the lines (~0.3-0.55 s), so the pen leaves them room in the scene
  const draw = Math.max(0.5, Math.min(drawSeconds(dur - pan), dur - pan - 0.65));
  const washFor = Math.max(0.3, Math.min(0.55, dur - pan - draw - 0.15));
  const q = still ? Number.POSITIVE_INFINITY : (et.drawing?.onTwos === false ? v : onTwos(v));
  const ruler = clamp01(q / ET_TIMING.ruler);
  const pen = clamp01((q - ET_TIMING.ruler * 0.6) / Math.max(0.1, draw - ET_TIMING.ruler * 0.6));
  const bIn = still ? 1 : clamp01((v - ET_TIMING.boxAt) / ET_TIMING.boxIn), bOut = still ? 1 : clamp01((dur - u) / ET_TIMING.boxOut);
  const box = u < pan ? 0 : Math.min(easeInOut(bIn), bOut);
  const rise = (1 - easeInOut(bIn)) * 7;   // px at 1080, the box's 6-8 px rise as it enters
  // the drawing before: full at the scene's start, down to oldAlpha over the draw-over, gone over the next 0.3 s
  const old = still || over <= 0 ? 0 : u < over ? 1 - (1 - ET_TIMING.oldAlpha) * easeInOut(u / over) : ET_TIMING.oldAlpha * (1 - clamp01((u - over) / 0.3));
  const wash = still ? 1 : clamp01((q - draw) / washFor);
  return { pan: pan > 0 ? easeInOut(u / pan) : 1, panning: u < pan, ruler, pen, wash, box, rise, old };
}

/** The sheet's view per act (where the camera looks on the sheet): the box of the act's days on the sheet, grown to
 *  a page; the climax and the cover see the whole sheet. Lon/lat box [w, s, e, n]. Pure. */
export const SHEET_BOX: [number, number, number, number] = [23.47, 46.71, 23.72, 46.82];
export function actView(steps: StepLike[], act: EtAct): [number, number, number, number] {
  if (act === 'preamble' || act === 'act1' || act === 'act2' || act === 'act3') {
    const pts = steps.map((s) => s.endTitle).filter((e): e is EndTitle => !!e && e.act === act && !!e.drawing?.lngLat).map((e) => onSheet(e.drawing!.lngLat!));
    if (pts.length) {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      // a page: two thirds of the sheet's width around the act's days
      const hw = (SHEET_BOX[2] - SHEET_BOX[0]) / 3, hh = (SHEET_BOX[3] - SHEET_BOX[1]) / 3;
      const x = Math.max(SHEET_BOX[0] + hw, Math.min(SHEET_BOX[2] - hw, cx)), y = Math.max(SHEET_BOX[1] + hh, Math.min(SHEET_BOX[3] - hh, cy));
      return [x - hw, y - hh, x + hw, y + hh];
    }
  }
  return SHEET_BOX;
}
/** A day's place clamped onto the sheet (the days off it, 9 / 21 / 25, stand at its edge). */
export function onSheet(p: [number, number]): [number, number] {
  const m = 0.004;
  return [Math.max(SHEET_BOX[0] + m, Math.min(SHEET_BOX[2] - m, p[0])), Math.max(SHEET_BOX[1] + m, Math.min(SHEET_BOX[3] - m, p[1]))];
}
export const offSheet = (p: [number, number]) => p[0] < SHEET_BOX[0] || p[0] > SHEET_BOX[2] || p[1] < SHEET_BOX[1] || p[1] > SHEET_BOX[3];
/** Kilometres from the sheet's edge point to the place (the arrow's label). */
export function kmTo(p: [number, number]): number {
  const q = onSheet(p), R = 6371, r = Math.PI / 180;
  const dLat = (p[1] - q[1]) * r, dLon = (p[0] - q[0]) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(q[1] * r) * Math.cos(p[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** The view of the sheet at a clip time: the act's page, panned from the page before over the act-pan. */
export function viewAt(steps: StepLike[], time: number): [number, number, number, number] {
  const { i, u } = sceneAt(steps, time);
  const et = steps[i]?.endTitle;
  if (!et) return SHEET_BOX;
  if (et.act === 'cover' || et.act === 'opening' || et.act === 'climax' || et.act === 'ending') return SHEET_BOX;
  const to = actView(steps, et.act);
  if (et.transitionIn.type !== 'act-pan' || u >= et.transitionIn.seconds) return to;
  const prev = steps[i - 1]?.endTitle;
  const from = prev && prev.act !== 'cover' && prev.act !== 'opening' ? actView(steps, prev.act) : SHEET_BOX;
  const k = easeInOut(u / et.transitionIn.seconds);
  return from.map((v, j) => v + (to[j] - v) * k) as [number, number, number, number];
}

/** The days drawn so far (their pins on the sheet): every day scene that has started. */
export function daysSoFar(steps: StepLike[], i: number): number[] {
  const out: number[] = [];
  for (let j = 0; j <= i && j < steps.length; j++) { const d = steps[j].endTitle?.day; if (d) out.push(d); }
  return out;
}

/** The box's text per language, as the reading test reads it (and as it is drawn). */
export function boxLines(et: EndTitle, lang: 'en' | 'ro'): { label: string; title: string | null; key: string | null } | null {
  const b = et.box;
  if (!b) return null;
  return { label: b.label[lang], title: b.title?.[lang] ?? null, key: b.key?.[lang] ?? null };
}

// ---- the layout (the study's sect. 2.2, shares of the frame) ----
export type EtFormat = '16x9' | '4x5' | '9x16' | string;
export interface Rect { x: number; y: number; w: number; h: number }
export interface EtLayout { act: number; sheet: Rect; inset: Rect; rule: number; label: number; title: number; key: number; boxBottom: number; u: number }
/** The frame's zones: Z1 the act at the top, the sheet (the drawing's inset 4:3 inside it), Z2 the box under it on a
 *  ruler line, at the same place in every scene of a format. Pure. */
export function endTitleLayout(w: number, h: number, format: EtFormat): EtLayout {
  const u = Math.min(w, h) / 1080;
  const z = format === '9x16' ? { act: 0.075, top: 0.11, bottom: 0.62, sw: 0.92, iw: 0.92, rule: 0.645, label: 0.672, title: 0.712, key: 0.758, bb: 0.80 }
    : format === '4x5' ? { act: 0.05, top: 0.09, bottom: 0.70, sw: 0.92, iw: 0.88, rule: 0.725, label: 0.752, title: 0.795, key: 0.85, bb: 0.90 }
    : { act: 0.05, top: 0.09, bottom: 0.74, sw: 0.94, iw: 0.72, rule: 0.775, label: 0.805, title: 0.855, key: 0.905, bb: 0.93 };
  const sheet = { x: w * (1 - z.sw) / 2, y: h * z.top, w: w * z.sw, h: h * (z.bottom - z.top) };
  const pad = 0.012 * h;
  // The inset 16:9, the published frame's own shape
  let ih = sheet.h - 2 * pad, iw = ih * 16 / 9;
  if (iw > w * z.iw) { iw = w * z.iw; ih = iw * 9 / 16; }
  const inset = { x: (w - iw) / 2, y: sheet.y + (sheet.h - ih) / 2, w: iw, h: ih };
  return { act: h * z.act, sheet, inset, rule: h * z.rule, label: h * z.label, title: h * z.title, key: h * z.key, boxBottom: h * z.bb, u };
}

/** The ET rules that hold on the story itself (the study's sect. 4.5). Each problem names its rule. Pure. */
export function endTitleProblems(steps: StepLike[]): string[] {
  const out: string[] = [];
  const kinds = new Set<string>();
  let matchCuts = 0;
  steps.forEach((s, i) => {
    const et = s.endTitle;
    if (!et) { out.push(`step ${i}: no endTitle in an end-titles clip`); return; }
    const where = `step ${i}${et.day ? ` (day ${et.day})` : ''}`;
    // The box read in its scene, every row together, both languages
    for (const lang of et.act === 'cover' ? [] : (['en', 'ro'] as const)) {
      const b = et.group ? null : boxLines(et, lang);
      // what is READ: the choice by hand and the figure
      const txt = et.group ? groupText(et, lang) : ([b?.title, b?.key].filter(Boolean).join(' ') || [b?.label, et.phrase?.[lang]].filter(Boolean).join(' '));
      // On a sheet that slides in, the words are on screen from textStartOf(tier) to textOut before the end a page of
      // days: each day's choice read in its own window, at 15 characters a second
      if (et.group?.mode === 'over') {
        const gt = groupTimes(et);
        et.group.days.forEach((d, k) => {
          const txt2 = d.title?.[lang] || '';
          const until = k + 1 < gt.length ? gt[k + 1].text : s.duration - ET_SLIDE.textOut;
          const win = until - gt[k].text - 0.3;
          if (txt2 && txt2.length / 15 > win + 1e-6) out.push(`ET-1 ${where} day ${d.day} ${lang}: "${txt2}" needs ${(txt2.length / 15).toFixed(2)} s at 15 a second, its window is ${win.toFixed(2)} s`);
          // T1 too (VIDEO-KIT: max(1.5 s; words / 3; characters / 17)), not the characters alone
          if (txt2 && readNeed(txt2).seconds > win + 1e-6) out.push(`ET-1 ${where} day ${d.day} ${lang}: "${txt2}" needs ${readNeed(txt2).seconds.toFixed(2)} s by T1 (${readNeed(txt2).by}), its window is ${win.toFixed(2)} s`);
          if (win < 2.0 - 1e-6) out.push(`ET-1 ${where} day ${d.day}: on screen ${win.toFixed(2)} s (2 s at least)`);
        });
      }
      const shown = et.group ? s.duration - (groupTimes(et)[0]?.text ?? 0) - ET_SLIDE.textOut : et.transitionIn.type === 'slide' && isCard(et) ? s.duration - textStartOf(et.tier) - ET_SLIDE.textOut : s.duration;
      if (txt && readNeed(txt).seconds > shown + 1e-6) out.push(`ET-1 ${where} ${lang}: ${readNeed(txt).seconds.toFixed(2)} s to read, the words show ${shown.toFixed(2)} s`);
    }
    if (et.day && s.duration < 1.6 - 1e-6) out.push(`ET-1 ${where}: a day scene under 1.6 s`);
    // No transition too short
    const t = et.transitionIn;
    if (t.type === 'draw-over' && t.seconds < 0.4) out.push(`ET-5 ${where}: draw-over ${t.seconds} s < 0.4`);
    if (t.type === 'act-pan' && t.seconds < 0.8) out.push(`ET-5 ${where}: act-pan ${t.seconds} s < 0.8`);
    if (t.type === 'match-cut' && t.seconds < 0.5) out.push(`ET-5 ${where}: match-cut ${t.seconds} s < 0.5`);
    if (t.type === 'slide' && t.seconds < 0.4) out.push(`ET-5 ${where}: slide ${t.seconds} s < 0.4`);
    // One family (draw-over, act-pan OR page-turn, match-cut <= 4; a plain cut only between the frames that are not
    // days)
    kinds.add(t.type);
    if (t.type === 'match-cut') matchCuts++;
    if (t.type === 'cut' && et.day) out.push(`ET-6 ${where}: a day enters on a plain cut`);
    // On the beat (the scene a whole number of beats)
    const beat = 60 / et.bpm, n = s.duration / beat;
    if (Math.abs(n - Math.round(n)) * beat > 2 / 30 + 1e-6) out.push(`ET-8 ${where}: ${s.duration} s is not on the ${et.bpm} BPM beat`);
    if (Math.round(n) !== et.beats) out.push(`ET-8 ${where}: ${et.beats} beats but ${n.toFixed(2)} in the step`);
    // A key has its published source; a day's drawing names its file or null (after its post)
    if (et.box?.key && !et.box.key.source) out.push(`ET-11 ${where}: a key without its source`);
    if (et.day && et.drawing === undefined) out.push(`ET-11 ${where}: no drawing (a file or null)`);
    // The texts' lint (no long dashes, no " - " between words, the decimal comma in Romanian)
    for (const lang of ['en', 'ro'] as const) {
      const b = boxLines(et, lang);
      for (const x of [b?.label, b?.title, b?.key, et.phrase?.[lang], et.actLabel?.[lang]]) {
        if (!x) continue;
        if (/[\u2013\u2014]/.test(x)) out.push(`ET-12 ${where} ${lang}: a long dash in "${x}"`);
        if (/\S - \S/.test(x)) out.push(`ET-12 ${where} ${lang}: " - " in "${x}"`);
        // In Romanian the decimal comma (2,13) and the thousands with a space (5 881): no point between digits
        if (lang === 'ro' && /\d\.\d/.test(x)) out.push(`ET-12 ${where} ro: a point between digits in "${x}" (2,13 / 5 881)`);
      }
    }
  });
  if (kinds.has('act-pan') && kinds.has('page-turn')) out.push('Both act-pan and page-turn in one clip');
  if (matchCuts > 4) out.push(`ET-6: ${matchCuts} match cuts > 4`);
  return out;
}

// A light paper ground, each day's drawing on a cream sheet on ONE half of the frame, alternating left / right from
// day to day, its words on the OTHER half in light letters on a ruler line; the sheets slide sideways (the old out,
// the new in, ease-in-out, no overshoot); the drawing is traced once its sheet has settled, then the washes, then the
// words. 9:16 and 4:5: the drawing on top, the words under it.
/** The ground and the words: a constant very light paper and the dark inks (the name kept from the black version). */
export const ET_DARK = { ground: '#fbf8f1', text: '#2b2420', text2: '#4a3f35', rule: '#8a8178' } as const;
export const ET_SLIDE = {
  slide: 0.55,                                        // The sideways slide (>= 0.4 s)
  draw: { still: 1.2, short: 0.6, medium: 1.0, big: 1.4 } as Record<EtTier, number>,
  wash: 0.4,
  textAfter: 0,                                       // The words come in WITH the washes (was 0.6 of their spread)
  textIn: 0.3, textOut: 0.2,
} as const;
/** Seconds into a card scene when its words come in (after the slide, the pen and most of the washes). */
export const textStartOf = (tier: EtTier) => ET_SLIDE.slide + ET_SLIDE.draw[tier] + ET_SLIDE.wash * ET_SLIDE.textAfter;
/** The steps that are sheets (a day, the opening's city, the ending's drawings): the ones that slide. */
export const isCard = (et?: EndTitle) => !!et && (!!et.day || et.act === 'opening' || (et.act === 'ending' && et.stage !== 'question'));
/** The side of a card scene's sheet: alternating over the clip's card scenes, the first on the left. */
export function sideOf(steps: StepLike[], i: number): 'L' | 'R' {
  let n = 0;
  for (let j = 0; j < i; j++) if (isCard(steps[j].endTitle)) n++;
  return n % 2 === 0 ? 'L' : 'R';
}
/** A card scene at `u` seconds: the new sheet in (0..1), the old one out (0..1, when the step before was a sheet), the
 *  pen on twos, the washes, the words' alpha and rise. Pure. */
export function slidePhase(et: EndTitle, dur: number, u: number, prevCard: boolean, still = false) {
  const S = ET_SLIDE.slide, D = ET_SLIDE.draw[et.tier], W = ET_SLIDE.wash;
  const q = still ? Number.POSITIVE_INFINITY : (et.drawing?.onTwos === false ? u : onTwos(u));
  const enter = still ? 1 : easeInOut(u / S);
  const exit = still || !prevCard ? 1 : easeInOut(u / S);
  const pen = clamp01((q - S) / D);
  const wash = clamp01((q - S - D) / W);
  const ts = textStartOf(et.tier);
  const tIn = still ? 1 : clamp01((u - ts) / ET_SLIDE.textIn), tOut = still ? 1 : clamp01((dur - u) / ET_SLIDE.textOut);
  return { enter, exit, moving: !still && u < S, pen, wash, text: Math.min(easeInOut(tIn), tOut), rise: (1 - easeInOut(tIn)) * 7 };
}
export interface SplitLayout { /** The words' scale on the tall formats (9:16 larger, read on a phone) */ fs?: number; card: Rect; text: { x: number; align: 'left' | 'right' | 'center'; maxW: number; rule: [number, number, number]; label: number; title: number; key: number; by: number }; act: number; foot: number; u: number; tall: boolean }
/** The frame of a card scene: the sheet on its side, the words on the other (16:9), or the sheet on top and the words
 *  under it (4:5, 9:16); the same two places for every scene of a format. Pure. */
export function splitLayout(w: number, h: number, format: EtFormat, side: 'L' | 'R'): SplitLayout {
  const u = Math.min(w, h) / 1080;
  if (format === '9x16' || format === '4x5') {
    const tall = format === '9x16';
    const cw = w * 0.9, ch = cw * 9 / 16, cy = h * (tall ? 0.16 : 0.1);
    const card = { x: (w - cw) / 2, y: cy, w: cw, h: ch };
    const top = cy + ch + h * (tall ? 0.05 : 0.055);
    const step = h * (tall ? 0.042 : 0.05);
    return { card, text: { x: w / 2, align: 'center', maxW: w * 0.86, rule: [w * 0.12, w * 0.88, top], label: top + step * 0.8, title: top + step * 2.2, key: top + step * 3.5, by: top + step * 4.6 }, act: h * (tall ? 0.08 : 0.05), foot: tall ? h * 0.85 : h * 0.975, u, tall: true };
  }
  // The drawing larger, ~62 % of the width on its side; the words on the rest
  const cw = w * 0.62, ch = cw * 9 / 16, cy = (h - ch) / 2;
  const card = { x: side === 'L' ? w * 0.025 : w * 0.355, y: cy, w: cw, h: ch };
  const gut = w * 0.025;
  const tx = side === 'L' ? card.x + cw + gut : card.x - gut;
  const maxW = w * 0.3;
  const top = h * 0.4;
  const rule: [number, number, number] = side === 'L' ? [tx, tx + maxW, top] : [tx - maxW, tx, top];
  return { card, text: { x: tx, align: side === 'L' ? 'left' : 'right', maxW, rule, label: top - h * 0.018, title: top + h * 0.075, key: top + h * 0.15, by: top + h * 0.215 }, act: h * 0.075, foot: h * 0.975, u, tall: false };
}

/** A group scene's timing: per day, when its pen starts and its row of words comes in (seconds into the scene). Pure. */
export const GROUP_PER = { over: ET_SLIDE.draw.short + ET_SLIDE.wash, montage: 0.375 } as const;
export function groupTimes(et: EndTitle): { pen: number; text: number }[] {
  const g = et.group; if (!g) return [];
  const per = g.per ?? GROUP_PER[g.mode];
  if (g.mode === 'montage') return g.days.map((_, k) => ({ pen: ET_SLIDE.slide + k * per, text: ET_SLIDE.slide }));
  // a page: each day from where the one before ended, for its own `per` (or the group's)
  let at = ET_SLIDE.slide;
  return g.days.map((d) => { const p = d.per ?? per, x = { pen: at, text: at + Math.min(ET_SLIDE.draw.short, p * 0.6) }; at += p; return x; });
}
/** The words of a group scene, per language, as read. */
export function groupText(et: EndTitle, lang: 'en' | 'ro'): string {
  const g = et.group; if (!g) return '';
  if (g.mode === 'montage' || g.read === false) return et.box?.label[lang] ?? '';
  return g.days.map((d) => d.title?.[lang] || d.label[lang]).join(' ');
}
export const CHALLENGE_THEMES = ['Points', 'Lines', 'Polygons', 'Clusters', 'Senses: Sight', 'Vintage', '10 minute map', 'Utopia', 'Urban-rural', 'Prompting only', 'Senses: Sound', 'Power', 'Interactions', 'Borgesian map', 'Inside out', 'Collaborative map', 'Light & dark', 'Null', 'Smell', 'Hexagons', 'OpenStreetMap', 'Projections', 'Taste', 'Network', 'Is this a map?', 'Water', 'New tool', 'Feeling', 'Raster'];
const THEME_RE = new RegExp(`(^|·\\s*)(${CHALLENGE_THEMES.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(\\s*·|$)`, 'i');
/** True for an end-title label naming a day and its theme ("ZIUA 07 · 10 MINUTE MAP"). */
export const isThemeLabel = (t: string) => /^(day|ziua|days|zilele)\s+\d/i.test(t.trim()) && THEME_RE.test(t.trim());

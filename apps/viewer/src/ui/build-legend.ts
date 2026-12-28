// "Layers and legend": the story's box at the top right of the map, a plain DOM module shaped like the Map Stories
// examples' js/legend.js (`buildLegend(container,...)`, their c047fe7 / 1f38aff), so the examples and the app can
// share one layout later instead of two. Added for the app: the switches of the story's layers (as the reform story's
// box), and the summary that says what the box holds, so a screen reader hears it with the box folded. No map is read:
// every colour comes from what the caller passes (the modules' own legends and layers), so a step change only rebuilds
// this box's body; the switches are kept and only their state changes (the focus stays on a switch). The class names
// start with `od-lg` (the app's and the library's `.play-*` and the examples' `.lg-*` stay apart).

export type SwatchKind = 'line' | 'dashed' | 'dotted' | 'point' | 'fill' | 'cased';
export type PointLook = 'halo' | 'field' | 'soft';
export interface LegendRow { label: string; color: string; kind?: SwatchKind; /** a point drawn as the map draws it */ look?: PointLook; core?: string; /** shaded relief: from its light to its shadow */ shade?: { light: string; dark: string } }
export interface LegendRamp { colors: string[]; low?: string; high?: string }
export interface LegendText { box: string; layers: string; mark: string; drawsOwn: string; baseOnly: string }
export interface SoundData { text: Record<string, string>; bands: [number, string][]; ramp: [number, string][] }
export interface StepLike { fx?: Record<string, unknown>; key?: { colors?: string[] } }

export interface LegendSource {
  steps: StepLike[];
  lang: 'en' | 'ro';
  text: LegendText;
  /** A module's title, its legend rows and its ramp (the module's own legend, in the story's theme and variant). */
  title: (m: string) => string;
  rows: (m: string) => LegendRow[];
  ramp?: (m: string) => LegendRamp | null;
  /** A text with the place's numbers filled; '' while a number is missing (the text is then left out). */
  fill: (x: string | undefined) => string;
  sound?: SoundData;
  /** A story layer's switch turned on or off by the reader. */
  onToggle?: (id: string, on: boolean) => void;
  /** Whether the box starts open (default: yes). */
  open?: boolean;
}

export interface LegendNow {
  step: number;
  /** The modules the map shows at this step (on, and not faded to 0 by the step). */
  modules: string[];
  /** The step's own key (the clip's key): its title, rows (a shape each), its ends and note. */
  key?: { title: string; items: { label: string; color: string; shape?: string }[]; low?: string; high?: string; note?: string } | null;
  /** How the map draws the buildings at this step. */
  buildings?: { mode: string; facades: boolean; ink: boolean };
  /** The story's layers with their switch state. */
  layers?: { id: string; title: string; on: boolean }[];
}

export interface LegendBox { box: HTMLDetailsElement; show: (now: LegendNow) => void; destroy: () => void }

type Kid = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | null | undefined> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.filter((k): k is Node | string => k != null && k !== false));
  return e;
}

/** A step effect that draws on the map by itself; the frame-only ones do not. */
const FRAME_FX = /^(clipMap|timecode|chartBox|frameNote|legendNone|legend|stepLegend|soundLegend|scaleBar|lensFlare|grade|light|sky|fog|camera)$/;
/** A text of a story file: a string, or one per language (the examples' `t`). */
const tx = (x: unknown, lang: string): string => (typeof x === 'string' ? x : (x as Record<string, string> | undefined)?.[lang] ?? (x as Record<string, string> | undefined)?.en ?? '');
const isOn = (v: unknown) => !!v && (typeof v !== 'object' || (v as { enabled?: boolean }).enabled !== false);

export function swatch(it: Pick<LegendRow, 'color' | 'kind' | 'look' | 'core' | 'shade'>): HTMLElement {
  const kind = it.kind ?? 'fill', c = it.color || '#888888';
  if (it.shade && kind === 'fill') return h('span', { class: 'od-lg-sw', 'aria-hidden': 'true', style: `background:linear-gradient(135deg, ${it.shade.light} 0%, ${it.shade.light} 30%, ${it.shade.dark} 100%)` });
  if (kind === 'point') return h('span', { class: `od-lg-sw od-lg-pt od-lg-pt-${it.look ?? 'soft'}`, 'aria-hidden': 'true', style: `--c:${c};--core:${it.core ?? c}` });
  if (kind === 'line' || kind === 'dashed' || kind === 'dotted' || kind === 'cased') return h('span', { class: 'od-lg-sw od-lg-ln', 'aria-hidden': 'true', style: `border-top:3px ${kind === 'dashed' || kind === 'dotted' ? kind : 'solid'} ${c}` });
  return h('span', { class: 'od-lg-sw', 'aria-hidden': 'true', style: `background:${c}` });
}

const KEY_SHAPE: Record<string, SwatchKind> = { dot: 'point', rings: 'point', ring: 'point', circle: 'point', line: 'line', dashed: 'dashed' };

function rampEl(r: LegendRamp): HTMLElement {
  return h('div', { class: 'od-lg-ramp' }, h('span', { class: 'od-lg-ramp-bar', 'aria-hidden': 'true', style: `background:linear-gradient(90deg, ${r.colors.join(', ')})` }),
    r.low || r.high ? h('span', { class: 'od-lg-ramp-ends' }, h('span', {}, r.low ?? ''), h('span', {}, r.high ?? '')) : null);
}

function soundKey(s: { kind?: string; mark?: number | null } | undefined, d: SoundData | undefined, markWord: string): { title: string; body: Node[] } | null {
  if (!s?.kind || !d) return null;
  const w = d.text;
  const line = (color: string, label: string, px = 3) => h('li', {}, h('span', { class: 'od-lg-sw od-lg-ln', 'aria-hidden': 'true', style: `border-top:${px}px solid ${color}` }), label);
  const ramp = (stops: [number, string][], banded: boolean) => {
    const lo = 45, hi = 80, at = (x: number) => `${(((x - lo) / (hi - lo)) * 100).toFixed(1)}%`;
    const css = banded ? stops.map(([x, c], i) => `${c} ${at(x)} ${at(stops[i + 1]?.[0] ?? hi)}`) : stops.map(([x, c]) => `${c} ${at(x)}`);
    return rampEl({ colors: css, low: `${lo} dB`, high: `${hi} dB` });
  };
  const mark = s.mark != null ? h('p', { class: 'od-lg-note' }, `${markWord}: ${s.mark} dB`) : null;
  const out = (title: string, ...body: Kid[]) => ({ title, body: body.filter((k): k is Node => k instanceof Node) });
  if (s.kind === 'estimate') return out(w.estimate, ramp(d.bands, true), mark, h('ul', { class: 'od-lg-list' }, line(d.ramp[4][1], w.rail)));
  if (s.kind === 'cloud') return out(w.cloud, ramp(d.ramp, false), mark, h('p', { class: 'od-lg-note' }, w.cloud2));
  if (s.kind === 'quiet') return out(w.quiet, h('ul', { class: 'od-lg-list' }, line(d.ramp[0][1], w.quiet)));
  if (s.kind === 'grid' || s.kind === 'roofs') return out(w.grid,
    h('ul', { class: 'od-lg-list' }, line('#ffd166', w.kindLine, 4), line('#ffd166', w.kindCable, 3), line('#ffd166', w.kindMinor, 1),
      s.kind === 'roofs' ? h('li', {}, swatch({ color: '#dcb562' }), w.roofs) : null),
    h('p', { class: 'od-lg-note' }, w.pulses));
  return null;
}

/** The sections the box shows at a step: each a title (may be empty) and its body. Exported for the tests. */
export function legendSections(src: LegendSource, now: LegendNow): { title: string; body: Node[] }[] | { note: string } {
  const st = src.steps[Math.min(now.step, src.steps.length - 1)] ?? {};
  const fx = (st.fx ?? {}) as Record<string, unknown>;
  const t = src.text, fill = src.fill;
  // a drawn sheet over the whole map: the map's layers under it are not seen, so not listed
  const dr = fx.drawn as { enabled?: boolean; sheet?: number } | undefined;
  if (dr?.enabled && (dr.sheet ?? 1) >= 0.9) return { note: '' };
  const out: { title: string; body: Node[] }[] = [];
  // the step's own key (the clip's: its title, its colours, its note), first: the clip named the step's colours there
  const key = now.key, colors = st.key?.colors;
  if (key && (key.items.length || colors?.length)) {
    const body: Node[] = [];
    if (key.items.length) body.push(h('ul', { class: 'od-lg-list' }, ...key.items.filter((it) => it.color).map((it) => h('li', {}, swatch({ color: it.color, kind: KEY_SHAPE[it.shape ?? ''] ?? 'fill' }), fill(it.label)))));
    if (colors?.length) body.push(rampEl({ colors, low: fill(key.low), high: fill(key.high) }));
    else if (key.low || key.high) body.push(h('p', { class: 'od-lg-note' }, `${fill(key.low)}-${fill(key.high)}`));
    if (fill(key.note)) body.push(h('p', { class: 'od-lg-note' }, fill(key.note)));
    out.push({ title: fill(key.title), body });
  }
  // the step's legend of modules (fx.stepLegend: a title, the modules whose classes it lists, extra rows)
  const sl = fx.stepLegend as { title?: unknown; modules?: string[]; max?: number; extra?: { label?: unknown; color?: string; kind?: SwatchKind }[] } | undefined;
  if (sl) {
    const rows = (sl.modules ?? []).flatMap((m) => src.rows(m).slice(0, sl.max ?? 9));
    const extra = (sl.extra ?? []).map((it) => ({ ...it, label: fill(tx(it.label, src.lang)) })).filter((it) => it.label);
    out.push({ title: fill(tx(sl.title, src.lang)), body: [h('ul', { class: 'od-lg-list' },
      ...rows.map((it) => h('li', {}, swatch(it), it.label)), ...extra.map((it) => h('li', {}, it.color ? swatch({ color: it.color, kind: it.kind }) : null, it.label!)))] });
  }
  const snd = soundKey(fx.soundLegend as { kind?: string; mark?: number | null } | undefined, src.sound, t.mark);
  if (snd) out.push(snd);
  const shownBy = new Set(sl?.modules ?? []);
  // the clip showed no module legend on this step (legendNone), or the step's key already names the colours: the module
  // legends are left out, their titles kept
  const titlesOnly = fx.legendNone === true || !!key?.items.length || !!snd;
  const bl = now.buildings ?? { mode: 'ramp', facades: false, ink: false };
  const mono = !bl.facades && (bl.ink || bl.mode !== 'ramp');
  for (const m of now.modules.filter((id) => !shownBy.has(id))) {
    const notByHeight = m === 'cladiri-3d' && (mono || bl.facades);
    const body: Node[] = [];
    // buildings not colored by height have nothing to explain: no classes, no title over an empty place
    if (notByHeight && !titlesOnly) continue;
    if (!titlesOnly) {
      const rows = src.rows(m), ramp = src.ramp?.(m);
      if (rows.length) body.push(h('ul', { class: 'od-lg-list' }, ...rows.map((it) => h('li', {}, swatch(it), it.label))));
      if (ramp) body.push(rampEl(ramp));
    }
    out.push({ title: src.title(m) || m, body });
  }
  if (out.length) return out;
  // only buildings not colored by height: nothing to explain
  if (now.modules.length) return { note: '' };
  // a step without modules may still draw on the map through its effects
  return { note: Object.entries(fx).some(([k, v]) => !FRAME_FX.test(k) && isOn(v)) ? t.drawsOwn : t.baseOnly };
}

export function buildLegend(container: HTMLElement, src: LegendSource, now: LegendNow): LegendBox {
  // what the box holds, in its summary for a screen reader (hidden on screen): heard with the box folded too
  const holds = h('span', { class: 'od-lg-holds' });
  const summary = h('summary', {}, src.text.box, holds);
  const layers = h('fieldset', { class: 'od-lg-layers', hidden: true }, h('legend', {}, src.text.layers));
  const body = h('div', { class: 'od-lg-body' });
  const box = h('details', { class: 'od-legend', open: src.open !== false }, summary, layers, body);
  container.append(box);
  let ids = '';
  const inputs = new Map<string, HTMLInputElement>();
  const setLayers = (list: LegendNow['layers'] = []) => {
    const next = list.map((l) => `${l.id}:${l.title}`).join('|');
    if (next !== ids) {
      // the list changed (another story, another language): the switches made again, the focus kept on the same one
      const had = [...inputs].find(([, el]) => el === document.activeElement)?.[0];
      for (const el of [...layers.children]) if (el.tagName !== 'LEGEND') el.remove();
      inputs.clear();
      for (const l of list) {
        const input = h('input', { type: 'checkbox' });
        input.addEventListener('change', () => src.onToggle?.(l.id, input.checked));
        inputs.set(l.id, input);
        layers.append(h('label', { class: 'od-lg-switch' }, input, h('span', {}, l.title)));
      }
      ids = next;
      if (had) inputs.get(had)?.focus();
    }
    for (const l of list) { const el = inputs.get(l.id); if (el && el.checked !== l.on) el.checked = l.on; }
    layers.hidden = !list.length || !src.onToggle;
  };
  const show = (n: LegendNow) => {
    setLayers(n.layers);
    const s = legendSections(src, n);
    // nothing to explain and no switches: no box
    box.style.display = 'note' in s && !s.note && layers.hidden ? 'none' : '';
    if ('note' in s) { body.replaceChildren(...(s.note ? [h('p', { class: 'od-lg-note' }, s.note)] : [])); holds.textContent = ''; return; }
    body.replaceChildren(...s.map((x) => h('section', { class: 'od-lg-mod', ...(x.title ? { 'aria-label': x.title } : {}) }, x.title ? h('p', { class: 'od-lg-head' }, x.title) : null, ...x.body)));
    const titles = s.map((x) => x.title).filter(Boolean);
    holds.textContent = titles.length ? `: ${titles.join(', ')}` : '';
  };
  show(now);
  return { box, show, destroy: () => box.remove() };
}

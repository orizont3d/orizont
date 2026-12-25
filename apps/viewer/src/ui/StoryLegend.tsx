// The story's "Layers and legend" box in Story (never in Video: the clip draws its own legend). The box itself is a
// plain DOM module (ui/build-legend.ts, shaped like the Map Stories examples' js/legend.js), mounted here through a
// ref, built once per story and language; a step change only calls its `show` (no source or layer of the map made
// again). What it is fed comes from the app: the modules' own legends and layers in the story's theme (as the Map's
// legend card, ui/MapLegend.tsx), the step's key (core/step-view.ts, the legend the step card carried until now), the
// modules on the map now and the Layers panel's switch.
import { useEffect, useMemo, useRef } from 'react';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { LegendItem, OdModule } from '../core/module';
import type { Story } from '../core/stories';
import type { Lang, Place, Theme } from '../core/types';
import type { StepView } from '../core/step-view';
import { media } from '../core/breakpoints';
import { ESTIMATE_BANDS, ESTIMATE_RAMP, SOUND_LEGEND_TEXT } from '../core/sound-legend';
import { swatchKind } from './swatch-kind';
import { buildLegend, type LegendBox, type LegendNow, type LegendRow, type LegendSource, type PointLook } from './build-legend';
import { catalogPair } from '../i18n';
import './story-legend.css';

const T = catalogPair('storyLegend');
const NO_PLACEHOLDER = /\{[\w.-]+\}/;

/** What the app gives the box besides the story (StoryHud): the map's state and the Layers panel's switch. */
export interface StoryLegendData {
  place: Place;
  theme: Theme;
  /** The modules on the map now (the app's state), and the step's opacity per module (0: loaded, not seen). */
  activeIds: string[];
  opacity?: Record<string, number>;
  variant?: Record<string, string>;
  /** How the map draws the buildings now (the app's looks: the step's own over its theme). */
  buildings: { mode: string; facades: boolean; ink: boolean };
  /** The modules the place offers (the Layers panel's list): a story layer it does not offer has no switch. */
  available: OdModule[];
  onToggle?: (mod: OdModule, on: boolean) => void;
}

/** The story's layers, for the switches: every module a step of the story shows, then the ones on the map now, each
 *  only when the place offers it. */
export function storyLayerIds(story: Pick<Story, 'modules' | 'steps'>, activeIds: string[], available: Pick<OdModule, 'id'>[]): string[] {
  const offered = new Set(available.map((m) => m.id));
  return [...new Set([...story.modules, ...story.steps.flatMap((st) => st.modules ?? []), ...activeIds])].filter((id) => offered.has(id));
}

/** A point's look, read from the module's own layers (no map read): a halo layer = a dot with its halo; a faint blurred
 *  layer = a field (an area drawn with dots); else a soft dot (the examples' pointLook). */
function pointOf(it: LegendItem, layers: { id: string; paint?: Record<string, unknown> }[]): { look: PointLook; core?: string } {
  const ids = it.layers ?? [], main = layers.find((l) => l.id === ids[ids.length - 1]);
  const num = (v: unknown, d: number) => (typeof v === 'number' ? v : d);
  const core = typeof main?.paint?.['circle-color'] === 'string' ? main.paint['circle-color'] as string : undefined;
  if (ids.some((id) => /-halo$/.test(id))) return { look: 'halo', core };
  if (main && num(main.paint?.['circle-opacity'], 1) <= 0.45 && num(main.paint?.['circle-blur'], 0) >= 0.9) return { look: 'field', core };
  return { look: 'soft', core };
}

/** A module's legend rows for the box: the module's own legend in the theme and variant, each swatch's kind as the Map's
 *  legend card infers it, a point's look and a shaded relief's colours from the module's layers. */
export function moduleRows(mod: OdModule | undefined, theme: Theme, variant: string | undefined, place: Place, lang: Lang): LegendRow[] {
  if (!mod) return [];
  const layers = mod.layers(theme, variant);
  const plain = layers as unknown as { id: string; type: string; paint?: Record<string, unknown> }[];
  const hs = plain.find((l) => l.type === 'hillshade');
  const col = (v: unknown, d: string) => (typeof v === 'string' ? v : Array.isArray(v) ? (v.find((x) => typeof x === 'string' && x.startsWith('#')) as string | undefined) ?? d : d);
  return mod.legend(theme, variant, place).filter((it) => it.color).map((it) => {
    const kind = swatchKind(it, layers);
    const row: LegendRow = { label: it.label[lang], color: it.color, kind };
    if (kind === 'point') Object.assign(row, pointOf(it, plain));
    if (kind === 'fill' && hs) row.shade = { light: col(hs.paint?.['hillshade-highlight-color'], it.color), dark: col(hs.paint?.['hillshade-shadow-color'], '#000000') };
    return row;
  });
}

interface Props extends StoryLegendData {
  story: Story;
  step: number;
  lang: Lang;
  manifest: Manifest | null;
  /** The step's resolved view: its key is the step's own legend. */
  view?: StepView;
}

export function StoryLegend({ story, step, lang, manifest, view, place, theme, activeIds, opacity, variant, buildings, available, onToggle }: Props) {
  const host = useRef<HTMLElement>(null);
  const box = useRef<LegendBox | null>(null);
  // the latest of what changes without a new box (the theme of a step, a variant, the switch's handler)
  const live = useRef({ manifest, place, theme, variant, available, onToggle });
  live.current = { manifest, place, theme, variant, available, onToggle };
  const all = useMemo(() => Object.fromEntries(available.map((m) => [m.id, m])), [available]);
  const now: LegendNow = {
    step,
    modules: activeIds.filter((m) => all[m] && opacity?.[m] !== 0),
    key: view?.legend ?? null,
    buildings,
    layers: storyLayerIds(story, activeIds, available).map((id) => ({ id, title: all[id].title[lang], on: activeIds.includes(id) })),
  };
  // the box shows again only when something it draws changed (not on every scroll of the story's page)
  const sig = JSON.stringify([now, theme.id, variant ?? null, !!manifest]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const mod = (m: string) => Object.fromEntries(live.current.available.map((x) => [x.id, x]))[m];
    const src: LegendSource = {
      steps: story.steps, lang, text: T[lang],
      title: (m) => { const x = mod(m), v = live.current.variant?.[m]; return (v && x?.variants?.find((o) => o.id === v)?.label[lang]) || x?.title[lang] || m; },
      rows: (m) => moduleRows(mod(m), live.current.theme, live.current.variant?.[m], live.current.place, lang),
      ramp: (m) => { const g = mod(m)?.gradient?.(live.current.theme); return g ? { colors: g.colors, low: g.ticks[0], high: `${g.ticks[g.ticks.length - 1] ?? ''}${g.unit ? ` ${g.unit}` : ''}` } : null; },
      fill: (x) => { if (!x) return ''; const o = fillNumbers(x, live.current.manifest, lang, null); return NO_PLACEHOLDER.test(o) ? '' : o; },
      sound: { text: SOUND_LEGEND_TEXT[lang], bands: ESTIMATE_BANDS, ramp: ESTIMATE_RAMP },
      onToggle: (id, on) => { const x = mod(id); if (x) live.current.onToggle?.(x, on); },
      // on a phone the box starts folded, so the map stays visible above the story's sheet
      open: !(typeof window !== 'undefined' && window.matchMedia?.(media('--compact')).matches),
    };
    box.current = buildLegend(el, src, now);
    return () => { box.current?.destroy(); box.current = null; };
    // built once per story and language; the rest arrives through `show`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id, lang]);
  useEffect(() => { box.current?.show(now); }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  return <aside ref={host} className="od-legend-host" aria-label={T[lang].box} />;
}

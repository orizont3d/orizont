// The story-step probe for the automatic test of every public story step (scripts/check-povesti.mjs): a read-only
// window.__odStepState() with what the app shows on the current step (the place, the theme, the modules and their map
// layers, the step's look, the camera, the clock), window.__odStories() with the stories the build carries and
// window.__odStepGo(i), the same move as the step buttons, window.__odTool(name), the profile's or Ask's button, and window.__odPutStory(json), a generated story opened as Story. Only in the test build (OD_STEP_STATE=1, vite.config.ts
// `define`): App.tsx calls it behind the build-time constant __OD_STEP_STATE__, so a normal or public build drops the
// call and this file with it.
import type { Map as MLMap } from 'maplibre-gl';
import type { OdModule } from '../core/module';
import { putStory, type Story } from '../core/stories';
import type { AppState, Theme } from '../core/types';
import type { PlayState } from '../ui/PlayStory';

export interface StepProbeInput {
  state: AppState;
  story: Story | null | undefined;
  play: PlayState | null;
  stepIndex: number;
  stepLook: { preset?: string; fx?: Record<string, unknown> } | null;
  shownPreset: string | null;
  theme: Theme;
  looks: Record<string, unknown>;
  active: OdModule[];
  mapOpacity: unknown;
  mapInst: MLMap | null;
  lite: boolean;
  lost: boolean;
  stories: Story[];
  moveTo: (i: number) => void;
  /** Opens a story as the list's Story button does (app/use-story-playback.ts onStory). */
  onStory: (s: Story) => void;
  /** The tools' switches (app/use-tool-panels.ts): the terrain profile and Ask the map, opened as their buttons do. */
  tools: { profileOpen: boolean; setProfileOpen: (v: boolean) => void; askOpen: boolean; setAskOpen: (v: boolean) => void };
}

let latest: StepProbeInput | null = null;

const round = (v: number, d: number) => { const k = 10 ** d; const r = Math.round(v * k) / k; return Object.is(r, -0) ? 0 : r; };

/** Numbers rounded, keys sorted, so two runs of the same frame give the same text. */
function stable(v: unknown): unknown {
  if (typeof v === 'number') return Number.isFinite(v) ? round(v, 4) : String(v);
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable((v as Record<string, unknown>)[k])]));
  return v;
}

/** A short hash (FNV-1a, 32 bits) of a value's stable text. */
function hash(v: unknown): string {
  const s = JSON.stringify(stable(v)) ?? 'undefined';
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const OPACITY: Record<string, string> = { fill: 'fill-opacity', line: 'line-opacity', circle: 'circle-opacity', symbol: 'text-opacity', raster: 'raster-opacity', 'fill-extrusion': 'fill-extrusion-opacity', heatmap: 'heatmap-opacity', hillshade: 'hillshade-exaggeration', background: 'background-opacity', 'color-relief': 'color-relief-opacity' };

function mapState(m: MLMap) {
  let layers: { id: string; type: string; opacity?: unknown }[] = [];
  try {
    layers = (m.getStyle()?.layers ?? []).filter((l) => (m.getLayoutProperty(l.id, 'visibility') ?? 'visible') !== 'none').map((l) => {
      const prop = OPACITY[l.type];
      const op = prop ? m.getPaintProperty(l.id, prop as never) : undefined;
      return { id: l.id, type: l.type, ...(op === undefined ? {} : { opacity: stable(op) }) };
    });
  } catch { /* the style is being replaced: no layers this time */ }
  const c = m.getCenter();
  return {
    camera: { lng: round(c.lng, 4), lat: round(c.lat, 4), zoom: round(m.getZoom(), 2), bearing: round(((m.getBearing() % 360) + 360) % 360, 0) % 360, pitch: round(m.getPitch(), 0) },
    projection: (m.getProjection?.() as { type?: unknown } | undefined)?.type ?? null,
    terrain: !!m.getTerrain?.(),
    layers,
    moving: m.isMoving(),
    loaded: m.loaded() && m.areTilesLoaded(),
  };
}

/** The open panels and lists as the page has them (their names only), e.g. the profile's chart, Ask's panel, the search's options. */
function panels() {
  const named = [...document.querySelectorAll('[role=dialog],[role=complementary],[role=region],aside')].map((e) => e.getAttribute('aria-label') ?? e.id ?? e.tagName.toLowerCase()).filter(Boolean).sort();
  return { named, options: document.querySelectorAll('[role=option]').length };
}

/** What the current step shows, for the test (numbers rounded, nothing drawn). */
export function stepSnapshot() {
  const p = latest;
  if (!p) return null;
  const { state, story, play } = p;
  const st = story?.steps[p.stepIndex];
  const map = p.mapInst ? mapState(p.mapInst) : null;
  const activeIds = p.active.map((m) => m.id);
  const onMap = new Set(map?.layers.map((l) => l.id) ?? []);
  // what the step's JSON asks for, and whether the app has it
  const askedModules = st?.modules ?? story?.modules ?? [];
  const askedTheme = st?.theme ?? story?.theme ?? null;
  const askedFx = Object.keys((st?.fx as Record<string, unknown> | undefined) ?? {}).sort();
  const asked = {
    theme: askedTheme,
    preset: st?.preset ?? null,
    modules: askedModules,
    fx: askedFx,
    place: st?.place ?? story?.place ?? null,
  };
  const modules = Object.fromEntries(p.active.map((m) => {
    let ids: string[] = [];
    try { ids = m.layers(p.theme, state.variant?.[m.id]).map((l) => `od:${l.id}`); } catch { ids = []; }
    return [m.id, { layers: ids.length, onMap: ids.filter((id) => onMap.has(id)).length }];
  }));
  const problems: string[] = [];
  if (story && askedTheme && state.theme !== askedTheme) problems.push(`theme ${askedTheme} asked, ${state.theme} shown`);
  if (asked.place && state.place !== asked.place) problems.push(`place ${asked.place} asked, ${state.place} shown`);
  for (const id of askedModules) {
    // a module's map layers on the map (moduleLayers) are compared with the baseline, not judged here: a module may draw
    // through the terrain or a Three layer, or leave a layer out at the step's zoom
    if (!activeIds.includes(id)) problems.push(`module ${id} asked, not active`);
  }
  if (st?.preset && p.shownPreset !== st.preset) problems.push(`preset ${st.preset} asked, ${p.shownPreset ?? 'none'} shown`);
  for (const k of askedFx) if (!(k in p.looks) && !(k in ((p.stepLook?.fx) ?? {}))) problems.push(`fx ${k} asked, not resolved`);
  if (p.lost) problems.push('the WebGL context is lost');
  return {
    story: story?.id ?? null,
    step: p.stepIndex,
    steps: story?.steps.length ?? 0,
    play: play ? { paused: !!play.paused, ending: !!(play as { ending?: boolean }).ending } : null,
    place: state.place,
    theme: state.theme,
    themeShown: p.theme.id,
    preset: p.shownPreset,
    modules: state.modules,
    active: activeIds,
    moduleLayers: modules,
    stepLook: stable(p.stepLook),
    fx: Object.fromEntries(Object.keys(p.looks).sort().map((k) => [k, hash(p.looks[k])])),
    mapOpacity: stable(p.mapOpacity ?? null),
    time: { t: state.t ?? null, when: state.when ?? null, epoch: state.epoch ?? null },
    projection: state.projection ?? null,
    lite: p.lite,
    home: !!state.home,
    tools: { profile: p.tools.profileOpen, ask: p.tools.askOpen },
    panels: panels(),
    map,
    asked,
    problems,
  };
}

/** Called on every render of the app in the test build. */
export function exposeStepState(input: StepProbeInput) {
  latest = input;
  const w = window as unknown as Record<string, unknown>;
  if (w.__odStepState) return;
  w.__odStepState = stepSnapshot;
  w.__odStories = () => (latest?.stories ?? []).map((s) => ({ id: s.id, place: s.place, day: s.day, steps: s.steps.length }));
  w.__odStepGo = (i: number) => latest?.moveTo(i);
  // A generated story (the generator's CLI output, read by the test), put in the app's list as a story made in the browser
  // (`mine-...`, core/stories.ts putStory) and opened as Story: the public runtime plays it as any other story.
  w.__odPutStory = (json: Story) => { const s = { ...json, id: json.id.startsWith('mine-') ? json.id : `mine-${json.id}` }; if (!putStory(s)) return null; latest?.onStory(s); return s.id; };
  w.__odTool = (name: 'profile' | 'ask') => { if (name === 'profile') latest?.tools.setProfileOpen(true); else latest?.tools.setAskOpen(true); };
}

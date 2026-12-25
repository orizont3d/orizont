// The output paths as callers of the one gate (core/licence/output-gate.ts licenseGate). Each helper turns what that
// path holds (modules in a place, a story's steps, a layer's manifest line, a share link) into gate sources, asks the
// gate once, and returns its answer; the UI shows `withheld` (components/WithheldNote) and the output carries `credits`.
// Pure (no DOM): tested path by path in outputs.test.ts.
import type { OdModule } from '../module';
import type { Story } from '../stories';
import type { Place } from '../types';
import { licenseGate, type OutputGateResult, type OutputPath, type OutputProfile, type OutputSource } from '@orizont3d/core/licence/output-gate';

/** A place's credit keys as gate sources: the place's own text, license, tier and link, from the credit's own entry. A
 *  credit is never made private by a place source that names it: privacy belongs to the data file (placeDataSources),
 *  so a public source (CC BY night lights) stays public when a private derived file also credits it. A key the place
 *  does not have is a source with no tier (counts as D). */
export function placeSources(place: Pick<Place, 'credits'>, keys: string[]): OutputSource[] {
  return [...new Set(keys)].map((k) => {
    const c = place.credits?.[k];
    return c ? { id: k, text: c.text, license: c.license, tier: c.tier ?? null, url: c.url ?? null } : { id: k, tier: null };
  });
}

/** A place's data files (place.sources keys) as gate sources. A file marked `private` is its own gate source (id
 *  `source:<key>`, named by its credit's text) and is withheld on the public profiles; a public file is its credit. */
export function placeDataSources(place: Pick<Place, 'credits' | 'sources'>, keys: string[]): OutputSource[] {
  return [...new Set(keys)].flatMap((k): OutputSource[] => {
    const s = place.sources?.[k];
    if (!s) return [];
    if (!s.private) return s.credit ? placeSources(place, [s.credit]) : [];
    const c = s.credit ? place.credits?.[s.credit] : undefined;
    return [{ id: `source:${k}`, text: c?.text ?? k, license: c?.license ?? null, tier: c?.tier ?? null, url: c?.url ?? null, private: true }];
  });
}

/** The private data files a module draws (its `requires`), as gate ids. */
const privateFilesOf = (m: OdModule, place: Pick<Place, 'sources'>): string[] => (m.requires ?? []).filter((k) => place.sources?.[k]?.private).map((k) => `source:${k}`);

/** The sources behind these modules in this place: each module's `credits`, plus the private data files it draws. */
export function moduleSources(mods: (OdModule | undefined)[], place: Place): OutputSource[] {
  const ms = mods.filter((m): m is OdModule => !!m);
  return [...placeSources(place, ms.flatMap((m) => m.credits(place))), ...placeDataSources(place, ms.flatMap((m) => (m.requires ?? []).filter((k) => place.sources?.[k]?.private)))];
}

/** The gate for a set of modules in a place, plus which modules carry a withheld source. */
export function gateModules(mods: (OdModule | undefined)[], place: Place, profile: OutputProfile, path: OutputPath): OutputGateResult & { heldModules: string[] } {
  const r = licenseGate(moduleSources(mods, place), profile, path);
  const out = new Set(r.withheld.map((w) => w.source.id));
  const heldModules = mods.filter((m): m is OdModule => !!m && [...m.credits(place), ...privateFilesOf(m, place)].some((k) => out.has(k))).map((m) => m.id);
  return { ...r, heldModules };
}

/** A story's clip: every step's modules in the step's place (and the story's own), the credit keys a step names for
 *  what its effects draw (`step.credits`), plus the effect sources the clip credits (`fx`: credit keys of the story's
 *  place). */
export function gateClip(story: Pick<Story, 'place' | 'modules' | 'steps'>, places: Record<string, Place>, modules: Record<string, OdModule>, profile: OutputProfile, fx: string[] = []): OutputGateResult {
  const src: OutputSource[] = [];
  for (const st of [{ place: story.place, modules: story.modules, credits: undefined as string[] | undefined }, ...story.steps]) {
    const pl = places[st.place ?? story.place];
    if (pl) src.push(...moduleSources((st.modules ?? story.modules ?? []).map((id) => modules[id]), pl), ...placeSources(pl, st.credits ?? []));
  }
  const home = places[story.place];
  if (home && fx.length) src.push(...placeSources(home, fx));
  return licenseGate(src, profile, 'video');
}

/** A share link or an embed: the `m` list of the link loses the modules whose sources the gate withholds (they would
 *  open on the visitor's map), and so does a `story` / `tour` that draws them (the link opens the plain view of the
 *  place instead); the answer says which and why. */
export function gateShareLink(href: string, mods: (OdModule | undefined)[], place: Place, profile: OutputProfile, path: 'share-link' | 'embed' = 'share-link'): OutputGateResult & { href: string; heldModules: string[] } {
  const r = gateModules(mods, place, profile, path);
  if (!r.heldModules.length) return { ...r, href };
  try {
    const u = new URL(href);
    const m = (u.searchParams.get('m') ?? '').split(',').filter((id) => id && !r.heldModules.includes(id));
    if (m.length) u.searchParams.set('m', m.join(',')); else u.searchParams.delete('m');
    if (u.searchParams.has('story') || u.searchParams.has('tour')) {
      if (!u.searchParams.has('place')) u.searchParams.set('place', place.id);
      u.searchParams.delete('story'); u.searchParams.delete('tour');
    }
    return { ...r, href: u.toString() };
  } catch { return { ...r, href }; }
}

/** One layer of a data export by its manifest line (export-selectie, export-qgis). */
export interface LayerLine { id: string; name: string; source: string; license: string; tier?: string; url?: string; nonCommercial?: boolean }
export function gateLayers(layers: LayerLine[], profile: OutputProfile, path: 'data' | 'qgis' = 'data'): OutputGateResult {
  return licenseGate(layers.map((l) => ({ id: l.name || l.id, text: l.source, license: l.license, tier: l.tier ?? null, url: l.url ?? null, ...(l.nonCommercial ? { nonCommercial: true } : {}) })), profile, path);
}

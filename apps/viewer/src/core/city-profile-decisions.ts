// The city profile's open decisions and its module binding, read from the two files the profile step reads too
// (pipeline/cityprofile/decisions.json, module-chapters.json), so a decision changes in one place. Imported only by
// the profile page (a lazy chunk behind ?f=profil): nothing here reaches a visitor without the flag.
import decisionsFile from '../../../../pipeline/cityprofile/decisions.json';
import bindingFile from '../../../../pipeline/cityprofile/module-chapters.json';
import type { Bi, DomainId } from './city-profile';

type Layout = 'spec' | 'city-profile';
interface Decisions {
  name: Bi;
  indicator_list: string;
  /** The null reason not_published is used by the step (the page names any reason it finds). */ null_reason_not_published: boolean;
  /** The TEMPO bold mark shown on the page, or kept in the file only. */ tempo_mark: 'file_only' | 'page';
  layout: Layout;
}

const raw = decisionsFile.decisions;
export const DECISIONS: Decisions = {
  name: raw.name.value,
  indicator_list: raw.indicator_list.value,
  null_reason_not_published: raw.null_reason_not_published.value,
  tempo_mark: raw.tempo_mark.value as Decisions['tempo_mark'],
  layout: raw.layout.value as Layout,
};

const paths = (layout: Layout) => raw.layout.paths[layout];

/** Where the files are read from (the data host, resolved by dataUrl), for the decided layout. */
export const catalogPath = (layout: Layout = DECISIONS.layout) => paths(layout).catalog;
export const profilePath = (place: string, layout: Layout = DECISIONS.layout) => paths(layout).profile.replace('{place}', encodeURIComponent(place));
export const indexPath = (layout: Layout = DECISIONS.layout) => paths(layout).index;

/** M6: the chapter a place binds a module to, 'outside' when it is listed outside the profile, or null when the place
 *  has no binding (the catalog's own links then apply). */
type Binding = { chapters: Partial<Record<DomainId, string[]>>; outside: Record<string, string[]> };
const BINDING = bindingFile.places as Record<string, Binding>;

export function boundChapter(place: string | null, module: string): DomainId | 'outside' | null {
  const b = place ? BINDING[place] : undefined;
  if (!b) return null;
  for (const [d, ms] of Object.entries(b.chapters)) if (ms?.includes(module)) return d as DomainId;
  return Object.values(b.outside).some((ms) => ms.includes(module)) ? 'outside' : null;
}

/** The modules a place binds to one chapter, in the file's order (empty without a binding). */
export function chapterModules(place: string | null, domain: DomainId): string[] {
  const b = place ? BINDING[place] : undefined;
  return b?.chapters[domain] ?? [];
}

/** Whether the "See on the map" link of an indicator's module belongs in this chapter: with a binding, only in the
 *  module's own chapter; without one, wherever the catalog names it (as before M6). */
export function linkHere(place: string | null, module: string, domain: DomainId): boolean {
  const c = boundChapter(place, module);
  return c === null || c === domain;
}

export const hasBinding = (place: string | null) => Boolean(place && BINDING[place]);

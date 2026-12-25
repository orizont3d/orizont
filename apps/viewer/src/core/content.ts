// The authored content that is data, not code: every place.json and every module, every theme.json, every
// preset and every story. Imported dynamically (core/load-content.ts), so it ships as one chunk of its own, loaded in
// parallel with the code before the first render: the entry bundle stays code, and a new place, module, story or theme
// does not change its hash.
import { readableStory } from './reading';
// The one file, not the barrel (core/video-timeline.ts): the barrel tied the start to the Video's drawing chunk
import { paceStory } from './video-timeline/pace-story';
import { attachTracks } from './tracks-attach';
import { withDerivedScales } from './derived-scales';
import { withEntries } from './step-entry';
import type { Place, Theme } from './types';
import type { OdModule } from './module';
import type { ModuleContract } from './module-checks';
import type { Story } from './stories';
import { accessOn, withAccessSources } from './access-flag';
import { pavajOn, withPavajSource } from './pavaj-flag';

// ?f=acces turns on the draft map of what OSM records about access (core/access-flag.ts); off, nothing changes.
const ACCESS = typeof location !== 'undefined' && accessOn(location.search);
// ?m=pavaj adds the paving source (core/pavaj-flag.ts); off, nothing changes.
const PAVAJ = typeof location !== 'undefined' && pavajOn(location.search);
export const placeFiles = Object.fromEntries(Object.entries(import.meta.glob<Place>('../../../../places/*/place.json', { eager: true, import: 'default' })).map(([k, p]) => [k, withPavajSource(withAccessSources(p, ACCESS), PAVAJ)]));
export const moduleFiles = import.meta.glob<OdModule>('../../../../modules/*/index.ts', { eager: true, import: 'default' });
// Each module's contract (modules/<id>/checks.ts, core/module-checks.ts), checked at load (ui/ModuleDataNotice.tsx)
export const contractFiles = import.meta.glob<ModuleContract>('../../../../modules/*/checks.ts', { eager: true, import: 'default' });
export const themeFiles = import.meta.glob<Partial<Theme> & { id: string }>('../../../../themes/*/theme.json', { eager: true, import: 'default' });
export const presetFiles = import.meta.glob<Partial<Theme>>('../../../../themes/*/presets/*.json', { eager: true, import: 'default' });
// Every step at least as long as its subtitle takes to read, and every camera move within the
// clip's speed limits (core/video-timeline.ts paceStory); done here, in the content chunk, so the code stays out
// of the entry and Play, the tour's timer and the export read the same steps.: each step's `entry` as it plays
// first (core/step-entry.ts: a dissolve or a cut lands at once; a story without one comes back as it is).
// On the dev server with ?edit=1 every step carries a camera track the editor can change in place (a build folds this to false).
const EDITOR = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('edit') === '1';
// The proposals are never in the public build, whatever the link says (the constant drops the glob)
const proposedAccess = import.meta.env.VITE_PUBLIC !== '1' && ACCESS ? import.meta.glob<Story>('../../../../stories/proposed/acces-*.proposed.json', { eager: true, import: 'default' }) : {};
/** One story file as the app reads it (the pacing, the readable texts, the entries, the tracks): also applied to the
 *  private stories (core/content-private.ts) so they play exactly like the public ones. */
export const prepareStory = (s: Story): Story => attachTracks(paceStory(readableStory(withEntries(withDerivedScales(s)))), EDITOR);
/** The published story files as written, before prepareStory (keyed by story id), for the story page's format
 *  (@od/story-scene/format.ts reads the file as the examples' build does, not the app's paced story). The same JSON
 *  modules as storyFiles: no bytes more. */
export const storySourceFiles: Record<string, Story> = Object.fromEntries(Object.values(import.meta.glob<Story>('../../../../stories/*.json', { eager: true, import: 'default' })).map((s) => [s.id, s]));
export const storyFiles: Record<string, Story> = Object.fromEntries(Object.entries({ ...import.meta.glob<Story>('../../../../stories/*.json', { eager: true, import: 'default' }), ...proposedAccess }).map(([k, s]) => [k, prepareStory(s)]));

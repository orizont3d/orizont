// The lazy chunk of the "Another story" button of a point (app/loc-view.tsx; flags `loc` and `generator`). The
// generator's inputs from what the app already has (the modules, the layout templates), then gen-loc.ts. In the public
// bundle the registry holds only the shipped modules already (scripts/public-allow-plugin.ts), and the button's import
// is dead code there (VITE_PUBLIC), so this chunk is not emitted at all. Nothing is written, nothing is fetched.
import { moduleFiles } from '../content';
import { modules } from '../modules';
import { layoutsOf, shippedOnly } from './gen-input';
import { locGenerate, type LocGenInput, type LocGenResult } from './gen-loc';

const layoutFiles = import.meta.glob<{ story?: Record<string, unknown>; step: Record<string, unknown> }>('../../../../../tools/story-templates/layouts/*.json', { eager: true, import: 'default' });
const byName = (files: Record<string, unknown>, re: RegExp) => Object.fromEntries(Object.entries(files).flatMap(([k, v]) => { const m = re.exec(k); return m ? [[m[1], v]] : []; }));

/** The ids of modules/<id>/index.ts: the public modules. */
const publicIds = new Set(Object.keys(byName(moduleFiles, /\/modules\/([^/]+)\/index\.ts$/)));

/** One alternative story of a point, from its tour input (the same figures the First tour reads). */
export function anotherStory(input: Omit<LocGenInput, 'modules' | 'layouts' | 'readOn'> & { readOn?: string }): LocGenResult {
  return locGenerate({
    ...input, modules: shippedOnly(modules, publicIds),
    layouts: layoutsOf(byName(layoutFiles, /\/layouts\/([^/]+)\.json$/) as Parameters<typeof layoutsOf>[0]),
    readOn: input.readOn ?? new Date().toISOString().slice(0, 10),
  });
}

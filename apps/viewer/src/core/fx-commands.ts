// The Tune panel's edits as COMMANDS: every change of an effect parameter is a `tune.set` command (catalog.ts) with do
// / undo, run through the shared CommandBus: one history, one Ctrl+Z, and a slider dragged becomes one step (the merge
// key is the parameter's path). No second undo system here. Also the command search (Cmd+K): the catalog's commands
// the viewer can run, and one "Open effect" per family.
import type { Command } from '@orizont3d/core/commands/bus';
import { COMMANDS, commandInfo } from '@orizont3d/core/commands/catalog';
import type { FxFamily } from './fx/params';
import type { Lang } from './types';

/** Sets one effect parameter; undo puts back the value the edits had before (undefined = back to the theme's). */
export function fxSetCommand(o: { path: string; value: unknown; prev: unknown; family?: Pick<FxFamily, 'id' | 'label'>; paramLabel?: string; apply: (path: string, value: unknown) => void }): Command {
  const what = o.family ? `${o.family.label}: ${o.paramLabel ?? o.path}` : o.path;
  const info = commandInfo('tune.set')!;
  return {
    id: info.id,
    label: `Tune ${what}`,
    description: `${info.description ?? info.label} Sets ${o.path} to ${JSON.stringify(o.value)}.`,
    key: `tune.set:${o.path}`,
    do: () => o.apply(o.path, o.value),
    undo: () => o.apply(o.path, o.prev),
  };
}

/** The panel's runner when no bus is given (tests, a page without one): the command runs, nothing is recorded. */
export const runNow = (c: Command): void => c.do();

export interface PaletteEntry { id: string; label: string; description: string; run: () => void }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** What Cmd+K lists for a query: the catalog's commands that have a runner here (`runners` by command id), then one
 *  "Open effect: <family>" per matching family (opening Tune on it). Every word must match; at most `limit` lines. */
export function searchCommands(query: string, o: { lang: Lang; families: readonly FxFamily[]; runners: Record<string, () => void>; openEffect: (familyId: string) => void; limit?: number }): PaletteEntry[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hit = (text: string) => { const t = norm(text); return words.every((w) => t.includes(w)); };
  const verb = o.lang === 'ro' ? 'Deschide efectul' : 'Open effect';
  const fromCatalog = COMMANDS.filter((c) => o.runners[c.id] && hit(`${c.id} ${c.label} ${c.description ?? ''}`))
    .map((c) => ({ id: c.id, label: c.label, description: c.description ?? '', run: o.runners[c.id] }));
  const effects = o.families.filter((f) => hit(`${f.label} ${f.id} ${f.params.map((p) => p.label).join(' ')}`))
    .map((f) => ({ id: `fx.open:${f.id}`, label: `${verb}: ${f.label}`, description: f.params.map((p) => p.label).join(', '), run: () => o.openEffect(f.id) }));
  return [...fromCatalog, ...effects].slice(0, o.limit ?? 8);
}

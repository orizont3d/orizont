// The adopted tools offered, one line each. Every line is a dynamic import: without its flag in `?f=`, nothing of
// the tool's folder is fetched (checked by registry.test.ts and scripts/check-adopt-lazy.mjs on the build).
import type { ToolEntry } from './host-types';

/** A line of the registry. */
export type RegistryEntry = ToolEntry;

const entries: RegistryEntry[] = [];

/** The tools offered now, in the order of the toolbar. Lives as one array: `registerTools` changes it in place, so
 *  whoever holds it sees the tools a private build added (it adds them before the viewer's entry runs). */
export const registry: readonly RegistryEntry[] = entries;

/** The flags of `registry`, in its order (changed in place by `registerTools`, like `registry`). */
export const knownFlags: string[] = entries.map((e) => e.flag);

/** Short names in the link for tools whose folder name is English (a private build adds its own). The canonical name is
 *  what the link keeps after a rewrite. */
export const flagAliases: Record<string, string> = {};

const publicEntries: RegistryEntry[] = [];

/** The toolbar's order last given (registerTools): kept, so the lines come out in that order whichever registration runs first. */
let lastOrder: readonly string[] = [];

/** Adds tools to the registry. `order` is the full order of the toolbar (every flag, public and added): entries are
 *  placed by it, and a flag it does not name goes last. The last registration of a flag wins; a missing entry
 *  registers nothing. Without `order`, the last order given is kept. */
export function registerTools(added: readonly RegistryEntry[], aliases: Readonly<Record<string, string>> = {}, order: readonly string[] = lastOrder): void {
  lastOrder = order;
  const byFlag = new Map<string, RegistryEntry>([...entries, ...added].map((e) => [e.flag, e]));
  const rank = (f: string) => { const i = order.indexOf(f); return i < 0 ? order.length : i; };
  const next = [...byFlag.values()].sort((a, b) => rank(a.flag) - rank(b.flag));
  entries.splice(0, entries.length, ...next);
  knownFlags.splice(0, knownFlags.length, ...entries.map((e) => e.flag));
  Object.assign(flagAliases, aliases);
}

export function registerBaseTools(base: readonly RegistryEntry[]): void {
  publicEntries.splice(0, publicEntries.length, ...base);
  registerTools(base);
}

/** Back to the public tools only (for the tests). */
export function resetTools(): void {
  entries.splice(0, entries.length, ...publicEntries);
  knownFlags.splice(0, knownFlags.length, ...entries.map((e) => e.flag));
  for (const k of Object.keys(flagAliases)) delete flagAliases[k];
  lastOrder = [];
}

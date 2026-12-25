// Every module in ../../../../modules: filled from the content chunk (fillModules, called by loadContent before the first
// render, as the places and themes), so their layers, legends and texts stay out of the entry.
import type { OdModule } from './module';
import type { ModuleContract } from './module-checks';

/** Filled by fillModules; the container keeps its identity. */
export const modules: Record<string, OdModule> = {};

export function fillModules(files: Record<string, OdModule>) {
  for (const m of Object.values(files)) modules[m.id] = m;
}

/** Each module's contract, by module id (modules/<id>/checks.ts). */
export const contracts: Record<string, ModuleContract> = {};

export function fillContracts(files: Record<string, ModuleContract>) {
  for (const c of Object.values(files)) if (c?.module) contracts[c.module] = c;
}

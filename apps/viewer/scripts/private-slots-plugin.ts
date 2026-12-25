// The virtual modules of the private pieces' registration (src/core/private-slots.ts).
// - `virtual:od-private`: everything the full app registers, imported first by its entries
//    (src/main.tsx, src/test-setup.ts);
//    the tools' host, the private content, the base tools), imported first by src/main-core.tsx and on demand by
//    src/core/private-slots.ts for a page whose entry registered nothing.
// Each one is its file when that file exists and the build is not the public one, and an empty module otherwise: the
// public build, and the public repository, which has no such file. Nothing else changes.
// Typed loosely and importing nothing of Vite: vite.config.ts loads this file through Node before any alias exists.
import { existsSync } from 'node:fs';

export const PRIVATE_ID = 'virtual:od-private';
export const PRIVATE_CORE_ID = 'virtual:od-private-core';
const EMPTY = '\0od-private-empty';

/** The registration files (absolute) for the two ids, or null for the empty module (the public build). */
export type PrivateFiles = { full: string; core: string } | null;

export function privateSlots(files: PrivateFiles): { name: string; enforce: 'pre'; resolveId(id: string): string | null; load(id: string): string | null } {
  const fileOf = (id: string) => (id === PRIVATE_ID ? files?.full : files?.core);
  return {
    name: 'od-private-slots',
    enforce: 'pre',
    resolveId: (id) => {
      if (id !== PRIVATE_ID && id !== PRIVATE_CORE_ID) return null;
      const file = fileOf(id);
      return file && existsSync(file) ? file : EMPTY;
    },
    load: (id) => (id === EMPTY ? '// the public build: no private piece is registered (src/core/private-slots.ts)\nexport {};\n' : null),
  };
}

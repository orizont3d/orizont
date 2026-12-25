// The tuning panel's parameter kinds and their small constructors, shared by the families in ./families/ (one file
// per family, so lanes add or change one without touching the others).

export type FxParam =
  | { path: string; label: string; kind: 'number'; min: number; max: number; step: number }
  | { path: string; label: string; kind: 'color' }
  | { path: string; label: string; kind: 'boolean' }
  | { path: string; label: string; kind: 'select'; options: string[] }
  | { path: string; label: string; kind: 'text' };

export interface FxFamily { id: string; label: string; params: FxParam[] }

export const n = (path: string, label: string, min: number, max: number, step: number): FxParam => ({ path, label, kind: 'number', min, max, step });
export const c = (path: string, label: string): FxParam => ({ path, label, kind: 'color' });
export const b = (path: string, label: string): FxParam => ({ path, label, kind: 'boolean' });
export const sel = (path: string, label: string, options: string[]): FxParam => ({ path, label, kind: 'select', options });
export const txt = (path: string, label: string): FxParam => ({ path, label, kind: 'text' });

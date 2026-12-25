// The place sources a drawn look reads (map/drawn-scene.ts setDrawnSources loads them; the data budget counts them,
// scripts/data-budget-lib.ts): a sheet's own strokes, marks and mass when the look names them ('none' = none of that
// kind), else today's buildings (no sheet's strokes or mass) and today's trees (no sheet's marks). Pure.
export interface DrawnSourcesLook { strokesFrom?: string; marksFrom?: string; buildingsFrom?: string }

export function drawnSourceIds(look: DrawnSourcesLook): { own: string[]; buildings: boolean; trees: boolean } {
  const own = [look.strokesFrom, look.marksFrom, look.buildingsFrom].filter((id): id is string => !!id && id !== 'none');
  return { own, buildings: !look.buildingsFrom && !look.strokesFrom, trees: !look.marksFrom };
}

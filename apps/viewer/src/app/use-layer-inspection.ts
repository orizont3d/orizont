import { useMemo } from 'react';
import { type OdModule, type Row } from '../core/module';
import { type Story } from '../core/stories';
import { clipLabels, subunitLabels, subunitValues, unitTableSpec, useSubunits } from '../core/subunits';
import { decades } from '../core/year-scrub';
import { slopeSeries } from '../core/chart-forms';
import type { Lang } from '../core/types';


/** The layer the inspector shows (the one picked in the layer stack, else the last one turned on) and what is
 *  derived from it: its value per neighborhood (the ranking, the labels on the map, the table, the slope chart) and
 *  the decades of its building years. */
export function useLayerInspection({ active, inspectId, subunits, lang, story, rows }: { active: OdModule[]; inspectId: string | undefined; subunits: ReturnType<typeof useSubunits>; lang: Lang; story: Story | null | undefined; rows: Record<string, Row[]> }) {
  const inspected = active.find((m) => m.id === inspectId) ?? [...active].reverse().find((m) => !m.helper) ?? active[active.length - 1];
  const ranking = useMemo(() => (inspected ? subunitValues(inspected, subunits, lang) : []), [inspected, subunits, lang]);
  // Form 3 of the chart study: the inspected module's two moments per neighbourhood, when it names them.
  const slope = useMemo(() => {
    const sl = inspected?.slope, st = subunits?.stats?.subunits;
    if (!sl || !st) return null;
    const units = Object.values(st).map((u) => ({ name: u.name, from: u.metrics[sl.from] ?? null, to: u.metrics[sl.to] ?? null }));
    return slopeSeries(`slope-${inspected!.id}`, sl.label, sl.moments, units, sl.unit);
  }, [inspected, subunits]);
  const unitTable = useMemo(() => (inspected ? unitTableSpec(inspected, subunits) : null), [inspected, subunits]);
  const labels = useMemo(() => subunitLabels(subunits?.units ?? [], ranking), [subunits, ranking]);
  // In the export the metric only where the story asks for it (core/subunits.ts clipLabels).
  const exportLabels = useMemo(() => clipLabels(subunits?.units ?? [], ranking, story), [subunits, ranking, story]);
  // The decades of the inspected layer's building years, in view (only for epochs that are build years).
  // eslint-disable-next-line react/purity -- today's year, read once per inspected layer
  const yearDecades = useMemo(() => (inspected?.epochs?.field === 'year' ? decades(rows[inspected.id] ?? [], new Date().getFullYear()) : null), [inspected, rows]);
  return { inspected, ranking, slope, unitTable, labels, exportLabels, yearDecades };
}

// The map's side of core/circle-empty.ts: the fill of the cities' proportional circles takes the step's share of its own opacity
// (the outline and the labels stay); the layer's own value back when the step has none.
import type { Map as MLMap } from 'maplibre-gl';
import { onCircleFill, onCircleOthers, onCircleScale, onCircleWarm, onOwnLabelsHidden } from '../core/circle-empty';
import { readCardColors } from '../ui/draw-cards';
import { warmInkFor } from '@orizont3d/data/text-marks';
import { strokeExpr } from '../../../../modules/bani-orase/index';
import { perResidentRadiusExpr } from '../core/budget-radius';

/** The radius of the cities' circles at the step's share `k` of their size (null: the whole size): lei per resident a year. */
export const citiesRadiusExpr = (k: number | null) => (k === null ? perResidentRadiusExpr() : ['*', k, perResidentRadiusExpr()]);

/** The circle layers that empty, with their own fill opacity (modules/bani-orase). */
export const EMPTYING: Record<string, number> = { 'od:bani-orase-cerc': 0.9 };
export function wireCircleFill(m: MLMap) {
  // Two channels, the fill's share ("Where it went") and the other cities' share (Cluj-Napoca and Florești first)
  let fill: number | null = null, rest: number | null = null, hidden = false, uatOpacity: unknown;
  const first = ['any', ['get', 'is_place'], ['get', 'reference']];
  const apply = () => {
    if (!m.getStyle()) return;
    for (const [id, base] of Object.entries(EMPTYING)) {
      if (!m.getLayer(id)) continue;
      const f = base * (fill ?? 1);
      m.setPaintProperty(id, 'circle-opacity', rest === null ? f : ['case', first, f, f * rest] as never);
      m.setPaintProperty(id, 'circle-stroke-opacity', rest === null ? 1 : ['case', first, 1, rest] as never);
    }
    if (m.getLayer('od:bani-orase-nume')) m.setPaintProperty('od:bani-orase-nume', 'text-opacity', hidden ? 0 : rest === null ? 1 : ['case', first, 1, rest] as never);
    if (m.getLayer('od:bani-orase-reper-nume')) m.setPaintProperty('od:bani-orase-reper-nume', 'text-opacity', hidden ? 0 : 1);
    // The UAT names
    // step back too while the clip draws the cities' labels itself, their own opacity back after
    if (m.getLayer('od:limite-uat-nume')) {
      if (uatOpacity === undefined) uatOpacity = m.getPaintProperty('od:limite-uat-nume', 'text-opacity') ?? 1;
      m.setPaintProperty('od:limite-uat-nume', 'text-opacity', (hidden ? 0 : uatOpacity) as never);
    }
  };
  // The circles at a share of their size (the tall formats, core/format-cams.ts)
  // The layer's own
  // radius, lei per resident a year (modules/bani-orase, core/budget-radius.ts perResidentRadiusExpr), times the step's share k
  onCircleScale((k) => { if (m.getStyle() && m.getLayer('od:bani-orase-cerc')) m.setPaintProperty('od:bani-orase-cerc', 'circle-radius', citiesRadiusExpr(k) as never); });
  // 18:24: the outlines toward the theme's warm accent ("Where it went"), their own colors back elsewhere
  onCircleWarm((k) => {
    if (!m.getStyle() || !m.getLayer('od:bani-orase-cerc')) return;
    let warm = '#9a3412';
    try { const c = readCardColors(); warm = c.warm?.ink || warmInkFor(c.panel).ink; } catch { /* no page styles: the light theme's warm */ }
    m.setPaintProperty('od:bani-orase-cerc', 'circle-stroke-color', strokeExpr(k === null ? null : { color: warm, k }) as never);
  });
  onOwnLabelsHidden((v) => { hidden = v; apply(); });
  // a label layer added after the step began (a module loaded late) takes the step's state too
  m.on('styledata', () => { if (hidden) apply(); });
  onCircleFill((v) => { fill = v; apply(); });
  onCircleOthers((v) => { rest = v; apply(); });
}

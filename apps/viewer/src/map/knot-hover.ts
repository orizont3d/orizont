// The knot outlines answer the shared hover (core/knots.ts): the pointer over an outline lights its bar and row, and
// a bar or row lights its outline (feature-state `hover` on the place's knots source).
import type { Map as MLMap } from 'maplibre-gl';
import { hoverKnot, knotPanelOpen, onKnotHover } from '../core/knots';

const LAYER = 'od:servicii-noduri';

export function linkKnotHover(m: MLMap, placeId: () => string): void {
  let lit: number | null = null;
  const source = () => `${placeId()}/knots`;
  m.on('mousemove', LAYER, (e) => {
    if (!knotPanelOpen()) return;
    const id = e.features?.[0]?.id;
    hoverKnot(typeof id === 'number' ? id : null);
    m.getCanvas().style.cursor = 'pointer';
  });
  m.on('mouseleave', LAYER, () => { hoverKnot(null); m.getCanvas().style.cursor = ''; });
  onKnotHover((id) => {
    if (!m.getSource(source())) { lit = null; return; }
    if (lit !== null) m.setFeatureState({ source: source(), id: lit }, { hover: false });
    lit = id;
    if (id !== null) m.setFeatureState({ source: source(), id }, { hover: true });
  });
}

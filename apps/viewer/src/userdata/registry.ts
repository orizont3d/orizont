// The session registry of the person's layers (not the `modules` registry, which fills from modules/*/index.ts): the
// same kind of contract (a legend, a list view) beside it, without touching the 68 modules. Lives in memory only;
// closing the tab forgets everything unless the person asks otherwise: "Keep on this device" marks a layer `kept`.
import { autoStyle, type AutoStyle } from './style-auto';
import type { UserSource } from '@orizont3d/core/userdata/source';
import type { Bbox, FeatureCollection, ParsedLayer } from '@orizont3d/core/userdata/types';

export interface UserLayer {
  id: string;
  parsed: ParsedLayer;
  source: UserSource;
  data: FeatureCollection;
  styleField: string | null;
  style: AutoStyle;
  visible: boolean;
  /** The key of its copy in this browser's IndexedDB (keep.ts), or null: in memory for this visit only. */
  kept: string | null;
}

type Listener = () => void;
let layers: UserLayer[] = [];
const listeners = new Set<Listener>();
const emit = () => { layers = [...layers]; listeners.forEach((l) => l()); };

export const subscribe = (l: Listener) => { listeners.add(l); return () => listeners.delete(l); };
export const getLayers = () => layers;

export function addLayer(parsed: ParsedLayer, source: UserSource, kept: string | null = null): UserLayer {
  const id = `u${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  const layer: UserLayer = { id, parsed, source, data: { type: 'FeatureCollection', features: parsed.features }, styleField: null, style: autoStyle(parsed.features, parsed.fields, null), visible: true, kept };
  layers = [...layers, layer]; emit();
  return layer;
}
export function removeLayer(id: string) { layers = layers.filter((l) => l.id !== id); emit(); }
export function patchLayer(id: string, p: Partial<Pick<UserLayer, 'visible' | 'styleField'>>) {
  layers = layers.map((l) => (l.id !== id ? l : { ...l, ...p, style: p.styleField !== undefined ? autoStyle(l.parsed.features, l.parsed.fields, p.styleField) : l.style }));
  emit();
}
export function setKept(id: string, kept: string | null) { layers = layers.map((l) => (l.id !== id ? l : { ...l, kept })); emit(); }
export function clearLayers() { layers = []; emit(); }
export const bboxOfLayer = (l: UserLayer): Bbox | null => l.parsed.bbox;

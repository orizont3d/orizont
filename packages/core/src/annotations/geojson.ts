// GeoJSON in and out. Import is all or nothing: one invalid feature rejects the file, with the reason per feature.
import { LIMITS, KINDS, PALETTE, WIDTHS, WIDTH_PX, cleanText, geometryError, makeAnnotation, totalVertices } from './model';
import type { Annotation, AnnotationCollection, AnnotationGeometry, ColorKey, Kind, Width } from './model';

export type ImportResult = { ok: true; features: Annotation[] } | { ok: false; errors: string[] };

/** Export: a FeatureCollection with the app's properties plus simplestyle keys (stroke, fill, title) so QGIS and geojson.io show the colors. */
export function toGeoJSON(list: Annotation[]): AnnotationCollection & { features: Array<Annotation & { properties: Annotation['properties'] & Record<string, unknown> }> } {
  return {
    type: 'FeatureCollection',
    features: list.map((a) => {
      const hex = PALETTE[a.properties.color];
      return {
        ...a,
        properties: {
          ...a.properties,
          title: a.properties.label, description: a.properties.note,
          stroke: hex, 'stroke-width': WIDTH_PX[a.properties.width], 'stroke-opacity': 1,
          ...(a.properties.kind === 'area' ? { fill: hex, 'fill-opacity': 0.25 } : {}),
          ...(a.properties.kind === 'marker' || a.properties.kind === 'text' ? { 'marker-color': hex } : {}),
        },
      };
    }),
  };
}
export const toJSONString = (list: Annotation[]) => JSON.stringify(toGeoJSON(list), null, 2);

function kindOf(geom: unknown, props: Record<string, unknown>): Kind | null {
  const t = (geom as { type?: unknown } | null)?.type;
  const asked = props.kind;
  if (typeof asked === 'string' && (KINDS as string[]).includes(asked)) return asked as Kind;
  if (t === 'Point') return props.label || props.title ? 'text' : 'marker';
  if (t === 'LineString') return 'line';
  if (t === 'Polygon') return 'area';
  return null;
}

/** Parses and validates GeoJSON text (or an already parsed value). Other geometry types, bad coordinates and over-size input are rejected. */
export function fromGeoJSON(input: string | unknown, existing: Annotation[] = []): ImportResult {
  let data: unknown = input;
  if (typeof input === 'string') {
    if (new TextEncoder().encode(input).length > LIMITS.importBytes) return { ok: false, errors: [`file larger than ${LIMITS.importBytes / 1_000_000} MB`] };
    try { data = JSON.parse(input); } catch { return { ok: false, errors: ['not valid JSON'] }; }
  }
  const d = data as { type?: unknown; features?: unknown; geometry?: unknown; properties?: unknown } | null;
  let raw: unknown[];
  if (d && d.type === 'FeatureCollection' && Array.isArray(d.features)) raw = d.features;
  else if (d && d.type === 'Feature') raw = [d];
  else return { ok: false, errors: ['expected a GeoJSON FeatureCollection or Feature'] };
  if (raw.length === 0) return { ok: false, errors: ['no features'] };
  if (raw.length + existing.length > LIMITS.features) return { ok: false, errors: [`more than ${LIMITS.features} annotations`] };

  const errors: string[] = [];
  const out: Annotation[] = [];
  const used = new Set(existing.map((a) => a.id));
  raw.forEach((f, i) => {
    const n = i + 1;
    const feat = f as { type?: unknown; geometry?: unknown; properties?: unknown; id?: unknown } | null;
    if (!feat || feat.type !== 'Feature') { errors.push(`feature ${n}: not a Feature`); return; }
    const props = feat.properties && typeof feat.properties === 'object' && !Array.isArray(feat.properties) ? (feat.properties as Record<string, unknown>) : {};
    const kind = kindOf(feat.geometry, props);
    if (!kind) { errors.push(`feature ${n}: unsupported geometry ${String((feat.geometry as { type?: unknown } | null)?.type)} (Point, LineString, Polygon only)`); return; }
    const err = geometryError(kind, feat.geometry);
    if (err) { errors.push(`feature ${n}: ${err}`); return; }
    const label = cleanText(props.label ?? props.title, LIMITS.label + 1);
    const note = cleanText(props.note ?? props.description, LIMITS.note + 1);
    if (Array.from(label).length > LIMITS.label || Array.from(note).length > LIMITS.note) { errors.push(`feature ${n}: text longer than ${LIMITS.label} / ${LIMITS.note} characters`); return; }
    const color = typeof props.color === 'string' && props.color in PALETTE ? (props.color as ColorKey) : undefined;
    const width = typeof props.width === 'string' && (WIDTHS as string[]).includes(props.width) ? (props.width as Width) : undefined;
    let id = typeof props.id === 'string' ? props.id : typeof feat.id === 'string' ? feat.id : '';
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || used.has(id)) id = '';
    const a = id ? makeAnnotation(kind, feat.geometry as AnnotationGeometry, { color, width, label, note }, id) : makeAnnotation(kind, feat.geometry as AnnotationGeometry, { color, width, label, note });
    used.add(a.id);
    out.push(a);
  });
  if (errors.length) return { ok: false, errors: errors.slice(0, 20) };
  if (totalVertices(out) + totalVertices(existing) > LIMITS.verticesTotal) return { ok: false, errors: [`more than ${LIMITS.verticesTotal} points in total`] };
  return { ok: true, features: out };
}

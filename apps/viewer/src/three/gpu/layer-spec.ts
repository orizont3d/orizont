import type { SplatEntry, UpAxis } from '../../core/splats';
import { splatFormat } from '../../core/splats';

export type LayerKind = '3dtiles' | 'splat';
export type Tier = 'A' | 'B' | 'C' | 'D';

export interface Provenance {
  /** Who made or publishes the data (a person, an institution, "own capture"). */
  source: string;
  /** Where it was found (a landing page; the data URL is `url`). */
  link?: string;
  /** When it was captured or published (ISO date), when known. */
  captured?: string;
  /** When it was read for this project (ISO date). */
  retrieved?: string;
}

export interface LayerLicense {
  /** The license by name or SPDX id ("CC-BY-4.0", "ODbL-1.0", "written permission: ..."). */
  name: string;
  tier: Tier;
  /** The attribution to show on the map, when the license asks for one. */
  attribution?: string;
}

export interface GpuLayerSpec {
  id: string;
  kind: LayerKind;
  /** https, a path on this site's data host (`/data/...`), or http on localhost (the dev server); a link carrying a
   *  key (key=, token=, access_token=) is refused. */
  url: string;
  /** Where the layer stands (degrees, meters above the ellipsoid); a splat needs it, a 3D Tiles set has its own. */
  anchor?: { lon: number; lat: number; height?: number };
  /** A splat's pose: which axis is up, heading (degrees clockwise from north), scale, offset east / north / up (m). */
  pose?: { up?: UpAxis; heading?: number; scale?: number; offset?: [number, number, number] };
  provenance: Provenance;
  license: LayerLicense;
  /** A link preview: drawn with "license not confirmed", never in the commercial build. */
  preview?: boolean;
}

const URL_OK = /^(https:\/\/|\/(?!\/)|http:\/\/(localhost|127\.0\.0\.1)[:/])/;
const KEY_IN_URL = /[?&](key|api_key|apikey|token|access_token|sig|signature)=/i;

/** The problems of a spec, in plain words; empty when it can be drawn. `commercial`: the commercial build. */
export function validateLayerSpec(s: Partial<GpuLayerSpec> | null | undefined, opts: { commercial?: boolean } = {}): string[] {
  const out: string[] = [];
  if (!s || typeof s !== 'object') return ['not a layer'];
  if (!s.id || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(s.id)) out.push('id: lowercase letters, digits and dashes');
  if (s.kind !== '3dtiles' && s.kind !== 'splat') out.push('kind: 3dtiles or splat');
  if (typeof s.url !== 'string' || !URL_OK.test(s.url)) out.push('url: an https link (or the data host, or localhost)');
  else if (KEY_IN_URL.test(s.url)) out.push('url: a key in the link is refused (keys stay out of links)');
  else if (s.kind === 'splat' && !splatFormat(s.url)) out.push('url: a .spz, .splat, .ply or .ksplat file');
  else if (s.kind === '3dtiles' && !/\.json([?#]|$)/i.test(s.url)) out.push('url: a tileset .json');
  const a = s.anchor;
  if (a && !(Number.isFinite(a.lon) && Number.isFinite(a.lat) && Math.abs(a.lon) <= 180 && Math.abs(a.lat) <= 90)) out.push('anchor: lon -180..180, lat -90..90');
  if (s.kind === 'splat' && !a) out.push('anchor: a splat needs its place on the map');
  if (!s.provenance?.source?.trim()) out.push('provenance.source: who made or publishes it');
  const l = s.license;
  if (!l?.name?.trim()) out.push('license.name: the license');
  if (!l || !['A', 'B', 'C', 'D'].includes(l.tier)) out.push('license.tier: A, B, C or D');
  else {
    if (l.tier === 'D' && !s.preview) out.push('license.tier D: not drawn (license not confirmed), only as a link preview');
    if (opts.commercial && (l.tier === 'B' || l.tier === 'D' || s.preview)) out.push(`license.tier ${l.tier}${s.preview ? ' (preview)' : ''}: not in the commercial build`);
  }
  return out;
}

export function splatSpec(e: SplatEntry, href = e.url): GpuLayerSpec {
  const preview = e.id === 'link-preview';
  return {
    id: `splat-${e.id}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 64),
    kind: 'splat', url: href, anchor: { lon: e.lon, lat: e.lat }, pose: e.pose,
    provenance: preview ? { source: 'the host of the link' } : { source: 'own capture', captured: e.captured || undefined },
    license: preview
      ? { name: 'not confirmed (the host\'s)', tier: 'D' }
      : { name: e.permission ? `written permission: ${e.permission}` : `own capture of a public domain work${e.work ? ` (${e.work.author})` : ''}`, tier: 'A' },
    preview: preview || undefined,
  };
}

/** A 3D Tiles set from the link: `?f=tiles3d&tiles=<https .json>&tiles-source=<who>&tiles-license=<name>&tiles-tier=A`
 *  (optional `&tiles-link=`, `&tiles-attribution=`, `&tiles-at=lon,lat[,lift]`: where to stand the set, for one
 *  without a georeference or to see a far one in the city). Null without a url; it still goes through validateLayerSpec. */
export function tilesSpecFromQuery(search: string): GpuLayerSpec | null {
  const q = new URLSearchParams(search);
  const url = q.get('tiles');
  if (!url) return null;
  const tier = (q.get('tiles-tier') ?? '').toUpperCase() as Tier;
  const at = q.get('tiles-at')?.split(',').map(Number);
  const anchor = at && (at.length === 2 || at.length === 3) && at.every(Number.isFinite) ? { lon: at[0], lat: at[1], height: at[2] } : undefined;
  return {
    id: 'tiles-link', kind: '3dtiles', url, anchor,
    // A set whose license is not confirmed (tier D) is a preview, as the `?splat=` link: shown with the warning.
    preview: tier === 'D' || undefined,
    provenance: { source: q.get('tiles-source') ?? '', link: q.get('tiles-link') ?? undefined },
    license: { name: q.get('tiles-license') ?? '', tier, attribution: q.get('tiles-attribution') ?? undefined },
  };
}

/** The overlay's layer flags in the link (`?f=tiles3d`, `?f=splat-gpu`, several as `?f=a,b`), as core/flagged-modules. */
export function gpuLayerFlags(search: string): { tiles3d: boolean; splatGpu: boolean } {
  const asked = new Set(new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).map((s) => s.trim().toLowerCase()));
  return { tiles3d: asked.has('tiles3d'), splatGpu: asked.has('splat-gpu') };
}

/** The line under the map for a layer: its source and license, and the tier. */
export const creditLine = (s: GpuLayerSpec) =>
  `${s.license.attribution ?? s.provenance.source} · ${s.license.name} · tier ${s.license.tier}${s.preview ? ' · preview, license not confirmed' : ''}`;

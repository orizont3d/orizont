import { sourceDate, sourceDateText, type Manifest, type Series } from '@orizont3d/data/manifest';
import type { OdModule } from './module';
import { creditNotice } from './profile';
import type { Lang, Place } from './types';

export interface ReportSection {
  id: string;
  title: string;
  question: string;
  count: string | null;
  /** The weakest `with_*_pct` stat: how much of the layer has its attributes filled in. */
  completeness: number | null;
  series: Series[];
  source: string | null;
  notice: string | null;
}

/** The layers on the map, in their order; with none on, every offered layer that has data in the manifest. */
export function reportModules(active: string[], offered: OdModule[], manifest: Manifest | null): OdModule[] {
  if (active.length) return active.map((id) => offered.find((m) => m.id === id)).filter((m): m is OdModule => !!m);
  return offered.filter((m) => (manifest?.[m.requires[0]]?.count ?? 0) > 0);
}

export function reportSections(mods: OdModule[], place: Place, manifest: Manifest | null, lang: Lang): ReportSection[] {
  const num = (v: number) => v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US');
  return mods.map((m) => {
    const e = manifest?.[m.requires[0]];
    const pcts = e ? Object.entries(e.stats).filter(([k, v]) => k.startsWith('with_') && k.endsWith('_pct') && typeof v === 'number').map(([, v]) => v as number) : [];
    const notices = m.credits(place).map((k) => place.credits[k]).filter(Boolean).map((c) => creditNotice(c, lang)).filter((n): n is string => !!n);
    return {
      id: m.id,
      title: m.title[lang],
      question: m.question[lang],
      count: e ? num(e.count) : null,
      completeness: pcts.length ? Math.round(Math.min(...pcts)) : null,
      series: e?.series ?? [],
      // An entry without an extraction date (the backfill writes null, null over wrong) names no date, and no longer
      // throws
      source: e ? `${e.source} (${e.license})${(() => { const d = sourceDate(e, lang); return d ? `, ${sourceDateText(d, lang, lang === 'ro' ? 'extras' : 'extracted', true)}` : ''; })()}` : null,
      notice: notices[0] ?? null,
    };
  });
}

/** The map as captured for the report: its camera and on-screen width (for the scale bar, as a share of the image), the
 *  clock ('YYYY-MM-DDTHH:MM' of the place, or none = now), the place's time zone, who drew it, the projection. */
export interface ReportCapture { cam: { lng: number; lat: number; zoom: number; bearing: number; pitch: number }; mapWidth: number; clock?: string; timeZone: string; drawnBy?: string; projection: string }

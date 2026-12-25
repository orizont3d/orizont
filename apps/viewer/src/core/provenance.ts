// The provenance card of a layer (N1): where its data comes from and on what terms (tier A/B/C/D), when it was
// extracted, how much of it is known here, what it cannot tell, and whether it is a model. The same card goes into the
// inspector's Source tab and, as text, into the clip cartouche (M7).
import type { OdModule } from './module';
import type { Credit, Lang, Place } from './types';

export type Tier = 'A' | 'B' | 'C' | 'D';
const TIER: Record<Tier, Record<Lang, string>> = {
  A: { ro: 'A - date deschise', en: 'A - open data' },
  B: { ro: 'B - uz necomercial, cu acord', en: 'B - non-commercial, with permission' },
  C: { ro: 'C - serviciu cu cheia ta', en: 'C - service with your own key' },
  D: { ro: 'D - licența neconfirmată', en: 'D - license not confirmed' },
};

export interface Provenance {
  sources: { text: string; url?: string; license: string; tier: Tier; tierLabel: string }[];
  /** The lowest tier among the sources (the layer is as free as its least free source). */
  tier: Tier;
  extracted?: string;
  /** Share of the objects in view with the layer's main attribute known (null: not measured). */
  knownPct: number | null;
  limits?: string;
  model: boolean;
}

export function provenance(mod: Pick<OdModule, 'credits' | 'limits' | 'simulation'>, place: Place, lang: Lang, extracted?: string | null, knownPct: number | null = null): Provenance {
  const credits = mod.credits(place).map((k) => place.credits[k]).filter((c): c is Credit => !!c);
  const sources = credits.map((c) => {
    const tier = (c.tier ?? 'D') as Tier;
    return { text: c.text, url: c.url, license: c.license, tier, tierLabel: TIER[tier][lang] };
  });
  const order: Tier[] = ['A', 'C', 'B', 'D'];
  const tier = sources.reduce<Tier>((worst, s) => (order.indexOf(s.tier) > order.indexOf(worst) ? s.tier : worst), 'A');
  return { sources, tier: sources.length ? tier : 'D', extracted: extracted?.slice(0, 10), knownPct, limits: mod.limits?.[lang], model: !!mod.simulation };
}

/** The card as one line for a clip cartouche: "Source: X (A), Y (B) · 2026-10-12 · 63% known". */
export function provenanceLine(p: Provenance, lang: Lang): string {
  const parts = [`${lang === 'ro' ? 'Sursă' : 'Source'}: ${p.sources.map((s) => `${s.text} (${s.tier})`).join(', ')}`];
  if (p.extracted) parts.push(p.extracted);
  if (p.knownPct !== null) parts.push(`${p.knownPct}% ${lang === 'ro' ? 'cunoscut' : 'known'}`);
  if (p.model) parts.push(lang === 'ro' ? 'model' : 'a model');
  return parts.join(' · ');
}

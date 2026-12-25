// What the city is made of: each building coloured flat and saturated by its use as the data records it (Overture's
// class, from OSM building=*), grouped in a few families; a building without a recorded use stays grey. Nothing is
// guessed from size or shape.
export type UseFamily = 'home' | 'office' | 'shop' | 'industry' | 'worship' | 'school' | 'public' | 'other';

export const USE_FAMILIES: Record<UseFamily, { classes: string[]; color: string; label: { ro: string; en: string } }> = {
  home: { classes: ['residential', 'apartments', 'house', 'detached', 'semidetached_house', 'terrace', 'dormitory', 'bungalow'], color: '#ffc93c', label: { ro: 'locuințe', en: 'homes' } },
  office: { classes: ['office', 'commercial'], color: '#3a86ff', label: { ro: 'birouri', en: 'offices' } },
  shop: { classes: ['retail', 'supermarket', 'kiosk', 'shop'], color: '#ff006e', label: { ro: 'magazine', en: 'shops' } },
  industry: { classes: ['industrial', 'warehouse', 'factory', 'manufacture', 'service'], color: '#8338ec', label: { ro: 'industrie, depozite', en: 'industry, warehouses' } },
  worship: { classes: ['religious', 'church', 'cathedral', 'chapel', 'mosque', 'synagogue', 'temple'], color: '#fb5607', label: { ro: 'lăcașuri de cult', en: 'places of worship' } },
  school: { classes: ['education', 'school', 'university', 'college', 'kindergarten'], color: '#06d6a0', label: { ro: 'școli, universități', en: 'schools, universities' } },
  public: { classes: ['civic', 'public', 'government', 'hospital', 'medical', 'transportation', 'train_station', 'sports_hall', 'stadium'], color: '#00b4d8', label: { ro: 'publice, sănătate, transport', en: 'public, health, transport' } },
  other: { classes: [], color: '#d9d4c7', label: { ro: 'altă folosință înregistrată', en: 'another recorded use' } },
};
export const NO_USE = '#8f8f8f';

/** The family of a recorded class, 'other' for a recorded class outside the families, null when none is recorded. */
export function familyOfUse(kind: string | null | undefined): UseFamily | null {
  if (!kind || kind === 'yes' || kind === 'building') return null;
  const k = kind.toLowerCase();
  for (const [f, v] of Object.entries(USE_FAMILIES) as [UseFamily, (typeof USE_FAMILIES)[UseFamily]][]) if (v.classes.includes(k)) return f;
  return 'other';
}

/** The MapLibre colour expression: the family's colour by the building's `kind`, grey without one. */
export function useColorExpression(): unknown {
  const pairs = (Object.entries(USE_FAMILIES) as [UseFamily, (typeof USE_FAMILIES)[UseFamily]][]).flatMap(([, v]) => (v.classes.length ? [v.classes, v.color] : []));
  return ['case', ['!', ['has', 'kind']], NO_USE, ['in', ['get', 'kind'], ['literal', ['yes', 'building']]], NO_USE, ['match', ['downcase', ['get', 'kind']], ...pairs, USE_FAMILIES.other.color]];
}

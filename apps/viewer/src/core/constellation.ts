// The ring of the 30 days full, and the data communities every day stood on drawn as lines through the days that
// used them (Star Map 2022's technique, on the clip's ending). The communities come from each day's real credits,
// matched by name; a day without a match draws no line (null over wrong). Pure; ui/end-card-draw.ts draws it.

export interface Community { id: string; ro: string; en: string; match: RegExp }
export const COMMUNITIES: Community[] = [
  { id: 'osm', ro: 'OpenStreetMap', en: 'OpenStreetMap', match: /openstreetmap|\bosm\b|openfreemap/i },
  { id: 'overture', ro: 'Overture', en: 'Overture', match: /overture/i },
  { id: 'copernicus', ro: 'Copernicus', en: 'Copernicus', match: /copernicus|glo-30|\bcams\b|era5|worldcover/i },
  { id: 'jrc', ro: 'JRC / GHSL', en: 'JRC / GHSL', match: /\bjrc\b|ghsl|ghs-/i },
  { id: 'gbif', ro: 'GBIF', en: 'GBIF', match: /gbif/i },
  { id: 'nasa', ro: 'NASA', en: 'NASA', match: /nasa|black marble|landsat|firms/i },
  { id: 'nyc', ro: 'NYC Open Data', en: 'NYC Open Data', match: /nyc open data|nyc parks|nyc 311|city of new york|nyc building/i },
  { id: 'mta', ro: 'MTA', en: 'MTA', match: /\bmta\b/i },
  { id: 'primaria', ro: 'Primăria Cluj-Napoca', en: 'Cluj-Napoca City Hall', match: /primari|city hall|cluj-napoca noise action plan/i },
  { id: 'geospatial', ro: 'geo-spatial.org', en: 'geo-spatial.org', match: /geo-spatial\.org/i },
  { id: 'celestrak', ro: 'CelesTrak', en: 'CelesTrak', match: /celestrak/i },
  { id: 'naturalearth', ro: 'Natural Earth', en: 'Natural Earth', match: /natural earth/i },
];

/** The communities a day's credit lines name, in the list's order. */
export function communitiesOf(credits: string[]): string[] {
  return COMMUNITIES.filter((c) => credits.some((t) => c.match.test(t))).map((c) => c.id);
}

/** For each community used by at least two days, the days it links, in ring order (a single day draws no line). */
export function lines(byDay: Map<number, string[]>): { id: string; days: number[] }[] {
  return COMMUNITIES.map((c) => ({ id: c.id, days: [...byDay.entries()].filter(([, ids]) => ids.includes(c.id)).map(([d]) => d).sort((a, b) => a - b) }))
    .filter((l) => l.days.length > 1);
}

export const END_LONGER_FROM = 3;
export const END_LONGEST_FROM = 4;
export const endSeconds = (day: number, base: number) => (day === 30 ? 9 : day >= END_LONGEST_FROM ? base + 2 : day >= END_LONGER_FROM ? base + 1 : base);
/** The hold of a story's end card: its own `clip.endHold` if it has one, else the day's (endSeconds). */
export const endHoldOf = (story: { day: number; clip?: { endHold?: number } }, base: number) => story.clip?.endHold ?? endSeconds(story.day, base);

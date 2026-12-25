// The sheet of the Cluj-Napoca bridges a story camera sees, by OSM way id, over the heuristic of
// core/bridge-model.ts. Each attribute says where it comes from (`tier`): measured in OSM, read from a photo or a
// dated text (level C, "foto"), or heuristic. The photos and articles are visual references only, not included: no
// texture or image is taken from them. The lengths are OSM's geometry (the map's), never the press figures (which
// count ramps and abutments). A bridge not listed here is drawn from its OSM tags and the heuristic.
import { heuristicParams, TIER_KEYS, type BridgeFacts, type BridgeParams, type Tier, type TierKey } from './bridge-model';

export interface BridgeSheet {
  /** The bridge's name for the Play list (OSM's, or the press's where OSM has none). */
  name: string;
  /** What overrides the heuristic. */
  params: Partial<Omit<BridgeParams, 'tier' | 'colors'>> & { colors?: Partial<BridgeParams['colors']> };
  tier: Partial<Record<TierKey, Tier>>;
}

const F: Tier = 'foto', O: Tier = 'osm';
const tiers = (keys: TierKey[], t: Tier) => Object.fromEntries(keys.map((k) => [k, t])) as Partial<Record<TierKey, Tier>>;
/** A road bridge whose width comes from OSM's lanes and its sidewalks from OSM's sidewalk tag. */
const OSM_ROAD = tiers(['width', 'sidewalks'], O);

export const CLUJ_BRIDGES: Record<string, BridgeSheet> = {
  w31713587: { name: 'Pod B-dul 1 Decembrie 1918 (Grigorescu)', params: {}, tier: OSM_ROAD },
  w1036011399: { name: 'Podul Rozelor', params: { type: 'footbridge', width: 3.5, spans: 1, deckDepth: 0.7, camber: 2.1, parapet: 'railing', lampSpacing: 0, sidewalks: 0, colors: { deck: '#d4d5d2', concrete: '#d4d5d2', rail: '#8f9497' } }, tier: tiers(['type', 'spans', 'piers', 'deck', 'parapet', 'color', 'lamps', 'sidewalks'], F) },
  // 3. Podul Zodiac: the 1902 riveted steel pony truss (68 x 1.80 m), two spans, one masonry pier on a gravel bar,
  // gray-blue paint, chequer plate deck, no lamps (actualdecluj.ro 2017 photos, before its repair)
  w1056726954: { name: 'Podul Zodiac', params: { type: 'truss', width: 1.8, spans: 2, deckDepth: 0.45, trussHeight: 1.4, trussFlat: true, trussStruts: false, parapet: 'lattice', lampSpacing: 0, sidewalks: 0, pierShape: 'wall', colors: { deck: '#6e655c', steel: '#8fa2ae', rail: '#8fa2ae', concrete: '#9a8f7f' } }, tier: tiers(['type', 'spans', 'piers', 'deck', 'parapet', 'color', 'lamps', 'sidewalks', 'width'], F) },
  // 4. Pod temporar (for Podul Garibaldi, open 12 Aug 2026): modular galvanised steel through truss (Bailey / Mabey
  // panels, level top chord), "on piers" (plural: two spans, the count heuristic), no lamps, one walkway
  w1550723832: { name: 'Pod temporar (Garibaldi)', params: { type: 'truss', spans: 2, width: 9, deckDepth: 0.9, trussHeight: 2.8, trussFlat: true, parapet: 'railing', lampSpacing: 0, sidewalks: 1, sidewalkWidth: 1.5, colors: { deck: '#8a8d90', steel: '#a9adb0', rail: '#a9adb0' } }, tier: tiers(['type', 'deck', 'parapet', 'color', 'lamps', 'sidewalks'], F) },
  // 5. Podul Napoca (by Cluj Arena): no picture found; 4 lanes and sidewalks from OSM, one span (38 m)
  w527745923: { name: 'Podul Napoca', params: { spans: 1 }, tier: OSM_ROAD },
  // 6. Podul Elisabeta: riveted steel through truss, one span, arched portal braces, timber deck, lattice railing,
  // light blue-gray, no lamps on it (Commons CC BY-SA 4.0 Yerpo 2026; actualdecluj.ro Jun 2026). 37.5 m in OSM, over
  // a 35 m river polygon; the press's 73.2 m counts more than the span (ramps / abutments)
  w607180602: { name: 'Podul Elisabeta', params: { type: 'truss', width: 3, spans: 1, deckDepth: 0.5, parapet: 'lattice', railHeight: 1.1, trussHeight: 3.2, lampSpacing: 0, sidewalks: 0, colors: { deck: '#8a7356', steel: '#aeb8bf', rail: '#aeb8bf' } }, tier: tiers(['type', 'spans', 'piers', 'deck', 'parapet', 'color', 'lamps', 'sidewalks', 'width'], F) },
  // 7. Podul Horea (rebuilt 1949): concrete with curved soffits, three spans, two wall piers with cutwaters, beige
  // gray, a dark metal railing (aerial photo 2003, low resolution); its sidewalks, cycle and tram ways are OSM's own
  // ways, taken in (core/bridge-model.ts absorbCompanions)
  w23893983: { name: 'Podul Horea', params: { type: 'deck-arch', spans: 3, deckDepth: 0.9, pierShape: 'wall', parapet: 'railing', colors: { deck: '#b3aa98', concrete: '#b3aa98', rail: '#3a3d40' } }, tier: { ...tiers(['type', 'spans', 'piers', 'deck', 'parapet', 'color'], F), width: O, sidewalks: O } },
  // 8. Podul Traian (rebuilt 2016-17): 11 precast girders near 2 m deep, 25 m wide, 4 lanes, 1.6 m cycle lanes, two
  // sidewalks, a gray steel railing, dark gray lamps with two heads (actualdecluj.ro / stirileprotv.ro 2017)
  w315275163: { name: 'Podul Traian', params: { type: 'beam', width: 25, spans: 1, deckDepth: 2, parapet: 'railing', sidewalks: 2, sidewalkWidth: 3, colors: { rail: '#9a9fa3', lamp: '#3b3e42' } }, tier: tiers(['type', 'deck', 'parapet', 'color', 'lamps', 'sidewalks', 'width'], F) },
  // 9. Str. Daniil P. Barceanu: no picture found; 4 lanes, sidewalks, trolleybus wire from OSM
  w43281193: { name: 'Podul de pe str. Daniil P. Barceanu', params: {}, tier: OSM_ROAD },
  // 10. Railway line 300 over the Somes: no picture; OSM maps one track way here (width of one track); a work site
  // (PNRR, 2026), its shape may change
  w22816763: { name: 'Podul CF 300 peste Somes', params: {}, tier: { width: O } },
  // 11. Podul Rasaritului (Oasului - Rasaritului, open 30 Jun 2023): white steel arch over the deck on both edges, a
  // network of diagonal hangers, 26 m wide, 4 lanes, two cycle lanes, two sidewalks, a dark railing, architectural
  // lighting (actualdecluj.ro 2023)
  w742409325: { name: 'Podul Rasaritului', params: { type: 'through-arch', spans: 1, width: 26, deckDepth: 1.1, hangers: 'diagonal', archRise: 9, parapet: 'railing', sidewalks: 2, sidewalkWidth: 3, colors: { deck: '#9fa2a3', steel: '#eceeee', rail: '#2f3a4a', lamp: '#3b3e42' } }, tier: tiers(['type', 'spans', 'piers', 'deck', 'parapet', 'color', 'lamps', 'sidewalks', 'width'], F) },
  // 12. Podul Portelanului: turquoise steel arch over the deck on both edges, zigzag hangers, one span, rise 6-7 m,
  // turquoise vertical bars; 2 lanes and a cycle lane (actualdecluj.ro 2022). The old bridge beside it (w528219746)
  // stays a bridge of its own
  w866444263: { name: 'Podul Portelanului', params: { type: 'through-arch', spans: 1, width: 13, deckDepth: 1, hangers: 'diagonal', archRise: 6.5, parapet: 'railing', colors: { steel: '#2a9d9a', rail: '#2a9d9a' } }, tier: { ...tiers(['type', 'spans', 'piers', 'deck', 'parapet', 'color', 'lamps'], F), sidewalks: O } },
  w528219746: { name: 'Podul Portelanului (vechi, pietonal)', params: { standalone: true }, tier: {} },
  // 13. Podul Fabricii (rehabilitated 2019): 4 lanes, a steel guard rail by the road and white vertical bars
  // outside the narrow sidewalks, gray lamp posts with an arm on both sides every ~32 m
  w23908735: { name: 'Podul Fabricii', params: { parapet: 'railing', lampSpacing: 32, sidewalkWidth: 1.8, colors: { rail: '#e6e6e2', lamp: '#8b9095' } }, tier: { ...tiers(['parapet', 'color', 'lamps', 'sidewalks'], F), width: O } },
  // 14. Podul Locomotivei over the station's tracks: no picture found; 4 lanes, sidewalks from OSM
  w23894010: { name: 'Podul Locomotivei', params: { pierShape: 'column' }, tier: OSM_ROAD },
  // 15. Pod IRA (Str. Traian Vuia) over the railway and DJ105S: no picture found; 4 lanes, sidewalks from OSM
  w24479517: { name: 'Podul IRA (str. Traian Vuia)', params: {}, tier: OSM_ROAD },
  // 16. Str. Beiusului: no picture found; 2 lanes, sidewalks from OSM
  w24676483: { name: 'Podul de pe str. Beiusului', params: {}, tier: OSM_ROAD },
  // 17. Str. Oasului over the Nadas (rebuilt 2014-15): close to the road's level, two 2.5-3 m sidewalks, the tram in
  // the middle, lantern posts at the ends (press photos from before 2015; its parapet today is not known)
  w23908718: { name: 'Podul de pe str. Oasului (Nadas)', params: { spans: 1, deckDepth: 1, sidewalkWidth: 2.8 }, tier: { ...tiers(['sidewalks', 'lamps'], F), width: O } },
  // 18. Str. Giordano Bruno over the Nadas: no picture found; 4 lanes from OSM, sidewalks mapped as their own ways
  w217327918: { name: 'Podul de pe str. Giordano Bruno (Nadas)', params: { spans: 1 }, tier: OSM_ROAD },
};

/** The 18 bridges a story camera sees (the Play list), in its order. */
export const KEY_BRIDGES = ['w31713587', 'w1036011399', 'w1056726954', 'w1550723832', 'w527745923', 'w607180602', 'w23893983', 'w315275163', 'w43281193', 'w22816763', 'w742409325', 'w866444263', 'w23908735', 'w23894010', 'w24479517', 'w24676483', 'w23908718', 'w217327918'];

/** The bridge's parameters: the sheet over the heuristic; the tiers the sheet does not set stay the heuristic's. */
export function clujBridgeParams(id: string | null | undefined, facts: BridgeFacts): BridgeParams {
  const h = heuristicParams(facts);
  const s = id ? CLUJ_BRIDGES[id] : undefined;
  if (!s) return h;
  const tier = { ...h.tier };
  for (const k of TIER_KEYS) if (s.tier[k]) tier[k] = s.tier[k]!;
  return { ...h, ...s.params, colors: { ...h.colors, ...s.params.colors }, tier };
}

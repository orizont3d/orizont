// Facades by the building's type (finish F20): where OSM gives no material, a wall takes a look from what the building
// is, a look and not a claim (said in the credits as the generic storey line is): a tower's curtain wall in horizontal
// bands, a house's regular rows of windows, a block's plain grid, a shop pavilion's glazed ground floor. The numbers
// follow the material kinds of building-look (1-7) in the facade shader.
export const TOWER = 8, HOUSE = 9, BLOCK = 10, PAVILION = 11;

const HOUSES = new Set(['house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'farm', 'villa']);
const SHOPS = new Set(['retail', 'commercial', 'supermarket', 'kiosk', 'shop']);
const FLATS = new Set(['apartments', 'residential', 'dormitory', 'hotel', 'office', 'public', 'school', 'university', 'hospital', 'government']);

/** The type look for a building with no known material, or 0 (the generic storey line). `top` = the wall's height, m. */
export function facadeType(p: Record<string, unknown>, top: number): number {
  const kind = typeof p.kind === 'string' ? p.kind : '';
  const levels = typeof p.levels === 'number' ? p.levels : null;
  if (top >= 45 || (levels !== null && levels >= 14)) return TOWER;
  if (SHOPS.has(kind) && top <= 12) return PAVILION;
  if (HOUSES.has(kind) && top <= 15) return HOUSE;
  if ((p.historic || (typeof p.year === 'number' && p.year < 1920)) && top <= 25) return HOUSE;
  if (FLATS.has(kind) || top >= 10) return BLOCK;
  return 0;
}

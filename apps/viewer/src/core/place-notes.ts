// The check of step 6, put on the map. Typewriter only without reduced motion; the text is the same as the step's.
// Pure.
export interface PlaceNotesLook { enabled: boolean; lift: number; /** Characters per second of the typewriter. */ cps: number }
export const PLACE_NOTES: PlaceNotesLook = { enabled: false, lift: 45, cps: 30 };

export interface CheckedPark { name: string; spaces: number; in_osm: boolean; ground: boolean | null }

const short = (name: string) => name.replace(/^(Parcare|Parking)\s+/i, '').trim() || name;

/** A car park's two lines. */
export function noteLines(p: CheckedPark, lang: 'en' | 'ro'): string[] {
  const n = p.spaces.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB');
  const where = !p.in_osm ? (lang === 'ro' ? 'lipsește din OSM' : 'not on OSM') : p.ground ? (lang === 'ro' ? 'la sol' : 'at ground level') : (lang === 'ro' ? 'subteran / etaje' : 'underground / floors');
  return [short(p.name), `${n} ${lang === 'ro' ? 'locuri' : 'spaces'}, ${where}`];
}

/** The characters shown `secs` after the notes appear (all of them under reduced motion: the caller passes Infinity). */
export const typed = (secs: number, cps: number) => Math.max(0, Math.floor(secs * cps));

export const placeNotesNote = (lang: 'en' | 'ro', n: number) => lang === 'ro'
  ? `Notele: cele ${n} parcări cu bariere ale Primăriei Cluj-Napoca (data.gov.ro, CC BY 4.0), cu locurile lor și cum le are OpenStreetMap.`
  : `The notes: the ${n} car parks with barriers of Cluj-Napoca's city hall (data.gov.ro, CC BY 4.0), their spaces and how OpenStreetMap has them.`;

// The base map's labels show the LOCAL name (`name`) before the English one (`name_en`). OpenFreeMap's Positron,
// Dark, Bright, Liberty and Fiord read `coalesce(name_en, name)`; this rewrites a `text-field` so the local name
// comes first, on the live map (map/streets.ts applyOverrides) and on plain style JSON (core/style-compose.ts). No
// dependency: it is in the main bundle.

export const ENGLISH = new Set(['name_en', 'name:en']);
export const isGet = (v: unknown, key?: string): v is ['get', string] => Array.isArray(v) && v.length === 2 && v[0] === 'get' && typeof v[1] === 'string' && (key === undefined || v[1] === key);
export const isEnglishGet = (v: unknown) => isGet(v) && ENGLISH.has(v[1]);

/** A `text-field` with the local name first: in every `coalesce` an English name that comes before `name` goes after
 *  it; a bare English `get` becomes `coalesce(name, name_en)`; the legacy tokens `{name_en}` / `{name:en}` become
 *  `{name}`; legacy zoom functions are rewritten stop by stop. A value without an English name comes back unchanged
 *  (the same object), so the pass is cheap to run again and idempotent. */
export function localNamesFirst(value: unknown): unknown {
  if (typeof value === 'string') return /\{name(_en|:en)\}/.test(value) ? value.replace(/\{name(_en|:en)\}/g, '{name}') : value;
  if (Array.isArray(value)) {
    if (isEnglishGet(value)) return ['coalesce', ['get', 'name'], value];
    if (value[0] === 'literal') return value;
    if (value[0] === 'coalesce') {
      // inside a coalesce an English `get` is reordered, not wrapped
      const kids = value.slice(1).map((v) => (isEnglishGet(v) ? v : localNamesFirst(v)));
      const en = kids.findIndex(isEnglishGet);
      const local = kids.findIndex((v) => isGet(v, 'name'));
      if (en >= 0 && (local < 0 || local > en)) {
        const rest = kids.filter((_, i) => i !== local);
        rest.splice(en, 0, ['get', 'name']);
        return ['coalesce', ...rest];
      }
      return kids.some((v, i) => v !== value[i + 1]) ? ['coalesce', ...kids] : value;
    }
    const kids = value.slice(1).map(localNamesFirst);
    return kids.some((v, i) => v !== value[i + 1]) ? [value[0], ...kids] : value;
  }
  if (value && typeof value === 'object' && Array.isArray((value as { stops?: unknown }).stops)) {
    const f = value as { stops: [unknown, unknown][] };
    let changed = false;
    const stops = f.stops.map(([z, v]) => { const n = localNamesFirst(v); if (n !== v) changed = true; return [z, n]; });
    return changed ? { ...f, stops } : value;
  }
  return value;
}

/** True when a `text-field` still reads an English name before the local one. */
export function englishFirst(value: unknown): boolean {
  if (typeof value === 'string') return /\{name(_en|:en)\}/.test(value);
  if (Array.isArray(value)) {
    if (isEnglishGet(value)) return true;
    if (value[0] === 'literal') return false;
    if (value[0] === 'coalesce') {
      const en = value.findIndex((v, i) => i > 0 && isEnglishGet(v));
      const local = value.findIndex((v, i) => i > 0 && isGet(v, 'name'));
      if (en > 0 && (local < 0 || local > en)) return true;
      // an English name AFTER the local one is the fallback, as wanted
      return value.some((v, i) => i > 0 && !isEnglishGet(v) && englishFirst(v));
    }
    return value.some((v, i) => i > 0 && englishFirst(v));
  }
  if (value && typeof value === 'object' && Array.isArray((value as { stops?: unknown }).stops)) return (value as { stops: [unknown, unknown][] }).stops.some(([, v]) => englishFirst(v));
  return false;
}

/** Our own layers (modules, effects, Three) are never rewritten: only the base map's. */
export const isOwnLayer = (id: string) => /^(od|fx|three)[:-]|^od-fx/.test(id);

// The text catalog of the public app: one typed catalog per language (en.ts, ro.ts), keys grouped by area,
// a `t(key, params)` with ICU-lite plurals and Intl number / date formatting.
//
// Message syntax (a subset of ICU MessageFormat):
//   {name}                       the param as is (String(value); a year stays 2026, never 2.026)
//   {name, number}               Intl.NumberFormat of the language (ro-RO: 12.345,6; en-US: 12,345.6)
//   {name, number, 1}            the same with exactly 1 fraction digit
//   {name, percent}              a whole percent: "12 %" in Romanian (a space before %), "12%" in English
//   {name, plural, one {...} few {...} other {...}}
//                                CLDR plural categories through Intl.PluralRules: Romanian one / few / other
//                                (1; 0, 2-19, 101-119...; 20+), English one / other; "=0 {...}" exact matches too;
//                                "#" inside a branch is the number formatted in the language.
import { en } from './en';
import { ro } from './ro';
import type { Lang } from '../core/types';

/** The same shape as the English catalog with every leaf a string: ro.ts must have exactly these keys. */
export type CatalogShape<T> = { readonly [K in keyof T]: T[K] extends string ? string : CatalogShape<T[K]> };
export type Catalog = CatalogShape<typeof en>;

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
/** Every key of the catalog, as a dotted path ("notices.mapStopped"). */
export type TextKey = Leaves<typeof en>;
export type Params = Record<string, string | number>;

export const CATALOGS: Record<Lang, Catalog> = { en, ro };

/** The Intl locale of a language (numbers read the same in en-US and en-GB). */
export function intlLocale(lang: Lang): string {
  return lang === 'ro' ? 'ro-RO' : 'en-US';
}

export function formatNumber(lang: Lang, value: number, options?: Intl.NumberFormatOptions): string {
  return value.toLocaleString(intlLocale(lang), options);
}

export function formatPercent(lang: Lang, value: number): string {
  return `${Math.round(value)}${lang === 'ro' ? ' %' : '%'}`;
}

export function formatDate(lang: Lang, value: Date, options?: Intl.DateTimeFormatOptions): string {
  return value.toLocaleDateString(intlLocale(lang), options);
}

const rules = new Map<Lang, Intl.PluralRules>();
/** The CLDR plural category of a number in a language (Romanian: one / few / other). */
export function pluralCategory(lang: Lang, n: number): Intl.LDMLPluralRule {
  let r = rules.get(lang);
  if (!r) { r = new Intl.PluralRules(intlLocale(lang)); rules.set(lang, r); }
  return r.select(n);
}

function lookup(lang: Lang, key: string): string | undefined {
  let node: unknown = CATALOGS[lang];
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/** The branches of a plural block: "one {..} few {..} other {..}" (nested braces kept). */
function branches(body: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) i++;
    const start = i;
    while (i < body.length && body[i] !== '{' && !/\s/.test(body[i])) i++;
    const sel = body.slice(start, i);
    while (i < body.length && /\s/.test(body[i])) i++;
    if (body[i] !== '{') break;
    let depth = 0;
    const open = i;
    for (; i < body.length; i++) {
      if (body[i] === '{') depth++;
      else if (body[i] === '}' && --depth === 0) break;
    }
    out.set(sel, body.slice(open + 1, i));
    i++;
  }
  return out;
}

/** The message with its params, in a language (exported for the tests; the app calls `t`). */
export function formatMessage(lang: Lang, message: string, params: Params = {}): string {
  let out = '';
  let i = 0;
  while (i < message.length) {
    const c = message[i];
    if (c !== '{') { out += c; i++; continue; }
    let depth = 0;
    let j = i;
    for (; j < message.length; j++) {
      if (message[j] === '{') depth++;
      else if (message[j] === '}' && --depth === 0) break;
    }
    const inner = message.slice(i + 1, j);
    i = j + 1;
    const comma = inner.indexOf(',');
    const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
    const value = params[name];
    if (comma < 0) { out += value === undefined ? `{${name}}` : String(value); continue; }
    const rest = inner.slice(comma + 1);
    const comma2 = rest.indexOf(',');
    const kind = (comma2 < 0 ? rest : rest.slice(0, comma2)).trim();
    const arg = comma2 < 0 ? '' : rest.slice(comma2 + 1).trim();
    const n = typeof value === 'number' ? value : Number(value);
    if (kind === 'number') {
      const d = arg === '' ? undefined : Number(arg);
      out += formatNumber(lang, n, d === undefined ? undefined : { minimumFractionDigits: d, maximumFractionDigits: d });
    } else if (kind === 'percent') {
      out += formatPercent(lang, n);
    } else if (kind === 'plural') {
      const forms = branches(arg);
      const branch = forms.get(`=${n}`) ?? forms.get(pluralCategory(lang, n)) ?? forms.get('other') ?? '';
      out += formatMessage(lang, branch.replace(/#/g, formatNumber(lang, n)), params);
    } else {
      out += value === undefined ? '' : String(value);
    }
  }
  return out;
}

/** The text of a key in a language; a missing key reads as the key itself (never empty, never the other language). */
export function text(lang: Lang, key: TextKey, params?: Params): string {
  const message = lookup(lang, key);
  return message === undefined ? key : formatMessage(lang, message, params);
}

/** A component's text table from the catalog, by language: `const T = catalogPair('topHud')`, then `T[lang].still`. */
export function catalogPair<A extends keyof Catalog>(area: A): { en: (typeof en)[A]; ro: Catalog[A] } {
  return { en: en[area], ro: ro[area] };
}

/** A `t(key, params)` bound to a language: `const t = makeT(lang)`. */
export function makeT(lang: Lang): (key: TextKey, params?: Params) => string {
  return (key, params) => text(lang, key, params);
}

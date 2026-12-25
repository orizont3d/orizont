// The series cards built from a story and its manifests: loaded only with the export and the series frame, so the
// app's entry does not carry them.
import { fillNumbers, sourceDate, sourceDateText, type LayerManifest, type Manifest, type Series } from '@orizont3d/data/manifest';
import type { Story, StoryStep } from './stories';
import type { Lang } from './types';
import type { CardContext, Cards } from './series-cards';
import { creditLine, frameCreditKeys } from './frame-credits';
import { text } from '../i18n';

/** The day a layer was read, or "date unknown" when the manifest states none (`extracted: null`, a layer the map
 *  streams live); never a throw. */
export const readDay = (iso: string | null | undefined, lang: Lang): string => (iso ? iso.slice(0, 10) : text(lang, 'cartouche.dateUnknown'));
/** A layer's date line for a card: "OpenStreetMap data of 2026-10-08" for an OSM layer with its data date,
 *  "processed 2026-12-04" for an OSM layer with only the run date, the plain day for any other (as readDay). */
export const readDayOf = (e: Pick<LayerManifest, 'source' | 'license' | 'extracted' | 'osm_data_date'>, lang: Lang): string => {
  const d = sourceDate(e, lang);
  return d && d.kind !== 'plain' ? sourceDateText(d, lang, '', true)! : readDay(e.extracted, lang);
};

/** The legend of the story's first layer that has one, up to seven items. */
function legendCard(story: Story, ctx: CardContext): Cards['legend'] {
  for (const m of story.modules) {
    const items = ctx.legendOf?.(m);
    if (items?.length) return { title: ctx.moduleTitle(m)?.[ctx.lang] ?? m, items: items.slice(0, 7).map((i) => ({ label: i.label[ctx.lang], color: i.color, kind: i.kind, ...(i.rings?.length ? { rings: i.rings } : {}) })) };
  }
  return null;
}

/** The place's area (its boundary, on the ellipsoid), its population (the census) and the terrain's height at its
 *  centre, each with a short source; what the manifest lacks stays out. */
export function placeFacts(m: Manifest | null | undefined, lang: Lang): Cards['cartouche']['facts'] {
  const loc = lang === 'ro' ? 'ro-RO' : 'en-GB';
  const n = (v: unknown, d = 0) => (typeof v === 'number' ? v.toLocaleString(loc, { maximumFractionDigits: d, minimumFractionDigits: d }) : null);
  const short = (src?: string) => (src ?? '').split(/,| relation/)[0].trim();
  const out: Cards['cartouche']['facts'] = {};
  const area = n(m?.facts?.stats?.area_km2, 1);
  if (area) out.area = `${area} km2${m?.boundary?.source ? ` (${short(m.boundary.source)})` : ''}`;
  const pop = n(m?.census?.stats?.population);
  if (pop) out.population = `${pop} (${short(m?.census?.source)}${m?.census?.stats?.year ? ` ${m.census.stats.year}` : ''})`;
  const h = n(m?.facts?.stats?.centre_m);
  if (h) out.elevation = lang === 'ro' ? `~${h} m la centru (model de teren, ~30 m)` : `~${h} m at the centre (terrain model, ~30 m)`;
  return out;
}

/** A number template read from a manifest; null when a placeholder stays unread or the value is zero. */
function readNumber(template: string, manifest: Manifest | null | undefined, lang: Lang): string | null {
  if (!manifest) return null;
  const v = fillNumbers(template, manifest, lang, null);
  if (/\{[\w.-]+\}/.test(v) || /^0([.,]0+)?$/.test(v.trim())) return null;
  return v;
}

const SHORT_MONTHS = { ro: ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
export function dayText(iso: string | null | undefined, lang: Lang): string | null {
  const m = iso && /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${+m[3]} ${SHORT_MONTHS[lang][+m[2] - 1]} ${m[1]}` : null;
}

function readOnText(e: LayerManifest | undefined, lang: Lang): string | null {
  const d = sourceDate(e, lang);
  return !d ? null : d.kind === 'plain' ? dayText(d.iso, lang) : sourceDateText(d, lang);
}

/** Where the clip also charts the layer's count through the years (a `stock` series), the number and the comparison
 *  carry the day their count was read, as the chart carries "1 Jan"; never two unexplained numbers for the same
 *  thing. */
function chartsStock(story: Story, layer: string | undefined, own: Manifest | null | undefined): boolean {
  if (!layer) return false;
  return story.steps.some((st) => st.clip !== false && st.chart?.startsWith(`${layer}.`) && own?.[layer]?.series?.find((s) => `${layer}.${s.id}` === st.chart)?.form === 'stock');
}

export function cardsFor(story: Story, ctx: CardContext): Cards {
  const tier = (key: string) => ctx.tierOf?.(story.place, key);
  const { lang } = ctx;
  const main = story.modules[0];
  const layer = main ? ctx.layerOf(main) : undefined;
  const own = ctx.manifests[story.place];
  // The value may differ by language ({ro, en}), a placeholder in each.
  const v = story.card?.number?.value;
  const template = (typeof v === 'string' ? v : v?.[lang]) ?? (layer ? `{${layer}.count}` : null);
  const label = story.card?.number?.label?.[lang] ?? (main ? ctx.moduleTitle(main)?.[lang] : undefined) ?? '';
  const value = template ? readNumber(template, own, lang) : null;
  const dated = chartsStock(story, layer, own);
  const readOn = (m: Manifest | null | undefined) => (dated && layer ? readOnText(m?.[layer], lang) : null);
  const number = value ? { value, label: readOn(own) ? `${label} · ${readOn(own)}` : label } : null;

  let compare: Cards['compare'] = null;
  const twin = ctx.stories.find((s) => s.day === story.day && s.place !== story.place);
  if (number && template && twin) {
    const other = readNumber(template, ctx.manifests[twin.place], lang);
    if (other) {
      // Different sources count different things (mapped trees vs a census): then each number says where it comes from.
      const layers = [...template.matchAll(/\{([\w-]+)\./g)].map((m) => m[1]);
      const src = (m: Manifest | null | undefined) => [...new Set(layers.map((l) => m?.[l]?.source ?? ''))].join(', ');
      const sa = src(own), sb = src(ctx.manifests[twin.place]);
      const differ = sa !== sb;
      // Each side's source when they differ, and the day each count was read where the clip also charts the years.
      const tag = (src: string, m: Manifest | null | undefined) => [differ ? src : '', readOn(m) ?? ''].filter(Boolean).join(', ');
      const ta = tag(sa, own), tb = tag(sb, ctx.manifests[twin.place]);
      compare = {
        label,
        a: { place: ctx.placeName(story.place), value: number.value, ...(ta ? { source: ta } : {}) },
        b: { place: ctx.placeName(twin.place), value: other, ...(tb ? { source: tb } : {}) },
      };
    }
  }

  const entry = layer ? own?.[layer] : undefined;
  let series: Series | null = null;
  const pick = story.card?.fact?.series;
  if (pick) {
    const [l, id] = pick.split('.');
    series = own?.[l]?.series?.find((s) => s.id === id) ?? null;
  } else series = entry?.series?.[0] ?? null;
  const fact = { text: story.card?.fact?.text?.[lang] ?? story.objective[lang], series };
  const source = entry ? `${entry.source} (${entry.license}), ${readDayOf(entry, lang)}` : null;
  // In a clip the source line follows the frame: every dataset the step shows, named as the place credits it.
  const placeNow = ctx.placeOf?.(story.place);
  const creditsOf = ctx.creditsOf;
  const sourceFor = placeNow && creditsOf ? (step: StoryStep) => creditLine(frameCreditKeys(story, step, placeNow, (id) => creditsOf(id, placeNow)), placeNow, lang) : undefined;

  return {
    title: { day: story.day, challenge: story.challenge, title: story.title[lang], place: ctx.placeName(story.place) },
    number, compare, fact, source, ...(sourceFor ? { sourceFor } : {}),
    panel: { theme: story.theme, layers: story.modules.map((m) => ctx.moduleTitle(m)?.[lang] ?? m), place: ctx.placeName(story.place) },
    sources: story.modules.flatMap((m) => {
      const l = ctx.layerOf(m); const e = l ? own?.[l] : undefined;
      return e && l ? [{ layer: ctx.moduleTitle(m)?.[lang] ?? m, source: e.source, license: e.license, extracted: readDayOf(e, lang), tier: tier(l) }] : [];
    }).concat(ctx.realClouds && own?.clouds ? [{ layer: lang === 'ro' ? 'Cer și vreme' : 'Sky and weather', source: own.clouds.source, license: own.clouds.license, extracted: readDayOf(own.clouds, lang), tier: tier('clouds') }] : [])
      .concat((ctx.fxSources ?? []).flatMap((s) => { const e = own?.[s.key]; return e ? [{ layer: s.label[lang], source: e.source, license: e.license, extracted: readDayOf(e, lang), tier: tier(s.key) }] : []; }))
      .filter((x, i, arr) => arr.findIndex((y) => y.source === x.source && y.license === x.license) === i),
    cartouche: { title: story.title[lang], place: ctx.placeName(story.place), projection: story.projection === 'globe' ? (lang === 'ro' ? 'glob' : 'globe') : 'Web Mercator (EPSG:3857)', drawnBy: ctx.drawnBy ?? '', facts: placeFacts(own, lang), notes: [...new Set([...story.modules, ...story.steps.flatMap((st) => st.modules ?? [])].map((m) => ctx.noteOf?.(m)?.[lang]).filter((x): x is string => !!x))] },
    legend: legendCard(story, ctx),
    hook: story.card?.hook?.[lang] ?? story.objective[lang],
    stamp: stampText(story.t, ctx.placeName(story.place), lang),
    conclusion: conclusionOf(story, own, lang, layer),
  };
}

const MONTHS: Record<Lang, string[]> = {
  ro: ['IANUARIE', 'FEBRUARIE', 'MARTIE', 'APRILIE', 'MAI', 'IUNIE', 'IULIE', 'AUGUST', 'SEPTEMBRIE', 'OCTOMBRIE', 'NOIEMBRIE', 'DECEMBRIE'],
  en: ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'],
};
/** "13 NOIEMBRIE 2026 · 22:00 / CLUJ-NAPOCA" from a story clock ('YYYY-MM-DDTHH:MM'); null without one. */
export function stampText(t: string | undefined, place: string, lang: Lang): string | null {
  const m = t && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(t);
  if (!m) return null;
  return `${Number(m[3])} ${MONTHS[lang][Number(m[2]) - 1]} ${m[1]} · ${m[4]}:${m[5]} / ${place.toLocaleUpperCase(lang === 'ro' ? 'ro-RO' : 'en-US')}`;
}

/** The story's conclusion with its numbers filled and its source; null when a number stays unread (null over wrong) or
 *  there is no conclusion. */
function conclusionOf(story: Story, own: Manifest | null | undefined, lang: Lang, mainLayer?: string): Cards['conclusion'] {
  const c = story.card?.conclusion;
  if (!c || !own) return null;
  const text = fillNumbers(c.text[lang], own, lang, null);
  if (/\{[\w.-]+\}/.test(text)) return null;
  const e = own[c.layer ?? mainLayer ?? ''];
  const d = e?.extracted ? new Date(`${e.extracted.slice(0, 10)}T12:00:00Z`) : null;
  const when = d ? d.toLocaleDateString(lang === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  return { text, source: e ? `${lang === 'ro' ? 'Sursa' : 'Source'}: ${e.source}${when ? `, ${when}` : ''}` : '' };
}

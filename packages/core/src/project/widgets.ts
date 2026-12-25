// The indicator cards of a project (COADA #14, `widgets-statistici`): each card is a figure bound to a layer, a field and
// a statistic, computed from the features in the map view (adopt/widgets-statistici/stats.ts). The project file keeps
// only WHAT a card asks; the value is never stored (it depends on the view and the data). Pure, no UI.

export type StatKind = 'count' | 'sum' | 'mean' | 'median' | 'min' | 'max' | 'share';
export const STAT_KINDS: StatKind[] = ['count', 'sum', 'mean', 'median', 'min', 'max', 'share'];

export interface WidgetCard {
  id: string;
  layer: string;
  /** The field read; null only for `count` (every feature). */
  field: string | null;
  stat: StatKind;
  /** `share`: the value whose share is shown (features with this value / features with a known value). */
  value?: string | number | boolean;
  /** The card title as the person wrote it (empty: made from the stat and field). */
  label: string;
  /** Free text after the figure ("trees", "m", "lei"); `share` is always a percent. */
  unit: string;
}

export const WIDGET_LIMITS = { cards: 24, label: 80, unit: 20 } as const;

const ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Reads the `widgets` list of a project file: a card that cannot be read is left out with a warning (a card is a view
 *  setting, not data, so a broken one never stops the project from opening). */
export function readWidgets(input: unknown, warn: (path: string, message: string) => void): WidgetCard[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) { warn('widgets', 'a list of indicator cards; left empty'); return []; }
  if (input.length > WIDGET_LIMITS.cards) warn('widgets', `at most ${WIDGET_LIMITS.cards} cards; the rest are left out`);
  const out: WidgetCard[] = [];
  input.slice(0, WIDGET_LIMITS.cards).forEach((w, i) => {
    const at = `widgets[${i}]`;
    if (!isObj(w) || typeof w.id !== 'string' || !ID.test(w.id) || out.some((x) => x.id === w.id)) { warn(`${at}.id`, 'a unique card id; the card is left out'); return; }
    if (typeof w.layer !== 'string' || !ID.test(w.layer)) { warn(`${at}.layer`, 'a layer id; the card is left out'); return; }
    if (!STAT_KINDS.includes(w.stat as StatKind)) { warn(`${at}.stat`, `${STAT_KINDS.join(', ')}; the card is left out`); return; }
    const stat = w.stat as StatKind;
    const field = typeof w.field === 'string' && w.field.length > 0 && w.field.length <= 120 ? w.field : null;
    if (stat !== 'count' && !field) { warn(`${at}.field`, `${stat} needs a field; the card is left out`); return; }
    const card: WidgetCard = { id: w.id, layer: w.layer, field, stat, label: text(w.label, WIDGET_LIMITS.label), unit: stat === 'share' ? '%' : text(w.unit, WIDGET_LIMITS.unit) };
    if (stat === 'share') {
      if (!(typeof w.value === 'string' || typeof w.value === 'boolean' || (typeof w.value === 'number' && Number.isFinite(w.value)))) { warn(`${at}.value`, 'share needs the value to count; the card is left out'); return; }
      card.value = w.value;
    }
    out.push(card);
  });
  return out;
}

// The one form of "there is no data" in the public interface: a short title, a sentence with the reason, and the
// source that was looked for when there is one. Never a number made up (null over wrong), never a bare "no data" in
// small type.
import type { Lang } from '../core/types';

export const NO_DATA = {
  en: { title: 'No data here', why: 'This layer has no source for this place yet.', source: 'Source looked for' },
  ro: { title: 'Nu sunt date aici', why: 'Pentru acest loc, acest strat nu are încă o sursă.', source: 'Sursa căutată' },
} satisfies Record<Lang, Record<string, string>>;

/** `why`: the reason in this case (default: no source yet); `source`: the source that was looked for, when known. */
export function NoData({ lang, why, source, block = false }: { lang: Lang; why?: string; source?: string; block?: boolean }) {
  const t = NO_DATA[lang];
  const Tag = block ? 'div' : 'span';
  return (
    <Tag className="no-data">
      <strong>{t.title}</strong> <span className="muted">{why ?? t.why}{source ? ` ${t.source}: ${source}.` : ''}</span>
    </Tag>
  );
}

// C10b: what the one license gate held back from an output, said where the output is made (never a silent drop). A
// status region (read by screen readers when it appears), one line per source with the gate's own reason in the page's
// language; nothing at all (no element) when nothing was held back, so a page without a withheld source is unchanged.
// Text on the panel's own colors (contrast as the panel's body text).
import type { OutputGateResult } from '@orizont3d/core/licence/output-gate';
import type { Lang } from '../core/types';

const TITLE: Record<Lang, string> = { en: 'Held back by the license check', ro: 'Oprit de verificarea licențelor' };

export function WithheldNote({ result, lang, id }: { result: Pick<OutputGateResult, 'withheld'> | null | undefined; lang: Lang; id?: string }) {
  const lines = [...new Set(result?.withheld.map((w) => w.reason[lang]) ?? [])];
  if (!lines.length) return null;
  return (
    <div id={id} role="status" aria-live="polite" className="withheld-note small">
      <strong>{TITLE[lang]}</strong>
      <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
}

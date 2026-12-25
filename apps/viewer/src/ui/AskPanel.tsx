// Not a chat: one question, one checkable answer; a part the rules do not recognise is asked for, never guessed. The
// question goes to the query service first (core/ask-api.ts: GraphQL, live), then to its recorded answer
// (data/<place>/ask-fixtures/), and only then to the local rule above (the straight line alone), each answer saying
// which one gave it. The service's answer shows its three fragments, its steps and the query it ran.
import { useId, useMemo, useRef, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Lang, Place } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';
import { suggest } from '../core/ask';
import { useDialog } from './use-dialog';
import { CloseButton } from './CloseButton';
import { ASK_T, useAskRun } from './ask-run';
import { AskAnswerView, ExtAnswerView } from './AskAnswerView';

interface Props { map: MLMap; place: Place; lang: Lang; manifest: Manifest | null; color: string; onClose: () => void; initial?: string }

export function AskPanel({ map, place, lang, manifest, color, onClose, initial }: Props) {
  const t = ASK_T[lang];
  const close = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useDialog(close, () => (open ? setOpen(false) : onClose()));
  const [text, setText] = useState(initial ?? t.example);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const ask = useAskRun({ map, place, lang, manifest, color });
  const options = useMemo(() => (ask.gaz && open ? suggest(text, lang, ask.gaz) : []), [ask.gaz, open, text, lang]);
  const run = (q: string) => { setOpen(false); void ask.run(q); };

  return (
    <section className="panel ride-panel profile-tool ask-panel" role="dialog" aria-label={t.title} style={{ maxHeight: 'min(78vh, 760px)', overflowY: 'auto' }}>
      <header className="ride-head"><strong>{t.title}</strong><CloseButton ref={close} label={t.close} onClose={onClose} className="icon-button" /></header>
      <p className="small muted" id={`${listId}-hint`}>{t.hint}</p>
      <form onSubmit={(e) => { e.preventDefault(); run(active >= 0 && options[active] ? options[active] : text); if (active >= 0 && options[active]) setText(options[active]); setActive(-1); }}>
        <label className="small" htmlFor={`${listId}-q`}>{t.label}</label>
        <div style={{ position: 'relative' }}>
          <input id={`${listId}-q`} type="text" value={text} autoComplete="off" spellCheck={false} style={{ width: '100%' }}
            role="combobox" aria-expanded={open && options.length > 0} aria-controls={`${listId}-list`} aria-autocomplete="list" aria-describedby={`${listId}-hint`}
            aria-activedescendant={active >= 0 ? `${listId}-o${active}` : undefined}
            onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(options.length - 1, a + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
              else if (e.key === 'Tab' && open && active >= 0 && options[active]) { e.preventDefault(); setText(options[active]); setActive(-1); }
            }} />
          {open && options.length > 0 && (
            <ul id={`${listId}-list`} role="listbox" aria-label={t.suggestions} className="panel" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, margin: 0, padding: 4, listStyle: 'none' }}>
              {options.map((o, i) => (
                <li key={o} id={`${listId}-o${i}`} role="option" aria-selected={i === active} className="small" style={{ padding: '3px 6px', cursor: 'pointer', background: i === active ? 'var(--surface-hover, rgba(127,127,127,0.2))' : undefined }}
                  onMouseDown={(e) => { e.preventDefault(); setText(o); setActive(-1); }}>{o}</li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit" className="chip" style={{ marginTop: 8 }} disabled={ask.result === 'loading'}>{t.ask}</button>
      </form>
      <AskAnswerView lang={lang} place={place} manifest={manifest} served={ask.served} result={ask.result} localNote={ask.localNote} />
      {ask.ext && <ExtAnswerView a={ask.ext} lang={lang} fileName={`${place.id}-cautare`} onChoice={(q) => { setText(q); void ask.run(q); }} />}
    </section>
  );
}

// The "Study this place" card (GLOBAL-VIEW F5, only with ?global=1). Nothing runs from here and nothing is read from
// the network. Escape closes it and returns the focus; the copy button only writes to the clipboard.
import { useEffect, useId, useRef, useState } from 'react';
import type { Lang } from '../core/types';
import { studyText, type StudyCard } from '../core/study-place';

interface Props { lang: Lang; card: StudyCard; onClose: () => void; onOpenExisting?: (id: string) => void }

export function StudyPlaceCard({ lang, card, onClose, onOpenExisting }: Props) {
  const t = studyText(lang);
  const uid = useId();
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setCopied(false); closeBtn.current?.focus(); }, [card.command]);
  const copy = () => { try { void navigator.clipboard?.writeText(card.command).then(() => setCopied(true), () => setCopied(false)); } catch { setCopied(false); } };
  return (
    <section className="study-card panel" aria-labelledby={`${uid}-h`} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <div className="study-head">
        <h2 id={`${uid}-h`} className="study-title">{t.title}</h2>
        <button ref={closeBtn} type="button" className="study-close" onClick={onClose}>{t.close}</button>
      </div>
      <p className="study-place"><strong>{t.place}:</strong> {card.name}{!card.named && <span className="small"> {t.unnamed}</span>}</p>
      <p className="small"><strong>{t.box}:</strong> <span lang="en">{card.bbox.join(', ')}</span></p>
      {card.existing && (
        <p className="study-existing" role="note">
          {t.existing}: <strong>{card.existing.name[lang]}</strong> ({card.existing.hasLst ? t.hasLst : t.noLst}).{' '}
          {onOpenExisting && <button type="button" className="study-open" onClick={() => onOpenExisting(card.existing!.id)}>{t.open}</button>}
        </p>
      )}
      <h3 className="study-sub">{t.what}</h3>
      <ol className="study-steps small">{card.steps.map((s, i) => <li key={i}>{s[lang]}</li>)}</ol>
      <p className="small">{t.honest}</p>
      <h3 className="study-sub" id={`${uid}-c`}>{t.run}</h3>
      <pre className="study-command" tabIndex={0} aria-labelledby={`${uid}-c`}><code>{card.command}</code></pre>
      <p className="small">{t.runNote}</p>
      <button type="button" className="study-copy" onClick={copy}>{copied ? t.copied : t.copy}</button>
      <span className="visually-hidden" role="status" aria-live="polite">{copied ? t.copied : ''}</span>
    </section>
  );
}

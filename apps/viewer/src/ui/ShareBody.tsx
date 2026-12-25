// The open Share panel, loaded when the button is first pressed with its own stylesheet, so the entry's CSS and JS
// carry only the button.
import './share-panel.css';
import { useId, useRef, useState } from 'react';
import { Check, Code2, Download, Link2 } from 'lucide-react';
import { embedSnippet } from '../core/embed';
import { gateModules, gateShareLink } from '../core/licence/outputs';
import { outputProfileOf } from '@orizont3d/core/licence/output-gate';
import type { OdModule } from '../core/module';
import { PROFILE } from '../core/profile';
import { WithheldNote } from './WithheldNote';
import { shareNote } from '../core/share-note';
import { attributionText, captureMap, creditLines, imageFileName, withCreditStrip, type CapturableMap, type Surface } from '../core/share-image';
import type { Lang, Place } from '../core/types';
import { SHARE_TEXT } from './share-text';

interface Props { id: string; lang: Lang; place: string; link: string; /** The story's own page, with its preview card; null when no story is open. */ storyLink?: string | null; map: CapturableMap | null; gate?: { mods: (OdModule | undefined)[]; place: Place }; onClose: () => void }

async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export default function ShareBody({ id, lang, place, link: asked, storyLink, map, gate, onClose }: Props) {
  const t = SHARE_TEXT[lang];
  // C10b: the one license gate. The link and the embed lose the layers on a withheld source (said below); the image
  // is not saved while such a layer is drawn; the image's strip carries the exact credits of the allowed sources.
  const profile = outputProfileOf(PROFILE);
  const linkGate = gate ? gateShareLink(asked, gate.mods, gate.place, profile) : null;
  const embedGate = gate ? gateShareLink(asked, gate.mods, gate.place, profile, 'embed') : null;
  const imageGate = gate ? gateModules(gate.mods, gate.place, profile, 'image') : null;
  const link = linkGate?.href ?? asked;
  const [status, setStatus] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const uid = useId();
  const code = (() => { try { return embedSnippet(embedGate?.href ?? link, `${t.embedFor} ${place}`); } catch { return ''; } })();
  const copyLink = async () => setStatus((await copy(link)) ? t.linkDone : t.copyFail);
  const copyStory = async () => setStatus((await copy(storyLink ?? '')) ? t.linkDone : t.copyFail);
  const copyCode = async () => {
    const ok = await copy(code);
    if (!ok) area.current?.select();
    setStatus(ok ? t.embedDone : t.copyFail);
  };
  const saveImage = async () => {
    if (!map || (imageGate && !imageGate.ok)) return;
    try {
      const frame = await captureMap(map);
      const out = withCreditStrip(frame as unknown as Surface, creditLines(place, [attributionText(), ...(imageGate?.credits ?? [])].join(' · '), lang, link.split('?')[0]), (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }) as unknown as Surface) as unknown as HTMLCanvasElement | null;
      if (!out) throw new Error('no strip');
      const blob: Blob | null = await new Promise((r) => out.toBlob(r, 'image/png'));
      if (!blob) throw new Error('no blob');
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: imageFileName(place, new Date()) });
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      setStatus(t.imageDone);
    } catch { setStatus(t.imageFail); }
  };
  return (
    <div id={id} role="group" aria-labelledby={`${uid}-title`} className="share-panel panel">
      <h2 id={`${uid}-title`} className="share-panel-title">{t.title}</h2>
      <p className="small muted">{shareNote('link', lang)}</p>
      <button type="button" className="text-button share-action" onClick={copyLink}><Link2 size={14} strokeWidth={1.5} aria-hidden="true" /> {storyLink ? t.linkView : t.link}</button>
      {storyLink && <><button type="button" className="text-button share-action" onClick={copyStory}><Link2 size={14} strokeWidth={1.5} aria-hidden="true" /> {t.linkStory}</button><p className="small muted">{t.linkStoryHint}</p></>}
      <div className="share-embed">
        <label htmlFor={`${uid}-code`} className="small">{t.embed}</label>
        <textarea ref={area} id={`${uid}-code`} readOnly rows={4} value={code} aria-describedby={`${uid}-embed-hint`} onFocus={(e) => e.currentTarget.select()} />
        <p id={`${uid}-embed-hint`} className="small muted">{t.embedHint}</p>
        <button type="button" className="text-button share-action" onClick={copyCode}><Code2 size={14} strokeWidth={1.5} aria-hidden="true" /> {t.embedCopy}</button>
      </div>
      <WithheldNote result={linkGate && imageGate ? { withheld: [...linkGate.withheld, ...imageGate.withheld] } : null} lang={lang} />
      <button type="button" className="text-button share-action" disabled={!map || (!!imageGate && !imageGate.ok)} aria-describedby={`${uid}-image-hint`} onClick={saveImage}><Download size={14} strokeWidth={1.5} aria-hidden="true" /> {t.image}</button>
      <p id={`${uid}-image-hint`} className="small muted">{t.imageHint}</p>
      <p className="small share-status" role="status" aria-live="polite">{status && <><Check size={13} strokeWidth={1.5} aria-hidden="true" /> {status}</>}</p>
      <button type="button" className="text-button" onClick={onClose}>{t.close}</button>
    </div>
  );
}

// The card at the first opening: the name, then Explore / Understand / Act, one sentence each. One obvious action:
// the primary button (Next, and "Start exploring" on the last step); Skip is a quiet text button. The first step
// asks which version of the third step to show (residents or city staff): two radios, kept on this browser.
// Translucent over the map; Escape or Skip close it, and it does not come back on this browser. The step's text is
// a polite live region, so a screen reader hears it change.
import './intro-card.css';
import { useRef, useState } from 'react';
import { DEMO, productName } from '../core/demo';
import type { Lang } from '../core/types';
import { useDialog } from './use-dialog';
import { AUDIENCES, INTRO_KEY as KEY, introSteps, readAudience, saveAudience, type Audience } from '../core/intro';

const T = {
  ro: { name: productName('ro'), means: DEMO ? 'Instanța de demonstrație, nepublică.' : 'Un oraș pe care îl poți citi, în povești pe hartă, cu datele la vedere și codul deschis.', how: 'Cum e făcut', next: 'Următorul', start: 'Începe să explorezi', skip: 'Sari peste', step: (i: number) => `Pasul ${i} din 3`, who: 'Cine ești?', residents: 'Locuitor', staff: 'Lucrez pentru un oraș', back: 'Înapoi' },
  en: { name: productName('en'), means: DEMO ? 'A private demonstration instance, not public.' : 'A city you can read, in map stories, its data in plain view and its code open.', how: 'How it is made', next: 'Next', start: 'Start exploring', skip: 'Skip', step: (i: number) => `Step ${i} of 3`, who: 'Who are you?', residents: 'A resident', staff: 'I work for a city', back: 'Back' },
};

export default function IntroCard({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = T[lang];
  const [i, setI] = useState(0);
  const [audience, setAudience] = useState<Audience>(readAudience);
  const primary = useRef<HTMLButtonElement>(null);
  const steps = introSteps(lang, audience);
  const step = steps[i], last = i === steps.length - 1;
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch { /* storage off: it shows again next visit */ } onClose(); };
  const advance = () => (last ? close() : setI(i + 1));
  useDialog(primary, close, (e) => { if (e.key === 'Enter' && document.activeElement === primary.current) e.preventDefault(); });
  const pick = (a: Audience) => { setAudience(a); saveAudience(a); };
  return (
    <div className="intro-card-backdrop" role="dialog" aria-modal="true" aria-labelledby="intro-name" aria-describedby="intro-line">
      <section className="panel intro-card">
        <h1 id="intro-name">{t.name}</h1>
        <p className="intro-means">{t.means}</p>
        <div id="intro-line" className="intro-step" aria-live="polite">
          <p className="eyebrow accent">{t.step(i + 1)}</p>
          <h2 className="intro-step-title">{step.title}</h2>
          <p className="intro-line">{step.text}</p>
        </div>
        {i === 0 && (
          <fieldset className="intro-who">
            <legend className="small muted">{t.who}</legend>
            {AUDIENCES.map((a) => (
              <label key={a} className="intro-radio"><input type="radio" name="od-audience" value={a} checked={audience === a} onChange={() => pick(a)} /> {a === 'residents' ? t.residents : t.staff}</label>
            ))}
          </fieldset>
        )}
        <div className="row intro-actions">
          <button ref={primary} type="button" className="primary-action" onClick={advance}>{last ? t.start : t.next}</button>
          {i > 0 && <button type="button" className="text-button" onClick={() => setI(i - 1)}>{t.back}</button>}
          {!last && <button type="button" className="text-button" onClick={close}>{t.skip}</button>}
          {!DEMO && <a href="about.html" className="text-button">{t.how}</a>}
        </div>
      </section>
    </div>
  );
}

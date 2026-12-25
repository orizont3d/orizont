// The "?" dialog: every key of the viewer, from core/key-help.ts (the list the tests hold to the code), grouped,
// with the switch for the single-character shortcuts (WCAG 2.1.4). APG modal dialog through useDialog: the focus
// goes to Close, Tab stays inside, Escape closes, the focus goes back to where it was.
import './KeysDialog.styles.css';
import { useId, useRef, useState } from 'react';
import { KEYS, KEY_GROUPS, setSingleKeysOn, showKeys, singleKeysOn } from '../core/key-help';
import type { Lang } from '../core/types';
import { CloseButton } from './CloseButton';
import { useDialog } from './use-dialog';

import { catalogPair } from '../i18n';
const T = catalogPair('keysDialog');

const isMac = () => { try { return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent); } catch { return false; } };

export default function KeysDialog({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = T[lang];
  const id = useId();
  const close = useRef<HTMLButtonElement>(null);
  const [single, setSingle] = useState(singleKeysOn);
  useDialog(close, onClose);
  const mac = isMac();
  return (
    <div className="space-view keys-dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <div className="keys-inner panel">
        <header className="keys-head">
          <h2 id={`${id}-title`}>{t.title}</h2>
          <CloseButton ref={close} label={t.close} onClose={onClose} className="icon-button" />
        </header>
        <label className="keys-switch">
          <input type="checkbox" checked={single} aria-describedby={`${id}-note`} onChange={(e) => { setSingle(e.target.checked); setSingleKeysOn(e.target.checked); }} />
          <span>{t.single}</span>
        </label>
        <p id={`${id}-note`} className="small muted keys-note">{t.singleNote}</p>
        <div className="keys-groups">
          {KEY_GROUPS.map((g) => (
            <section key={g.id} aria-labelledby={`${id}-${g.id}`}>
              <h3 id={`${id}-${g.id}`}>{g.label[lang]}</h3>
              <table className="keys-table">
                <thead className="visually-hidden"><tr><th scope="col">{t.keys}</th><th scope="col">{t.action}</th></tr></thead>
                <tbody>
                  {KEYS.filter((k) => k.group === g.id).map((k) => (
                    <tr key={k.id} className={k.single && !single ? 'keys-off' : undefined}>
                      <th scope="row"><kbd>{showKeys(k.keys, lang, mac)}</kbd></th>
                      <td>{k.label[lang]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

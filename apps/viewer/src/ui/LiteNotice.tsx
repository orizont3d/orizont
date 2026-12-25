// (1): over the map, once, for a visitor in an app's browser or on a device that cannot draw the 3D. Says what
// is going on and gives the way out: "open in browser" (Android: Chrome's intent link; iOS: copy the address).
// The 2D map's reason said honestly (core/lite-mode.ts), with the 2D / 3D switch (ui/ModeSwitch.tsx).
import { useState } from 'react';
import { openInBrowserHref, type DeviceClass } from '../core/device-class';
import type { LiteReason, MapMode } from '../core/lite-mode';
import type { Lang } from '../core/types';
import { text, type TextKey } from '../i18n';
import { ModeSwitch } from './ModeSwitch';

const WHY: Record<LiteReason, TextKey> = {
  'no-webgl': 'mapMode.whyNoWebgl', 'low-memory': 'mapMode.whyLowMemory', 'save-data': 'mapMode.whySaveData', 'few-cores': 'mapMode.whyFewCores',
  'small-texture': 'mapMode.whySmallTexture', 'software-gpu': 'mapMode.whySoftwareGpu', 'slow-frames': 'mapMode.whySlowFrames', link: 'mapMode.whyLink', user: 'mapMode.whyUser',
};

/** The notice's line for the 2D map: the device's own verdict as "on this phone ... + why", the link's and the
 *  visitor's choice only as what they are. */
export function liteLine(reason: LiteReason, lang: Lang, userAgent: string): string {
  if (reason === 'link' || reason === 'user') return text(lang, WHY[reason]);
  const phone = /Android|iPhone|iPod|Mobile/i.test(userAgent);
  return `${text(lang, phone ? 'mapMode.flatPhone' : 'mapMode.flatDevice')} ${text(lang, WHY[reason])}`;
}

const APP = { instagram: 'Instagram', tiktok: 'TikTok', linkedin: 'LinkedIn', facebook: 'Facebook' };
const T = {
  ro: {
    inApp: (a: string) => `Ai deschis pagina în browserul din ${a}. Harta 3D merge cel mai bine în browserul telefonului.`,
    open: 'Deschide în browser', copy: 'Copiază adresa', copied: 'Adresa e copiată: lipește-o în Safari sau Chrome', close: 'Închide',
  },
  en: {
    inApp: (a: string) => `You opened this in the ${a} browser. The 3D map runs best in your phone's own browser.`,
    open: 'Open in browser', copy: 'Copy the address', copied: 'Address copied: paste it in Safari or Chrome', close: 'Close',
  },
};

export function LiteNotice({ device, lang, href = window.location.href, userAgent = navigator.userAgent, onMode }: { device: DeviceClass; lang: Lang; href?: string; userAgent?: string; /** The 2D / 3D switch's handler; without it the notice only tells. */ onMode?: (mode: MapMode) => void }) {
  const t = T[lang];
  const [gone, setGone] = useState(false);
  const [copied, setCopied] = useState(false);
  if (gone || (!device.inApp && !device.lite)) return null;
  const intent = device.inApp ? openInBrowserHref(href, userAgent) : null;
  const copy = () => { void navigator.clipboard?.writeText(href).then(() => setCopied(true)).catch(() => {}); };
  return (
    <div className="panel lite-notice" role="status">
      {device.inApp && <p>{t.inApp(APP[device.inApp])}</p>}
      {device.lite && <p>{liteLine(device.lite, lang, userAgent)}</p>}
      <div className="lite-actions">
        {device.inApp && (intent ? <a className="chip" href={intent}>{t.open}</a> : <button type="button" className="chip" onClick={copy}>{t.copy}</button>)}
        {/* Without WebGL there is no 3D to switch to. */}
        {device.lite && device.lite !== 'no-webgl' && onMode && <ModeSwitch lite lang={lang} onMode={onMode} where="notice" />}
        <button type="button" className="chip" onClick={() => setGone(true)}>{t.close}</button>
      </div>
      {copied && <p className="small" aria-live="polite">{t.copied}</p>}
    </div>
  );
}

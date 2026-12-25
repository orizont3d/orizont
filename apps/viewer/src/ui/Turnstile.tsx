// Loaded only when one of those shows and a site key is set (VITE_TURNSTILE_SITE): the script comes from
// challenges.cloudflare.com, rendered explicitly into this box, in the page's language. Turnstile is usually invisible
// or one click, and Cloudflare documents its widget as keyboard and screen-reader usable; the box carries a label for
// the region. The token goes to the service, which checks it with the secret (siteverify); a failed check renders a
// fresh widget (the parent changes the `key`).
import { useEffect, useRef } from 'react';

interface TurnstileApi { render(el: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void }
declare global { interface Window { turnstile?: TurnstileApi } }

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;
function load(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true; s.defer = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => { loading = null; reject(new Error('turnstile')); };
    document.head.appendChild(s);
  });
  return loading;
}

export function Turnstile({ siteKey, lang, label, onToken }: { siteKey: string; lang: 'en' | 'ro'; label: string; onToken: (t: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let widget: string | null = null, alive = true;
    load().then((api) => {
      if (!alive || !box.current) return;
      widget = api.render(box.current, { sitekey: siteKey, language: lang, theme: 'auto', size: 'flexible',
        callback: (t: string) => onToken(t), 'expired-callback': () => onToken(null), 'error-callback': () => onToken(null) });
    }, () => onToken(null));
    return () => { alive = false; if (widget && window.turnstile) window.turnstile.remove(widget); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey, lang]);
  return <div role="group" aria-label={label} ref={box} style={{ minHeight: 65, margin: '8px 0' }} />;
}

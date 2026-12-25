// The card at the first opening: whether this browser has seen it (storage may be off: then once a visit). Three
// steps, Explore / Understand / Act, in two versions of the third (residents, city staff). Each sentence names
// something the app has now: layers with their sources, stories, the table, the share panel. The choice of version
// is kept on this browser only, and it never changes the data.
import type { Lang } from './types';

export const INTRO_KEY = 'od-intro-seen';
export const AUDIENCE_KEY = 'od-audience';

export function introSeen(): boolean {
  try { return localStorage.getItem(INTRO_KEY) === '1'; } catch { return false; }
}

/** Link parameters that say nothing about the view: a link with only these is still a first visit. */
const NEUTRAL_PARAMS = /^(l|utm_[a-z]+|fbclid|gclid|ref)$/;

export function hasStateLink(search: string, hash: string): boolean {
  if (hash && hash !== '#') return true;
  for (const k of new URLSearchParams(search).keys()) if (!NEUTRAL_PARAMS.test(k)) return true;
  return false;
}

/** Whether the card opens: this browser has not seen it and the link carries no state. */
export function showIntroAtOpening(seen: boolean, search: string, hash: string): boolean {
  return !seen && !hasStateLink(search, hash);
}

export type Audience = 'residents' | 'staff';
export const AUDIENCES: readonly Audience[] = ['residents', 'staff'];

export function readAudience(): Audience {
  try { const v = localStorage.getItem(AUDIENCE_KEY); return v === 'staff' ? 'staff' : 'residents'; } catch { return 'residents'; }
}
export function saveAudience(a: Audience): void {
  try { localStorage.setItem(AUDIENCE_KEY, a); } catch { /* storage off: it asks again next visit */ }
}

export interface IntroStep { id: 'explore' | 'understand' | 'act'; title: string; text: string }

const STEPS: Record<Lang, { explore: IntroStep; understand: IntroStep; act: Record<Audience, IntroStep> }> = {
  en: {
    explore: { id: 'explore', title: 'Explore', text: 'Pick a place on the globe, then switch layers on and off. Each layer says what it shows and where its data comes from.' },
    understand: { id: 'understand', title: 'Understand', text: 'Open a story to be walked through a place one step at a time, with the chart and the source under each step. The table lists every number the map draws.' },
    act: {
      residents: { id: 'act', title: 'Act', text: 'Share the view you found with a link, or save it as an image. Both carry the sources, so anyone can check them.' },
      staff: { id: 'act', title: 'Act', text: 'Put a view on your own site with the embed code from Share. The sources stay visible in the frame, and the page on how it is made lists every dataset and its license.' },
    },
  },
  ro: {
    explore: { id: 'explore', title: 'Explorează', text: 'Alege un loc de pe glob, apoi pornește sau oprește straturile. Fiecare strat spune ce arată și de unde vin datele lui.' },
    understand: { id: 'understand', title: 'Înțelege', text: 'Deschide o poveste ca să parcurgi un loc pas cu pas, cu graficul și sursa sub fiecare pas. Tabelul listează fiecare cifră pe care o desenează harta.' },
    act: {
      residents: { id: 'act', title: 'Acționează', text: 'Trimite vederea pe care ai găsit-o cu un link sau salvează-o ca imagine. Amândouă poartă sursele, ca oricine să le poată verifica.' },
      staff: { id: 'act', title: 'Acționează', text: 'Pune o vedere pe site-ul tău cu codul de încorporare din Distribuie. Sursele rămân vizibile în cadru, iar pagina despre cum e făcut listează fiecare set de date și licența lui.' },
    },
  },
};

/** The three steps, in order, for a language and a version. */
export function introSteps(lang: Lang, audience: Audience): IntroStep[] {
  const s = STEPS[lang];
  return [s.explore, s.understand, s.act[audience]];
}

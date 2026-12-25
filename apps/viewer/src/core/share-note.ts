import type { OdModule } from './module';
import { creditNotice } from './profile';
import type { Lang, Place } from './types';

export type ShareKind = 'link' | 'file';

const TEXT: Record<Lang, Record<ShareKind, string>> = {
  ro: {
    link: 'Oricine are linkul vede aceeași vedere: locul, camera, ora și straturile. Nimic despre tine nu e în el (nici poziția, nici un cont).',
    file: 'Fișierul pleacă din pagină: odată postat, imaginea e publică. Sursele și licențele merg cu el.',
  },
  en: {
    link: 'Anyone with the link sees the same view: the place, the camera, the hour and the layers. Nothing about you is in it (no position, no account).',
    file: 'The file leaves this page: once posted, the picture is public. The sources and licenses travel with it.',
  },
};

/** The notices of the sources behind these modules in this place, each once. */
export function sourceNotices(mods: (OdModule | undefined)[], place: Place, lang: Lang): string[] {
  const keys = [...new Set(mods.flatMap((m) => (m ? m.credits(place) : [])))];
  return [...new Set(keys.map((k) => place.credits[k]).filter(Boolean).map((c) => creditNotice(c, lang)).filter((n): n is string => !!n))];
}

export function shareNote(kind: ShareKind, lang: Lang, notices: string[] = []): string {
  return [TEXT[lang][kind], ...notices.map((n) => `${n}.`)].join(' ');
}

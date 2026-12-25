// The password-protected demo build (VITE_DEMO=1): the product name stays out of the interface and a small note says
// the instance is not public. The normal build is unchanged.
import type { Lang } from './types';

export const DEMO: boolean = (import.meta.env.VITE_DEMO as string | undefined) === '1';

const NAME: Record<Lang, string> = { ro: 'MapTheClouds Map Stories', en: 'MapTheClouds Map Stories' };
const DEMO_NAME: Record<Lang, string> = { ro: 'Demo', en: 'Demo' };

/** The name shown in the interface: the product's, or the neutral "Demo" in the demo build. */
export const productName = (lang: Lang, demo: boolean = DEMO): string => (demo ? DEMO_NAME : NAME)[lang];
/** OpenCity is the collection, shown with the product's name everywhere (a small second line, or after " · "). */
export const COLLECTION = 'OpenCity';
export const collectionName = (demo: boolean = DEMO): string | null => (demo ? null : COLLECTION);
/** The one-line form: "MapTheClouds Map Stories · OpenCity" (tab titles, share text). */
export const productLine = (lang: Lang, demo: boolean = DEMO): string => (demo ? productName(lang, demo) : `${productName(lang, demo)} · ${COLLECTION}`);

/** The header says so (TopHud). Set to false at the official launch. */
export const PUBLIC_PREVIEW = true;

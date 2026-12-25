import { type Step } from './step-at-time';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import { type Lang } from '../../core/types';

/** A step's big words as the 9:16 clip shows them: the placeholders filled from the manifest, in capitals; null without
 *  them or with a number that cannot be read (null over wrong). */
export function bigTextOf(step: Step, manifest: Manifest | null, lang: Lang): string | null {
  const raw = step.big?.[lang];
  if (!raw) return null;
  const text = fillNumbers(raw, manifest, lang, null);
  return /\{[\w-]+\.[\w-]+\}/.test(text) ? null : text.toLocaleUpperCase(lang);
}

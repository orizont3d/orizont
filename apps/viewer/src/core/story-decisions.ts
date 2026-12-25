import { decisions } from 'virtual:od-story-decisions';
import type { Lang } from './types';

export type DecisionTable = Record<string, { day: number; decision: Partial<Record<Lang, string | null>> }>;

/** The decision of the story `id` in `lang`, or null. */
export function decisionOf(id: string | undefined, lang: Lang, table: DecisionTable = decisions): string | null {
  const text = id ? table[id]?.decision[lang] : null;
  return typeof text === 'string' && text.trim() ? text : null;
}

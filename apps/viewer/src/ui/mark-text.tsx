// A step's text, its marks as buttons (ui/MarkText, lazy) when it has any, else the text as it is.
import { lazy, Suspense } from 'react';
import { MARK_RE, plainMarks } from '../core/marks';
import type { StoryStep } from '../core/stories';
import type { Lang } from '../core/types';

const MarkText = lazy(() => import('./MarkText'));

export function withMarks(text: string, st: StoryStep, lang: Lang, active: boolean) {
  if (!MARK_RE.test(text)) return text;
  const labels: Record<number, string> = {};
  for (const a of st.annotations ?? []) if (a.n) labels[a.n] = a.label[lang];
  return <Suspense fallback={plainMarks(text)}><MarkText text={text} lang={lang} labels={labels} active={active} /></Suspense>;
}

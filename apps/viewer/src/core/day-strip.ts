import type { Story } from './stories';

export const CAMPAIGN_YEAR = 2026, CAMPAIGN_MONTH = 11, DAYS = 30;

export interface DayCard { day: number; date: string; story: Story | null; published: boolean }

/** The 30 cards for a place; `today` is the local date 'YYYY-MM-DD'. */
export function dayCards(stories: Story[], place: string, today: string): DayCard[] {
  return Array.from({ length: DAYS }, (_, i) => {
    const day = i + 1;
    const date = `${CAMPAIGN_YEAR}-${String(CAMPAIGN_MONTH).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const story = stories.find((s) => s.day === day && s.place === place) ?? stories.find((s) => s.day === day) ?? null;
    return { day, date, story, published: today >= date };
  });
}

/** The card a key moves to from `i`, or null for a key the band does not use. */
export function stripKey(key: string, i: number, n: number): number | null {
  if (key === 'ArrowRight' || key === 'ArrowDown') return Math.min(n - 1, i + 1);
  if (key === 'ArrowLeft' || key === 'ArrowUp') return Math.max(0, i - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return null;
}

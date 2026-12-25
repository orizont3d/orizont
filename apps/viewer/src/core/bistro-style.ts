// The one switch of the clip's own style pieces, read from the story's THEME so no other day changes and the story's
// JSON stays as it is (ui/clip-overlay/bistro.ts draws them). Pure.
import type { Story } from './stories';

/** The theme that carries the style. */
export const BISTRO_THEME = 'civic-gust';
export const isBistro = (s: { theme?: string } | null | undefined): boolean => s?.theme === BISTRO_THEME;
export const kitChartCard = (s: Pick<Story, 'clip' | 'theme'> | null | undefined): boolean => s?.clip?.chartCard === 'kit' || isBistro(s);

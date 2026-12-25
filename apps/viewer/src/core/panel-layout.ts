// Where the side panels are and which fold, as data, not wiring: the list below says each panel's id, side, order on
// that side, whether it folds and whether it starts open. The layout spec decides the real arrangement; moving a
// panel to the other side, reordering, or making one start folded is an edit of this list (the shell, the toggles
// and the link / storage state follow it).
import type { Lang } from './types';

export type PanelSide = 'left' | 'right';
export interface PanelConfig {
  id: string;
  side: PanelSide;
  /** Position among the panels of its side (0 = nearest the top; the toggles stack in this order). */
  order: number;
  foldable: boolean;
  openByDefault: boolean;
  /** What the toggle names: "Hide <name>" / "Show <name>". */
  name: Record<Lang, string>;
  /** The short name written along the folded bar (`?f=panouri-pliabile`): "Stories", "Layers". */
  title: Record<Lang, string>;
}

export const PANELS: PanelConfig[] = [
  { id: 'stories', side: 'left', order: 0, foldable: true, openByDefault: true, name: { en: 'the stories panel', ro: 'panoul poveștilor' }, title: { en: 'Stories', ro: 'Povești' } },
  { id: 'layers', side: 'right', order: 0, foldable: true, openByDefault: true, name: { en: 'the layers panel', ro: 'panoul straturilor' }, title: { en: 'Layers', ro: 'Straturi' } },
];

export const panelsOf = (side: PanelSide, list: PanelConfig[] = PANELS) => list.filter((p) => p.side === side).sort((a, b) => a.order - b.order);

/** The panel ids folded by default for a screen (a narrow one folds every foldable panel that is not open by default). */
export const defaultFolded = (list: PanelConfig[] = PANELS): string[] => list.filter((p) => p.foldable && !p.openByDefault).map((p) => p.id);

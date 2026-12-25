// The asphalt is the day's accent (stories/08-utopia-cluj.json, parkGrow.accent #e4572e on the hero), the green the
// map's park (map/park-grow.ts). Each has a shade for a dark card and one for a light card, chosen so that the mark
// keeps 3:1 against its card (WCAG 1.4.11, non-text) and a label written in it 4.5:1 (1.4.3); the tests hold both.
import { inkFor, luminance } from './common';

export type Camp = 'asphalt' | 'green' | 'square' | 'missing';
export interface Camps { asphalt: string; green: string; square: string; missing: string }

/** On a dark card (the clip's glass over the blue-hour map). */
export const CAMPS_DARK: Camps = { asphalt: '#ff7a52', green: '#8fd17a', square: '#c6efb4', missing: '#aab4bf' };
/** On a light card. */
export const CAMPS_LIGHT: Camps = { asphalt: '#b8401d', green: '#2f6e25', square: '#1f4f19', missing: '#5c6670' };
/** The map's own fills (map/park-grow.ts and the story's accent): what the legend's swatches stand for. */
export const CAMPS_MAP: Camps = { asphalt: '#e4572e', green: '#6fae5c', square: '#2f7d32', missing: '#9aa3ad' };

/** The camps for the card the piece draws on, from the map's background (dark map: dark card). */
export const campsFor = (bg?: string): Camps => (inkFor(bg).dark ? CAMPS_DARK : CAMPS_LIGHT);
/** The opaque colour the card's glass reads as (for the contrast tests and the lab). */
export const cardOpaque = (dark: boolean) => (dark ? '#151a21' : '#f6f3ee');
/** Whether a colour is light (picks a dark text over a swatch of it). */
export const isLight = (hex: string) => luminance(hex) > 0.35;

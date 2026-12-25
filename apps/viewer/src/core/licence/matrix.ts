// The one licence matrix: 5 tiers x 8 uses, read from schemas/licence-matrix.json (the pipeline reads the same file).
import file from '../../../../../schemas/licence-matrix.json';
import type { Cell, Tier, Use } from './types';

export const MATRIX = file.tiers as Record<Tier, Record<Use, Cell>>;
export const CONDITIONS = file.conditions as Record<Tier, string>;

export const cell = (tier: Tier, use: Use): Cell => MATRIX[tier][use];

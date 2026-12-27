// SPDX-License-Identifier: Apache-2.0
// The types of legend-kinds.mjs (the legend gate: a symbol follows the map's geometry).
export type Geometry = 'line' | 'point' | 'area';
export const SYMBOLS: Geometry[];
export function layerGeometry(layer: unknown): Geometry | null;
export function entrySymbol(it: unknown): Geometry | 'other';
export function declaresKind(it: unknown): boolean;
export function moduleGeometries(layers: unknown[] | undefined): Geometry[];
export function itemGeometry(it: unknown, module: string, layers: unknown[] | undefined): Geometry[] | null;
export interface GateStory { id: string; place: string; steps: { key?: { items?: unknown[] }; modules?: string[]; fx?: Record<string, unknown> }[] }
export function legendKindProblems(stories: GateStory[], places: Record<string, { layers?: Record<string, unknown[]>; legends?: Record<string, unknown[]> } | undefined>): { fail: string[]; report: string[] };
export function fromLibraryStory(raw: Record<string, unknown>): GateStory;

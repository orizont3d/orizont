// Types of story-decisions-lib.mjs, for the build plugin and the tests.
export interface PublicDecision { day: number; decision: { en: string | null; ro: string | null } }
export const PICKED_FIELDS: string[];
export const NOT_SCANNED: string[];
export const INTERNAL_MARKERS: string[];
export function storyOfDay(d: unknown, idOf?: (file: string) => string | null): string | null;
export function pickDecisions(data: unknown, published: Iterable<string>, idOf?: (file: string) => string | null): Record<string, PublicDecision>;
export function storyIdReader(root: string, storiesDir?: string): (file: string) => string | null;
export function internalValues(data: unknown): { field: string; value: string }[];
export function decisionProblems(files: Record<string, string>, data: unknown, shipped: Iterable<string>, idOf?: (file: string) => string | null): { leaks: string[]; unshipped: string[]; missing: string[]; values: number; picked: number };

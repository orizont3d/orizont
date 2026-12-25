// Types of check-public-dates-lib.mjs, for its test.
export type DateHit = { id: string; path: string; line: number; kind: string; detail: string; text?: string };
export type DateException = { id: string; path: string; text: string; reason: string; looked?: string };
export const MAX_AGE_DAYS: number;
export const TIME_WORDS: RegExp[];
export const LEGAL_RUNNING: RegExp;
export function storyTexts(node: unknown, path?: string, out?: { path: string; text: string }[]): { path: string; text: string }[];
export function placeholderLayers(text: string): string[];
export function timeWords(text: string): string[];
export function ageDays(extracted: string, today: string): number;
export function lineOf(raw: string, text: string, nth?: number): number;
export function dateHits(id: string, story: unknown, raw: string, manifest: Record<string, { extracted?: string }>, today: string): DateHit[];
export function scanPublished(published: string[], storiesDir: string, dataDir: string, today: string): { stories: number; hits: DateHit[] };
export function collapseLocales(hits: DateHit[]): DateHit[];
export const NEAR_BEFORE: number;
export const NEAR_AFTER: number;
export function nearTimeWords(text: string): { word: string; layer: string }[];
export function datedAs(text: string): string[];
export function applyExceptions(hits: DateHit[], exceptions: DateException[]): { hits: DateHit[]; excepted: DateHit[]; stale: DateException[] };

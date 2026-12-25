// Types of check-public-assets-lib.mjs, for its test and for public-assets-prune.ts (tsc -b checks both).
export const FOLDERS: string[];
export const BUILD_FOLDERS: string[];
export const TEMPLATES: [RegExp, string][];
export const CREDIT_FILE: RegExp;
export function filmsOf(o: unknown): string[];
export function assetProblems(dist: string, opts?: { films?: string[] }): { fails: string[]; ok: string[]; counts: Record<string, number>; unasked: string[] };

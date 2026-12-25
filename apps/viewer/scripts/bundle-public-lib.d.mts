// Types of bundle-public-lib.mjs, for its test.
export function htmlAssets(html: string): string[];
export function staticImports(code: string, dir?: string): string[];
export function firstScreen(html: string, read: (file: string) => string | null, eager?: string[]): string[];
export function limitOf(bytes: number): number;
export function overLimits(measured: Record<string, number>, limits: Record<string, number>): string[];
export const NOT_FIRST: RegExp[];
export function notFirstHits(first: string[], rules?: RegExp[]): string[];
export function staleRules(all: string[], rules?: RegExp[]): string[];

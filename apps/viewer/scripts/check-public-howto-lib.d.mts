// Types of check-public-howto-lib.mjs, for its tests.
export const HOWTO_ORIGIN: string;
export const HOWTO_FILE: RegExp;
export const INDEXABLE: RegExp[];
export function howtoCanonical(file: string): string;
export function howtoIndexing(files: Record<string, string>): { howto: string[]; problems: string[] };

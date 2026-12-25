// Types of public-dist-clean.mjs, for public-assets-prune.ts and the test.
export function stripImage(buf: Buffer): Buffer | null;
export function stripSourceMap(text: string): string;
export function cleanDist(dist: string, credits: string): { maps: string[]; mapComments: string[]; images: string[]; credits: string[]; notesOut: string[] };

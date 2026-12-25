// The types of stand-in.mjs for the TypeScript tests that import it (the module itself stays plain JavaScript).
export const root: string;
export const DAYS: string[];
export function readJson(p: string): unknown;
export function dayStories(): unknown[];
export function standInManifest(placeId: string): Record<string, unknown>;
export function writeStandIn(): () => void;

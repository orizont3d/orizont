// Types of check-public-heights-lib.mjs, for its test.
export const SWITCHED_STEPS: string[];
export function offSteps(switches: Record<string, unknown>): string[];
export function heightCounts(name: string, manifest: unknown): { where: string; counts: Record<string, number> }[];
export function heightLicenceProblems(manifests: Record<string, unknown>, switches: Record<string, unknown>): string[];
export function readDataManifests(dataDir: string): Record<string, unknown>;

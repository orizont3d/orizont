// SPDX-License-Identifier: Apache-2.0
// The types of story-parity.mjs (Story and Video from one story file).
export function storyFields(story: unknown): Map<string, Set<string>>;
export function declaredModes(story: unknown): [string, unknown[], string][];
export const BRANCH: RegExp[];
export function branchLines(text: string): [number, string][];
export interface ParityGap { field: string; size: string; what: string; story: string; where: string[] }
export function storyParity(o: {
  stories: { id: string; file: unknown }[];
  registry: { mode?: string; videoOnly: Record<string, unknown>; tooling?: Record<string, string> };
  approved: { exceptions?: Record<string, { fields?: string[] }> };
  sources: Record<string, string>;
  elements?: Record<string, { home: string; fields: readonly string[] }>;
  renderers?: string[];
  baseline?: Record<string, number>;
}): { fail: string[]; gaps: ParityGap[]; branches: string[] };

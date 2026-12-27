// Types of public-allow.mjs, for its test and the build plugin.
type Why = Map<string, Set<string>>;
export interface Required { stories: Why; modules: Why; themes: Why; fx: Why; missing?: Why; places?: Set<string> }
export interface ModuleList { html?: string[]; env?: Record<string, boolean>; modules: Record<string, { chunks?: string[] }> }
export const ALLOW_FILE: URL;
export const LOC_MODULES: string[];
export function loadAllow(file?: URL | string): any;
export function listFileOf(dist: string): string;
export function requiredContent(root: string, inputs: { published: string[]; places: string[]; mainThemes?: string[] }, dirs?: { stories: string; places: string }): Required & { missing: Why; heldOut: Map<string, string>; places: Set<string> };
export function moduleRequires(text: string): string[];
export function privateOnly(root: string, id: string, places: string[], placesDir?: string): string | null;
export function fxAlwaysOn(viewerSrc: string): string[];
export function fxImports(source: string, fromFile: string): { keys: string[]; spec: string; file: string }[];
export function fxStrip(root: string, requiredFx: Why): Map<string, string>;
export function withExt(root: string, rel: string): string | undefined;
export function gateProblems(list: ModuleList, ctx: { allow: any; classOf: (m: string) => string; required: Partial<Required>; strip: Map<string, string> }): string[];
export function decidedFor(allow: any, m: string, env?: Record<string, boolean>): any;
export function publicInputs(root: string, dirs?: { stories: string; places: string }): Promise<{ published: string[]; places: string[]; mainThemes: string[] }>;
export { relative } from 'node:path';

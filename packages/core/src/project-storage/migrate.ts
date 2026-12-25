// Each schema (project, theme, story) has a `version`; an ordered list of pure steps `vN -> vN+1` runs when a file, a
// saved project or a link is opened. The input is never changed (the original stays until the first successful save);
// going back is refused with a clear message (a newer file is never cut down to an older shape).
import { PROJECT_VERSION } from '@orizont3d/core/project/model';
import type { Migration, MigrationResult } from './types';

export type SchemaKind = 'project' | 'theme' | 'story';

/** The steps for the project schema. v1 is the first version: nothing to run yet. A step is added here with its fixture test. */
export const PROJECT_MIGRATIONS: Migration[] = [];

/** The list is a chain: each step goes one version up, with no gap and no repeat (the tests call this on every list). */
export function checkChain(list: Migration[], current: number): string[] {
  const issues: string[] = [];
  const sorted = [...list].sort((a, b) => a.from - b.from);
  sorted.forEach((m, i) => {
    if (m.to !== m.from + 1) issues.push(`step ${m.from} -> ${m.to} must go one version up`);
    if (i > 0 && m.from !== sorted[i - 1].to) issues.push(`no step from ${sorted[i - 1].to}${m.from === sorted[i - 1].from ? ' (two steps from the same version)' : ''}`);
  });
  if (sorted.length && sorted[sorted.length - 1].to !== current) issues.push(`the last step ends at ${sorted[sorted.length - 1].to}, the current version is ${current}`);
  return issues;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function migrate(doc: unknown, kind: SchemaKind, list: Migration[], current: number): MigrationResult {
  const copy = (() => { try { return structuredClone(doc); } catch { return doc; } })();
  const fail = (from: number | null, issue: string): MigrationResult => ({ ok: false, doc: copy, from, to: from, applied: [], issues: [issue] });
  if (!isObj(copy)) return fail(null, `a ${kind} file must be a JSON object`);
  const v = copy.version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return fail(null, `the ${kind} has no valid version`);
  if (v > current) return fail(v, `the ${kind} is version ${v}; this app reads up to ${current}. Update the app to open it (an older app never rewrites a newer file).`);
  let cur: Record<string, unknown> = copy;
  let at = v;
  const applied: string[] = [];
  while (at < current) {
    const step = list.find((m) => m.from === at);
    if (!step || step.to !== at + 1) return { ok: false, doc: copy, from: v, to: at, applied, issues: [`no migration from version ${at} to ${at + 1}`] };
    try {
      const next = step.run(cur);
      if (!isObj(next)) return { ok: false, doc: copy, from: v, to: at, applied, issues: [`the migration ${at} -> ${at + 1} did not return an object`] };
      cur = { ...next, version: step.to };
    } catch (e) {
      return { ok: false, doc: copy, from: v, to: at, applied, issues: [`the migration ${at} -> ${at + 1} failed (${(e as Error).message})`] };
    }
    applied.push(`${step.from} -> ${step.to}: ${step.describe}`);
    at = step.to;
  }
  return { ok: true, doc: cur, from: v, to: at, applied, issues: [] };
}

export const migrateProject = (doc: unknown, list: Migration[] = PROJECT_MIGRATIONS, current = PROJECT_VERSION) => migrate(doc, 'project', list, current);

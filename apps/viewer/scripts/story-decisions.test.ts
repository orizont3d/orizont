// "Why this map?": of stories/decisions/30-decisions.json the app gets an allow-list only (the day and the
// decision in each language), for the published stories only; the dist check (check-public-decisions.mjs, in `npm
// run check:public`) fails on any internal value in a build.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decisionProblems, internalValues, pickDecisions, PICKED_FIELDS, storyIdReader } from './story-decisions-lib.mjs';
import { storyDecisions } from './story-decisions-plugin.ts';
import { PUBLISHED } from './public-catalog.ts';

const root = resolve(import.meta.dirname, '../../..');
const FILE = join(root, 'stories/decisions/30-decisions.json');
const ref = (file: string, line: number) => ({ file, line });
const posted = (day: number, story: string, en: string, ro: string | null, extra: Record<string, unknown> = {}) => ({
  day, challenge: 'Points', status: 'posted', kind: 'note', confirmed: true,
  decision: { en, ro }, label: { en: en.slice(0, 20), ro: ro?.slice(0, 20) ?? null },
  source: { en: ref('notes/decisions-30.md', 47), ro: ro ? ref('notes/decisions-30.md', 48) : null },
  at: [23.5, 46.7], atFrom: { story: `stories/${story}.json`, step: 5, field: 'cam' },
  sheetChallenge: { text: 'how do you keep 44,310 points readable at every scale?', source: ref('notes/post-01.md', 15) },
  confirmedNote: 'a private note', labelNote: 'a short label note', ...extra,
});
const data = {
  note: 'Every text is quoted, never written here (notes/decisions-30.md).',
  days: [
    posted(1, '01-copacii-cluj', 'I wanted each point to come alive.', 'Am vrut ca fiecare punct să prindă viață.'),
    posted(2, '02-liniile-cluj', 'I drew the contours from the river out.', null),
    posted(3, '03-held-cluj', 'A decision of a story that is not published.', 'O decizie nepublicată.'),
    posted(4, '04-wait-cluj', 'A method sentence waiting for her.', 'O propoziție care așteaptă.', { kind: 'method', confirmed: false }),
    { day: 30, status: 'todo', kind: null, confirmed: false, decision: null, label: null, source: null, at: null, atFrom: null, todo: 'TODO: the day is not posted yet' },
  ],
};
const published = ['01-copacii-cluj', '02-liniile-cluj', '04-wait-cluj'];

describe('the story decisions, picked by an allow-list', () => {
  it('keeps only the day and the decision in each language, for the published, posted and confirmed days', () => {
    const p = pickDecisions(data, published);
    expect(Object.keys(p).sort()).toEqual(['01-copacii-cluj', '02-liniile-cluj']);
    expect(p['01-copacii-cluj']).toEqual({ day: 1, decision: { en: 'I wanted each point to come alive.', ro: 'Am vrut ca fiecare punct să prindă viață.' } });
    for (const v of Object.values(p)) { expect(Object.keys(v).sort()).toEqual(['day', 'decision']); expect(Object.keys(v.decision).sort()).toEqual(['en', 'ro']); }
    expect(PICKED_FIELDS).toEqual(['day', 'decision.en', 'decision.ro']);
  });
  it('leaves a language with no posted text null, never filled from the other', () => {
    expect(pickDecisions(data, published)['02-liniile-cluj'].decision).toEqual({ en: 'I drew the contours from the river out.', ro: null });
  });
  it('maps a day to its story by the story file\'s own id', () => {
    const p = pickDecisions(data, ['copaci'], (f) => (f === 'stories/01-copacii-cluj.json' ? 'copaci' : null));
    expect(Object.keys(p)).toEqual(['copaci']);
  });
  it('lists every internal value (sources, notes, the sheet\'s line, the TODO, the note), and no public one', () => {
    const v = internalValues(data).map((x) => x.value);
    expect(v).toContain('notes/decisions-30.md');
    expect(v).toContain('notes/post-01.md');
    expect(v).toContain('a private note');
    expect(v).toContain('how do you keep 44,310 points readable at every scale?');
    expect(v).toContain('TODO: the day is not posted yet');
    expect(v).not.toContain('I wanted each point to come alive.');
    expect(v).not.toContain('stories/01-copacii-cluj.json');
  });
  it('the dist check: a clean build passes; a source path, a note, a field name or an unpublished decision fails it', () => {
    const app = `const d={"01-copacii-cluj":{day:1,decision:{en:"I wanted each point to come alive.",ro:"Am vrut ca fiecare punct să prindă viață."}},"02-liniile-cluj":{day:2,decision:{en:"I drew the contours from the river out.",ro:null}}}`;
    const clean = decisionProblems({ 'assets/index.js': app }, data, published);
    expect(clean).toMatchObject({ leaks: [], unshipped: [], missing: [], picked: 2 });
    expect(clean.values).toBeGreaterThan(5);
    for (const leak of ['notes/decisions-30.md', 'notes/post-01.md', 'a private note', '{confirmedNote:1}', 'how do you keep 44,310 points readable at every scale?'])
      expect(decisionProblems({ 'assets/index.js': app, 'assets/x.js': leak }, data, published).leaks.length, leak).toBeGreaterThan(0);
    expect(decisionProblems({ 'assets/index.js': app + '"A decision of a story that is not published."' }, data, published).unshipped).toHaveLength(1);
    expect(decisionProblems({ 'assets/index.js': 'const d={}' }, data, published).missing).toEqual(['01-copacii-cluj en', '01-copacii-cluj ro', '02-liniile-cluj en']);
  });
  it('is wired into check:public, after the dist check', () => {
    const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['check:public']).toContain('node scripts/check-public-dist.mjs dist-public && node scripts/check-public-decisions.mjs dist-public &&');
  });
  it.skipIf(!existsSync(FILE))('on the real file: only published stories, only the allowed keys, nothing internal', () => {
    const table = storyDecisions(root);
    const ids = Object.keys(table);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(PUBLISHED, id).toContain(id);
      expect(Object.keys(table[id]).sort()).toEqual(['day', 'decision']);
      expect(Object.keys(table[id].decision).sort()).toEqual(['en', 'ro']);
      expect(existsSync(join(root, 'stories', `${id}.json`)) || storyIdReader(root)(`stories/${id}.json`) !== null, id).toBe(true);
    }
    // the Manhattan twins of a day are not given the Cluj story's decision (it speaks of Cluj)
    expect(ids.filter((id) => id.includes('manhattan'))).toEqual([]);
    const json = JSON.stringify(table);
    const raw = JSON.parse(readFileSync(FILE, 'utf8'));
    for (const { value } of internalValues(raw)) expect(json.includes(value), value).toBe(false);
  });
});

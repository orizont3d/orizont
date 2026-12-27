// SPDX-License-Identifier: Apache-2.0
// The Story and Video gate (story-parity.mjs) on samples, and its files: the registry names every panel the reading's
// map leaves out, its exceptions are the approved ones, the proposal is not read.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { branchLines, declaredModes, storyFields, storyParity } from './story-parity.mjs';
import { STEP_ELEMENTS } from '@orizont3d/viewer/core/step-elements';

const here = import.meta.dirname;
const json = (f: string) => JSON.parse(readFileSync(join(here, f), 'utf8'));
const approved = { exceptions: { key: { fields: ['step.key'] } } };
const registry = { mode: 'report', videoOnly: {
  'step.key': { exception: 'key', what: 'the key card' },
  'step.people': { gap: 'S', what: 'the people row' },
  'step.figure': { story: 'page.js', what: 'the figure' },
} };
const sources = { 'frame.ts': 'f.step.key; step.people; st.figure; fx.ride; story.steps; st.fx', 'page.js': 'raw["x-figure"]; const figure = 1;' };
const place = (...fields: string[]) => ({ home: 'place', fields });
const base = { registry, approved, sources, elements: { key: place('step.key'), people: place('step.people'), figure: place('step.figure') } };

describe('Story and Video from one story file', () => {
  it('reads the fields of a story by where they sit', () => {
    const f = storyFields({ id: 'x', clip: { north: false }, steps: [{ key: { items: [{ color: '#000', shape: 'dot' }] }, fx: { legend: [{ t: 'ride' }] } }] });
    expect([...f.keys()].sort()).toEqual(['clip.north', 'fx.legend', 'key.items', 'keyItem.color', 'keyItem.shape', 'legend.ride', 'step.fx', 'step.key', 'story.clip', 'story.id', 'story.steps']);
  });

  it('a field no renderer reads fails; a gap is listed in report mode and fails in block mode', () => {
    const story = { id: 's', file: { steps: [{ people: 1, figure: 2, weird: 3 }] } };
    const r = storyParity({ ...base, stories: [story] });
    expect(r.fail).toEqual(['s: step.weird (step 1) is read by no renderer']);
    expect(r.gaps.map((g) => g.field)).toEqual(['step.people']);
    const b = storyParity({ ...base, registry: { ...registry, mode: 'block' }, stories: [story] });
    expect(b.fail).toContain('s: step.people is drawn in the Video, not in the reading (the people row)');
  });

  it('the registry: an element left to the page and not listed, a renderer that no longer names its field, an exception not approved', () => {
    const r = storyParity({ ...base, stories: [], elements: { ...base.elements, chapter: place('step.chapter') },
      sources: { ...sources, 'page.js': 'nothing here' }, approved: { exceptions: {} } });
    expect(r.fail).toEqual([
      'registry: step.chapter (chapter) is left to the page (step-elements.ts, home "place") and story-parity.json does not say what draws it',
      'registry: step.key is set as exception "key", which the approved list does not hold for it',
      'registry: step.figure is said to be drawn by page.js, which no longer names it',
    ]);
  });

  it('a field the shared code draws needs no entry, and is no gap', () => {
    const elements = { ...base.elements, people: { home: 'card', fields: ['step.people'] }, label: { home: 'card', fields: ['step.label'] } };
    expect(storyParity({ ...base, elements, stories: [] }).fail).toEqual(['registry: step.people is a gap, yet step-elements.ts draws it in the reading']);
  });

  it('a mode declared for a field only an approved exception may have', () => {
    expect(declaredModes({ steps: [{ key: { modes: ['video'] }, fx: { lensFlare: { modes: ['video'] } } }] })).toEqual([['step.key', ['video'], 'step 1'], ['fx.lensFlare', ['video'], 'step 1']]);
    const r = storyParity({ ...base, sources: { ...sources, 'x.ts': 'modes lensFlare' }, stories: [{ id: 's', file: { steps: [{ key: { modes: ['video'] }, fx: { lensFlare: { modes: ['video'] } } }] } }] });
    expect(r.fail).toEqual(['s step 1: fx.lensFlare is drawn in the video only, and the approved exceptions do not allow it']);
  });

  it('a per-story branch in a renderer: counted, comments left out; one over the baseline fails', () => {
    expect(branchLines("if (story.id === '25-cer-cultural-cluj') x();\n// story.id === 'a'\nconst y = clip.day >= 24;\n/** e.g. \"02-liniile-cluj\" */").map(([n]) => n)).toEqual([1, 3]);
    const r = storyParity({ ...base, stories: [], sources: { ...sources, 'r.ts': "if (place === 'cluj-napoca') a();" }, renderers: ['r.ts'], baseline: {} });
    expect(r.fail).toEqual(["r.ts: 1 per-story branches, 0 before; a story's own behavior goes into its story file"]);
    expect(storyParity({ ...base, stories: [], sources: { ...sources, 'r.ts': "if (place === 'cluj-napoca') a();" }, renderers: ['r.ts'], baseline: { 'r.ts': 1 } }).fail).toEqual([]);
  });

  it("the files: every element left to the page is in the registry; the exceptions are the approved seven", () => {
    const reg = json('story-parity.json') as { videoOnly: Record<string, { exception?: string }> };
    const shared = new Set(Object.values(STEP_ELEMENTS).filter((e) => ['map', 'card', 'text'].includes(e.home)).flatMap((e) => e.fields as readonly string[]));
    for (const e of Object.values(STEP_ELEMENTS)) for (const f of e.fields) expect(shared.has(f) || !/^(step|fx|clip|story)\./.test(f) || !!reg.videoOnly[f], f).toBe(true);
    const ex = json('parity-exceptions.json') as { exceptions: Record<string, { fields: string[] }> };
    expect(Object.keys(ex.exceptions).sort()).toEqual(['brand', 'key', 'legendCard', 'north', 'scale', 'sources', 'title']);
    for (const [f, e] of Object.entries(reg.videoOnly)) if (e.exception) expect(ex.exceptions[e.exception]?.fields, f).toContain(f);
    // the candidates still to approve, each with its reason and none approved yet (a file the public repository does not hold)
    if (!existsSync(join(here, 'parity-exceptions.PROPOSAL.json'))) return;
    const proposal = json('parity-exceptions.PROPOSAL.json') as { candidates: Record<string, { reason: string; fields: string[] }> };
    for (const [k, c] of Object.entries(proposal.candidates)) { expect(c.reason, k).toBeTruthy(); expect(ex.exceptions[k], k).toBeUndefined(); }
  });
});

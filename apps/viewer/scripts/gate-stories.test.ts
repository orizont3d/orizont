import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gateStories } from './gate-stories.ts';

const checkout = () => { const root = mkdtempSync(join(tmpdir(), 'gate-')); mkdirSync(join(root, 'stories')); return root; };

describe('the stories a gate checks', () => {
  it('--here: every story file of the checkout; none is a problem, never a pass', () => {
    const root = checkout();
    expect(gateStories(root, ['--here'])).toEqual({ stories: [], missing: ['no story to check'] });
    writeFileSync(join(root, 'stories/a.json'), '{"id":"a","steps":[]}');
    expect(gateStories(root, ['--here']).stories.map((s) => s.id)).toEqual(['a']);
    expect(gateStories(root, ['--here=/no/such/folder']).missing).toEqual(['no story to check']);
  });
  it('by default the published list: a listed story without a file is a problem', () => {
    const root = checkout(), list = join(root, 'list.json');
    writeFileSync(list, '{"stories":["a"]}');
    expect(gateStories(root, [], list).missing).toEqual(['a: published, but there is no story file']);
  });
});

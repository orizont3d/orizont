import { describe, expect, it } from 'vitest';
import { STORY_PAGE_FLAG, oldStoryOn, storyPageOn, storyPageRoute } from './story-page-flag';

describe('the story page is the default; the old Story only in a dev build (?f=story-vechi)', () => {
  it('is on by default, with no flag in the link', () => {
    expect(STORY_PAGE_FLAG.enabled).toBe(true);
    expect(storyPageRoute('?story=01-copacii-cluj&s=3', false)).toBe('01-copacii-cluj');
    expect(storyPageRoute('?story=01-copacii-cluj&s=3', true)).toBe('01-copacii-cluj');
  });
  it('the old switch still reads and changes nothing', () => {
    expect(storyPageOn('?f=story-ca-exemplele')).toBe(true);
    expect(storyPageOn('?f=drapare,story-ca-exemplele')).toBe(true);
    expect(storyPageOn('?f=drapare&f=story-ca-exemplele')).toBe(true);
    expect(storyPageOn('?f=story')).toBe(false);
    expect(storyPageRoute('?story=02-liniile-cluj&f=story-ca-exemplele', true)).toBe('02-liniile-cluj');
  });
  it('a dev build opens the old Story with ?f=story-vechi (alone, in a list or repeated)', () => {
    for (const q of ['?story=02-liniile-cluj&f=story-vechi', '?story=02-liniile-cluj&f=a,story-vechi', '?story=02-liniile-cluj&f=a&f=story-vechi']) {
      expect(oldStoryOn(q, false), q).toBe(true);
      expect(storyPageRoute(q, false), q).toBeNull();
    }
    expect(oldStoryOn('?f=story-ca-exemplele', false)).toBe(false);
  });
  it('the public build never opens the old Story: the flag does nothing there', () => {
    expect(oldStoryOn('?story=02-liniile-cluj&f=story-vechi', true)).toBe(false);
    expect(storyPageRoute('?story=02-liniile-cluj&f=story-vechi', true)).toBe('02-liniile-cluj');
  });
});

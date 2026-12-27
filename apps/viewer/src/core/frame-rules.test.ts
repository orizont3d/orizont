import { describe, expect, it } from 'vitest';
import { FRAME_RULES, frameRules } from './frame-rules';

describe('the rules of a clip\'s frame', () => {
  it('one default for every story, whatever its day or id', () => {
    for (const day of [0, 5, 23, 31]) expect(frameRules({ id: 'x', day, clip: {} } as never)).toEqual(FRAME_RULES);
    expect(frameRules({})).toEqual(FRAME_RULES);
  });
  it('a story sets its own', () => {
    expect(frameRules({ clip: { lineClear: false, northWhen: 'turned' } as never })).toEqual({ ...FRAME_RULES, lineClear: false, northWhen: 'turned' });
  });
});

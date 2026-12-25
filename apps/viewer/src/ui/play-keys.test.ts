import { describe, expect, it } from 'vitest';
import { playKeyAction } from './play-keys';

const at = (o: Partial<{ inSlider: boolean; inButton: boolean; finished: boolean }> = {}) => ({ inSlider: false, inButton: false, finished: false, ...o });

describe('Play\'s keys', () => {
  it('Space holds or plays wherever the focus is, a control button or the slider included; at the end, it starts again', () => {
    expect(playKeyAction(' ', at())).toBe('hold');
    expect(playKeyAction(' ', at({ inButton: true }))).toBe('hold');
    expect(playKeyAction(' ', at({ inSlider: true }))).toBe('hold');
    expect(playKeyAction(' ', at({ finished: true }))).toBe('restart');
  });
  it('Enter stays a button\'s own (keyboard access); outside one, it starts a finished clip again', () => {
    expect(playKeyAction('Enter', at({ inButton: true }))).toBeNull();
    expect(playKeyAction('Enter', at({ finished: true }))).toBe('restart');
    expect(playKeyAction('Enter', at())).toBeNull();
  });
  it('the arrows step, but not in a slider or on a button; Escape leaves', () => {
    expect(playKeyAction('ArrowLeft', at())).toBe('back');
    expect(playKeyAction('ArrowRight', at())).toBe('on');
    expect(playKeyAction('ArrowRight', at({ inSlider: true }))).toBeNull();
    expect(playKeyAction('ArrowRight', at({ inButton: true }))).toBeNull();
    expect(playKeyAction('Escape', at({ inButton: true }))).toBe('pause');
  });
});

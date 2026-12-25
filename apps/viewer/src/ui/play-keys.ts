// Play's keys (video controls: Space pauses and plays from anywhere, a focused control
// button included, never replaying it). Pure: the key and where it was pressed in, the action out.
export type PlayKeyAction = 'pause' | 'hold' | 'restart' | 'back' | 'on' | null;

/** `inSlider`: a slider has the focus (its arrows are its own); `inButton`: a button of the controls has it (Enter is its
 *  own; Space is Play's, everywhere); `finished`: the clip has played to its end. */
export function playKeyAction(key: string, at: { inSlider: boolean; inButton: boolean; finished: boolean }): PlayKeyAction {
  if (key === 'Escape') return 'pause';
  if (key === ' ' || key === 'Spacebar') return at.finished ? 'restart' : 'hold';
  if (at.inSlider) return null;
  if (key === 'Enter') return at.inButton || !at.finished ? null : 'restart';
  if (at.inButton) return null;
  if (key === 'ArrowLeft') return 'back';
  if (key === 'ArrowRight') return 'on';
  return null;
}

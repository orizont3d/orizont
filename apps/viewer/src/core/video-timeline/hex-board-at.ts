import { type Story } from '../stories';
import { stepAt } from './step-at';

/** The hex board at t: seconds into a step that shows it (`fx.hexBoard.enabled`); null elsewhere. */
export function hexBoardAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const d = (s.steps[i]?.fx as { hexBoard?: { enabled?: boolean } } | undefined)?.hexBoard;
  return d?.enabled ? Math.max(0, t - start) : null;
}

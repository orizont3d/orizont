// "Null over wrong" for the numbers of the visible area: when nothing has been counted in view but the place has the
// data (its manifest count is above 0), the tiles are still loading or the view is too far out to draw the objects;
// a 0 would be a false statement. The counts then show "-" with a hint, and the layer's sentence waits.
import type { Stat } from './module';

export function unreadView(rowsInView: number, totalCount: number | undefined): boolean {
  return rowsInView === 0 && (totalCount ?? 0) > 0;
}

/** The stats with every count of 0 turned into "not known yet" while the view is unread. */
export function guardStats(stats: Stat[], unread: boolean): Stat[] {
  return unread ? stats.map((s) => (s.value === 0 ? { ...s, value: null } : s)) : stats;
}

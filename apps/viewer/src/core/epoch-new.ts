// "New since the step before": in an animation through the epochs, the cells that appeared in the last epoch
// shown are hatched over their colour, so the eye sees what was just added. Pure; applyEpoch uses it.

/** The epochs that are new at `epoch` (a year, possibly between two epochs while the counter runs): the epochs after
 *  the one before the latest reached and up to it. Null before the first epoch or without a year (nothing hatched). */
export function newWindow(values: number[], epoch: number | undefined): [number, number] | null {
  if (epoch === undefined) return null;
  const reached = values.filter((v) => v <= epoch);
  if (!reached.length || reached.length === 1) return null;
  return [reached[reached.length - 2], reached[reached.length - 1]];
}

/** The id of the hatch image the map draws on request: diagonal lines of a colour ('hatch:rrggbb'). */
export const HATCH_PREFIX = 'hatch:';

// The global view's visible entry on the start globe. The view stays off on every load unless the link says
// `global=1`; the switch turns it on and off and the link follows (`global=1` written by core/url-state.ts while it
// is on). Never in an export (zero live requests, spec R4) and never offered in an embed.
import { isExportLink } from './lite-mode';
import { parseEmbed } from './embed';
import { PUBLIC } from './public-build';

/** No switch on the start globe, and `global=1` turns nothing on, so nothing is read from the live proxy. The
 *  satellites were the cause; the view comes back after that fix, the satellites and the wind still held
 *  (HELD_FROM_PUBLIC in live-source.ts). The live snapshots recorded inside a story are not live reads and still play
 *  (use-global-layers.ts `clip`). */
export const LIVE_VIEW_HELD_FROM_PUBLIC = true;

/** The start screen reads the earthquakes (ui/use-clocks.ts useQuakes) only on the start screen, and not in the public
 *  build while its live view is held: there they were drawn only by the live view, so the read showed nothing. */
export const quakesRead = (home: boolean, publicBuild: boolean = PUBLIC): boolean => home && !(publicBuild && LIVE_VIEW_HELD_FROM_PUBLIC);

/** The switch is offered on the start globe of a normal page: not in an export or a cut, not in an embed, not in the
 *  public build while the live view is held from it. */
export const globalEntryOffered = (search: string, publicBuild: boolean = PUBLIC): boolean =>
  !(publicBuild && LIVE_VIEW_HELD_FROM_PUBLIC) && !isExportLink(search) && !parseEmbed(search).on;

/** The global view reads and draws only when asked for (the switch or `global=1`), never in an export, and never in the
 *  public build while the live view is held from it. */
export const globalViewActive = (wanted: boolean | undefined, search: string, publicBuild: boolean = PUBLIC): boolean =>
  !(publicBuild && LIVE_VIEW_HELD_FROM_PUBLIC) && !!wanted && !isExportLink(search);

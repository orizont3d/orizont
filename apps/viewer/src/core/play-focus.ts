// The Play button a visitor used, remembered while the story plays, so that Escape (back to the place) puts the focus
// back on that button in the list of stories (WCAG 2.4.3, focus order). The list unmounts while a story plays, so the
// id lives here, outside it. Pure state, no React. In the public build the row's own text opens the story too, so the
// button used is remembered with it (`play`, the thumbnail's Play; `row`, the title and sentence beside it) and the
// focus goes back to that one.
export type PlayTrigger = { id: string; from: 'play' | 'row' };
let trigger: PlayTrigger | null = null;
export const rememberPlayTrigger = (storyId: string, from: PlayTrigger['from'] = 'play'): void => { trigger = { id: storyId, from }; };
/** The story and the button to focus, once; null when none was remembered. */
export function takePlayTrigger(): PlayTrigger | null { const t = trigger; trigger = null; return t; }

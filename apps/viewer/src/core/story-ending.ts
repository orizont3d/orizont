
/** Every clip's ending unless its story says otherwise (`clip.endingFly`, `clip.lineOut`), in seconds. */
export const DEFAULT_ENDING = { fly: 11, lineOut: 2.2 } as const;

interface Ends { day?: number; place?: string; clip?: { endingFly?: number; lineOut?: number; ending?: 'cut' | 'none' } }

/** Whether the clip ends on its end card. The card is a day's place in the ring of days: a story without a day has
 *  none, nor one that asks for none (`clip.ending: 'none'`: it stops on its last step). */
export const hasEnding = (s: Pick<Ends, 'clip' | 'day'>) => !!s.day && s.day > 0 && s.clip?.ending !== 'none';

export const endingFlyRaw = (s: Ends) => s.clip?.endingFly ?? DEFAULT_ENDING.fly;

export const lineOutOf = (s: Ends) => s.clip?.lineOut ?? DEFAULT_ENDING.lineOut;

/** A clip ends on the theme it starts with. Whatever sister theme a
 *  step switched to (the dusk, a sepia), the fly-out, the end card and the closing line stand on the story's own
 *  theme: the ending switches back to it before the first fly-out frame, in Play and in the export alike. */
/** A story may name the ending's own
 *  theme (`clip.endingTheme`), else its own. */
export const endingTheme = (s: { theme: string; clip?: { endingTheme?: string } }) => s.clip?.endingTheme ?? s.theme;
/** Whether the ending must switch the map's theme: the last clip step stands on another one than the ending's. */
export const endingSwitchesTheme = (s: { theme: string; clip?: { endingTheme?: string }; steps: { theme?: string; clip?: boolean }[] }) => { const last = s.steps.filter((st) => st.clip !== false).at(-1); return !!last?.theme && last.theme !== endingTheme(s); };

/** The ending without its fly-out when the story asks for it (`clip.ending: 'cut'`), the split
 *  9:16 export's cut otherwise only. */
export const endsOnCut = (s: Ends) => s.clip?.ending === 'cut';

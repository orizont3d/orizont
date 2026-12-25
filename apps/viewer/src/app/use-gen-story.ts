// P5 of the story generator: `?f=generator&gen=<seed>` opens the generated story of that seed (core/generator-flag.ts).
// The generator's chunk is loaded only then (a dynamic import); the story is built in memory, put in the app's list as
// a story made in the browser (`mine-gen-<place>-<seed>`), and played. Never in the public build.
import { useEffect } from 'react';
import { GENERATOR_FLAG } from '../core/generator-flag';
import { dayStoryProvider, SABLOANE_30_FLAG } from '../core/sabloane-30-flag';
import { putStory, type Story } from '../core/stories';

export function useGenStory(onPlay: (s: Story) => void) {
  useEffect(() => {
    // the build's own constant (not PUBLIC from core/public-build.ts): Vite writes it in place, so in the public build the
    // whole block, the dynamic import with it, is dead code and the generator's chunk is not emitted at all
    if (import.meta.env.VITE_PUBLIC !== '1') {
      if (SABLOANE_30_FLAG.enabled && SABLOANE_30_FLAG.day !== null && SABLOANE_30_FLAG.place) {
        let left = false;
        const { day, place: at } = SABLOANE_30_FLAG, make = dayStoryProvider();
        if (!make) { console.warn('template: no template provider in this build'); return; }
        void make(day, at)
          .then((r) => { if (left) return; if ('skip' in r) console.warn(`template: day ${day} gives no story for ${at} (${r.skip})`); else if (putStory(r.story)) onPlay(r.story); })
          .catch((e: unknown) => console.warn(`template: day ${day} of ${at} was not built (${(e as Error).message})`));
        return () => { left = true; };
      }
      if (!GENERATOR_FLAG.enabled || GENERATOR_FLAG.seed === null) return;
      let gone = false;
      const { place, seed, rewrite, pub, theme } = GENERATOR_FLAG;
      // `rescriere=<id>`: the published story told again by the engine (the rewrite pilot), else the seed's own story;
      // `genpub=1`: only the public modules, the story the public build would show for that seed
      void import('../core/story-gen/gen-browser')
        .then((m) => (rewrite ? m.rewrittenStory(rewrite, seed) : m.generatedStory(place, seed, undefined, { pub, theme: theme ?? undefined })))
        .then(({ story }) => { if (!gone && putStory(story as unknown as Story)) onPlay(story as unknown as Story); })
        .catch((e: unknown) => console.warn(`generator: ${rewrite ? `the rewrite of ${rewrite}, seed ${seed},` : `seed ${seed} of ${place}`} was not built (${(e as Error).message})`));
      return () => { gone = true; };
    }
    // once, as the app opens: the link is read then (app/link-flags.ts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

import { type Story, type StoryStep } from '../stories';
import { PLATFORM, cutStory, type Platform } from './cut-story';
import { clipStory } from './clip-story';
import { paceStory } from './pace-story';

/** The clip for a platform: the story's own cut where it has one written, else the one
 *  cutStory makes for the platform's length. An own cut takes the story's steps it names, in its order, each with
 *  what it changes (its length, its hold, its lines; its fx merged over the step's), then is paced as every clip is
 *  (a move too fast for its time gets more of it). */
export function cutFor(s: Story, platform: Exclude<Platform, 'full'>): Story {
  const own = s.cuts?.[platform] ?? (platform === 'instagram' ? s.cuts?.tiktok : undefined);
  if (!own?.length) return cutStory(clipStory(s, 'cut'), PLATFORM[platform].seconds);
  return ownCut(s, platform, own);
}

/** The newsroom cut, a named cut of the story (`cuts.newsroom`): its steps as written, and a clip without the music (a newsroom licenses
 *  its own), so a story can carry a version without Declic, without the Pixabay track and without the illustrative flock. null when the story has none. Definition only: no export. */
export function newsroomCut(s: Story): Story | null {
  const own = s.cuts?.newsroom;
  if (!own?.length) return null;
  const cut = ownCut(s, 'linkedin', own);
  const { music: _music, ...clip } = (cut.clip ?? {}) as Record<string, unknown>;
  return { ...cut, clip: clip as Story['clip'] };
}

export function pitchCut(s: Story): Story | null {
  const own = s.cuts?.pitch;
  return own?.length ? ownCut(s, 'x', own) : null;
}

type CutList = ({ step: number } & Partial<StoryStep>)[];
function ownCut(s: Story, platform: Exclude<Platform, 'full'>, own: CutList): Story {
  const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  // A step the story takes out of the clip (`clip: false`) is out of its cuts too, so one flag removes it everywhere.
  // A cut may bring back a step the story keeps out of its own clip (`clip: true` on the cut's entry: the long version's extra step)
  const steps = own.filter((c) => s.steps[c.step] && (c.clip ?? s.steps[c.step].clip) !== false).map(({ step, ...over }) => {
    const base = s.steps[step];
    const fx = over.fx ? Object.fromEntries([...new Set([...Object.keys(base.fx ?? {}), ...Object.keys(over.fx)])].map((k) => {
      const a = base.fx?.[k], b = over.fx![k];
      return [k, isObj(a) && isObj(b) ? { ...a, ...b } : b === undefined ? a : b];
    })) : base.fx;
    return { ...base, ...over, fx, cardAfter: undefined } as StoryStep;
  });
  const own2 = s.cutClips?.[platform] ?? (platform === 'instagram' ? s.cutClips?.linkedin : undefined);
  const clip = own2 ? { ...s.clip, ...own2 } : s.clip;
  return paceStory({ ...s, steps, ...(clip ? { clip } : {}) }, true);
}

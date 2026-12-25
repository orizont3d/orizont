import { fxDefaults } from './fx';
import { productName } from './demo';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { Story } from './stories';
import { BLOOM, bloomTiming, type BloomLook } from './tree-bloom';
import { bloomSeriesOf } from './tree-order';
import type { Lang } from './types';

/** The days of #30DayMapChallenge. */
export const CAMPAIGN_DAYS = 30;
const DAY: Record<Lang, string> = { ro: 'Ziua', en: 'Day' };

/** The leaf-out's climax, seconds into its step: the moment the most trees are in leaf at once (between their bud and
 *  their settling, BLOOM.span of the sweep), read from the bloom's own timing on the yearly series; null without a
 *  leaf-out. */
export function climaxAt(look: BloomLook, series: ReturnType<typeof bloomSeriesOf>): number | null {
  if (!(look.seconds > 0)) return null;
  const RANKS = 1000, dt = 0.05;
  let best = -1, at: number | null = null;
  for (let s = 0; s <= look.seconds; s += dt) {
    const t = bloomTiming(s, look, series);
    let leaf = 0;
    for (let r = 0; r < RANKS; r++) {
      const life = (t.clock - t.birth(r / (RANKS - 1)) * (1 - BLOOM.span)) / BLOOM.span;
      if (life > 0 && life < 1) leaf++;
    }
    if (leaf > best) { best = leaf; at = s; }
  }
  return at;
}

/** The cover's step in the clip: `cover.step` counts the story's own steps (as written in stories/<id>.json), the clip
 *  drops those marked `clip: false`; null when the cover's step is not in the clip. */
/** The story with its cover for `lang` (`cover.byLang[lang]` over the cover's own step, moment and line). Pure. */
export function coverIn(story: Story, lang: Lang): Story {
  const c = story.cover, own = c?.byLang?.[lang];
  if (!c || !own) return story;
  const { byLang: _drop, ...base } = c;
  void _drop;
  return { ...story, cover: { ...base, ...own } };
}

export function coverClipStep(authored: Story): number | null {
  const c = authored.cover;
  if (!c || !authored.steps[c.step] || authored.steps[c.step].clip === false) return null;
  return authored.steps.slice(0, c.step).filter((st) => st.clip !== false).length;
}

/** Where the cover is taken, seconds into the clip (`clip`: the story as its full clip plays it; `authored`: the story as
 *  written, whose step indices the cover counts): the cover's step at its `at`, its climax, or once its camera has
 *  landed and held (the step's last half second); null without a cover. */
export function coverMoment(clip: Story, manifest: Manifest | null, authored: Story): number | null {
  const c = authored.cover;
  const i = coverClipStep(authored);
  if (!c || i === null || !clip.steps[i]) return null;
  const start = clip.steps.slice(0, i).reduce((a, st) => a + st.duration, 0);
  const st = clip.steps[i];
  let into = Math.max(0, st.duration - 0.5);
  if (typeof c.at === 'number') into = Math.min(st.duration - 0.001, Math.max(0, c.at));
  else if (c.at === 'climax') {
    const look = { ...fxDefaults().treeOrder, ...((st.fx as { treeOrder?: Partial<BloomLook> } | undefined)?.treeOrder ?? {}) };
    into = climaxAt(look, bloomSeriesOf(manifest?.trees)) ?? into;
  }
  return start + into;
}

export function coverText(story: Story, lang: Lang, manifest: Manifest | null): { eyebrow: string; line: string | null; dek?: string | null } {
  const own = (story.cover as { eyebrow?: Record<Lang, string> } | undefined)?.eyebrow?.[lang];
  const eyebrow = own ?? (story.day > 0 ? `${productName(lang)} · ${DAY[lang]} ${story.day}/${CAMPAIGN_DAYS} · ${story.challenge}` : 'MapTheClouds');
  // An establishing shot is not the hook: the hook is the first step after it.
  const opens = (st: Story['steps'][number] | undefined) => !!(st?.fx as { treeOrder?: { opening?: unknown } } | undefined)?.treeOrder?.opening;
  const first = story.steps.find((st) => !opens(st)) ?? story.steps[0];
  const raw = story.cover?.text?.[lang] ?? (story.cover?.line === 'title' ? story.title[lang] : first?.short?.[0]?.text[lang] ?? first?.sub?.[lang] ?? story.title[lang]);
  const line = fillNumbers(raw, manifest, lang, null);
  // An optional subtitle (`cover.dek`)
  const dekRaw = (story.cover as { dek?: Record<Lang, string> } | undefined)?.dek?.[lang], dek = dekRaw ? fillNumbers(dekRaw, manifest, lang, null) : null;
  return { eyebrow, line: /\{[\w-]+\.[\w-]+\}/.test(line) ? null : line, ...(dek && !/\{[\w-]+\.[\w-]+\}/.test(dek) ? { dek } : {}) };
}

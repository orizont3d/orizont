// @vitest-environment happy-dom
// Story and Video draw the same elements: for each story of this checkout, at the start, the middle and the end of each
// step, every element the Video's frame draws has its place in the reading (the map, the card, the card's words), or is
// left to the page; and the reading draws nothing of its own. The frame is the Video's own (drawClipFrame) in both.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fakeCanvases, logContext } from './frame-log.fixture';

vi.mock('../chart-image', async (orig) => ({ ...(await orig() as object), chartImage: async (_s: unknown, _l: string, w: number, px: number) => ({ tag: 'chart', width: w, height: px * 8, close() { /* none */ } }) }));
fakeCanvases();
// no network: a file the frame asks for is not there
vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
import { prepareStory } from '../../core/content';
import { withFormatCams } from '../../core/format-cams';
import { renderStep } from '../../core/render-step';
import { defaultClipCards } from '../../core/series-cards';
import { homeOf, type ElementId } from '../../core/step-elements';
import { fillStories, type Story } from '../../core/stories';
import { clipStory, totalSeconds } from '../../core/video-timeline';
import { cardsBare, prepareStepCards } from '../clip-card';
import { clipColors } from '../clip-theme';
import { readCardColors } from '../draw-cards';
import { clipCards, drawClipFrame, prepareCharts } from '../clip-overlay';
import { inkOf } from './ink-of';
import type { FrameSurface } from './record-cards';
import type { Ctx } from './step-at-time';
import { DOCK_FRAMES, dockSurface, mapSurface, measureInto, type Dock } from './story-dock';

// another folder of stories (each with its manifest) may be given, to run the same check on them
const DIR = process.env.STORIES_DIR ?? join(import.meta.dirname, '../../../../../stories');
const MANIFEST = process.env.STORIES_MANIFEST, manifest = MANIFEST ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : null;
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json')) : [];
const all = Object.fromEntries(files.map((f) => [`stories/${f}`, prepareStory(JSON.parse(readFileSync(join(DIR, f), 'utf8')))]));
fillStories(all as never);

const drawn = new Set<string>();
describe('Story and Video draw the same elements', () => {
  it('has stories to check', () => expect(files.length).toBeGreaterThan(0));
  for (const f of files) it(f, async () => {
    const story = all[`stories/${f}`] as Story, homes = drawn;
    for (const format of ['16x9', '4x5', '9x16'] as const) {
      const [w, h] = DOCK_FRAMES[format], clip = clipStory(withFormatCams(story, format)), asked = defaultClipCards(story), colors = clipColors(readCardColors());
      const cards = await clipCards(story, manifest, 'en', asked, {}), charts = await prepareCharts(clip, manifest, 'en', w, h, format);
      const stepCards = prepareStepCards(logContext(w, h).g, clip, manifest, 'en', w, h, format, colors, { bare: cardsBare('card', clip) });
      const frame = (i: number, p: number, mode: 'video' | 'story', surface: FrameSurface) => {
        const r = renderStep(clip, i, p, { mode }), k = (512 * 2 ** r.camera[2]) / 360, { g } = logContext(w, h);
        const project = (q: [number, number]): [number, number] => [0.5 + ((q[0] - r.camera[0]) * k) / w, 0.5 - ((q[1] - r.camera[1]) * k * 1.45) / h];
        drawClipFrame(g, w, h, format, { platform: 'full', story, clip, time: r.time, total: totalSeconds(clip), lang: 'en', colors, manifest, cards, asked, cam: r.camera, clock: r.clock, moving: false, showTimecode: true, charts, stepCards, fade: true, countUp: true, grow: true, mapSize: [w, h], project, surface } as never);
      };
      const note = (into: Set<ElementId>): FrameSurface => ({ draw(id, on, draw) { let out: ReturnType<typeof draw> | undefined; if (inkOf(on, (g) => { out = draw(g); }).box) into.add(id); return out; } });
      clip.steps.forEach((_, i) => { for (const p of [0, 0.5, 1]) {
        const video = new Set<ElementId>(), read = new Set<ElementId>(), seen = new Map<ElementId, Dock>();
        frame(i, p, 'video', note(video));
        // the reading's own surfaces, each asked what it puts down
        const inkTo = (s: FrameSurface): FrameSurface => ({ draw: (id, on, draw) => s.draw(id, on, (g) => { let out!: ReturnType<typeof draw>; if (inkOf(g, (x) => { out = draw(x); }).box) read.add(id); return out; }) });
        frame(i, p, 'story', inkTo(mapSurface));
        frame(i, p, 'story', measureInto(seen, format, () => true));
        frame(i, p, 'story', inkTo(dockSurface((id) => (seen.has(id) ? (logContext(w, h).g as Ctx) : null), () => undefined)));
        const mine = [...video].filter((id) => ['map', 'card', 'text'].includes(homeOf(id))).sort();
        expect([...read].sort(), `${f} ${format} step ${i + 1} at ${p}`).toEqual(mine);
        for (const id of video) homes.add(homeOf(id));
      } });
    }
  }, 60000);
  it('and there were some: on the map, in the card, in its words', () => expect([...drawn]).toEqual(expect.arrayContaining(['map', 'card', 'text'])));
});

// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// The reading's frame on a page: each panel gets its own canvas in its step's card, once; reading on changes neither a
// panel's place nor its size; leaving removes everything it added.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeCanvases } from '../../../apps/viewer/src/ui/clip-overlay/frame-log.fixture';

vi.mock('@orizont3d/viewer/ui/chart-image', async (orig) => ({ ...(await orig() as object), chartImage: async (_s: unknown, _l: string, w: number, px: number) => ({ tag: 'chart', width: w, height: px * 8, close() { /* none */ } }) }));
// the end card's own scene (WebGL) is not made here: its times and what the page asks of it
const ending = { asked: [] as string[], made: 0, frame: [] as number[], across: null as null | { frameX: number; canvasW: number }, clear: undefined as undefined | { w: number; h: number } };
vi.mock('@orizont3d/viewer/ui/clip-overlay', async (orig) => ({ ...(await orig() as object), prepareClipEnd: async (...a: unknown[]) => {
  const { endingAt, endingLength } = await import('@orizont3d/viewer/core/ending');
  ending.made++; ending.frame = [a[2] as number, a[3] as number]; ending.clear = a[9] as typeof ending.clear;
  return { seconds: (m: 'fly') => endingLength(3, m, 11), at: (t: number, m: 'fly') => endingAt(t, 3, m, 11), flyFor: (m: string) => (m === 'fly' ? 11 : 0), lineOut: () => 2.2, border: () => 0, mapAlpha: (t: number) => (t >= 11 ? 0 : 1), backdropUrl: async () => null,
    fly: (from: number[], t: number, _h: number, _y: number, across: typeof ending.across, pad: object) => (ending.across = across, { cam: [from[0], from[1], from[2] * (1 - t / 11), 0, 0], pad }), draw: (_g: unknown, t: number, m: string) => { ending.asked.push(`${m} ${t.toFixed(1)}`); } };
} }));
fakeCanvases();
// no network: a file the frame asks for is not there
vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
class Pic { width = 64; height = 48; naturalWidth = 64; naturalHeight = 48; complete = true; crossOrigin = ''; onload: (() => void) | null = null; _s = ''; tag = 'image'; set src(v: string) { this._s = v; this.tag = `image ${v.slice(-40)}`; queueMicrotask(() => this.onload?.()); } get src() { return this._s; } decode() { return Promise.resolve(); } addEventListener(k: string, f: () => void) { if (k === 'load') queueMicrotask(f); } }
vi.stubGlobal('Image', Pic); vi.stubGlobal('createImageBitmap', async () => ({ tag: 'bitmap', width: 64, height: 48, close() { /* none */ } }));
import { prepareStory } from '@orizont3d/viewer/core/content';
import { fillStories, type Story } from '@orizont3d/viewer/core/stories';
import { NIGHT_VEIL } from '@orizont3d/viewer/core/night-veil';
import { createStoryOverlay } from './scene/story-overlay';

const ID = '27-copaci-lipsa-cluj';
const story = prepareStory(JSON.parse(readFileSync(join(import.meta.dirname, `../../../stories/${ID}.json`), 'utf8'))) as unknown as Story;
fillStories({ [`stories/${ID}.json`]: story } as never);
// the series the story's charts read, as the place's manifest has it
const manifest = { 'missing-trees': { series: [{"id": "missing_trees_shade_whole", "kind": "categories", "whole": true, "unit": "km", "label": {"ro": "Străzile cu nume, km (estimat)", "en": "Named streets, km (estimated)"}, "x": ["none", "some"], "xl": {"ro": ["fără umbră de copac la amiază", "cu ceva umbră de copac"], "en": ["no tree shade at noon", "some tree shade"]}, "values": [272.3, 232.8], "barColors": ["#7f0000", "#6e665a"]}, {"id": "missing_trees_shade_by_hour", "kind": "hours", "unit": "%", "label": {"ro": "Strazi in umbra, ora cu ora, 15 iulie (estimat)", "en": "Streets in shade, hour by hour, 15 July (estimated)"}, "x": [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21], "values": [73.3, 44.7, 26.4, 17.6, 12.1, 8.3, 5.9, 4.6, 4.3, 5.3, 7.4, 10.5, 17.0, 30.5, 53.5, 77.4], "max": 100, "layers": [{"values": [68.3, 37.4, 20.3, 12.6, 8.0, 4.8, 2.8, 1.8, 1.5, 2.3, 4.2, 6.9, 12.8, 25.3, 47.2, 72.6], "color": "#4a4a7c", "label": {"ro": "clădiri", "en": "buildings"}}, {"values": [5.1, 7.3, 6.1, 4.9, 4.1, 3.6, 3.2, 2.8, 2.7, 3.0, 3.2, 3.6, 4.2, 5.2, 6.4, 4.8], "color": "#3f6a86", "label": {"ro": "copaci", "en": "trees"}}]}] } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rect = (w: number, h: number) => () => ({ left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON() { /* none */ } }) as DOMRect;

HTMLCanvasElement.prototype.getBoundingClientRect = rect(1600, 900);

function page() {
  const box = document.createElement('div'); box.getBoundingClientRect = rect(1600, 900);
  document.body.append(box);
  const cards = story.steps.map(() => { const c = document.createElement('div'); c.innerHTML = '<h2>Title</h2><p>Text</p>'; Object.defineProperty(c, 'clientWidth', { value: 480 }); document.body.append(c); return c; });
  const on = new Map<string, () => void>(), gl = document.createElement('canvas');
  const state = { jumps: [] as number[], projection: { type: 'mercator' }, padding: { top: 0, bottom: 270, left: 0, right: 0 } };
  const map = {
    getContainer: () => box, getZoom: () => 12, getBearing: () => 0, getPitch: () => 0,
    unproject: () => ({ lng: 23.59, lat: 46.77 }), project: () => ({ x: 800, y: 450 }), transform: {},
    getStyle: () => ({ layers: [], sources: {} }), getLayer: () => undefined, getSource: () => undefined, querySourceFeatures: () => [], queryRenderedFeatures: () => [],
    on: (k: string, f: () => void) => on.set(k, f), off: (k: string) => on.delete(k), once: (_: string, f: () => void) => f(),
    getPadding: () => state.padding, setPadding: (p: typeof state.padding) => { state.padding = p; }, getMinZoom: () => 0, setMinZoom: () => undefined, getProjection: () => state.projection, setProjection: (p: { type: string }) => { state.projection = p; },
    getTerrain: () => null, setTerrain: () => undefined, getSky: () => ({}), setSky: () => undefined, isStyleLoaded: () => true, getCanvas: () => gl, addSource: () => undefined, addLayer: () => undefined, removeLayer: () => undefined, removeSource: () => undefined,
    jumpTo: (j: { zoom: number; padding: typeof state.padding }) => { state.jumps.push(j.zoom); state.padding = j.padding; },
  };
  return { box, cards, map, on, state, gl };
}

afterEach(() => { document.body.innerHTML = ''; });

describe('the reading frame on the page', () => {
  it('puts each step\'s panels in its card, keeps them where they are, and takes them away', async () => {
    const { cards, map, on, box } = page();
    // told in its full texts (no short lines), the case where the Video's card has words of its own
    const long = { ...story, clip: { ...story.clip, text: undefined } } as unknown as Story;
    const o = await createStoryOverlay({ map: map as never, story: long, manifest: manifest as never, lang: 'en', reduced: false, looks: () => ({ nightVeil: NIGHT_VEIL, timecode: true }), card: (i) => cards[i] ?? null });
    await sleep(1500);
    const panels = () => cards.map((c) => [...c.querySelectorAll('canvas')].map((x) => `${x.className} ${x.width}x${x.height}`));
    const before = panels();
    expect(before.flat().length).toBeGreaterThan(0);
    // hidden from a screen reader, which gets their words
    for (const c of cards) for (const x of c.querySelectorAll('canvas')) { expect(x.getAttribute('aria-hidden')).toBe('true'); expect(parseFloat(x.style.width)).toBeLessThanOrEqual(480 + 1); }
    // the card's own number, title and text are not drawn a second time under it
    cards.forEach((c, i) => {
      const said = c.querySelector('.visually-hidden')?.textContent ?? '', st = story.steps[i]!;
      expect(said).not.toMatch(/\b\d\d \/ \d\d\b/);
      if (st.title?.en) expect(said).not.toContain(st.title.en);
    });
    for (let p = 0; p <= story.steps.length; p += 0.5) { o.at(p); on.get('render')?.(); await sleep(5); }
    expect(panels()).toEqual(before);
    o.destroy();
    expect(on.size).toBe(0);
    expect(box.querySelector('canvas')).toBeNull();
    for (const c of cards) expect(c.innerHTML).toBe('<h2>Title</h2><p>Text</p>');
  }, 30000);

  const open = (map: object, cards: HTMLElement[], reduced: boolean) => createStoryOverlay({ map: map as never, story, manifest: null, lang: 'en', reduced, looks: () => ({ nightVeil: NIGHT_VEIL, timecode: true }), card: (i) => cards[i] ?? null });
  it('after the last step flies the map out and shows the end card, and gives the view back on the way up', async () => {
    const { cards, map, state, gl } = page(), made = ending.made; ending.asked = [];
    const o = await open(map, cards, false);
    o.at(0); await sleep(30);
    expect(ending.made).toBe(made);   // not before the reader nears it
    o.at(story.steps.length - 0.01); o.end(0.3); await sleep(60);
    expect(ending.made).toBe(made + 1);
    o.end(0.6); await sleep(40); o.end(1); await sleep(40);
    expect(state.jumps.length).toBeGreaterThan(1); expect(state.jumps).toEqual([...state.jumps].sort((a, b) => b - a));
    expect(state.projection.type).toBe('globe'); expect(gl.style.opacity).toBe('0'); expect(ending.asked.at(-1)).toMatch(/^fly 14/);
    o.end(null); await sleep(20);
    expect(state.projection.type).toBe('mercator'); expect(state.padding.bottom).toBe(270); expect(gl.style.opacity).toBe('');
    o.destroy();
  }, 30000);
  it('centers the ending on the whole page, not on the part right of the panel', async () => {
    const { box, cards, map } = page();
    const panel = document.createElement('aside'), head = document.createElement('header');
    panel.className = 'play-story'; head.className = 'play-head'; panel.append(head); document.body.append(panel);
    panel.getBoundingClientRect = rect(400, 900); head.getBoundingClientRect = rect(400, 170);
    const o = await open(map, cards, false);
    const [steps, end] = [...box.querySelectorAll<HTMLCanvasElement>('canvas.story-overlay')];
    expect(steps!.style.left).toBe('408px'); expect(end!.style.display).toBe('none');
    o.at(story.steps.length - 0.01); o.end(0.3); await sleep(60); o.end(1); await sleep(40);
    expect(ending.frame).toEqual([1600, 900]); expect(ending.across).toEqual({ frameX: 0, canvasW: 1600 });
    expect(ending.clear).toEqual({ w: 416, h: 186 });
    expect(end!.style.display).toBe('block'); expect(end!.style.width).toBe('1600px');
    o.end(null); await sleep(20);
    expect(end!.style.display).toBe('none');
    o.destroy(); expect(box.querySelector('canvas')).toBeNull();
  }, 30000);
  it('under reduced motion shows the settled end card, the map standing', async () => {
    const { cards, map, state } = page(); ending.asked = [];
    const o = await open(map, cards, true);
    o.at(story.steps.length - 0.01); o.end(0.1); await sleep(60);
    expect(ending.asked.at(-1)).toMatch(/^still /); expect(state.jumps).toEqual([]); expect(state.projection.type).toBe('mercator');
    o.destroy();
  }, 30000);
});

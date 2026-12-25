// @vitest-environment happy-dom
// On the start globe nothing of a place is asked for until the visitor shows interest in it (a pointer over its point
// or button, the focus on it, the search opened); off the globe the place's files are asked for as before.
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { usePlaceData, warmPlace, isWarm } from './place-warm';
import type { Place } from './types';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; });

const place = (id: string) => ({ id, name: { en: id, ro: id }, sources: { subunits: { url: `data/${id}/subunits.geojson` }, neighbours: { url: `data/${id}/neighbours.json` } } }) as unknown as Place;
function seen(p: Place, onGlobe: boolean) {
  const out: ReturnType<typeof usePlaceData>[] = [];
  function Probe() { out.push(usePlaceData(p, onGlobe)); return null; }
  root = createRoot(document.createElement('div'));
  act(() => root!.render(<Probe />));
  return out;
}
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('place-warm', () => {
  it('off the globe, the place is read as it is', () => {
    const p = place('off-globe');
    const out = seen(p, false);
    expect(out.at(-1)).toEqual({ dataPlace: p, manifestPlace: p, live: true });
  });

  it('on the globe, no sources and no manifest until warmed, then the place itself', () => {
    const p = place('on-globe');
    const out = seen(p, true);
    expect(out.at(-1)!.live).toBe(false);
    expect(out.at(-1)!.manifestPlace).toBeNull();
    expect(out.at(-1)!.dataPlace.sources).toEqual({});
    expect(out.at(-1)!.dataPlace.id).toBe('on-globe');
    act(() => warmPlace('on-globe'));
    expect(isWarm('on-globe')).toBe(true);
    expect(out.at(-1)).toEqual({ dataPlace: p, manifestPlace: p, live: true });
  });

  it('warming is idempotent and per place', () => {
    warmPlace('a-place'); warmPlace('a-place');
    expect(isWarm('a-place')).toBe(true);
    expect(isWarm('another-place')).toBe(false);
  });

  it('the app reads the place files through it, and the globe, the start panel and the search warm it', () => {
    const app = src('../App.tsx');
    expect(app).toContain('usePlaceData(place, !!state.home)');
    expect(app).toContain('useOpenStory(state, place, manifestPlace)');
    for (const hook of ['useSubunits', 'useLandmarks', 'useNeighbours']) expect(app).toContain(`${hook}(dataPlace)`);
    expect(app).toContain('useStreetIndex(place, setNamesFor, placeLive)');
    expect(src('../../../../packages/story-scene/src/start/globe-start/city-labels.tsx')).toMatch(/onPointerEnter=\{\(\) => warmPlace\(c\.id\)\} onFocus=\{\(\) => warmPlace\(c\.id\)\}/);
    expect(src('../ui/HomeStart.tsx')).toMatch(/onPointerEnter=\{\(\) => warmPlace\(p\.id\)\} onFocus=\{\(\) => warmPlace\(p\.id\)\}/);
    expect(src('../map/home-globe.ts')).toContain('warmPlace(String(id))');
    expect(src('../app/use-place-search.ts')).toContain('if (searchOpen) warmPlace(place.id)');
  });
});

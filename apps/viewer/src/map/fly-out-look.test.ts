// The fly-out to the globe draws the background and the plain fills alone below FLYOUT_BARE_Z, the atmosphere off.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bareLayers, FLYOUT_BARE_Z, flyOutLook, flyOutTries, restoreFlyOut, SPACE_SKY } from './fly-out-look';


describe('the fly-out\'s look', () => {
  const layers = [{ id: 'bg', type: 'background' }, { id: 'water', type: 'fill' }, { id: 'wood', type: 'fill', paint: { 'fill-pattern': 'wood-pattern' } }, { id: 'roads', type: 'line' }, { id: 'labels', type: 'symbol' }, { id: 'lights', type: 'raster' }, { id: 'shade', type: 'hillshade' }, { id: 'three:tree-bloom-kept', type: 'custom' }, { id: 'blocks', type: 'fill-extrusion' }, { id: 'od:copaci', type: 'circle' }];
  it('keeps everything above the threshold; below it the background and the plain fills only', () => {
    expect(bareLayers(layers, FLYOUT_BARE_Z + 0.1)).toEqual([]);
    const low = bareLayers(layers, FLYOUT_BARE_Z - 0.1);
    expect(layers.map((l) => l.id).filter((id) => !low.includes(id))).toEqual(['bg', 'water']);
    expect(FLYOUT_BARE_Z).toBeGreaterThanOrEqual(6);
    expect(flyOutTries('?story=x&flyout=fills')).toEqual(['fills']);
    expect(flyOutTries('?flyout=off,bg,nosky,bogus')).toEqual(['off', 'bg', 'nosky']);
    expect(bareLayers(layers, 3, ['fills'])).toContain('water');
    expect(bareLayers(layers, 3, ['bg'])).toContain('bg');
    expect(bareLayers(layers, 3, ['off'])).toEqual([]);
  });
  it('hides them as the zoom drops, the atmosphere too, and puts everything back as it was', () => {
    const vis = new Map<string, string>([['blocks', 'none']]);
    let zoom = 12, sky: unknown = { 'atmosphere-blend': 0.8 };
    const m = { getStyle: () => ({ layers }), getZoom: () => zoom, getLayer: (id: string) => layers.find((l) => l.id === id), getLayoutProperty: (id: string) => vis.get(id), setLayoutProperty: (id: string, _: string, v: string) => { vis.set(id, v); }, getSky: () => sky, setSky: (s: unknown) => { sky = s; } };
    const hidden = new Map<string, string>();
    flyOutLook(m as never, hidden);
    expect(vis.get('roads')).toBeUndefined();
    zoom = 3;
    flyOutLook(m as never, hidden);
    expect(['wood', 'roads', 'labels', 'lights', 'shade', 'three:tree-bloom-kept', 'od:copaci'].map((id) => vis.get(id))).toEqual(Array(7).fill('none'));
    expect(vis.get('water')).toBeUndefined();
    expect(sky).toEqual(SPACE_SKY);
    expect(SPACE_SKY['fog-ground-blend']).toBe(0); expect(SPACE_SKY['horizon-fog-blend']).toBe(0);
    restoreFlyOut(m as never, hidden);
    expect(vis.get('roads')).toBe('visible');
    expect(vis.get('blocks')).toBe('none');
    expect(sky).toEqual({ 'atmosphere-blend': 0.8 });
  });
});

// The space round MapLibre's globe transparent in the fly-out, the end card's star sky behind it at the frame's own
// scale, and the hand-over drawing the end card's globe disc alone (no stars scaled with the zoom).
describe('the star sky behind the fly-out\'s globe', () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
  it('MapLibre\'s space is transparent, no fog, no atmosphere', () => {
    for (const k of ['sky-color', 'horizon-color', 'fog-color'] as const) expect(SPACE_SKY[k]).toMatch(/rgba\(.*, 0\)$/);
    expect(SPACE_SKY['atmosphere-blend']).toBe(0); expect(SPACE_SKY['fog-ground-blend']).toBe(0); expect(SPACE_SKY['horizon-fog-blend']).toBe(0);
  });
  it('the export lays the backdrop under the map frame on the ending frames; Play puts it behind the map; the hand-over is a disc', () => {
    expect(read('../ui/VideoExport.tsx')).toContain('if (out && end) end.backdrop(sg, mw, mh);');
    const play = read('../ui/clip-overlay/clip-end-view.ts'); // Play's and Story's map side of the ending
    expect(play).toContain('`${f.w}px ${f.h}px`, `${fx}px ${fy}px`'); expect(play).toContain('s.backgroundSize = size');
    expect(play).toContain("box.backgroundImage = ''");
    const card = read('../ui/end-card-draw.ts'), hand = card.slice(card.indexOf('function drawHandover('), card.indexOf('export function drawEndCard('));
    expect(hand).toContain('g.arc(cx, cy, r + 1, 0, Math.PI * 2); g.clip();');
    expect(hand).not.toContain('fillRect(0, 0, w, h)');
    const over = read('../ui/clip-overlay/prepare-clip-end.ts'); // Split out of ui/clip-overlay.ts
    // The backdrop is the still itself again: the map's globe, whole until the end card's disc is whole over it
    // (handoverAt), always covers the still's own globe.
    expect(over).toContain('backdrop: (g: Ctx, bw: number, bh: number) => { if (end.sky) g.drawImage(end.sky, 0, 0, bw, bh);');
    // Play's backdrop is the export's, the still itself (the stars-only copy left a ring).
    expect(over.split('\n').find((l) => l.includes('backdropUrl: () =>'))).toContain('drawImage(end.sky as OffscreenCanvas, 0, 0, w, h)');
    expect(over).not.toContain('skyWithoutGlobe');
    expect(over).toContain('lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, lw, lh);');
    expect(read('../ui/VideoExport.tsx')).toContain('sg.globalAlpha = weight * (out && end ? end.mapAlpha(time - endAt, endMode) : om); sg.drawImage(map, 0, 0, mw, mh);');
    // The disc follows the map's own zoom each frame, no flicker at the hand-over.
    expect(play).toContain('m.getCanvas().style.opacity = String(end.mapAlpha(t, mode, m.getZoom()));');
  });
});

// With the story's flyOutLabels: false, every label layer (the basemap's and our own) and the hillshade go
// from the first frame.
import { bareLayers as bare6, setFlyOutLabels } from './fly-out-look';
describe('the fly-out without labels or relief', () => {
  it('hides our own label layers and the hillshade at any zoom; keeps the country border', () => {
    const layers = [{ id: 'place-label', type: 'symbol' }, { id: 'fx:poi-labels', type: 'symbol' }, { id: 'od:subunits-label', type: 'symbol' }, { id: 'relief-umbra', type: 'hillshade' }, { id: 'fx:country-border', type: 'symbol' }, { id: 'water', type: 'fill' }] as never[];
    setFlyOutLabels(true);
    expect(bare6(layers, 12)).toEqual(['place-label', 'fx:poi-labels', 'od:subunits-label', 'relief-umbra']);
    setFlyOutLabels(false);
    expect(bare6(layers, 12)).toEqual([]);
  });
});

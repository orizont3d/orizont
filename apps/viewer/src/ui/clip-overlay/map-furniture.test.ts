import { describe, it, expect } from 'vitest';
import { hash2, paperGrainTile, spacedWidth, fitText, zoneCardLines, zoneCardBox, ZONE_CARD_MAX_LINES, rosePoints, metersPerPixel, scaleBarFor, furnitureLayout, drawMapFurniture, drawZoneCard } from './map-furniture';

/** A canvas context that records its calls (no DOM in the tests). */
function recorder() {
  const calls: { fn: string; args: unknown[] }[] = [];
  const state: Record<string, unknown> = { globalAlpha: 1, lineWidth: 1, textAlign: 'left' };
  const g = new Proxy(state, {
    get: (t, k: string) => {
      if (k in t) return t[k];
      if (k === 'measureText') return (s: string) => ({ width: [...s].length * 10 });
      if (k === 'createRadialGradient') return () => ({ addColorStop: () => undefined });
      if (k === 'createPattern') return () => null;
      return (...args: unknown[]) => { calls.push({ fn: k, args }); };
    },
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls, texts: () => calls.filter((c) => c.fn === 'fillText').map((c) => String(c.args[0])) };
}

describe('paper grain', () => {
  it('is the same tile on every call and changes with the seed', () => {
    expect(paperGrainTile(64)).toEqual(paperGrainTile(64));
    expect(paperGrainTile(64, 0.025, 1)).not.toEqual(paperGrainTile(64, 0.025, 2));
    expect(hash2(3, 7)).toBe(hash2(3, 7));
  });
  it('never moves the ground by more than the amount, in black or white only', () => {
    const t = paperGrainTile(64, 0.03);
    let max = 0, sum = 0;
    for (let i = 0; i < t.length; i += 4) { expect([0, 255]).toContain(t[i]); expect(t[i]).toBe(t[i + 1]); max = Math.max(max, t[i + 3]); sum += t[i + 3]; }
    expect(max).toBeLessThanOrEqual(Math.round(0.03 * 255));
    expect(sum / (t.length / 4)).toBeGreaterThan(0.5); // it is there
  });
  it('lightens about as much as it darkens (no cast on the map)', () => {
    const t = paperGrainTile(128);
    let net = 0;
    for (let i = 0; i < t.length; i += 4) net += (t[i] === 255 ? 1 : -1) * t[i + 3];
    expect(Math.abs(net / (t.length / 4))).toBeLessThan(0.4);
  });
});

describe('zone card', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((label) => ({ label }));
  it('never has more than four lines', () => {
    expect(zoneCardLines({ title: 'Cheile Aiudului', items }).items).toHaveLength(3);
    expect(zoneCardLines({ title: 'Cheile Aiudului', kicker: 'Day 21', items }).items).toHaveLength(2);
    expect(zoneCardLines({ title: 'Cheile Aiudului' }).items).toHaveLength(0);
    expect(zoneCardLines({ title: 'T', items: [{ label: ' ' }, { label: 'x' }] }).items).toEqual([{ label: 'x' }]);
    expect(ZONE_CARD_MAX_LINES).toBe(4);
  });
  it('stands inside the safe area and grows with its lines', () => {
    for (const [w, h, f] of [[1920, 1080, '16x9'], [1080, 1350, '4x5'], [1080, 1920, '9x16']] as const) {
      const one = zoneCardBox(w, h, f, 1), four = zoneCardBox(w, h, f, 4);
      expect(four.h).toBeGreaterThan(one.h);
      expect(one.x).toBeGreaterThan(0); expect(one.y).toBeGreaterThan(0);
      expect(four.x + four.w).toBeLessThan(w); expect(four.y + four.h).toBeLessThan(h * 0.35);
    }
  });
  it('draws the title letter by letter and at most three more lines', () => {
    const r = recorder();
    drawZoneCard(r.g, 1920, 1080, '16x9', { title: 'Rimetea', items: [...items] });
    const t = r.texts();
    expect(t.slice(0, 7).join('')).toBe('Rimetea');
    expect(t.slice(7)).toEqual(['a', 'b', 'c']);
  });
  it('cuts a long line with an ellipsis and measures spaced text', () => {
    const m = (s: string) => [...s].length * 10;
    expect(fitText(m, 'abcdefghij', 60)).toBe('abcde…');
    expect(fitText(m, 'abc', 60)).toBe('abc');
    expect(spacedWidth(m, 'abc', 4)).toBe(38);
    expect(spacedWidth(m, '', 4)).toBe(0);
  });
});

describe('compass rose', () => {
  it('has four long points and four short, the first to the north', () => {
    const p = rosePoints(40);
    expect(p).toHaveLength(8);
    expect(p.filter((q) => q.cardinal)).toHaveLength(4);
    expect(p[0].tip[0]).toBeCloseTo(0); expect(p[0].tip[1]).toBeCloseTo(-40);
    expect(p[2].tip[0]).toBeCloseTo(40); expect(p[2].tip[1]).toBeCloseTo(0);
    expect(Math.hypot(...p[1].tip)).toBeCloseTo(20);
  });
});

describe('scale bar', () => {
  it('picks a round length of 1, 2 or 5 that fits', () => {
    const mpp = metersPerPixel(46.4, 12); // about 13 m per pixel at Cheile Aiudului
    expect(mpp).toBeGreaterThan(12.5); expect(mpp).toBeLessThan(13.5);
    const bar = scaleBarFor(mpp, 240)!;
    expect(bar.meters).toBe(2000); expect(bar.px).toBeLessThanOrEqual(240);
    expect(bar.labels).toEqual(['0', '1', '2']); expect(bar.unit).toBe('km'); expect(bar.segments).toBe(4);
    expect(scaleBarFor(1, 240)!.labels).toEqual(['0', '100', '200']);
    expect(scaleBarFor(1, 240)!.unit).toBe('m');
    expect(scaleBarFor(13, 700)!.meters).toBe(5000);
    expect(scaleBarFor(13, 700)!.labels).toEqual(['0', '2.5', '5']);
  });
  it('says when it is approximate and gives no bar without a scale', () => {
    expect(scaleBarFor(13, 240, 60)!.approx).toBe(true);
    expect(scaleBarFor(13, 240, 20)!.approx).toBe(false);
    expect(scaleBarFor(0, 240)).toBeNull();
    expect(scaleBarFor(NaN, 240)).toBeNull();
    expect(scaleBarFor(13, 0)).toBeNull();
  });
});

describe('the furniture of a frame', () => {
  it('keeps the bar and the rose inside the safe area, above the line of text', () => {
    for (const [w, h, f] of [[1920, 1080, '16x9'], [1080, 1350, '4x5'], [1080, 1920, '9x16']] as const) {
      const L = furnitureLayout(w, h, f, h * 0.7);
      expect(L.scale.y).toBeLessThan(h * 0.7); expect(L.compass.cy + L.compass.r * 1.5).toBeLessThanOrEqual(h * 0.7 + 0.001);
      expect(L.compass.cx + L.compass.r * 1.5).toBeLessThanOrEqual(w); expect(L.scale.x).toBeGreaterThan(0);
    }
  });
  it('draws the same calls for the same frame (no clock, no random)', () => {
    const frame = { card: { title: 'Cheile Turzii', items: [{ label: '5 marked trails, 31 km', color: '#e5322d', shape: 'line' as const }] }, bearing: 55, pitch: 60, lat: 46.56, zoom: 12.2 };
    const a = recorder(), b = recorder();
    drawMapFurniture(a.g, 1080, 1350, '4x5', frame); drawMapFurniture(b.g, 1080, 1350, '4x5', frame);
    expect(a.calls).toEqual(b.calls);
    expect(a.texts()).toContain('N');
    expect(a.texts().some((t) => t.startsWith('≈'))).toBe(true);
  });
  it('draws no bar without a camera and no card without one', () => {
    const r = recorder();
    drawMapFurniture(r.g, 1920, 1080, '16x9', {});
    expect(r.texts()).toEqual(['N']);
  });
});

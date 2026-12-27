import { describe, expect, it } from 'vitest';
import { FALLBACK_CREDIT, attributionText, creditLines, imageFileName, withCreditStrip, wrap, type Surface } from './share-image';

function fakeSurface(w: number, h: number, log: string[] = []): Surface & { log: string[] } {
  const ctx = {
    fillStyle: '', font: '', textBaseline: '',
    fillRect: (x: number, y: number, ww: number, hh: number) => log.push(`rect ${x},${y},${ww},${hh}`),
    drawImage: () => log.push('image'),
    fillText: (t: string) => log.push(`text ${t}`),
    measureText: (t: string) => ({ width: t.length * 6 }),
  };
  return { width: w, height: h, getContext: () => ctx, log };
}

describe('the credit strip on a saved image', () => {
  it('reads the attribution the map shows now, without the toggle letter', () => {
    const root = { querySelector: () => ({ textContent: ' © OpenFreeMap  © OpenMapTiles Data from OpenStreetMap ' }) };
    expect(attributionText(root as never)).toBe('© OpenFreeMap © OpenMapTiles Data from OpenStreetMap');
    expect(attributionText({ querySelector: () => null } as never)).toBe(FALLBACK_CREDIT);
    expect(attributionText({ querySelector: () => ({ textContent: '  ' }) } as never)).toBe(FALLBACK_CREDIT);
  });
  it('always names OpenStreetMap and its licence in the fallback', () => {
    expect(FALLBACK_CREDIT).toContain('OpenStreetMap');
    expect(FALLBACK_CREDIT).toContain('ODbL');
  });
  it('wraps long credits to the width', () => {
    const rows = wrap('aaa bbb ccc ddd', 40, (t) => t.length * 6);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.join(' ')).toBe('aaa bbb ccc ddd');
  });
  it('adds a strip under the map and writes every line of credit', () => {
    const log: string[] = [];
    const made: ReturnType<typeof fakeSurface>[] = [];
    const out = withCreditStrip(fakeSurface(1200, 800), creditLines('Cluj-Napoca', '© OpenStreetMap contributors (ODbL)', 'en'), (w, h) => { const s = fakeSurface(w, h, log); made.push(s); return s; });
    expect(out).not.toBeNull();
    expect(out!.height).toBeGreaterThan(800);
    expect(out!.width).toBe(1200);
    expect(log).toContain('text © OpenStreetMap contributors (ODbL)');
    expect(log.some((l) => l.startsWith('text Cluj-Napoca · MapTheClouds Map Stories'))).toBe(true);
    expect(log).toContain('image');
  });
  it('gives nothing when there is no frame or no 2D context', () => {
    expect(withCreditStrip(fakeSurface(0, 0), ['x'], fakeSurface)).toBeNull();
    expect(withCreditStrip(fakeSurface(100, 100), ['x'], (w, h) => ({ width: w, height: h, getContext: () => null }))).toBeNull();
  });
  it('names the file for the place and the day, in ASCII', () => {
    expect(imageFileName('Cluj-Napoca', new Date('2026-11-17T10:00:00Z'))).toBe('cluj-napoca-2026-11-17.png');
    expect(imageFileName('Orașe și hărți', new Date('2026-11-17T10:00:00Z'))).toBe('orase-si-harti-2026-11-17.png');
    expect(imageFileName('???', new Date('2026-11-17T10:00:00Z'))).toBe('map-2026-11-17.png');
  });
});

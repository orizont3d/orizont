// Play's frame: 16:9, 9:16 or 4:5, centred at the largest size the window holds, with the zoom that makes it
// show the export's ground; remembered in the link (`frame=`), 9:16 by default on a phone held upright.
import { describe, expect, it } from 'vitest';
import { defaultPlayFrame, parsePlayFrame, playFrameOf, playFrameRect, withPlayFrame, type PlayFrame } from './play-frame';

describe('the frame rect (window w x h + format)', () => {
  const cases: [number, number, PlayFrame, { x: number; y: number; w: number; h: number }][] = [
    [1920, 1080, '16x9', { x: 0, y: 0, w: 1920, h: 1080 }],
    [1920, 1080, '9x16', { x: 656, y: 0, w: 608, h: 1080 }],
    [1920, 1080, '4x5', { x: 528, y: 0, w: 864, h: 1080 }],
    [1440, 900, '9x16', { x: 467, y: 0, w: 506, h: 900 }],
    [390, 844, '9x16', { x: 0, y: 75, w: 390, h: 693 }],
    [390, 844, '4x5', { x: 0, y: 178, w: 390, h: 488 }],
    [390, 844, '16x9', { x: 0, y: 312, w: 390, h: 219 }],
    [1080, 1920, '9x16', { x: 0, y: 0, w: 1080, h: 1920 }],
  ];
  for (const [w, h, f, want] of cases) {
    it(`${w}x${h} in ${f}: centred, the largest of its aspect`, () => {
      const r = playFrameRect(w, h, f);
      expect({ x: r.x, y: r.y, w: r.w, h: r.h }).toEqual(want);
      expect(r.x + r.w).toBeLessThanOrEqual(w);
      expect(r.y + r.h).toBeLessThanOrEqual(h);
      // Touching the window on one side, centred on the other.
      expect(r.w === w || r.h === h).toBe(true);
      expect(Math.abs(r.x - (w - r.x - r.w))).toBeLessThanOrEqual(1);
      expect(Math.abs(r.y - (h - r.y - r.h))).toBeLessThanOrEqual(1);
    });
  }
  it('the zoom shows the export\'s ground: 0 at the export\'s own width (1920 wide 16:9, 1080 wide 9:16 and 4:5)', () => {
    expect(playFrameRect(1920, 1080, '16x9').zoom).toBe(0);
    expect(playFrameRect(1080, 1920, '9x16').zoom).toBe(0);
    expect(playFrameRect(1080, 1350, '4x5').zoom).toBe(0);
    expect(playFrameRect(1920, 1080, '9x16').zoom).toBeCloseTo(Math.log2(608 / 1080), 9);
    expect(playFrameRect(1920, 1080, '4x5').zoom).toBeCloseTo(Math.log2(864 / 1080), 9);
  });
});

describe('the frame in the link', () => {
  it('reads frame=, else the window\'s default: 9:16 on a phone held upright, 16:9 otherwise', () => {
    expect(playFrameOf('?story=01-copacii-manhattan&frame=9x16', 1920, 1080)).toBe('9x16');
    expect(playFrameOf('?frame=4x5', 1920, 1080)).toBe('4x5');
    expect(playFrameOf('?frame=16x9', 390, 844)).toBe('16x9');
    // 1:1 from the link only (the square cover); the frame switch keeps its three.
    expect(playFrameOf('?frame=1x1', 1920, 1080)).toBe('1x1');
    expect(playFrameOf('', 1920, 1080)).toBe('16x9');
    expect(playFrameOf('', 390, 844)).toBe('9x16');
    expect(defaultPlayFrame(844, 390)).toBe('16x9');
    expect(defaultPlayFrame(820, 1180)).toBe('16x9');
    expect(parsePlayFrame('9x16')).toBe('9x16');
    expect(parsePlayFrame('9:16')).toBeNull();
  });
  it('round trip: written, read back the same, the rest of the link untouched', () => {
    const base = '?place=manhattan&theme=noapte&story=01-copacii-manhattan&cam=-73.97,40.78,15,0,55&caption=none';
    for (const [w, h] of [[1920, 1080], [390, 844]] as const) {
      for (const f of ['16x9', '9x16', '4x5'] as PlayFrame[]) {
        const link = withPlayFrame(base, f, w, h);
        expect(playFrameOf(link, w, h), `${w}x${h} ${f}: ${link}`).toBe(f);
        const q = new URLSearchParams(link);
        for (const [k, v] of new URLSearchParams(base)) expect(q.get(k)).toBe(v);
        expect(link).toContain('cam=-73.97,40.78,15,0,55');
        // Written again, the same link.
        expect(withPlayFrame(link, f, w, h)).toBe(link);
      }
    }
    // The default leaves the link clean; a phone keeps its explicit 16:9.
    expect(withPlayFrame(`${base}&frame=9x16`, '16x9', 1920, 1080)).not.toContain('frame=');
    expect(withPlayFrame(base, '16x9', 390, 844)).toContain('frame=16x9');
    expect(withPlayFrame(base, '9x16', 1920, 1080)).toContain('frame=9x16');
  });
});

// Play draws at the export's own frame and scales it whole
import { exportFrameOf, playExportRect } from './play-frame';
import { EXPORT_SIZE } from './video-timeline';
describe('Play at the export frame (WYSIWYG)', () => {
  it('uses the sizes the pack exports: the whole 16:9 at 2560 x 1440, X and Mastodon at 1080p, 4:5 and 9:16 at 1080 wide', () => {
    expect(exportFrameOf('16x9', 'full')).toEqual([2560, 1440]);
    expect(exportFrameOf('16x9', 'x')).toEqual(EXPORT_SIZE['16x9']);
    expect(exportFrameOf('16x9', 'tiktok')).toEqual(EXPORT_SIZE['16x9']);
    expect(exportFrameOf('4x5', 'linkedin')).toEqual(EXPORT_SIZE['4x5']);
    expect(exportFrameOf('9x16', 'tiktok')).toEqual(EXPORT_SIZE['9x16']);
  });
  it('scales the frame uniformly into the window, centred, with no zoom offset', () => {
    for (const [W, H] of [[2560, 1440], [1920, 1080], [1366, 768], [390, 844]]) for (const f of ['16x9', '4x5', '9x16'] as const) {
      const r = playExportRect(W, H, f);
      expect(r.zoom).toBe(0);
      expect(r.w * r.scale).toBeLessThanOrEqual(W + 0.5);
      expect(r.h * r.scale).toBeLessThanOrEqual(H + 0.5);
      expect(Math.abs((r.w * r.scale) / (r.h * r.scale) - r.w / r.h)).toBeLessThan(1e-9);
      expect(Math.min(W - r.w * r.scale, H - r.h * r.scale)).toBeLessThan(1);
    }
  });
});

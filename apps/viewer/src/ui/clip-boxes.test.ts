import { describe, expect, it } from 'vitest';
import type { Box } from '../map/clip-declutter';
import { recordCards } from './clip-overlay';

/** A context that only remembers what it is told (its fill colour as given, as a canvas keeps a normalised one). */
function fake() {
  const calls: string[] = [];
  const g = {
    fillStyle: '#000000' as string, globalAlpha: 1,
    beginPath: () => calls.push('beginPath'), roundRect: () => calls.push('roundRect'), fill: () => calls.push('fill'),
    fillRect: () => calls.push('fillRect'), stroke: () => calls.push('stroke'), fillText: () => calls.push('fillText'),
  };
  return { g: g as unknown as CanvasRenderingContext2D, calls };
}

describe('the cards\' boxes, noted as the frame draws them', () => {
  it('a rectangle or a rounded one filled with the panel\'s glass, visible: the rest is not a card', () => {
    const { g, calls } = fake(), out: Box[] = [];
    const r = recordCards(g, 'rgba(4, 14, 20, 0.9)', out);
    // The compare card (a box), the step card (a rounded box), an accent bar, a faded card, the text.
    r.fillStyle = 'rgba(4, 14, 20, 0.9)'; r.fillRect(40, 800, 300, 120);
    r.beginPath(); r.roundRect(1200, 700, 600, 300, 12); r.fill();
    r.fillStyle = '#43d9cd'; r.fillRect(40, 800, 6, 120);
    r.fillStyle = 'rgba(4, 14, 20, 0.9)'; r.globalAlpha = 0.02; r.fillRect(900, 100, 200, 80);
    r.globalAlpha = 1; r.fillText('HUDSON SQUARE', 0, 0);
    r.beginPath(); r.roundRect(10, 10, 20, 20); r.stroke();
    expect(out).toEqual([{ x: 40, y: 800, w: 300, h: 120 }, { x: 1200, y: 700, w: 600, h: 300 }]);
    // Everything still drawn, in order.
    expect(calls).toEqual(['fillRect', 'beginPath', 'roundRect', 'fill', 'fillRect', 'fillRect', 'fillText', 'beginPath', 'roundRect', 'stroke']);
  });
});

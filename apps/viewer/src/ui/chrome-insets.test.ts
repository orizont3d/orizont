// @vitest-environment happy-dom
// The scale's box is as long as the distance it stands for; its text runs past it. The tech line starts after the text
// (--od-scale-w), measured again when the zoom or the relief change the text.
import { afterEach, describe, expect, it } from 'vitest';
import { measureInsets, watchInsets, widthOf } from './chrome-insets';

afterEach(() => { document.body.innerHTML = ''; document.documentElement.style.removeProperty('--od-scale-w'); });

function scale(bar: number, text: number) {
  const stage = document.createElement('div'); stage.className = 'map-stage';
  const el = document.createElement('div'); el.className = 'maplibregl-ctrl maplibregl-ctrl-scale'; el.textContent = '10 m';
  stage.append(el); document.body.append(stage);
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => ({ width: bar, height: 15, top: 0, left: 0, right: bar, bottom: 15 }) });
  Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => text });
  return el;
}

describe('the scale\'s width for the tech line', () => {
  it('the text past the bar counts (zoom 18: a 40 px bar, "10 m at center · relief x1.3" 210 px)', () => {
    scale(40, 210);
    expect(measureInsets(document)['--od-scale-w']).toBe(210);
  });
  it('a bar longer than its text (zoom 10, no relief): the bar', () => {
    expect(widthOf(scale(120, 60))).toBe(120);
  });
  it('no scale: 0 (the tech line keeps its 136 px)', () => {
    expect(measureInsets(document)['--od-scale-w']).toBe(0);
  });
  it('the relief\'s note added later: measured again', async () => {
    let w = 60;
    const el = scale(40, 0);
    Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => w });
    const stop = watchInsets(document);
    expect(document.documentElement.style.getPropertyValue('--od-scale-w')).toBe('60px');
    w = 210; el.dataset.note = 'at center · relief ×1.3';
    await new Promise((r) => setTimeout(r, 50));
    expect(document.documentElement.style.getPropertyValue('--od-scale-w')).toBe('210px');
    stop();
  });
});

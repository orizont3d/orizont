// @vitest-environment happy-dom
// That is MapLibre's keyboard (arrows pan, + and - zoom), kept on purpose. Its ring was drawn outside the canvas and
// clipped by the map's container, and its name was "Map": the ring is now inside, the name says the keys, in EN and
// RO.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTROL_LABELS, relabelControls } from './std-controls';

const index = readFileSync('src/index.css', 'utf8');

describe('the map canvas focus (keyboard panning kept)', () => {
  it('its ring is drawn inside the canvas (the map container clips what is outside)', () => {
    const rule = /\n\.maplibregl-canvas:focus-visible \{([^}]*)\}/.exec(index)?.[1] ?? '';
    expect(rule).toMatch(/outline: 3px solid var\(--focus\)/);
    expect(rule).toMatch(/outline-offset: -3px/);
    // the container clips: an outline outside the canvas would not show
    expect(index).toMatch(/\.map-stage \{[^}]*overflow: hidden/);
  });

  it('its name says the keys, in the page language', () => {
    const root = document.createElement('div');
    const canvas = document.createElement('canvas');
    canvas.className = 'maplibregl-canvas';
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Map');
    root.append(canvas);
    relabelControls(root, 'en');
    expect(canvas.getAttribute('aria-label')).toBe(CONTROL_LABELS.en['Map.Title']);
    expect(canvas.getAttribute('aria-label')).toMatch(/Arrow keys/);
    relabelControls(root, 'ro');
    expect(canvas.getAttribute('aria-label')).toMatch(/^Hartă\. Săgețile/);
    // still in the tab order
    expect(canvas.tabIndex).toBe(0);
  });

  it('nothing in the app takes the canvas out of the tab order', () => {
    expect(readFileSync('src/map/MapView.tsx', 'utf8')).not.toMatch(/getCanvas\(\)\.(tabIndex|setAttribute\('tabindex')/);
  });
});

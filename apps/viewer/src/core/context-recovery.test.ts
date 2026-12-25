// After the browser gives the WebGL context back, the map is mounted again (new key) on the current step; the
// notice goes away; a card that keeps losing it stops at MAX_RESTORES with the reload notice.
import { readFileSync } from 'node:fs';
import type { Map as MLMap } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { contextReducer, initialContext, MAX_RESTORES, watchContext, type ContextEvent } from './context-recovery';

const run = (events: ContextEvent[]) => events.reduce(contextReducer, initialContext);

describe('contextReducer', () => {
  it('a loss shows the notice and keeps the map as it is', () => {
    expect(run(['lost'])).toEqual({ lost: true, epoch: 0, restores: 0 });
  });
  it('a restore after a loss mounts the map again and takes the notice away', () => {
    expect(run(['lost', 'restored'])).toEqual({ lost: false, epoch: 1, restores: 1 });
  });
  it('a restore without a loss, or a second loss event, changes nothing', () => {
    expect(run(['restored'])).toBe(initialContext);
    const once = run(['lost']);
    expect(contextReducer(once, 'lost')).toBe(once);
  });
  it(`stops mounting again after ${MAX_RESTORES} restores: the reload notice stays`, () => {
    const loop = Array.from({ length: MAX_RESTORES + 2 }, () => ['lost', 'restored'] as ContextEvent[]).flat();
    const s = run(loop);
    expect(s.epoch).toBe(MAX_RESTORES);
    expect(s.lost).toBe(true);
  });
});

describe('watchContext', () => {
  it("passes the map's own lost / restored events, and stops", () => {
    const handlers = new Map<string, (() => void)[]>();
    const m = {
      on: (t: string, f: () => void) => { handlers.set(t, [...(handlers.get(t) ?? []), f]); return m; },
      off: (t: string, f: () => void) => { handlers.set(t, (handlers.get(t) ?? []).filter((g) => g !== f)); return m; },
    };
    const fire = (t: string) => handlers.get(t)?.forEach((f) => f());
    const got: ContextEvent[] = [];
    const stop = watchContext(m as unknown as MLMap, (e) => got.push(e));
    fire('webglcontextlost'); fire('webglcontextrestored');
    stop();
    fire('webglcontextlost');
    expect(got).toEqual(['lost', 'restored']);
  });
});

describe('the app wiring', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const view = readFileSync(new URL('../map/MapView.tsx', import.meta.url), 'utf8');
  it('MapView is keyed by the restore count and both events reach the reducer', () => {
    expect(app).toMatch(/<MapView\s+key=\{gl\.epoch\}/);
    expect(app).toMatch(/onContextLost=\{\(\) => sendGl\('lost'\)\}/);
    expect(app).toMatch(/onContextRestored=\{\(\) => sendGl\('restored'\)\}/);
    expect(view).toMatch(/watchContext\(m, /);
  });
});

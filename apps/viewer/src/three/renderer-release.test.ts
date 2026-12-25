// Every layer that makes a map renderer of its own lets it go
// when it is removed (three/renderers.ts releaseMapRenderer). three.js' renderer hangs three listeners on the map's
// canvas, so a renderer only dropped stayed alive with all it held, one more per step that turned the layer on.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { releaseMapRenderer } from './renderers';

const roots = [join(__dirname), join(__dirname, '../fx')];
const sources = roots.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => ({ f: join(d, f), s: readFileSync(join(d, f), 'utf8') })));

describe('map renderers released on removal', () => {
  it('each layer that calls mapRenderer() releases it in onRemove', () => {
    const makers = sources.filter(({ s }) => /[^.\w]mapRenderer\(map, gl/.test(s));
    expect(makers.length).toBeGreaterThan(40);
    const missing = makers.filter(({ s }) => {
      // onRemove up to where it drops the renderer: the release must come in between
      const i = s.indexOf('onRemove()'), j = s.indexOf('this.renderer = undefined', i);
      return i < 0 || j < 0 || !s.slice(i, j).includes('releaseMapRenderer(this.renderer)');
    }).map(({ f }) => f);
    expect(missing).toEqual([]);
  });
  it('releasing disposes the renderer (its canvas listeners go) and tolerates none', () => {
    let disposed = 0;
    releaseMapRenderer({ dispose: () => { disposed++; }, info: { memory: { geometries: 0, textures: 0 } } } as never);
    releaseMapRenderer(undefined);
    expect(disposed).toBe(1);
  });
});

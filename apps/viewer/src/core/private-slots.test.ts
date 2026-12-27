import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawHarta1918Frame, loadSheet1918 } from '../ui/clip-overlay/harta1918-frame.public';
import { registerBaseTools, registerTools, registry, resetTools } from '../adopt/registry';
import { ENGINES, engineById, ownerOf, withEngineFiles } from './engine';
import { hasPrivate, privateModule, privateReady, registerPrivate, resetPrivate } from './private-slots';

afterEach(() => { resetPrivate(); privateReady(); registerBaseTools([]); resetTools(); });

const frame = {} as CanvasRenderingContext2D;

describe('the slots an app built on the viewer fills', () => {
  it('a slot is there only when it was registered', async () => {
    resetPrivate(); privateReady();
    expect(hasPrivate('TunePanel')).toBe(false);
    expect(await privateModule('sheet1918')).toBeNull();
    registerPrivate({ TunePanel: async () => ({ default: () => null }) });
    expect(hasPrivate('TunePanel')).toBe(true);
  });

  it('the sheet of a clip is drawn by the registered module, only for a clip that asks for it', async () => {
    resetPrivate(); privateReady();
    const draw = vi.fn(), load = vi.fn(async () => ({ drawHarta1918Frame: draw }));
    const clip = { clip: { furniture: 'harta1918' } };
    await loadSheet1918(clip);
    drawHarta1918Frame(frame, 16, 9, '16x9', { t: 1 });
    registerPrivate({ sheet1918: load });
    await loadSheet1918({ clip: { furniture: 'tourist' } });
    drawHarta1918Frame(frame, 16, 9, '16x9', { t: 2 });
    expect(load).not.toHaveBeenCalled();
    await loadSheet1918(clip);
    drawHarta1918Frame(frame, 16, 9, '16x9', { t: 3 });
    expect(draw.mock.calls).toEqual([[frame, 16, 9, '16x9', { t: 3 }]]);
  });

  it('added tools take their place in the order given', () => {
    const tool = (flag: string) => ({ flag, descriptor: () => Promise.reject(new Error(flag)) });
    registerBaseTools([tool('a'), tool('c')]);
    registerTools([tool('b')], {}, ['a', 'b', 'c']);
    expect(registry.map((e) => e.flag)).toEqual(['a', 'b', 'c']);
  });

  it('added folders have an engine, and the registry itself is not changed', () => {
    const more = withEngineFiles({ 'g1-data': { owns: ['extra/catalog/**'], checks: ['extra/catalog/*.test.ts'] } });
    expect(ownerOf('extra/catalog/list.ts', more)).toBe('g1-data');
    expect(ownerOf('extra/catalog/list.ts')).toBeNull();
    expect(more).toHaveLength(ENGINES.length);
    expect(engineById('g1-data')!.checks).not.toContain('extra/catalog/*.test.ts');
  });
});

// A new theme on the same basemap, asked while the style still loads (styleIn false), ends drawn once the style is in:
// by the map's own style.load handler (registered first, as in MapView), or by the check runStepPlan leaves waiting,
// never twice.
import { describe, expect, it } from 'vitest';
import { runStepPlan, type StepRun } from './step-run';
import type { StepAction } from './step-plan';

/** A map whose style loads: handlers on 'style.load' in the order registered, as MapLibre fires them. */
function loadingMap() {
  let loaded = false;
  const on: (() => void)[] = [];
  return {
    styleIn: () => loaded,
    on: (fn: () => void) => { on.push(fn); },
    once: (fn: () => void) => { const w = () => { on.splice(on.indexOf(w), 1); fn(); }; on.push(w); return () => { const i = on.indexOf(w); if (i >= 0) on.splice(i, 1); }; },
    load: () => { loaded = true; for (const f of [...on]) f(); },
  };
}

function run(plan: StepAction[], opts: { mode?: 'state' | 'legacy'; modulesChanged?: boolean; globalDraws?: boolean } = {}) {
  const m = loadingMap();
  const theme = { latest: 'dark', drawn: 'light' as string | null };
  const calls: string[] = [];
  // MapView's own style.load handler, registered when the map is made: it draws the latest theme
  if (opts.globalDraws !== false) m.on(() => { theme.drawn = theme.latest; calls.push('style.load draws ' + theme.latest); });
  const act = Object.fromEntries((['modules', 'look', 'mods', 'fx', 'wide', 'rows'] as const).map((a) => [a, () => {
    calls.push(`${a}${m.styleIn() ? '' : ' (style not in)'}`);
    if (a === 'look' && m.styleIn()) theme.drawn = theme.latest;
  }])) as StepRun['act'];
  const undo = runStepPlan(plan, opts.mode ?? 'state', {
    styleIn: m.styleIn, onLoad: m.once, modulesChanged: !!opts.modulesChanged,
    drawn: () => theme.drawn, wanted: () => theme.latest, act,
  });
  return { m, theme, calls, undo };
}

describe('a step planned while the style loads', () => {
  it('a new theme, same basemap: nothing drawn before the style is in; drawn once after, by the style load', () => {
    const r = run(['look']);
    expect(r.calls).toEqual([]);
    r.m.load();
    expect(r.calls).toEqual(['style.load draws dark']);
    expect(r.theme.drawn).toBe('dark');
  });
  it('should the style load not draw it (the latest look missing), the waiting check draws the look', () => {
    const r = run(['look'], { globalDraws: false });
    r.m.load();
    expect(r.calls).toEqual(['look']);
    expect(r.theme.drawn).toBe('dark');
  });
  it('the same for a step fx, a zoom state, the rows', () => {
    for (const a of ['fx', 'wide', 'rows'] as const) {
      const r = run([a], { globalDraws: false });
      r.m.load();
      expect(r.calls).toEqual(['look']);
    }
  });
  it('a newer step drops the older check (its undo)', () => {
    const r = run(['look'], { globalDraws: false });
    r.undo?.();
    r.m.load();
    expect(r.calls).toEqual([]);
  });
  it('a new module list: the modules rebuild, which waits for the style by itself', () => {
    expect(run(['look'], { modulesChanged: true }).calls).toEqual(['modules (style not in)']);
    expect(run(['modules']).calls).toEqual(['modules (style not in)']);
  });
  it('legacy: as (the look waits for the style load only)', () => {
    const r = run(['look'], { mode: 'legacy', globalDraws: false });
    expect(r.undo).toBeNull();
    r.m.load();
    expect(r.calls).toEqual([]);
  });
  it('with the style in, every action runs now', () => {
    const r = run(['fx']);
    r.m.load();
    const after: string[] = [];
    runStepPlan(['fx', 'rows'], 'state', { styleIn: () => true, onLoad: () => () => undefined, modulesChanged: false, drawn: () => null, wanted: () => '', act: Object.fromEntries((['modules', 'look', 'mods', 'fx', 'wide', 'rows'] as const).map((a) => [a, () => { after.push(a); }])) as StepRun['act'] });
    expect(after).toEqual(['fx', 'rows']);
  });
});

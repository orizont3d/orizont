// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { LayerPanel } from './LayerPanel';
import type { OdModule } from '../core/module';
import type { Place, Theme } from '../core/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const mod = (id: string) => ({ id, title: { en: id.toUpperCase(), ro: id }, requires: [id], credits: () => ['osm'], layers: () => [], counted: false }) as unknown as OdModule;
const place = { id: 'p', sources: {}, credits: {} } as unknown as Place;

async function render(order: Parameters<typeof LayerPanel>[0]['order']) {
  const el = document.createElement('div'); document.body.append(el);
  const root = createRoot(el);
  await act(async () => { root.render(createElement(LayerPanel, { available: [mod('servicii'), mod('copaci')], activeIds: ['servicii', 'copaci'], place, theme: {} as Theme, lang: 'en', onToggle: () => {}, onInspect: () => {}, order })); });
  return { el, done: () => { act(() => root.unmount()); el.remove(); } };
}

describe('the viewer layer panel: drawing order', () => {
  it('is absent without the flag', async () => {
    const r = await render(undefined);
    expect(r.el.textContent).not.toMatch(/Drawing order/);
    r.done();
  });
  it('lists the active modules top first; the buttons move, the first cannot go up; the move is said', async () => {
    const move = vi.fn();
    const r = await render({ ids: ['copaci', 'servicii'], move, moveToIndex: vi.fn() });
    expect([...r.el.querySelectorAll('.layer-order .order-name')].map((n) => n.textContent)).toEqual(['COPACI', 'SERVICII']);
    const up = r.el.querySelector<HTMLButtonElement>('button[aria-label="Move up: COPACI"]')!;
    expect(up.disabled).toBe(true);
    await act(async () => { r.el.querySelector<HTMLButtonElement>('button[aria-label="Move up: SERVICII"]')!.click(); });
    expect(move).toHaveBeenCalledWith('servicii', -1);
    expect(r.el.querySelector('.layer-order [role=status]')!.textContent).toBe('SERVICII moved: 1 of 2');
    const res = await axe.run(r.el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(res.violations.map((v) => v.id)).toEqual([]);
    r.done();
  });
});

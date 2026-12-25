// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { KEEP_SELECT, NO_SELECT, installNoSelect, noSelectCss } from './ui-select';

describe('text that cannot be selected in the interface (3.9)', () => {
  it('names only controls and chrome, never a container of readable text', () => {
    for (const sel of NO_SELECT) expect(['p', 'li', 'article', 'table', 'main', 'section', 'body', 'div', '.panel', '.stories', '.inspector', '.data-view', '.report']).not.toContain(sel);
  });
  it('keeps fields, code, tables, reports and the credits selectable, and the keep rule comes after', () => {
    const css = noSelectCss();
    for (const k of ['input', 'textarea', 'code', '.data-view', '.report', '.maplibregl-ctrl-attrib', '.share-embed']) expect(KEEP_SELECT).toContain(k);
    expect(css.indexOf('user-select: none')).toBeLessThan(css.indexOf('user-select: text'));
    expect(css).toContain(':is(');
  });
  it('is installed once', () => {
    const a = installNoSelect(), b = installNoSelect();
    expect(a).toBe(b);
    expect(document.querySelectorAll('style[data-od="no-select"]')).toHaveLength(1);
  });
});

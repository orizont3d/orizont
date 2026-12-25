import { describe, expect, it } from 'vitest';
import { trapTab } from './use-dialog';

const el = (name: string, focused: string[]) => ({ name, offsetParent: {}, focus: () => focused.push(name) }) as unknown as HTMLElement;

describe('Tab stays inside a modal dialog', () => {
  const focused: string[] = [];
  const a = el('first', focused), b = el('middle', focused), c = el('last', focused);
  const dialog = { querySelectorAll: () => [a, b, c], contains: (x: unknown) => [a, b, c].includes(x as HTMLElement) } as unknown as HTMLElement;
  const ev = (shiftKey: boolean) => { const e = { shiftKey, prevented: false, preventDefault() { e.prevented = true; } }; return e; };

  it('wraps from the last control to the first, and back with Shift', () => {
    const e1 = ev(false); trapTab(e1, dialog, c);
    const e2 = ev(true); trapTab(e2, dialog, a);
    expect(focused).toEqual(['first', 'last']);
    expect(e1.prevented && e2.prevented).toBe(true);
  });
  it('lets Tab move normally between the controls in the middle', () => {
    const e = ev(false); trapTab(e, dialog, b);
    expect(e.prevented).toBe(false);
  });
  it('brings the focus back in when it is outside the dialog', () => {
    const e = ev(false); trapTab(e, dialog, null);
    expect(e.prevented).toBe(true);
  });
});

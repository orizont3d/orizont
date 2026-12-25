import { describe, expect, it } from 'vitest';
import { CONTACT_SHADOW, contactPaint } from './contact-shadow';
import { fxDefaults } from '../core/fx';

describe('The contact shadow at the walls\' feet', () => {
  it('is off by default', () => { expect(fxDefaults().contactShadow.enabled).toBe(false); });
  it('sits outside the wall (negative offset of half its width) and is blurred over its width', () => {
    const p = contactPaint(CONTACT_SHADOW, 46.76) as unknown as Record<string, unknown[]>;
    const w = p['line-width'] as number[], o = p['line-offset'] as number[], b = p['line-blur'] as number[];
    expect(o[4]).toBeCloseTo(-(w[4] as number) / 2, 6);
    expect(o[6]).toBeCloseTo(-(w[6] as number) / 2, 6);
    expect(b[6]).toBeCloseTo(w[6] as number, 6);
    expect(w[6] as number).toBeGreaterThan(w[4] as number);
  });
  it('clamps the darkness', () => { expect(contactPaint({ ...CONTACT_SHADOW, strength: 3 }, 46.76)['line-opacity']).toBe(1); });
});

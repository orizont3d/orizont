import { describe, expect, it } from 'vitest';
import { endCardLang } from './clip-overlay';

describe('the end card speaks the clip language', () => {
  it('in every format, RO and EN', () => {
    for (const f of ['16x9', '4x5', '9x16', '1x1'] as const) {
      expect(endCardLang(f, 'ro')).toBe('ro');
      expect(endCardLang(f, 'en')).toBe('en');
    }
  });
});

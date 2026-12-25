// One term for the stories in the interface, "map stories" / "povești pe hartă"; "sample maps" (the Stories tab's
// title, the place switcher's link, the tour) is gone.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the stories\' one name (L10)', () => {
  it('no "sample maps" / "hărți exemplu" in the public interface', () => {
    for (const f of ['./PlaceSwitcher.tsx', './SimplePanels.tsx', './FirstRunTour.tsx']) {
      const s = readFileSync(new URL(f, import.meta.url), 'utf8');
      expect(s, f).not.toMatch(/sample maps|hărți exemplu/i);
    }
    expect(readFileSync(new URL('./SimplePanels.tsx', import.meta.url), 'utf8')).toMatch(/samples: 'Map stories'.*samples: 'Povești pe hartă'/s);
  });
});

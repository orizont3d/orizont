import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The export's page mounts the map once (no StrictMode double mount: one MapLibre context, not two).
describe('the export page without StrictMode', () => {
  const src = readFileSync(new URL('./main.tsx', import.meta.url), 'utf8');
  it('StrictMode only when the link is not an export or a cut', () => {
    expect(src).toMatch(/const exporting = params\.has\('export'\) \|\| params\.has\('cut'\)/);
    expect(src).toMatch(/exporting \? tree : <StrictMode>\{tree\}<\/StrictMode>/);
  });
});

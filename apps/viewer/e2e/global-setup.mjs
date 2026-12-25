// Each run starts with empty records (e2e/.out/*.json), so the report and the allow-list check read this run only.
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { OUT_DIR } from './helpers.mjs';

export default function globalSetup() {
  for (const f of ['a11y', 'embed', 'budget']) rmSync(join(OUT_DIR, `${f}.json`), { force: true });
}

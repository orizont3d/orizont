// This repository's own build: the viewer's config with nothing added (scripts/viewer-config.ts). An app built on the
// viewer imports createViewerConfig from here.
import { defineConfig } from 'vite';
import { createViewerConfig } from './scripts/viewer-config.ts';

export { createViewerConfig, type ViewerConfigOptions } from './scripts/viewer-config.ts';

export default defineConfig(createViewerConfig());

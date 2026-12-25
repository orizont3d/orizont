import { defineConfig } from 'vite';

// The page imports the place, the theme and the module from the repository root, two folders up: the dev server may
// read there. `base: './'` lets the build run from any folder of a static host.
export default defineConfig({
  base: './',
  server: { fs: { allow: ['../..'] } },
  // MapLibre loads its worker as a separate file next to the library; pre-bundling would lose it.
  optimizeDeps: { exclude: ['maplibre-gl'] },
});

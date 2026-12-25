// The PUBLIC build keeps, of the static folders Vite copies from public/, only the files the shipped pages ask for
// (check-public-assets-lib.mjs); the rest leaves dist-public before any upload. public/ is untouched. Runs last, after
// every page is written (seo-app's html), so the pages it reads are the shipped ones. The gate
// (scripts/check-public-assets.mjs, in check:public) then fails on anything else: an audio file, a film no story
// plays, a link, a folder no rule knows.
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { assetProblems } from './check-public-assets-lib.mjs';
import { cleanDist } from './public-dist-clean.mjs';

/** The old globe textures whose terms are not known; the public build shows the NASA stand-ins
 *  (src/core/earth-textures.ts, OLD_ONLY: the same list, a test holds them equal), so these leave it. */
export const REPLACED_IN_PUBLIC = ['art-globe/earthspec1k.jpg', 'art-globe/EarthNormal.png', 'textures/clouds.png'];

export function publicAssetsPrune(): Plugin {
  let outDir = '', root = '';
  return {
    name: 'public-assets-prune', apply: 'build', enforce: 'post',
    configResolved(c) { root = c.root; outDir = c.build.outDir.startsWith('/') ? c.build.outDir : join(c.root, c.build.outDir); },
    closeBundle: {
      order: 'post', sequential: true,
      handler() {
        const { unasked: notAsked } = assetProblems(outDir);
        const unasked = [...new Set([...notAsked, ...REPLACED_IN_PUBLIC.filter((rel) => existsSync(join(outDir, rel)))])];
        for (const rel of unasked) rmSync(join(outDir, rel));
        if (unasked.length) this.info?.(`public-assets-prune: ${unasked.length} files no shipped page asks for left the build: ${unasked.join(', ')}`);
        console.log(`public-assets-prune: ${unasked.length} files left dist (not asked for)${unasked.length ? `: ${unasked.join(', ')}` : ''}`);
        // then the cleaning (public-dist-clean.mjs): no source map, no image metadata, the public credit files
        const c = cleanDist(outDir, join(root, 'public-credits'));
        console.log(`public-dist-clean: ${c.maps.length} source maps out, ${c.mapComments.length} source-map comments out, ${c.images.length} images without metadata, ${c.credits.length} public credit files, ${c.notesOut.length} note files out${c.notesOut.length ? `: ${c.notesOut.join(', ')}` : ''}`);
      },
    },
  };
}

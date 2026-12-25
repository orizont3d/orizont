// Vite plugin: writes THIRD-PARTY-LICENSES.txt next to the build, with the full license (and NOTICE) of every
// package that ends up in the bundle. MIT, BSD and Apache-2.0 ask for these notices whenever the code is distributed.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import type { Plugin } from 'vite';

const NODE_MODULES = `${sep}node_modules${sep}`;

function packageRoot(id: string): string | null {
  const at = id.lastIndexOf(NODE_MODULES);
  if (at < 0) return null;
  const rest = id.slice(at + NODE_MODULES.length).split(sep);
  const name = rest[0].startsWith('@') ? rest.slice(0, 2).join(sep) : rest[0];
  return id.slice(0, at + NODE_MODULES.length) + name;
}

function readMatching(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir)
    .filter((f) => pattern.test(f))
    .sort()
    .map((f) => readFileSync(join(dir, f), 'utf8').trim());
}

export function thirdPartyLicenses(fileName = 'THIRD-PARTY-LICENSES.txt'): Plugin {
  return {
    name: 'third-party-licenses',
    apply: 'build',
    generateBundle(_options, bundle) {
      const roots = new Set<string>(), vendored = new Set<string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of chunk.moduleIds) {
          // Code vendored under src/vendor/<name>/ with its own LICENSE file.
          // Third-party code: see THIRD_PARTY.md.
          const v = /^(.*\/src\/vendor\/[^/]+)\//.exec(id.replace(/^\0/, ''));
          if (v) vendored.add(v[1]);
          const root = packageRoot(id.replace(/^\0/, '').split('?')[0]);
          if (root && existsSync(join(root, 'package.json'))) roots.add(root);
        }
      }

      const entries = [...roots]
        .map((root) => {
          const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
          const license = typeof pkg.license === 'object' ? pkg.license.type : pkg.license;
          const texts = readMatching(root, /^(licen[cs]e|copying|notice)(\.|-|$)/i);
          if (!texts.length) this.warn(`${pkg.name}: no license file found, only the SPDX id is listed`);
          return { name: pkg.name as string, version: pkg.version as string, license, texts };
        })
        .concat([...vendored].map((dir) => {
          const texts = readMatching(dir, /^(licen[cs]e|copying|notice)(\.|-|$)/i);
          if (!texts.length) this.warn(`${dir}: vendored code without a license file`);
          return { name: `${dir.split('/').pop()} (vendored in src/vendor)`, version: '', license: /MIT License/i.test(texts[0] ?? '') ? 'MIT' : 'see the text', texts };
        }))
        .sort((a, b) => a.name.localeCompare(b.name));

      const header =
        'Oras Deschis includes the following open-source packages.\n' +
        'Data and map credits are listed in the app and in each module.\n';
      const body = entries
        .map((e) => [`${e.name} ${e.version} (${e.license})`, '-'.repeat(72), ...e.texts].join('\n\n'))
        .join('\n\n\n');

      this.emitFile({ type: 'asset', fileName, source: `${header}\n\n${body}\n` });
    },
  };
}

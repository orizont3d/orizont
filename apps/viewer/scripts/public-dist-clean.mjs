// The last cleaning of the public build (scripts/public-assets-prune.ts calls it after the prune): what a visitor's
// browser receives carries no source map, no image metadata and no working notes.
//   - a *.map file leaves, and a `sourceMappingURL` comment leaves the script or stylesheet that names it;
//   - a JPEG leaves without its APP1 (EXIF, XMP), APP12, APP13 (IPTC) and comment segments, a PNG without its text, time
//     and EXIF chunks; lossless: the picture's bytes and a colour profile stay;
//   - a CREDITS.md / README.md of public/ (the notes kept next to the assets) is replaced by its public version in
//     public-credits/ (the source and the licence of each served file), or leaves when there is none.
// Pure parts here (tested in public-dist-clean.test.ts); public-assets-prune.ts runs cleanDist on dist-public.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const JPEG_DROP = new Set([0xe1, 0xec, 0xed, 0xfe]);
const PNG_DROP = new Set(['tEXt', 'iTXt', 'zTXt', 'tIME', 'eXIf']);

/** The image without its metadata, or null when it is not a JPEG / PNG this can read (left as it is). */
export function stripImage(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    const out = [buf.subarray(0, 2)];
    let i = 2;
    while (i + 4 <= buf.length) {
      if (buf[i] !== 0xff) return null;
      const m = buf[i + 1];
      if (m === 0xda) { out.push(buf.subarray(i)); return Buffer.concat(out); }
      const n = buf.readUInt16BE(i + 2);
      if (!JPEG_DROP.has(m)) out.push(buf.subarray(i, i + 2 + n));
      i += 2 + n;
    }
    return null;
  }
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    const out = [buf.subarray(0, 8)];
    let i = 8;
    while (i + 12 <= buf.length) {
      const n = buf.readUInt32BE(i), type = buf.toString('latin1', i + 4, i + 8);
      if (!PNG_DROP.has(type)) out.push(buf.subarray(i, i + 12 + n));
      i += 12 + n;
      if (type === 'IEND') return Buffer.concat(out);
    }
    return null;
  }
  return null;
}

const MAP_COMMENT = /\n?\/\/# sourceMappingURL=[^\n]*|\/\*# sourceMappingURL=[^*]*\*\//g;
/** A script or stylesheet without its source-map comment. */
export const stripSourceMap = (text) => text.replace(MAP_COMMENT, '');

const NOTES = /(^|\/)(CREDITS|README)\.md$/;
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() && !e.isSymbolicLink() ? walk(join(d, e.name)) : e.isFile() ? [join(d, e.name)] : []));

/** Cleans the built folder `dist` in place; `credits` is the folder of the public credit files. Returns what it did. */
export function cleanDist(dist, credits) {
  const done = { maps: [], mapComments: [], images: [], credits: [], notesOut: [] };
  for (const p of walk(dist)) {
    const rel = relative(dist, p);
    if (/\.map$/i.test(rel)) { rmSync(p); done.maps.push(rel); continue; }
    if (/\.(?:m?js|css)$/i.test(rel)) {
      const t = readFileSync(p, 'utf8'), c = stripSourceMap(t);
      if (c !== t) { writeFileSync(p, c); done.mapComments.push(rel); }
      continue;
    }
    if (/\.(?:jpe?g|png)$/i.test(rel)) {
      const b = readFileSync(p), c = stripImage(b);
      if (c && !c.equals(b)) { writeFileSync(p, c); done.images.push(rel); }
      continue;
    }
    if (NOTES.test(rel) && !rel.startsWith('assets/')) {
      const pub = join(credits, rel);
      if (existsSync(pub)) { copyFileSync(pub, p); done.credits.push(rel); } else { rmSync(p); done.notesOut.push(rel); }
    }
  }
  return done;
}

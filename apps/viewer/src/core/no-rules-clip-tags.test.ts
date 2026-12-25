// The provenance is written INSIDE the clip file too (the muxer's comment and description tags), beside the
// provenance.json. Checked on real files made by the app's muxer (mediabunny): an MP4 and a WebM are written with the
// tags and read back. The frames of a real export are not made here (no encoder in the tests): one small packet
// stands for the picture.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as mb from 'mediabunny';
import { afterEach, describe, expect, it } from 'vitest';
import { FILL_KINDS_ALL, ILLUSTRATIVE_LABEL, ILLUSTRATIVE_LABEL_LONG, inventedList, inventedTotal, noRulesFill, type NrInput } from './no-rules';
import { CLIP_TAG_KEY, clipOutput, clipTags, illustrativeOutput, setIllustrativeState, type IllustrativeState } from './no-rules-output';
import { fromMeters } from './scene-trees';
import type { Box } from '../three/diorama-grid';

const O: [number, number] = [23.5872, 46.779];
const at = (x: number, y: number) => fromMeters(x, y, O);
const BOX: Box = [at(-250, -250)[0], at(-250, -250)[1], at(250, 250)[0], at(250, 250)[1]];
const input: NrInput = { box: BOX, buildings: [], greens: [], trees: [], parkings: [], streets: [{ id: 'horea', cls: 'primary', coords: [at(0, -260), at(0, 260)] }] };
const rows = inventedList(noRulesFill(input, 0, FILL_KINDS_ALL));
const OSM = { id: 'osm', text: 'OpenStreetMap contributors', license: 'ODbL', tier: 'A' };
const shown = (over: Partial<IllustrativeState> = {}): IllustrativeState => ({ rows, box: BOX, label: true, sources: ['OpenStreetMap contributors (ODbL)'], gate: [OSM], ...over });
afterEach(() => setIllustrativeState(null));

/** A file written by the app's muxer with these tags (one small packet for the picture). */
async function written(format: 'mp4' | 'webm', tags: { comment: string; description: string } | null): Promise<ArrayBuffer> {
  const output = new mb.Output({ format: format === 'mp4' ? new mb.Mp4OutputFormat() : new mb.WebMOutputFormat(), target: new mb.BufferTarget() });
  const source = new mb.EncodedVideoPacketSource(format === 'mp4' ? 'avc' : 'vp9');
  output.addVideoTrack(source);
  if (tags) output.setMetadataTags(tags);
  await output.start();
  const avcc = new Uint8Array([1, 0x42, 0xc0, 0x1e, 0xff, 0xe1, 0, 4, 0x67, 0x42, 0xc0, 0x1e, 1, 0, 2, 0x68, 0xce]);
  const data = format === 'mp4' ? new Uint8Array([0, 0, 0, 2, 0x65, 0x88]) : new Uint8Array([0x82, 0x49, 0x83, 0x42, 0, 0, 0xf0, 0]);
  await source.add(new mb.EncodedPacket(data, 'key', 0, 1 / 30), { decoderConfig: format === 'mp4' ? { codec: 'avc1.42c01e', codedWidth: 64, codedHeight: 64, description: avcc } : { codec: 'vp09.00.10.08', codedWidth: 64, codedHeight: 64 } });
  await output.finalize();
  return (output.target as mb.BufferTarget).buffer!;
}
const tagsOf = async (buf: ArrayBuffer) => new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BufferSource(buf) }).getMetadataTags();
const latin = (buf: ArrayBuffer) => Buffer.from(buf).toString('latin1');

describe('no-rules: the provenance inside the clip file', () => {
  it('the tags: the key and the manifest in the comment, the label and where the full provenance is in the description', () => {
    setIllustrativeState(shown());
    const out = clipOutput('clip', () => {})!;
    expect(out.tags).not.toBeNull();
    const { comment, description } = out.tags!;
    expect(comment.startsWith(`${CLIP_TAG_KEY}: {`)).toBe(true);
    const meta = JSON.parse(comment.slice(CLIP_TAG_KEY.length + 2));
    expect(meta).toMatchObject({ illustrative: true, label: ILLUSTRATIVE_LABEL_LONG, total: inventedTotal(rows) });
    expect(meta.invented.map((r: { rule: string; count: number }) => [r.rule, r.count])).toEqual(rows.map((r) => [r.rule, r.count]));
    expect(description.startsWith(ILLUSTRATIVE_LABEL_LONG)).toBe(true);
    expect(description).toMatch(/\.provenance\.json file saved beside this clip\.$/);
    // the same manifest the provenance.json and the frame carry
    const side = illustrativeOutput('clip', 'x.mp4', { labelInFrame: true });
    expect(side && side.ok && clipTags(side.meta)).toEqual(out.tags);
    for (const t of [comment, description]) expect(t).not.toMatch(new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']'));
  });
  it('nothing invented shown: no tags; a stopped clip (label off): no tags', () => {
    expect(clipOutput('clip', () => {})).toBeNull();
    setIllustrativeState(shown({ label: false }));
    const out = clipOutput('clip', () => {})!;
    expect(out.stop).toBeTruthy(); expect(out.tags).toBeNull();
  });
  it('an MP4 written by the muxer carries them (the comment atom) and they read back whole', async () => {
    setIllustrativeState(shown());
    const tags = clipOutput('clip', () => {})!.tags!;
    const buf = await written('mp4', tags), text = latin(buf);
    expect(text).toContain('©cmt'); expect(text).toContain(CLIP_TAG_KEY); expect(text).toContain(ILLUSTRATIVE_LABEL);
    const back = await tagsOf(buf);
    expect(back.comment).toBe(tags.comment); expect(back.description).toBe(tags.description);
    expect(JSON.parse(back.comment!.slice(CLIP_TAG_KEY.length + 2)).total).toBe(inventedTotal(rows));
  });
  it('a WebM (the fallback where the browser has no H.264 encoder) carries them too', async () => {
    setIllustrativeState(shown());
    const tags = clipOutput('clip', () => {})!.tags!;
    const back = await tagsOf(await written('webm', tags));
    expect(back.comment).toBe(tags.comment); expect(back.description).toBe(tags.description);
  });
  it('a clip with nothing invented is written as before: the file has no such tag', async () => {
    const buf = await written('mp4', null), text = latin(buf);
    expect(text).not.toContain(CLIP_TAG_KEY); expect(text).not.toContain('©cmt');
    const back = await tagsOf(buf);
    expect(back.comment).toBeUndefined(); expect(back.description).toBeUndefined();
  });
  it('the export sets them on its output before it starts, in a private build only', () => {
    const s = readFileSync(resolve(import.meta.dirname, '..', 'ui/VideoExport.tsx'), 'utf8');
    const run = s.slice(s.indexOf('const run = async () => {'));
    const set = run.indexOf('output.setMetadataTags(nrTags)');
    expect(set).toBeGreaterThan(run.indexOf('new mb.Output(')); expect(set).toBeLessThan(run.indexOf('await output.start()'));
    expect([...s.matchAll(/setMetadataTags/g)].length).toBe(1);
    const line = s.split('\n').find((l) => l.includes('output.setMetadataTags'))!;
    expect(line).toContain("if (import.meta.env.VITE_PUBLIC !== '1' && nrTags)");
    expect(run).toContain('nrTags = nr.tags;');
  });
});

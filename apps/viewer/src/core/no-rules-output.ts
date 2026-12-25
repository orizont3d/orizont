// The one way out for anything that shows the "No rules" illustrative layer: an image, a clip, a story.
//  - nothing invented shows on the page: null, and the pipeline goes on untouched (its files are byte for byte the same);
//  - the license gate (@orizont3d/core/licence/output-gate, the path of the output) withholds a source the fill read: no file;
//  - invented objects show and the label is not in the frame: no file (core/no-rules.ts exportGate);
// - else: the label to draw, the illustrative manifest and the provenance.json to write beside the output. The page's
// illustrative state is set by the control that draws the layer.
import { licenseGate, outputProfileOf, withheldLines, type OutputGateResult, type OutputPath, type OutputProfile, type OutputSource } from '@orizont3d/core/licence/output-gate';
import { ILLUSTRATIVE_LABEL_LONG, exportGate, illustrativeMeta, inventedTotal, provenanceJson, type IllustrativeMeta, type InventedRow } from './no-rules';
import { PROFILE } from './profile';
import type { Box } from '../three/diorama-grid';

export type IllustrativeKind = 'image' | 'clip' | 'story';
/** The license gate's path for each kind of output (a story is opened and played in the app: the `view` path). */
export const GATE_PATH: Record<IllustrativeKind, OutputPath> = { image: 'image', clip: 'video', story: 'view' };

/** What the page shows of the illustrative layer right now. */
export interface IllustrativeState {
  /** The invented rows shown (the kinds switched off are not in it). */
  rows: InventedRow[];
  box: Box;
  /** The label is on the frame (it goes off only with the layer itself). */
  label: boolean;
  /** The credit lines of the real data the fill read. */
  sources: string[];
  /** The same sources as the license gate asks them (or how to get them when an output is asked for). */
  gate: OutputSource[] | (() => OutputSource[]);
  /** More to put in the provenance (the list of invented values). */
  extra?: Record<string, unknown>;
}
let state: IllustrativeState | null = null;
export const setIllustrativeState = (s: IllustrativeState | null) => { state = s; };
export const illustrativeState = () => state;

export const provenanceName = (output: string) => `${output.replace(/\.[a-z0-9]+$/i, '')}.provenance.json`;

export type IllustrativeOutput =
  | { ok: false; reason: string; license: OutputGateResult }
  | { ok: true; label: string; meta: IllustrativeMeta; provenance: { name: string; text: string }; license: OutputGateResult };

/** The answer for one output named `output` (null: nothing invented shows, the output is not touched). `labelInFrame`
 *  is whether the pipeline draws the label into what it writes. */
export function illustrativeOutput(kind: IllustrativeKind, output: string, o: { labelInFrame: boolean; at?: string; state?: IllustrativeState | null; profile?: OutputProfile } = { labelInFrame: false }): IllustrativeOutput | null {
  const s = o.state === undefined ? state : o.state;
  if (!s || inventedTotal(s.rows) === 0) return null;
  const license = licenseGate(typeof s.gate === 'function' ? s.gate() : s.gate, o.profile ?? outputProfileOf(PROFILE), GATE_PATH[kind]);
  if (!license.ok) return { ok: false, reason: `No file was made: ${withheldLines(license, 'en').join(' ')}`, license };
  const blocked = exportGate(s.rows, o.labelInFrame && s.label);
  if (blocked) return { ok: false, reason: blocked, license };
  const text = provenanceJson({ output, kind, rows: s.rows, box: s.box, at: o.at ?? new Date().toISOString(), sources: s.sources, extra: s.extra });
  return { ok: true, label: ILLUSTRATIVE_LABEL_LONG, meta: illustrativeMeta(s.rows, s.box), provenance: { name: provenanceName(output), text }, license };
}

/** The label drawn into a frame (bottom left, AA contrast: white on near-black, never under 12 px). Returns whether it
 *  was drawn. */
export function drawLabel(ctx: Pick<CanvasRenderingContext2D, 'font' | 'fillStyle' | 'textBaseline' | 'measureText' | 'fillRect' | 'fillText'>, w: number, h: number, text: string): boolean {
  const px = Math.max(12, Math.round(h / 90));
  ctx.font = `600 ${px}px Inter, system-ui, sans-serif`;
  const pad = Math.round(px * 0.6), tw = Math.min(w - 4 * pad, ctx.measureText(text).width);
  ctx.fillStyle = 'rgba(20, 20, 22, 0.88)';
  ctx.fillRect(pad, h - pad - px - 2 * pad, tw + 2 * pad, px + 2 * pad);
  ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'top';
  ctx.fillText(text, 2 * pad, h - pad - px - pad, w - 4 * pad);
  return true;
}

/** The key the clip's own metadata starts with (its comment tag), so a file can be recognised without its sidecar. */
export const CLIP_TAG_KEY = 'OpenCity-Illustrative';
/** What is written INSIDE the clip file (the muxer's comment and description tags: `©cmt` and `desc` in an MP4, the
 *  tags of a WebM): the key and the manifest of what was invented, and the label with where the full provenance is. */
export interface ClipTags { comment: string; description: string }
export function clipTags(meta: IllustrativeMeta, label: string = ILLUSTRATIVE_LABEL_LONG): ClipTags {
  return { comment: `${CLIP_TAG_KEY}: ${JSON.stringify(meta)}`, description: `${label} Full provenance: the .provenance.json file saved beside this clip.` };
}

/** The clip export's side (ui/VideoExport.tsx, private builds): asked once before the first frame (`kind` image for its
 *  grid of looks, a PNG). null when nothing invented shows; `stop` when the output may not be made; else `label` draws
 *  the label into every frame, `tags` go inside the clip file and `save` writes the provenance.json beside it. */
export function clipOutput(kind: IllustrativeKind = 'clip', saveFile: (name: string, text: string) => void = downloadText): { stop: string | null; label: (g: Parameters<typeof drawLabel>[0], w: number, h: number) => void; tags: ClipTags | null; save: (clipName: string) => string | null } | null {
  const first = illustrativeOutput(kind, kind, { labelInFrame: true });
  if (!first) return null;
  if (!first.ok) return { stop: first.reason, label: () => {}, tags: null, save: () => null };
  return {
    stop: null,
    label: (g, w, h) => { drawLabel(g, w, h, first.label); },
    tags: clipTags(first.meta, first.label),
    save: (clipName) => {
      const out = illustrativeOutput(kind, clipName, { labelInFrame: true });
      if (!out || !out.ok) return null;
      saveFile(out.provenance.name, out.provenance.text);
      return out.provenance.name;
    },
  };
}

function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

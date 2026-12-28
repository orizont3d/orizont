import { type Story } from '../../core/stories';
import { type Lang } from '../../core/types';
import { type CardColors, type CardsLook } from '../draw-cards';
import { type Manifest } from '@orizont3d/data/manifest';
import { type CardKind, type Cards } from '../../core/series-cards';
import { type HudLook } from '../../core/hud';
import { type RevealLook } from '../../core/reveal';
import { type Cam, type Ctx } from './step-at-time';
import { type ClipCharts } from './prepare-charts';
import { type StepCards } from '../clip-card';
import { type Cue } from '../../core/subtitles';
import { type CloudSnapshot } from '../../core/real-clouds';
import { type Platform } from '../../core/video-timeline';
import { type Box } from '../../map/clip-declutter';
import { type ElementId } from '../../core/step-elements';



/** Where a frame's elements are drawn, each by its name: given by Story (its map, its card), none on the Video's frame,
 *  where every element is drawn on the frame itself. An element left out returns nothing. */
export interface FrameSurface { draw<T>(id: ElementId, on: Ctx, draw: (g: Ctx) => T): T | undefined }

/** Everything a frame's overlays are drawn from; all of it a function of the clip's time, so the export and the
 *  preview draw the same frame. */
export interface ClipFrame {
  story: Story; clip: Story; time: number; total: number; lang: Lang; colors: CardColors; manifest: Manifest | null;
  cards: Cards; asked: CardKind[]; look?: CardsLook; hud?: HudLook; globe?: OffscreenCanvas | null; revealLook?: RevealLook;
  cam: Cam; clock?: string; moving: boolean;
  /** The night veil at this frame's clock (core/night-veil.ts), drawn under the cards. */
  night?: { color: string; alpha: number };
  /** The pictures of the steps that show one in the clip (`image`), by their `src` (ui/clip-images.ts). */
  images?: Map<string, import("../clip-images").ClipPic>; /** Seconds into the step before the step's picture may shrink (Play, once the map under it is ready). */ imageHold?: number; exaggeration?: number; recipe?: { pics: CanvasImageSource[]; labels: string[] } | null;
  charts?: ClipCharts | null; showTimecode: boolean;
  /** False on the reading's map (the story page): its scales line ("relief ×1.3") is the page's own, in its legend
   *  and at the map's foot; drawn here too, it showed through the legend box as a second, larger one. */
  scales?: boolean;
  /** The step's own card (ui/clip-card.ts), the clip's text and the step's chart; it makes room for the other cards
   *  (a bare one, the chart alone in the variants without step text, makes none: the chart and the cards take turns). */
  stepCards?: StepCards | null;
  /** The old burned subtitle (`card=subtitle`, for one more release), instead of the card. */
  burned?: Cue[] | null;
  /** The card changes with a cross-fade (off with reduced motion). */
  fade?: boolean;
  /** The canvas holds the map (the export): the card blurs it behind its glass, as the app's panel does. */
  blur?: boolean;
  /** The clean YouTube variant (no step text; the platform's captions over the foot): its bottom 20% stays free of
   *  every card and of the source line (core/series-cards.ts safeInsets). */
  captions?: boolean;
  /** The place's weather snapshot and its extraction time (local), when the weather card is on. */
  weather?: { snap: CloudSnapshot | null; local?: string } | null;
  /** Whether the number card counts up (off with reduced motion: the value shows at once). */
  countUp?: boolean;
  /** Whether the trees' chart grows with their bloom (off with reduced motion: the chart in full). */
  grow?: boolean;
  /** The cut drawn (Play's `play=`, the export's platform): the big words only in TikTok's (showsBigWords). */
  platform?: Platform;
  /** A mapped feature's attributes as the map has them now (`featureCard`), null until its tile is in. */
  feature?: (layerId: string, id: string) => Record<string, unknown> | null;
  /** Where a place on the ground shows in the frame, as shares of its width and height (the map's own projection), so
   *  a card can stand by it (the quiz beside the clicked building). */
  project?: (p: [number, number]) => [number, number] | null;
  /** The foot and the top of a prism of h metres at a place, as shares of the map (perspective included): the height
   * legend's own measure. */
  projectPrism?: (p: [number, number], hMetres: number) => { base: [number, number]; top: [number, number] } | null;
  /** The map's size in CSS pixels (a popup drawn in the map is sized in them). */
  mapSize?: [number, number];
  /** The pointer where the clip's real clicks land (map/clip-clicks.ts), shares of the frame; a ring 0..1 after a
   * click. */
  /** MapLibre's quiz popup copied into the frame (map/dom-pop-raster.ts), its box as shares. */
  popupImage?: { img: CanvasImageSource; x: number; y: number; w: number; h: number } | null;
  cursor?: { x: number; y: number; ring: number | null; press: boolean; hand?: boolean } | null;
  /** Story's surface; the Video has none. */
  surface?: FrameSurface;
  /** The ending's frames: the short line is drawn on its own (drawClipLine), over the cards' fade-out. */
  ending?: boolean;
  /** Filled with the boxes of the cards drawn in this frame (their glass), in the frame's pixels, for the map to keep
   *  its labels from under them (map/clip-declutter.ts shieldCards). */
  boxes?: Box[];
}

/** The context drawn through, the cards' glass noted as it is filled: a rectangle or rounded rectangle filled with the
 *  clip's panel colour (every card's, ui/draw-cards.ts and ui/clip-card.ts) and visible, as a box in the frame's pixels. */
export function recordCards(g: Ctx, panel: string, out: Box[]): Ctx {
  const was = g.fillStyle;
  g.fillStyle = panel;
  const glass = g.fillStyle;
  g.fillStyle = was;
  const base = g.getTransform?.().inverse();
  let rr: [number, number, number, number] | null = null;
  const put = (x: number, y: number, bw: number, bh: number) => {
    if (g.globalAlpha < 0.05 || g.fillStyle !== glass) return;
    const m = base ? base.multiply(g.getTransform()) : null;
    const pts = [[x, y], [x + bw, y], [x, y + bh], [x + bw, y + bh]].map(([px, py]) => (m ? m.transformPoint({ x: px, y: py }) : { x: px, y: py }));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    out.push({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
  };
  return new Proxy(g, {
    get(t, p) {
      if (p === 'fillRect') return (x: number, y: number, bw: number, bh: number) => { put(x, y, bw, bh); t.fillRect(x, y, bw, bh); };
      if (p === 'roundRect') return (x: number, y: number, bw: number, bh: number, r?: number | DOMPointInit | (number | DOMPointInit)[]) => { rr = [x, y, bw, bh]; t.roundRect(x, y, bw, bh, r); };
      if (p === 'beginPath') return () => { rr = null; t.beginPath(); };
      if (p === 'fill') return (...a: unknown[]) => { if (rr) put(...rr); (t.fill as (...x: unknown[]) => void)(...a); };
      const v = Reflect.get(t, p, t);
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set: (t, p, v) => Reflect.set(t, p, v, t),
  });
}

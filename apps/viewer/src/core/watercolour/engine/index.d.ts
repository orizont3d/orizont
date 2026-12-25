// Types of the watercolour engine's public part.
export type Pt = [number, number];
export type FeatureKind = 'building' | 'water' | 'wood' | 'scrub' | 'wetland' | 'farmland' | 'meadow' | 'farmyard' | 'settled' | 'treerow' | 'hedge' | 'river' | 'ditch' | 'road-major' | 'road-minor' | 'track' | 'path';
export interface LotFeature { id: string; kind: FeatureKind; line: boolean; pts: Pt[] }
/** A painting's input, in metres around the frame's centre (x east, y north). */
export interface Lot {
  id: string; name: string; title: string; view: [number, number]; boundary: Pt[]; features: LotFeature[]; trees?: Pt[]; attribution?: string;
  /** Orizont options (engine/scene.js, engine/painter.js). */
  dissolve?: boolean; from?: Pt; maxTrees?: number; outline?: boolean; cartouche?: boolean; subtitle?: string;
}
export interface Scene { W: number; H: number; s: number; u: number; seed: number; lot: Lot; trees: { id: string; x: number; y: number; r: number; kind: string; free: boolean }[]; timing: (x: number, y: number, pass: number) => number; fade: (x: number, y: number) => number; edge: (x: number, y: number) => number }
export interface Canvasish { width: number; height: number; getContext(type: '2d'): CanvasRenderingContext2D | null }
export interface EngineEnv { createCanvas: (w: number, h: number) => HTMLCanvasElement | OffscreenCanvas | Canvasish; supportsFilter: boolean }
export interface PreparedEnv extends EngineEnv { paper: CanvasImageSource; granule: CanvasImageSource; fadeMask: CanvasImageSource }
export function renderLayers(lot: Lot, W: number, H: number, env: EngineEnv): { scene: Scene; env: PreparedEnv; layers: HTMLCanvasElement[] };
export function compose(ctx: CanvasRenderingContext2D, scene: Scene, env: PreparedEnv, layers: CanvasImageSource[], visible?: boolean[]): void;
export function drawPaper(ctx: CanvasRenderingContext2D, W: number, H: number, paper: CanvasImageSource): void;
export const Z: { pass: number; op: GlobalCompositeOperation }[];
export const PASSES: string[];
export interface TimeField { w: number; h: number; t: Float32Array }
export function timeField(scene: Scene, pass: number, div?: number): TimeField;
export function frontMask(field: TimeField, p: number, img: ImageData, opts?: { rag?: number; band?: number }): ImageData;
export function hashString(s: string): number;
export function paperPixels(seed: number, size: number): Uint8ClampedArray;
export function fnv1a(bytes: ArrayLike<number>, h?: number): number;
export function fnv1aString(s: string, h?: number): number;

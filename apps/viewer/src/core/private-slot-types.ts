// What each private piece is, as the public app uses it: the props of every panel and tool it may mount, and the
// functions of every module it may call. Type-only: nothing here runs.
import type { ReactNode } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import type { LayerManifest, Manifest } from '@orizont3d/data/manifest';
import type { OutputSource } from '@orizont3d/core/licence/output-gate';
import type { Command } from '@orizont3d/core/commands/bus';
import type { Camera, Lang, Place, Sphere360Point, Theme } from './types';
import type { OdModule, Row } from './module';
import type { ModuleContract } from './module-checks';
import type { Story } from './stories';
import type { Subunits } from './subunits';
import type { JoyLook } from './joy';
import type { SplatEntry } from './splats';
import type { Recording, VehicleKind } from './drive';
import type { HeightFog } from './height-fog';
import type { Format } from './series-cards';
import type { Clouds } from './clouds';
import type { DioramaLook, Footprint, VitrineLook } from './diorama-view';
import type { IslandLook } from './island';
import type { SimulatorLook } from './simulator-look';
import type { FacadeMixLook } from './facade-mix';
import type { GlobalQuake, PulseSchedule, QuakePulsesLook } from './quake-pulses';
import type { ReportCapture } from './report';
import type { Ground } from '../map/view-queries';
import type { Spark, SparkLook } from '../three/spark-points-layer';
import type { GpuLayerSpec } from '../three/gpu/layer-spec';
import type { PinsMapLike } from '../ui/pins-map';
import type { FlowMapLike } from '../ui/flow-map';
import type { EpociMapLike } from '../ui/epoci-map';
import type { HostProps } from '../adopt/host-types';

/** The simulator's view (SimulatorHud). */
export type SimMode = 'map' | 'car' | 'plane';
/** A layer of the GPU overlay (GpuLayersHost). */
export interface HostLayer { spec: GpuLayerSpec; /** The file's address on the data host, for a relative splat url. */ href?: string }

/** The diorama's look parts the app passes (DioramaDialog). */
interface DioramaParts {
  fog?: { look: HeightFog; color: string };
  gi?: { enabled: boolean; probes: number; layers: number; bounces: number; cubemap: number };
  clouds?: Clouds;
  island?: { look: IslandLook; strata: string[]; ground?: Ground };
  buildings?: Footprint[];
  model?: { look: DioramaLook; vitrine: VitrineLook; label: string[]; theme: { ink: string; paper: string; accent: string } };
}

/** The panels and tools: the slot's name -> its props. */
export interface PrivateComponents {
  // the app's own panels behind a flag (app/MapOverlays.tsx, app/lazy-views.ts, main.tsx)
  ModuleDataNotice: { modules: OdModule[]; unknown?: string[]; place: Place; manifest: Manifest | null; lang: Lang };
  PinsPanel: { map: PinsMapLike; place: string; lang: Lang; /** Fly to a pin (the app's own camera move, which respects reduced motion). */ onGo: (lng: number, lat: number) => void };
  FlowPanel: { map: FlowMapLike; place: Place; lang: Lang; reducedMotion: boolean; /** How a file is read (tests pass their own). */ load?: (url: string) => Promise<unknown | null> };
  EpociPanel: { map: EpociMapLike; place: Place; lang: Lang; /** How a file is read (tests pass their own). */ load?: (url: string) => Promise<unknown | null> };
  SimulatorHud: {
    lang: Lang; place: Place; map: MLMap | null; t?: string;
    sim: SimulatorLook; facade: (FacadeMixLook & { typeMix: boolean }) | null;
    detailFrom: number; streetFrom: number;
    landmarks: FeatureCollection | null;
    mode: SimMode; onMode: (m: SimMode) => void;
    onTime: (iso: string) => void;
    onFly: (at: [number, number]) => void;
  };
  GpuLayersHost: { map: MLMap; layers: HostLayer[]; commercial?: boolean };
  TunePanel: {
    /** The theme before the panel's edits (resolved, with its preset). */
    base: Theme;
    /** The panel's edits so far (a partial theme). */
    tune: Partial<Theme>;
    onChange: (path: string, value: unknown) => void;
    onReset: () => void;
    lang?: Lang;
    /** The shared command bus's execute; absent: the panel runs its commands itself. */
    run?: (c: Command) => void;
    /** The search to start with (Cmd+K's "Open effect"). */
    initialQuery?: string;
  };
  XrStatue: { lang: Lang; eye: boolean };
  // the adopted tools' host (adopt/AdoptHost.tsx)
  HostUi: HostProps;
  // the parked tools (ui/incubator-tools.ts)
  CatalogDialog: { lang: Lang; onClose: () => void; place?: string; activeIds?: string[]; onToggleModule?: (id: string, on: boolean) => void };
  DrivePanel: {
    mini?: { styleUrl: string; accent: string };
    vehicle?: { kind: VehicleKind; at?: [number, number]; challenge?: boolean };
    onKind?: (k: VehicleKind) => void;
    place: Place; cam?: Camera; lang: Lang; reducedMotion: boolean; onClose: () => void;
    onExport: (rec: Recording) => void;
    capsule?: boolean; signs?: boolean;
  };
  WalkPanel: { map: MLMap; lang: Lang; url: string; title: string; color: string; reducedMotion: boolean; onClose: () => void };
  RidePanel: { gpxUrl: string; demo: boolean; lang: Lang; reducedMotion: boolean; timeZone: string; onClose: () => void };
  DioramaDialog: DioramaParts & {
    box: [number, number, number, number];
    water?: [number, number][][];
    when: Date;
    islandCaption?: string;
    shifted: boolean; timeZone: string; place: string;
    orthoUrl?: string; climbingUrl?: string;
    lang: Lang; reducedMotion: boolean;
    where: Place; t?: string;
    onClose: () => void;
  };
  SkyDialog: { when: Date; lng: number; lat: number; place: string; lang: Lang; reducedMotion: boolean; accent: string; figuresOn?: boolean; shifted?: boolean; timeZone?: string; satellitesUrl?: string; onClose: () => void };
  SpherePanel: { map: MLMap; lang: Lang; spheres: Sphere360Point[]; color: string; onClose: () => void };
  SplatDialog: { entries: SplatEntry[]; resolve: (url: string) => string; place: string; lang: Lang; reducedMotion: boolean; onClose: () => void };
  PeakLight: { place: Place; at: string; t?: string; lang: Lang; eye: number; onClose: () => void };
  IsovistTool: { map: MLMap; lang: Lang; color: string; onClose: () => void; source: string };
  QuizPanel: { map: MLMap; source: string; lang: Lang; color: string; onClose: () => void };
  Report: { place: Place; theme: Theme; mods: OdModule[]; manifest: Manifest | null; story?: Story; image: string | null; when: string; made: Date; capture?: ReportCapture; lang: Lang; onClose: () => void };
  ModelExport: { map: MLMap; lang: Lang; place: Place; color: string; onClose: () => void };
  JoyPlotDialog: { map: MLMap; place: string; lang: Lang; look: JoyLook; paper: string; ink: string; accent: string; reducedMotion: boolean; onClose: () => void; sources: OutputSource[] };
  PathEditor: { map: MLMap; lang: Lang; color: string; place: string; theme: string; modules: string[]; t?: string; reducedMotion: boolean; onClose: () => void };
  SlideShow: { story: Story; lang: Lang; manifest: Manifest | null; step: number; locked: boolean; onStep: (i: number) => void; onLock: (locked: boolean) => void; onExit: () => void };
  SpaceView: { when: Date; focus: 'sun' | 'moon' | 'system'; lang: Lang; reducedMotion: boolean; colors: { rim: string; warm: string }; onClose: () => void };
  SplitCompare: { main: MLMap; place: Place; theme: Theme; mod: OdModule; years: [number, number]; labels: FeatureCollection; lang: Lang; onClose: () => void };
  WeatherCard: { place: Place; t?: string; lang: Lang; extracted?: string | null; raised?: boolean; bearing?: number };
  MapDescriber: { active: OdModule[]; main: OdModule | undefined; rows: Record<string, Row[]>; place: Place; lang: Lang; manifest: Record<string, LayerManifest | undefined> | null; variant?: Record<string, string | undefined> };
  TimelineEvents: { raw: unknown; min: number; max: number; year: number | null; lang: Lang; onYear: (y: number) => void; children?: ReactNode };
  AreaStatsTool: { map: MLMap; lang: Lang; color: string; placeId: string; servicesUrl: string; units: Subunits | null; extracted?: string | null; onClose: () => void };
  SharedPage: { id: string; lang: Lang; base?: string | null; renderMap: () => ReactNode; fetchFn?: (input: string, init?: RequestInit) => Promise<Response> };
  UserDataHost: { lang: Lang; map: MLMap | null; open: boolean; onClose: () => void; reducedMotion?: boolean };
  GeoIstoriePanel: { placeId: string; lang: Lang; modules: string[]; variant?: string; onVariant: (moduleId: string, v: string) => void };
}

/** A map effect's setter, as map/three-layers/wire-later.ts calls it. */
type SetFx = (m: MLMap, place: Place, theme: Theme, before?: string) => unknown;

/** The modules: the slot's name -> the functions the public app calls. */
export interface PrivateModules {
  theatreDev: { startTheatre(map: MLMap, storyId: string): Promise<() => void> };
  /** map/style-wipe.ts */
  styleWipe: { captureThen(m: MLMap, then: () => void): unknown; setStyleWipe(m: MLMap, theme: Theme): unknown };
  /** map/unire.ts */
  unire: { setUnire: SetFx };
  /** map/model-streams.ts */
  modelStreams: { setModelStreams: SetFx };
  /** map/taste-landscape.ts */
  tasteLandscape: { setTasteLandscape: SetFx };
  /** map/dish-morph.ts */
  dishMorph: { setDishMorph(m: MLMap, place: Place, theme: Theme): unknown };
  /** map/forest.ts */
  forest: { setForest: SetFx };
  /** map/hazard-fx.ts */
  hazardFx: {
    setQuakePulses: SetFx; setQuakeHistory: SetFx; setWaveFronts: SetFx; setFeltSparks: SetFx; setHazardMarks: SetFx;
    pulseSparks(events: GlobalQuake[], s: PulseSchedule, look: QuakePulsesLook, theme: Theme): { sparks: Spark[]; sl: SparkLook };
    clusterSparks(lng: number, lat: number, mag: number, at: number, red: [number, number, number], alpha?: number): Spark[];
  };
  /** The sheet drawn round a clip with `furniture: 'harta1918'` (ui/clip-overlay/harta1918-frame.public.ts); `f`: the
   *  moment of the clip, as draw-clip-frame.ts gives it. */
  sheet1918: { drawHarta1918Frame(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, f: object): void };
  /** The private modules, themes and story templates. */
  privateContent: {
    privateModuleFiles: Record<string, OdModule>;
    privateContractFiles: Record<string, ModuleContract>;
    privateThemeFiles: Record<string, Partial<Theme> & { id: string }>;
    privatePresetFiles: Record<string, Partial<Theme>>;
    privateStoryFiles: Record<string, Story>;
    privateSnapshotFiles: Record<string, () => Promise<unknown>>;
  };
  /** `?verify=1`: the coded layers' paint against their specs (ops/encoding). */
  verify: { startVerify(): Promise<void> };
}

// The views that load only when they are first shown: each `lazy(...)` here is its own chunk, kept out of the first
// download. A chunk that fails to load is asked for again (lazyRetry).
import { lazyRetry as lazy } from '@orizont3d/data/load-retry';
import { privateLazy } from '../core/private-slots';

// Notices and instruments over the map.
export const LiteNotice = lazy(() => import('../ui/LiteNotice').then((m) => ({ default: m.LiteNotice })));
export const Cartouche = lazy(() => import('../ui/Cartouche').then((m) => ({ default: m.Cartouche })));
export const Viewfinder = lazy(() => import('../ui/Cartouche').then((m) => ({ default: m.Viewfinder })));
export const VedutaView = lazy(() => import('../ui/VedutaView').then((m) => ({ default: m.VedutaView })));
export const TacticalHud = lazy(() => import('../ui/TacticalHud').then((m) => ({ default: m.TacticalHud })));
export const SimulatorHud = privateLazy('SimulatorHud');
export const RevealCounter = lazy(() => import('../ui/RevealCounter').then((m) => ({ default: m.RevealCounter })));
export const AltitudeBar = lazy(() => import('../ui/AltitudeBar'));
export const FpsMeter = lazy(() => import('../ui/FpsMeter'));
export const StatsCapsule = lazy(() => import('../ui/StatsCapsule').then((m) => ({ default: m.StatsCapsule })));
// Two story effects drawn over the map (the walk's overlay, the watercolour paper) load with the step or the look
// that shows them, not with the app (the reader's two: ui/StoryPanel.tsx).
export const WalkOverlay = lazy(() => import('../ui/WalkOverlay'));
export const WatercolourPaper = lazy(() => import('../ui/WatercolourPaper').then((m) => ({ default: m.WatercolourPaper })));
// The card at the first opening.
export const IntroCard = lazy(() => import('../ui/IntroCard'));
// 3D Tiles and three.js's native splats on the GPU overlay (WebGPU by default, WebGL 2 fallback; three/gpu/),
// only with ?f=tiles3d (and &tiles=...) or ?f=splat-gpu; never in the video export.
export const GpuLayersHost = privateLazy('GpuLayersHost');
// The start globe: its own canvas over the map stage, and the ring of stories around it.
export const StartGlobe = lazy(() => import('@od/story-scene/start/globe-start/StartGlobe'));
export const StartRing = lazy(() => import('@od/story-scene/start/ui/StartRing'));
// The layer's panel loads with the first layer opened.
export const Inspector = lazy(() => import('../ui/Inspector').then((m) => ({ default: m.Inspector })));
// The list view (the map's accessible alternative) and its tables load the first time it opens.
export const DataView = lazy(() => import('../ui/DataView').then((m) => ({ default: m.DataView })));
// The story's scroll and slides pages, the clip and its frames load when a story opens.
export const PlayStory = lazy(() => import('../ui/PlayStory').then((m) => ({ default: m.PlayStory })));
export const ClipPreview = lazy(() => import('../ui/ClipPreview').then((m) => ({ default: m.ClipPreview })));
export const SeriesFrame = lazy(() => import('../ui/SeriesFrame').then((m) => ({ default: m.SeriesFrame })));
export const QuizTour = lazy(() => import('../ui/QuizTour'));
export const RideOffer = lazy(() => import('../ui/RideOffer'));
export const VideoExport = lazy(() => import('../ui/VideoExport').then((m) => ({ default: m.VideoExport })));
// The tools and the full-screen views load when opened.
export const FlightCard = lazy(() => import('../ui/FlightCard').then((m) => ({ default: m.FlightCard })));
export const HengePanel = lazy(() => import('../ui/HengePanel').then((m) => ({ default: m.HengePanel })));
export const TunePanel = privateLazy('TunePanel');
export const KeysDialog = lazy(() => import('../ui/KeysDialog'));
export const TravelBar = lazy(() => import('../ui/TravelBar'));
export const ScannerView = lazy(() => import('../ui/ScannerView').then((m) => ({ default: m.ScannerView })));
export const ProfileTool = lazy(() => import('../ui/ProfileTool').then((m) => ({ default: m.ProfileTool })));
export const NoiseVolumePanel = lazy(() => import('../ui/NoiseVolumePanel').then((m) => ({ default: m.NoiseVolumePanel })));
export const AskPanel = lazy(() => import('../ui/AskPanel').then((m) => ({ default: m.AskPanel })));
export const SearchAsk = lazy(() => import('../ui/SearchAsk').then((m) => ({ default: m.SearchAsk })));
export const PlaceCard = lazy(() => import('../ui/PlaceCard').then((m) => ({ default: m.PlaceCard })));
export const BuildingCard = lazy(() => import('../ui/BuildingCard').then((m) => ({ default: m.BuildingCard })));
export const PhotoThen = lazy(() => import('../ui/PhotoThen').then((m) => ({ default: m.PhotoThen })));
// M4 "click anywhere" (flag `loc`): the point's card, the map's clicks and Enter, the "Pick a point" field.
// One import site for the chunk (each site carries its own list of the chunk's dependencies in the first screen's code).
export const loadLocView = () => import('./loc-view');
export const LocWatch = lazy(() => loadLocView().then((m) => ({ default: m.LocWatch })));
export const LocPanel = lazy(() => loadLocView().then((m) => ({ default: m.LocPanel })));
export const LocPointForm = lazy(() => loadLocView().then((m) => ({ default: m.LocPointForm })));

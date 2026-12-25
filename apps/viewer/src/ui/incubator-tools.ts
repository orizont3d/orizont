// The tools one click away that are NOT in the public build. Kept in the public build, not here: search / ask, Share,
// the building and place cards, the keys dialog, the list view.
import { lazyRetry as lazy } from '@orizont3d/data/load-retry';   // as App.tsx: a chunk that fails to load is asked for again
import { privateLazy, privateModule } from '../core/private-slots';

/** True in every build except the public one: the parked tools are offered and loaded. */
export const TOOLS_ON: boolean = import.meta.env.VITE_PUBLIC !== '1';

/** The data catalog. */
export const CatalogDialog = privateLazy('CatalogDialog');
/** Drive or fly through the city. */
export const DrivePanel = privateLazy('DrivePanel');
/** The walking tour. */
export const WalkPanel = privateLazy('WalkPanel');
/** The ride along a route. */
export const RidePanel = privateLazy('RidePanel');
/** The 3D diorama. */
export const DioramaDialog = privateLazy('DioramaDialog');
/** The sky dome. */
export const SkyDialog = privateLazy('SkyDialog');
/** The 360 points. */
export const SpherePanel = privateLazy('SpherePanel');
/** The Gaussian splat monuments. */
export const SplatDialog = privateLazy('SplatDialog');
/** The light on a peak (module varfuri). */
export const PeakLight = privateLazy('PeakLight');
/** The isovist. */
export const IsovistTool = privateLazy('IsovistTool');
/** The map quiz. */
export const QuizPanel = privateLazy('QuizPanel');
/** The printable place report. */
export const Report = privateLazy('Report');
/** The area as a GLB model. */
export const ModelExport = privateLazy('ModelExport');
/** The joy plot poster. */
export const JoyPlotDialog = privateLazy('JoyPlotDialog');
/** The camera path editor. */
export const PathEditor = privateLazy('PathEditor');
/** A story as slides (Present). */
export const SlideShow = privateLazy('SlideShow');
/** The space view. */
export const SpaceView = privateLazy('SpaceView');
/** The split compare of two years. */
export const SplitCompare = privateLazy('SplitCompare');
/** The real weather card. */
export const WeatherCard = privateLazy('WeatherCard');
/** The map described in words (?f=descrie). */
export const MapDescriber = privateLazy('MapDescriber');
/** The story's dated events on the year slider (a story's `timelineEvents`; none written = nothing drawn). */
export const TimelineEvents = privateLazy('TimelineEvents');
/** The statistics of a drawn area. */
export const AreaStatsTool = privateLazy('AreaStatsTool');

export const AccountMenu = /* @__PURE__ */ lazy(() => import('../adopt/conturi/AccountMenu'));
export const SharedPage = privateLazy('SharedPage');
export const UserDataHost = privateLazy('UserDataHost');
export const GeoIstoriePanel = privateLazy('GeoIstoriePanel');
/** `?verify=1`: the coded layers' paint against their specs. Nothing in the public build. */
export const startVerify = (): Promise<void> => privateModule('verify').then((m) => m?.startVerify());

export type { ReportCapture } from '../core/report';

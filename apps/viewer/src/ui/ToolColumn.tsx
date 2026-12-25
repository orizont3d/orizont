// The instrument column by the map: zoom, north, tilt, the layer stack, the data view, fullscreen and
// photo mode as 40 px buttons with Lucide icons. Instruments, not a toolbar: each one does one thing to the view.
import { SlidersHorizontal, Camera as CameraIcon, Compass, Expand, Layers, Minus, Mountain, Plus, Bike, Box, Car, FileText, Film, Landmark, Shrink, Sparkles, Table2, AudioLines, Activity, Grid3x3, Eye, Route, History, Package, Building2, CircleHelp, Orbit, Footprints, Database, Plane, PanelTop, Sunset, ArrowUpToLine, MapPin, ScanSearch, FileUp, Keyboard } from 'lucide-react';
import { LOOK_UP, noSkyPitch } from '../core/camera-presets';
import type { Camera, Lang } from '../core/types';

import { text } from '../i18n';
interface Props {
  cam?: Camera;
  lang: Lang;
  layersOpen: boolean;
  fullscreen: boolean;
  photo: boolean;
  onCamera: (patch: Partial<Camera>, seconds?: number) => void;
  onLayers: () => void;
  onData: () => void;
  onFullscreen: () => void;
  onPhoto: () => void;
  /** The sky from the map's centre at the clock's moment. */
  onSky?: () => void;
  /** The 3D diorama of a natural place (when it has an orthophoto and a terrain). */
  onDiorama?: () => void;
  /** The joy plot poster of the view's relief, where the place has a terrain. */
  onJoy?: () => void;
  /** The ride along a route (when the place has one). */
  onRide?: () => void;
  /** The printable place report. */
  onReport?: () => void;
  /** The tuning panel (pre-publication button; see core/prelaunch.ts). */
  onTune?: () => void;
  tuneOpen?: boolean;
  /** Monuments in 3D, from Gaussian splat captures. */
  onSplat?: () => void;
  /** The video export of the open story. */
  onExport?: () => void;
  /** Drive or fly through the city. */
  onDrive?: () => void;
  /** The terrain profile along a drawn line. */
  onProfile?: () => void;
  /** Plan mode, from straight above. */
  onPlan?: () => void;
  plan?: boolean;
  /** What can be seen from here among the buildings. */
  onIsovist?: () => void;
  /** The place card for a stranger. */
  onPlaceCard?: () => void;
  /** A question in a controlled language. */
  onAsk?: () => void;
  /** The camera path editor. */
  onPath?: () => void;
  /** Then and now: an old photo from where the photographer stood. */
  onThen?: () => void;
  /** The area as a 3D model, GLB. */
  onModel?: () => void;
  /** The building nearest the map's centre, in its card (points 29, 83): the keyboard's way to the buildings. */
  onBuilding?: () => void;
  /** The map quiz: guess a building's year or height. */
  onQuiz?: () => void;
  /** The place's 360 points. */
  onSpheres?: () => void;
  /** The walking tour with the live position. */
  onWalk?: () => void;
  /** The data catalog (F1): every dataset, its source, licence and level. */
  onCatalog?: () => void;
  /** "Your data": the person's own file or link on the map (behind the userdata flag). */
  onUserData?: () => void;
  /** The chase camera behind a real flight of the day, exported as a clip. */
  onChase?: () => void;
  /** The days the sun sets along the streets. */
  onHenge?: () => void;
  /** The "?" list of keys. */
  onKeys?: () => void;
}

export type ToolProps = Props;

export const TOOL_LABELS = {
  ro: { ask: 'Întreabă harta (câte ... la ... minute de ...)', placeCard: 'Fișa locului (ce e aici, cum ajungi, ce e aproape)', zoomIn: 'Apropie', zoomOut: 'Depărtează', north: 'Nord în sus', tilt: 'Înclină / aplatizează', noSky: 'Oblic fără cer (orizontul la marginea de sus)', lookUp: 'Privește în sus, de la nivelul străzii', layers: 'Stiva de straturi', data: 'Tabelul de date', full: 'Ecran complet', exit: 'Ieși din ecran complet', photo: 'Mod foto (P)', sky: 'Privește cerul de aici', diorama: 'Macheta 3D', joy: 'Posterul reliefului (linii)', ride: 'Plimbare pe traseu', report: 'Raportul locului (PDF)', splat: 'Monument 3D', export: 'Export video al poveștii', drive: 'Condu prin oraș (W A S D)', tune: 'Reglaje Leva (T)', profile: 'Profilul terenului pe o linie', plan: 'Plan: vedere de sus, fără perspectivă', isovist: 'Ce se vede de aici, printre clădiri', path: 'Traseul camerei (cadre pentru clipuri)', then: 'Atunci și acum: fotografia veche din locul fotografului', model: 'Zona ca model 3D (GLB pentru Blender)', building: 'Clădirea din centrul hărții (fișa ei)', quiz: 'Ghicește anul sau înălțimea', spheres: 'Puncte 360 pe hartă', walk: 'Tur pe jos (poziția pe telefon)', catalog: 'Datele: toate sursele, licențele și nivelurile', userData: 'Datele tale: un fișier sau un link pe hartă', chase: 'Urmărește un zbor real (clip)', henge: 'Soarele pe axa străzii', keys: 'Scurtături de tastatură (?)' },
  en: { ask: 'Ask the map (how many ... within ... minutes of ...)', placeCard: 'Place card (what is here, getting here, what is near)', zoomIn: 'Zoom in', zoomOut: 'Zoom out', north: 'North up', tilt: 'Tilt / flatten', noSky: 'Oblique without sky (horizon at the top edge)', lookUp: 'Look up, from street level', layers: 'Layer stack', data: 'Data table', full: 'Fullscreen', exit: 'Exit fullscreen', photo: 'Photo mode (P)', sky: 'Look at the sky from here', diorama: '3D diorama', joy: 'Relief poster (ridgelines)', ride: 'Ride along the route', report: 'Place report (PDF)', splat: 'Monument in 3D', export: 'Export the story as video', drive: 'Drive through the city (W A S D)', tune: 'Tune panel, Leva (T)', profile: 'Terrain profile along a line', plan: 'Plan: from straight above, no perspective', isovist: 'What can be seen from here, among the buildings', path: 'Camera path (keyframes for clips)', then: 'Then and now: the old photo from where it was taken', model: 'The area as a 3D model (GLB for Blender)', building: 'The building at the map\'s center (its card)', quiz: 'Guess the year or the height', spheres: '360 points on the map', walk: 'Walking tour (position on a phone)', catalog: 'The data: every source, license and level', userData: 'Your data: a file or a link on the map', chase: 'Follow a real flight (clip)', henge: 'The sun along the street', keys: 'Keyboard shortcuts (?)' },
};

/** One button of the column or of the regrouped panels: its id is the key of its label in TOOL_LABELS. */
export interface ToolDef { id: keyof (typeof TOOL_LABELS)['en']; label: string; icon: React.ReactNode; onClick: () => void; pressed?: boolean }

const ic = (Icon: typeof Plus, style?: React.CSSProperties) => <Icon size={16} strokeWidth={1.5} aria-hidden="true" style={style} />;

/** The tools the app offers now, in the column's order (a tool whose handler is absent is left out). The separator of
 *  the column falls after `plan`. Shared by ToolColumn and ToolPanels, so the two layouts never differ in what they hold. */
export function toolList(p: Props): ToolDef[] {
  const { cam, lang, layersOpen, fullscreen, photo, onCamera, onPlan, plan } = p;
  const t = TOOL_LABELS[lang];
  const zoom = cam?.zoom ?? 12;
  const flat = (cam?.pitch ?? 0) < 5;
  const all: (ToolDef | false | undefined)[] = [
    { id: 'zoomIn', label: t.zoomIn, icon: ic(Plus), onClick: () => onCamera({ zoom: Math.min(20, zoom + 1) }, 0.4) },
    { id: 'zoomOut', label: t.zoomOut, icon: ic(Minus), onClick: () => onCamera({ zoom: Math.max(1, zoom - 1) }, 0.4) },
    { id: 'north', label: t.north, icon: ic(Compass, { transform: `rotate(${-(cam?.bearing ?? 0)}deg)` }), onClick: () => onCamera({ bearing: 0 }, 0.6) },
    { id: 'lookUp', label: t.lookUp, icon: ic(ArrowUpToLine), onClick: () => onCamera({ pitch: LOOK_UP.pitch, zoom: Math.max(cam?.zoom ?? 0, LOOK_UP.zoom) }, 1) },
    { id: 'noSky', label: t.noSky, icon: ic(PanelTop), onClick: () => onCamera({ pitch: noSkyPitch() }, 0.8) },
    { id: 'tilt', label: t.tilt, icon: ic(Mountain), onClick: () => (plan && onPlan ? onPlan() : onCamera({ pitch: flat ? 55 : 0 }, 0.6)), pressed: !flat },
    !!onPlan && { id: 'plan', label: t.plan, icon: ic(Grid3x3), onClick: onPlan, pressed: !!plan },
    { id: 'layers', label: t.layers, icon: ic(Layers), onClick: p.onLayers, pressed: layersOpen },
    { id: 'data', label: t.data, icon: ic(Table2), onClick: p.onData },
    !!p.onExport && { id: 'export', label: t.export, icon: ic(Film), onClick: p.onExport },
    !!p.onPath && { id: 'path', label: t.path, icon: ic(Route), onClick: p.onPath },
    !!p.onReport && { id: 'report', label: t.report, icon: ic(FileText), onClick: p.onReport },
    !!p.onSky && { id: 'sky', label: t.sky, icon: ic(Sparkles), onClick: p.onSky },
    !!p.onDiorama && { id: 'diorama', label: t.diorama, icon: ic(Box), onClick: p.onDiorama },
    !!p.onProfile && { id: 'profile', label: t.profile, icon: ic(Activity), onClick: p.onProfile },
    !!p.onSpheres && { id: 'spheres', label: t.spheres, icon: ic(Orbit), onClick: p.onSpheres },
    !!p.onHenge && { id: 'henge', label: t.henge, icon: ic(Sunset), onClick: p.onHenge },
    !!p.onChase && { id: 'chase', label: t.chase, icon: ic(Plane), onClick: p.onChase },
    !!p.onCatalog && { id: 'catalog', label: t.catalog, icon: ic(Database), onClick: p.onCatalog },
    !!p.onUserData && { id: 'userData', label: t.userData, icon: ic(FileUp), onClick: p.onUserData },
    !!p.onWalk && { id: 'walk', label: t.walk, icon: ic(Footprints), onClick: p.onWalk },
    !!p.onQuiz && { id: 'quiz', label: t.quiz, icon: ic(CircleHelp), onClick: p.onQuiz },
    !!p.onBuilding && { id: 'building', label: t.building, icon: ic(Building2), onClick: p.onBuilding },
    !!p.onModel && { id: 'model', label: t.model, icon: ic(Package), onClick: p.onModel },
    !!p.onThen && { id: 'then', label: t.then, icon: ic(History), onClick: p.onThen },
    !!p.onAsk && { id: 'ask', label: t.ask, icon: ic(ScanSearch), onClick: p.onAsk },
    !!p.onPlaceCard && { id: 'placeCard', label: t.placeCard, icon: ic(MapPin), onClick: p.onPlaceCard },
    !!p.onIsovist && { id: 'isovist', label: t.isovist, icon: ic(Eye), onClick: p.onIsovist },
    !!p.onJoy && { id: 'joy', label: t.joy, icon: ic(AudioLines), onClick: p.onJoy },
    !!p.onDrive && { id: 'drive', label: t.drive, icon: ic(Car), onClick: p.onDrive },
    !!p.onTune && { id: 'tune', label: t.tune, icon: ic(SlidersHorizontal), onClick: p.onTune, pressed: !!p.tuneOpen },
    !!p.onSplat && { id: 'splat', label: t.splat, icon: ic(Landmark), onClick: p.onSplat },
    !!p.onRide && { id: 'ride', label: t.ride, icon: ic(Bike), onClick: p.onRide },
    { id: fullscreen ? 'exit' : 'full', label: fullscreen ? t.exit : t.full, icon: ic(fullscreen ? Shrink : Expand), onClick: p.onFullscreen, pressed: fullscreen },
    { id: 'photo', label: t.photo, icon: ic(CameraIcon), onClick: p.onPhoto, pressed: photo },
    !!p.onKeys && { id: 'keys', label: t.keys, icon: ic(Keyboard), onClick: p.onKeys },
  ];
  return all.filter((x): x is ToolDef => !!x);
}

export function ToolColumn(props: Props) {
  const list = toolList(props);
  const cut = list.findIndex((d) => d.id === 'layers');
  const btn = (d: ToolDef) => (
    <button key={d.id} type="button" className="tool" aria-label={d.label} title={d.label} aria-pressed={d.pressed} onClick={d.onClick}>{d.icon}</button>
  );
  return (
    <div className="tool-column" role="toolbar" aria-label={text(props.lang, 'map.instruments')}>
      {list.slice(0, cut).map(btn)}
      <span className="tool-gap" />
      {list.slice(cut).map(btn)}
    </div>
  );
}

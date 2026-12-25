// The scale bar is added by MapView already. Bottom right on every screen (controlCorner). 44 px targets come from the
// stylesheet (ui/SimpleUi.styles.css). Labels in EN / RO: MapLibre 6.13 has no setLocale, so the map's locale table is
// patched and the buttons present now are renamed (aria-label and title).
import { FullscreenControl, GeolocateControl, NavigationControl, type IControl, type Map as MLMap } from 'maplibre-gl';
import type { Lang } from '../core/types';

export const CONTROL_LABELS: Record<Lang, Record<string, string>> = {
  en: {
    'NavigationControl.ZoomIn': 'Zoom in',
    'NavigationControl.ZoomOut': 'Zoom out',
    'NavigationControl.ResetBearing': 'Drag to rotate map, click to reset north',
    'GeolocateControl.FindMyLocation': 'Find my location',
    'GeolocateControl.LocationNotAvailable': 'Location not available',
    'FullscreenControl.Enter': 'Enter fullscreen',
    'FullscreenControl.Exit': 'Exit fullscreen',
    'Map.Title': 'Map. Arrow keys move it, plus and minus zoom',
  },
  ro: {
    'NavigationControl.ZoomIn': 'Apropie',
    'NavigationControl.ZoomOut': 'Depărtează',
    'NavigationControl.ResetBearing': 'Trage ca să rotești harta, apasă pentru nord',
    'GeolocateControl.FindMyLocation': 'Găsește-mă pe hartă',
    'GeolocateControl.LocationNotAvailable': 'Locația nu e disponibilă',
    'FullscreenControl.Enter': 'Ecran complet',
    'FullscreenControl.Exit': 'Ieși din ecranul complet',
    'Map.Title': 'Hartă. Săgețile o mută, plus și minus o apropie sau o depărtează',
  },
};

/** Each button's class and the label key it carries. */
const BUTTONS: [string, string][] = [
  ['.maplibregl-ctrl-zoom-in', 'NavigationControl.ZoomIn'],
  ['.maplibregl-ctrl-zoom-out', 'NavigationControl.ZoomOut'],
  ['.maplibregl-ctrl-compass', 'NavigationControl.ResetBearing'],
  ['.maplibregl-ctrl-geolocate', 'GeolocateControl.FindMyLocation'],
  ['.maplibregl-ctrl-fullscreen', 'FullscreenControl.Enter'],
  ['.maplibregl-ctrl-shrink', 'FullscreenControl.Exit'],
];

/** Renames the controls' buttons under `root` (the map's container) in `lang`. */
export function relabelControls(root: ParentNode, lang: Lang): void {
  const t = CONTROL_LABELS[lang];
  for (const [sel, key] of BUTTONS) {
    root.querySelectorAll<HTMLElement>(sel).forEach((b) => {
      // a geolocate button that cannot be used says so (MapLibre disables it)
      const text = key === 'GeolocateControl.FindMyLocation' && (b as HTMLButtonElement).disabled ? t['GeolocateControl.LocationNotAvailable'] : t[key];
      b.setAttribute('aria-label', text);
      b.title = text;
    });
  }
  // The map canvas keeps its tab stop (MapLibre's keyboard panning) and its name says the keys
  root.querySelectorAll<HTMLElement>('.maplibregl-canvas').forEach((c) => c.setAttribute('aria-label', t['Map.Title']));
}

export interface StdControls { relabel: (lang: Lang) => void; remove: () => void }

/** Where the controls stand: the bottom right, above the attribution, on every screen. */
export const controlCorner = (): 'bottom-right' => 'bottom-right';

/** Adds the controls to `map` in `lang`; `fullscreen` false on narrow screens (no help on a phone). */
export function addStdControls(map: MLMap, lang: Lang, fullscreen: boolean): StdControls {
  const patch = (l: Lang) => { try { (map as unknown as { _locale: Record<string, string> })._locale = { ...(map as unknown as { _locale?: Record<string, string> })._locale, ...CONTROL_LABELS[l] }; } catch { /* the labels are renamed below anyway */ } };
  patch(lang);
  const list: IControl[] = [
    new NavigationControl({ showZoom: true, showCompass: true, visualizePitch: true }),
    new GeolocateControl({ trackUserLocation: false, showAccuracyCircle: true, positionOptions: { enableHighAccuracy: false } }),
    ...(fullscreen ? [new FullscreenControl({})] : []),
  ];
  for (const c of list) map.addControl(c, controlCorner());
  const root = map.getContainer();
  let now = lang;
  relabelControls(root, lang);
  // the fullscreen button swaps its class (and MapLibre its title) on enter / exit: the label follows
  const onFs = () => window.setTimeout(() => relabelControls(root, now), 0);
  document.addEventListener('fullscreenchange', onFs);
  return {
    relabel: (l) => { now = l; patch(l); relabelControls(root, l); },
    remove: () => { document.removeEventListener('fullscreenchange', onFs); for (const c of list) { try { map.removeControl(c); } catch { /* the map is gone */ } } },
  };
}

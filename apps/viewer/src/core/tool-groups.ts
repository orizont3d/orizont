import type { Lang } from './types';

export type PanelId = 'map' | 'layers' | 'analyses' | 'time' | 'data' | 'explore' | 'stories' | 'studio';
/** A section inside a panel. */
export type SectionId = 'draw' | 'main' | 'exports' | 'editors';

export const PANEL_ORDER: readonly PanelId[] = ['layers', 'analyses', 'time', 'data', 'explore', 'stories', 'studio'];

export const PANEL_LABELS: Record<PanelId, Record<Lang, string>> = {
  map: { en: 'Map controls', ro: 'Controalele hărții' },
  layers: { en: 'Layers', ro: 'Straturi' },
  analyses: { en: 'Analyses', ro: 'Analize' },
  time: { en: 'Time', ro: 'Timp' },
  data: { en: 'Data', ro: 'Date' },
  explore: { en: 'Explore', ro: 'Explorează' },
  stories: { en: 'Stories', ro: 'Povești' },
  studio: { en: 'More tools', ro: 'Alte unelte' },
};

export const SECTION_LABELS: Record<SectionId, Record<Lang, string>> = {
  draw: { en: 'Draw & measure', ro: 'Desenează și măsoară' },
  main: { en: 'Tools', ro: 'Unelte' },
  exports: { en: 'Exports', ro: 'Exporturi' },
  editors: { en: 'Editors', ro: 'Editoare' },
};

export interface Placement { panel: PanelId; section: SectionId }
const at = (panel: PanelId, section: SectionId = 'main'): Placement => ({ panel, section });

/** ToolColumn's buttons (the keys of its label table), each in one place. */
export const TOOL_PLACES: Record<string, Placement> = {
  zoomIn: at('map'), zoomOut: at('map'), north: at('map'), tilt: at('map'), noSky: at('map'), lookUp: at('map'), plan: at('map'),
  full: at('map'), exit: at('map'), photo: at('map'),
  layers: at('layers'),
  profile: at('analyses', 'draw'),
  ask: at('analyses'), isovist: at('analyses'),
  sky: at('time'), henge: at('time'),
  data: at('data'), catalog: at('data'), report: at('data'), userData: at('data'),
  placeCard: at('explore'), building: at('explore'), drive: at('explore'), walk: at('explore'), ride: at('explore'), spheres: at('explore'),
  then: at('explore'), quiz: at('explore'), diorama: at('explore'), splat: at('explore'), joy: at('explore'), chase: at('explore'),
  export: at('studio', 'exports'), model: at('studio', 'exports'), path: at('studio', 'editors'), tune: at('studio', 'editors'),
};

/** The adopted tools, by their flag (adopt/registry.ts; camera-export and editor-curbe are on their own branches). */
export const ADOPT_PLACES: Record<string, Placement> = {
  masurare: at('analyses', 'draw'),
  adnotari: at('analyses', 'draw'),
  'coropleta-csv': at('analyses'),
  'filtre-atribute': at('layers'),
  'galerie-stiluri': at('layers'),
  'timp-strat': at('time'),
  'catalog-date': at('data'),
  'export-selectie': at('data'),
  'galerie-mostre': at('stories'),
  'editor-subtitrari': at('studio', 'editors'),
  'editor-curbe': at('studio', 'editors'),
  'camera-export': at('studio', 'exports'),
  'vederi-multiple': at('map'),
  '360-harta': at('map'),
  'grafice-csv': at('analyses'),
  'widgets-statistici': at('analyses'),
  'sectiuni-clip': at('analyses'),
  'indicatori-urbanism': at('analyses', 'draw'),
  'scenarii-comparare': at('analyses'),
  'story-blocuri': at('stories'),
  izocrone: at('analyses'),
  exposure: at('analyses'),
  'note-revizuire': at('analyses', 'draw'),
  'site-card': at('explore'),
  'tablou-lucru': at('data'),
  teren: at('data'),
  'field-calc': at('data'),
  'export-qgis': at('data'),
  'editor-stil': at('studio', 'editors'),
  conturi: at('map'),
  'agregari-gpu': at('analyses'),
  'trasee-animate': at('layers'),
  'import-glb': at('data'),
  '3dtiles-url': at('data'),
  'timeline-editor': at('studio', 'editors'),
  'grade-lab': at('studio', 'editors'),
  // The overlay analysis reads the map's layers, with the analyses
  'grila-suprapunere': at('analyses'),
  'proiect-fisier': at('studio', 'editors'),
  'catalog-extern': at('data'),
  'clasificare-culori': at('analyses'),
  'layout-harta': at('studio', 'exports'),
  'atlas-pagini': at('studio', 'exports'),
  // The OSM correction reads an object of the map, the place request makes data
  'corecteaza-osm': at('explore'),
  'adauga-loc': at('data'),
  ilustrata: at('studio', 'editors'),
  // The "My story" flow sits with the stories
  'povestea-mea': at('stories'),
  'studio-stories': at('stories'),
  // The short video of a story sits with the stories
  shorts: at('stories'),
};

/** The sections of a panel in their order. */
export const SECTIONS_OF: Record<PanelId, readonly SectionId[]> = {
  map: ['main'], layers: ['main'], analyses: ['draw', 'main'], time: ['main'], data: ['main'], explore: ['main'], stories: ['main'], studio: ['exports', 'editors'],
};

/** The flag that turns the regrouped layout on: `?f=panouri-noi` (alone or with other flags). */
export const PANELS_FLAG = 'panouri-noi';
export function panelsFlagOn(search: string): boolean {
  return new URLSearchParams(search).getAll('f').flatMap((v) => v.split(',')).some((s) => s.trim().toLowerCase() === PANELS_FLAG);
}

/** The slot id an adopted tool's toggle is drawn into (ToolPanels renders one per panel section). */
export const slotId = (p: Placement) => `od-slot-${p.panel}-${p.section}`;

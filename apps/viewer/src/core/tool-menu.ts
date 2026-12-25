// The "Tools" menu of the simple interface: every tool of ToolColumn's list (ui/ToolColumn.tsx toolList) in one group
// by task, with its text; the map keeps only 3D, Measure, Photo and "Tools". The custom zoom / north / tilt /
// fullscreen are gone (MapLibre's controls, map/std-controls.ts); "Ask the map" is gone too (the questions go in the
// one search box). The same list feeds Ctrl K (ui/ToolCommands.tsx), with words in both languages. Pure.
import type { Lang } from './types';

export type MenuGroup = 'look' | 'measure' | 'data' | 'share' | 'story' | 'settings';

export const MENU_GROUPS: readonly MenuGroup[] = ['look', 'measure', 'data', 'share', 'story', 'settings'];

export const GROUP_LABELS: Record<MenuGroup, Record<Lang, string>> = {
  look: { en: 'Look', ro: 'Privește' },
  measure: { en: 'Measure & analyze', ro: 'Măsoară și analizează' },
  data: { en: 'My data', ro: 'Datele mele' },
  share: { en: 'Share & export', ro: 'Distribuie și exportă' },
  story: { en: 'Story', ro: 'Poveste' },
  settings: { en: 'Settings & help', ro: 'Setări și ajutor' },
};

/** Where each tool of toolList goes (its id is the key of its label in TOOL_LABELS). */
export const TOOL_GROUP: Record<string, MenuGroup> = {
  placeCard: 'look', building: 'look', spheres: 'look', then: 'look', sky: 'look', lookUp: 'look', noSky: 'look', plan: 'look', diorama: 'look', splat: 'look', drive: 'look',
  profile: 'measure', isovist: 'measure', henge: 'measure', quiz: 'measure',
  data: 'data', catalog: 'data', userData: 'data',
  report: 'share', joy: 'share', photo: 'share', model: 'share', export: 'share',
  walk: 'story', ride: 'story', chase: 'story', path: 'story',
  keys: 'settings', tune: 'settings', tour: 'settings',
};

/** The tools the simple interface drops: MapLibre's controls replace the first five, the search box replaces "ask", the Layers tab "layers"; the
 *  tilt lives on as the 3D button and the fullscreen as MapLibre's. */
export const DROPPED = ['zoomIn', 'zoomOut', 'north', 'tilt', 'full', 'exit', 'ask', 'layers'] as const;

/** The always-visible tools on the map (beside "Tools"). */
export const ON_MAP = ['photo'] as const;

/** Extra words for Ctrl K, both languages (the label itself is searched too). */
export const TOOL_WORDS: Record<string, string> = {
  profile: 'profile profil elevation altitudine terrain teren relief',
  isovist: 'see view vedere vizibil isovist',
  henge: 'sun soare sunset apus street strada',
  quiz: 'quiz guess ghiceste joc game',
  placeCard: 'place loc card fisa',
  building: 'building cladire',
  spheres: '360 panorama sfera',
  then: 'old vechi photo foto then atunci',
  sky: 'sky cer stars stele',
  plan: 'plan 2d above sus',
  diorama: 'diorama macheta model 3d',
  splat: 'monument splat 3d',
  drive: 'drive condu car masina fly zbor',
  data: 'table tabel data date',
  catalog: 'catalog sources surse license licenta',
  userData: 'file fisier upload link my data datele mele',
  report: 'report raport pdf print',
  joy: 'poster relief ridgelines',
  photo: 'photo foto screenshot captura',
  walk: 'walk mers pe jos tour tur',
  ride: 'ride route traseu bike bicicleta',
  chase: 'flight zbor plane avion',
  keys: 'keys taste shortcuts scurtaturi help ajutor',
  tour: 'tour tur help ajutor start',
  measure: 'measure masoara distance distanta area arie draw deseneaza',
};

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Whether a tool matches what is typed (every word found in its label or its words). */
export function toolMatches(q: string, id: string, label: string): boolean {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const hay = fold(`${label} ${TOOL_WORDS[id] ?? ''}`);
  return words.every((w) => hay.includes(w));
}

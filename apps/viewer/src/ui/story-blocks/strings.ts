// The blocks' words, in English (American) and Romanian (ș, ț with the comma below).
import type { Lang } from '../../core/types';
import type { BlockType } from '../../core/story-blocks/model';

const en = {
  types: { swipe: 'Swipe', sidecar: 'Sidecar', timeline: 'Timeline', tour: 'Guided tour' } as Record<BlockType, string>,
  // page
  divider: 'Divider between the two maps',
  dividerValue: (l: string, r: string, v: number) => `${l} on the left, ${r} on the right, divider at ${v}%`,
  swipeHelp: 'Drag the divider, or use the arrow keys. Home and End go to the edges.',
  sidecarMap: 'Map for the current panel',
  panelOf: (k: number, n: number) => `Panel ${k} of ${n}`,
  timeValue: 'Time',
  play: 'Play', pause: 'Pause',
  showing: (v: string, mode: 'cumulative' | 'instant') => (mode === 'cumulative' ? `Showing everything up to ${v}` : `Showing ${v}`),
  tourList: 'Stops of the tour',
  prev: 'Previous stop', next: 'Next stop',
  stopOf: (k: number, n: number, title: string) => `Stop ${k} of ${n}: ${title}`,
  notReady: 'This block cannot show yet:',
  panel: 'Story blocks', panelHelp: 'Page blocks of the story. Each one says whether it also plays in the clip.',
  add: 'Add', remove: 'Remove', moveUp: 'Move up', moveDown: 'Move down', none: 'No block yet.',
  video: 'In the clip', webOnly: 'Web page only',
  step: 'On step', left: 'Left side', right: 'Right side', label: 'Label', layers: 'Layers (comma separated)', clock: 'Clock (t)',
  start: 'Divider start (%)', vFrom: 'Clip from', vTo: 'Clip to',
  steps: 'Steps (numbers, comma separated; empty = all)', side: 'Map side', sideLeft: 'Map on the left', sideRight: 'Map on the right',
  layer: 'Layer', field: 'Temporal field', unit: 'Unit', units: { year: 'year', month: 'month', day: 'day' },
  rangeFrom: 'Range start', rangeTo: 'Range end', every: 'Slider step', perSecond: 'Play speed (per second)',
  mode: 'Show', cumulative: 'everything up to the value', instant: 'only the value',
  stops: 'Stops', addStop: 'Add the current view as a stop', removeStop: 'Remove stop', stopTitle: 'Title', hold: 'Hold (s)', fly: 'Flight (s)',
  noView: 'No map view to capture here.',
};
type S = typeof en;

const ro: S = {
  types: { swipe: 'Glisor', sidecar: 'Panou lateral', timeline: 'Cronologie', tour: 'Tur ghidat' },
  divider: 'Separator între cele două hărți',
  dividerValue: (l, r, v) => `${l} în stânga, ${r} în dreapta, separator la ${v}%`,
  swipeHelp: 'Trage separatorul sau folosește săgețile. Home și End duc la margini.',
  sidecarMap: 'Harta pentru panoul curent',
  panelOf: (k, n) => `Panoul ${k} din ${n}`,
  timeValue: 'Timp',
  play: 'Pornește', pause: 'Pauză',
  showing: (v, mode) => (mode === 'cumulative' ? `Se vede tot până la ${v}` : `Se vede ${v}`),
  tourList: 'Opririle turului',
  prev: 'Oprirea anterioară', next: 'Oprirea următoare',
  stopOf: (k, n, title) => `Oprirea ${k} din ${n}: ${title}`,
  notReady: 'Blocul nu se poate afișa încă:',
  panel: 'Blocuri de poveste', panelHelp: 'Blocurile paginii poveștii. Fiecare spune dacă apare și în clip.',
  add: 'Adaugă', remove: 'Șterge', moveUp: 'Mută sus', moveDown: 'Mută jos', none: 'Niciun bloc încă.',
  video: 'În clip', webOnly: 'Doar pe pagina web',
  step: 'Pe pasul', left: 'Partea stângă', right: 'Partea dreaptă', label: 'Etichetă', layers: 'Straturi (separate prin virgulă)', clock: 'Ceas (t)',
  start: 'Poziția separatorului (%)', vFrom: 'Clip de la', vTo: 'Clip până la',
  steps: 'Pași (numere, separate prin virgulă; gol = toți)', side: 'Partea hărții', sideLeft: 'Harta în stânga', sideRight: 'Harta în dreapta',
  layer: 'Strat', field: 'Câmp temporal', unit: 'Unitate', units: { year: 'an', month: 'lună', day: 'zi' },
  rangeFrom: 'Început interval', rangeTo: 'Sfârșit interval', every: 'Pasul glisorului', perSecond: 'Viteză (pe secundă)',
  mode: 'Arată', cumulative: 'tot până la valoare', instant: 'doar valoarea',
  stops: 'Opriri', addStop: 'Adaugă vederea curentă ca oprire', removeStop: 'Șterge oprirea', stopTitle: 'Titlu', hold: 'Pauză (s)', fly: 'Zbor (s)',
  noView: 'Nu există o vedere de hartă de capturat aici.',
};

export const STRINGS: Record<Lang, S> = { en, ro };

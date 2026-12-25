// The viewer's keys in one list: what the "?" dialog shows (ui/KeysDialog.tsx). The entries that mirror a key handler
// elsewhere carry a `probe`, and key-help.test.ts runs the real handler on it (play-keys.ts, slides.ts, single-key.ts,
// travel-modes.ts), so the dialog and the code cannot drift apart. Also here: the map-only key and the switch for the
// single-character shortcuts (WCAG 2.1.4: a person who uses speech input can turn them off). Pure, except the two
// guarded storage helpers.
import type { Lang } from './types';
import { PANEL_KEYS, SHOWN_TABS, TAB_LABELS } from './ui-simple';

export type KeyGroup = 'map' | 'play' | 'story' | 'drive' | 'travel';
export interface KeyHelp { id: string; keys: string; label: Record<Lang, string>; group: KeyGroup; /** a single-character key the frame's switch turns off (the drive panel has its own switch for its keys) */ single?: boolean }

export const KEY_GROUPS: readonly { id: KeyGroup; label: Record<Lang, string> }[] = [
  { id: 'map', label: { en: 'Map and panels', ro: 'Harta și panourile' } },
  { id: 'play', label: { en: 'Play (the clip)', ro: 'Play (clipul)' } },
  { id: 'story', label: { en: 'A story, step by step', ro: 'O poveste, pas cu pas' } },
  { id: 'drive', label: { en: 'Drive or fly', ro: 'Condu sau zbori' } },
  { id: 'travel', label: { en: 'Travel modes', ro: 'Modurile de deplasare' } },
];

/** The map-only key: every panel and tool hides, the map, its attribution and scale stay (QGIS "Map only", Figma
 *  Ctrl+\ "Hide UI"). With Ctrl (Cmd), so it is not a character-key shortcut and works while the switch is off. */
export const MAP_ONLY_KEYS = 'mod+\\';

export const KEYS: readonly KeyHelp[] = [
  { id: 'help', keys: '?', label: { en: 'This list of keys', ro: 'Această listă de taste' }, group: 'map', single: true },
  { id: 'map-only', keys: MAP_ONLY_KEYS, label: { en: 'Map only: hide every panel and tool (again: bring them back)', ro: 'Doar harta: ascunde panourile și uneltele (încă o dată: le aduce înapoi)' }, group: 'map' },
  { id: 'undo', keys: 'mod+z', label: { en: 'Undo the last change of the look (Tune)', ro: 'Anulează ultima schimbare a aspectului (Tune)' }, group: 'map' },
  { id: 'redo', keys: 'mod+shift+z / mod+y', label: { en: 'Redo', ro: 'Reface' }, group: 'map' },
  { id: 'search', keys: 'mod+k', label: { en: 'Search places, layers, questions and commands', ro: 'Caută locuri, straturi, întrebări și comenzi' }, group: 'map' },
  { id: 'photo', keys: 'p', label: { en: 'Photo mode: only the map, for a capture', ro: 'Mod foto: doar harta, pentru o captură' }, group: 'map', single: true },
  { id: 'tune', keys: 't', label: { en: 'Tune the look (before launch)', ro: 'Reglajele aspectului (până la lansare)' }, group: 'map', single: true },
  { id: 'bare', keys: 'h', label: { en: 'Start screen: only the globe and the ring', ro: 'Ecranul de start: doar globul și inelul' }, group: 'map', single: true },
  // the simple interface's panels (core/ui-simple.ts PANEL_KEYS), with Alt+Shift so they never clash with Tune or W A S D
  ...SHOWN_TABS.map((p): KeyHelp => ({ id: `panel.${p}`, keys: PANEL_KEYS[p], label: { en: `Open or close ${TAB_LABELS[p].en}`, ro: `Deschide sau închide ${TAB_LABELS[p].ro}` }, group: 'map' })),
  { id: 'map-keys', keys: 'arrows', label: { en: 'Map focused: arrows pan, + and - zoom, Shift + arrows rotate and tilt', ro: 'Harta în focus: săgețile mută, + și - apropie, Shift + săgețile rotesc și înclină' }, group: 'map' },
  { id: 'escape', keys: 'escape', label: { en: 'Close the dialog or leave the mode', ro: 'Închide dialogul sau iese din mod' }, group: 'map' },

  { id: 'play.hold', keys: 'space', label: { en: 'Pause or play (at the end: from the start)', ro: 'Pauză sau redare (la final: de la început)' }, group: 'play' },
  { id: 'play.back', keys: 'arrowleft', label: { en: 'Back a little', ro: 'Puțin înapoi' }, group: 'play' },
  { id: 'play.on', keys: 'arrowright', label: { en: 'On a little', ro: 'Puțin înainte' }, group: 'play' },
  { id: 'play.restart', keys: 'enter', label: { en: 'At the end: play again', ro: 'La final: redă din nou' }, group: 'play' },
  { id: 'play.pause', keys: 'escape', label: { en: 'Back to the map', ro: 'Înapoi la hartă' }, group: 'play' },
  { id: 'play.mute', keys: 'm', label: { en: 'Music off or on', ro: 'Muzica oprită sau pornită' }, group: 'play' },

  { id: 'story.next', keys: 'arrowright / arrowdown / pagedown', label: { en: 'Next step', ro: 'Pasul următor' }, group: 'story' },
  { id: 'story.prev', keys: 'arrowleft / arrowup / pageup', label: { en: 'Previous step', ro: 'Pasul anterior' }, group: 'story' },
  { id: 'story.first', keys: 'home', label: { en: 'First step', ro: 'Primul pas' }, group: 'story' },
  { id: 'story.last', keys: 'end', label: { en: 'Last step', ro: 'Ultimul pas' }, group: 'story' },
  { id: 'story.space', keys: 'space', label: { en: 'Play or pause the tour (in the slides: next step)', ro: 'Pornește sau oprește turul (în diapozitive: pasul următor)' }, group: 'story' },

  { id: 'drive.move', keys: 'w a s d', label: { en: 'Speed up, brake, turn (the arrows too)', ro: 'Accelerează, frânează, virează (și săgețile)' }, group: 'drive' },
  { id: 'drive.brake', keys: 'space', label: { en: 'Brake', ro: 'Frânează' }, group: 'drive' },
  { id: 'drive.climb', keys: 'q e', label: { en: 'Plane: climb, dive (Page Up / Page Down too)', ro: 'Avion: urcă, coboară (și Page Up / Page Down)' }, group: 'drive' },
  { id: 'drive.recentre', keys: 'c', label: { en: 'Back behind the vehicle', ro: 'Înapoi în spatele vehiculului' }, group: 'drive' },
  { id: 'drive.restart', keys: 'r', label: { en: 'Challenge: start again', ro: 'Provocare: de la capăt' }, group: 'drive' },
  { id: 'drive.view', keys: 'v', label: { en: 'Bicycle: through the rider\'s eyes or from behind', ro: 'Bicicleta: prin ochii ciclistului sau din spate' }, group: 'drive' },

  { id: 'travel.walk', keys: '1', label: { en: 'On foot (where the place has a walk)', ro: 'Pe jos (unde locul are un traseu)' }, group: 'travel' },
  { id: 'travel.car', keys: '2', label: { en: 'By car', ro: 'Cu mașina' }, group: 'travel' },
  { id: 'travel.bike', keys: '3', label: { en: 'By bicycle (where the place has streets)', ro: 'Cu bicicleta (unde locul are străzile)' }, group: 'travel' },
  { id: 'travel.plane', keys: '4', label: { en: 'By plane', ro: 'Cu avionul' }, group: 'travel' },
];

const NAMES: Record<string, Record<Lang, string>> = {
  mod: { en: 'Ctrl', ro: 'Ctrl' }, space: { en: 'Space', ro: 'Spațiu' }, escape: { en: 'Esc', ro: 'Esc' }, enter: { en: 'Enter', ro: 'Enter' },
  arrowleft: { en: 'Left', ro: 'Stânga' }, arrowright: { en: 'Right', ro: 'Dreapta' }, arrowup: { en: 'Up', ro: 'Sus' }, arrowdown: { en: 'Down', ro: 'Jos' },
  arrows: { en: 'Arrows', ro: 'Săgeți' }, pageup: { en: 'Page Up', ro: 'Page Up' }, pagedown: { en: 'Page Down', ro: 'Page Down' }, home: { en: 'Home', ro: 'Home' }, end: { en: 'End', ro: 'End' },
  shift: { en: 'Shift', ro: 'Shift' }, alt: { en: 'Alt', ro: 'Alt' },
};

/** The keys as shown: "Ctrl+\" ("Cmd+\" on a Mac), "W A S D", "Right / Down / Page Down". */
export function showKeys(keys: string, lang: Lang = 'en', mac = false): string {
  const one = (k: string) => (k === 'mod' && mac ? 'Cmd' : NAMES[k]?.[lang] ?? (k.length === 1 ? k.toUpperCase() : k));
  return keys.split(' / ').map((alt) => (alt.includes('+') && alt.length > 1 ? alt.split('+').map(one).join('+') : alt.split(' ').map(one).join(' '))).join(' / ');
}

export interface KeyEventLike { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey?: boolean; repeat?: boolean; defaultPrevented?: boolean; target?: unknown }

const typing = (t: unknown): boolean => {
  const e = t as { tagName?: string; isContentEditable?: boolean; closest?: (s: string) => unknown } | null;
  return !!e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName ?? '') || !!e.isContentEditable);
};

/** What a key press asks of the viewer's frame: the "?" list or the map-only toggle, or nothing. "?" is a character
 *  key: it obeys the switch and never acts while typing; Ctrl+\ (Cmd+\) acts everywhere. */
export function helpKeyAction(e: KeyEventLike, singleKeysOn: boolean): 'help' | 'map-only' | 'undo' | 'redo' | null {
  // a key a handler closer to the focus already took (a panel's undo bar on Ctrl+Z) is not acted on a second time
  if (e.repeat || e.defaultPrevented) return null;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  // a field keeps its own undo
  if (mod && !e.altKey && !typing(e.target) && (k === 'z' || k === 'y')) return k === 'y' || e.shiftKey ? 'redo' : 'undo';
  if (e.key === '\\' && (e.ctrlKey || e.metaKey) && !e.altKey) return 'map-only';
  if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey && singleKeysOn && !typing(e.target)) return 'help';
  return null;
}

export const SINGLE_KEYS_KEY = 'od-single-keys';

/** Whether the single-character shortcuts act (on unless turned off in this browser). */
export function readSingleKeys(storage: Pick<Storage, 'getItem'> | null): boolean {
  try { return storage?.getItem(SINGLE_KEYS_KEY) !== '0'; } catch { return true; }
}

export function writeSingleKeys(storage: Pick<Storage, 'setItem' | 'removeItem'> | null, on: boolean): void {
  try { if (on) storage?.removeItem(SINGLE_KEYS_KEY); else storage?.setItem(SINGLE_KEYS_KEY, '0'); } catch { /* storage off: for this visit */ }
}

// The switch's live value for this page, read by the frame's own single keys (P, T, H, ?): set by the dialog.
let singleOn: boolean | null = null;
const safeStorage = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
export function singleKeysOn(): boolean { if (singleOn === null) singleOn = readSingleKeys(safeStorage()); return singleOn; }
export function setSingleKeysOn(on: boolean): void { singleOn = on; writeSingleKeys(safeStorage(), on); }

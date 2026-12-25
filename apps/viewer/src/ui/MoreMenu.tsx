// The "..." menu of the simple interface's top bar (study 3.1 and L8): what the bar no longer shows as chips, each with
// its name, Share, Copy the link, Language, Theme, Table, the animations' switch, Keyboard shortcuts and Take the tour
// again. WAI-ARIA APG Menu Button: the button carries aria-haspopup="menu", aria-expanded and aria-controls; Enter,
// Space or Down open the menu on its first item, Up on its last; in the menu Up / Down move (wrapping), Home / End
// jump, a letter goes to the next item starting with it, Enter / Space choose, Escape closes and gives the focus back to
// the button, Tab closes it and moves on. Every item is at least 44 px high. The theme's list (dozens of themes in
// families) does not fit a menu: "Theme..." opens a small non-modal dialog with the labeled select, Escape closes it.
// The public build (VITE_PUBLIC=1) leaves the Theme item and its dialog out: there the Style picker (ui/StylePicker.tsx)
// is the only theme choice; a story's theme and a link's `?theme=` still apply as before.
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BookOpen, CircleHelp, Ellipsis, FileUp, Keyboard, Languages, Link2, Palette, Pause, Share2, Table2 } from 'lucide-react';
import { requestTour } from '../core/ui-simple';
import { PUBLIC } from '../core/public-build';
import { HOWTO_INDEX, HOWTO_TEXT, howtoOn } from '../core/howto-flag';
import { FILE_ITEM, fileOn } from '../core/fisierul-tau-flag';
import { openFilePanel } from '../userdata/file-panel-state';
import { useExclusive } from './use-exclusive';

import type { Lang, Theme } from '../core/types';

export const MORE_TEXT = {
  en: { more: 'More', share: 'Share...', link: 'Copy the link to this view', copied: 'Link copied', lang: 'Language', other: 'Română', theme: 'Theme...', themeTitle: 'Theme', close: 'Close', table: 'Show the data as a table', still: 'Stop the animations', keys: 'Keyboard shortcuts', tour: 'Take the tour again', groups: { oras: 'City', propuse: 'Proposed', graphic: 'Graphic' } },
  ro: { more: 'Mai multe', share: 'Distribuie...', link: 'Copiază linkul acestei vederi', copied: 'Link copiat', lang: 'Limbă', other: 'English', theme: 'Temă...', themeTitle: 'Temă', close: 'Închide', table: 'Arată datele ca tabel', still: 'Oprește animațiile', keys: 'Scurtături de tastatură', tour: 'Reia turul', groups: { oras: 'Oraș', propuse: 'Propuse', graphic: 'Grafic' } },
} as const;

/** The item a key moves to in a menu of `n` items from `i` (APG Menu), or null when the key is not a move. */
export function menuMove(key: string, i: number, n: number, labels: readonly string[] = []): number | null {
  if (!n) return null;
  if (key === 'ArrowDown') return (i + 1) % n;
  if (key === 'ArrowUp') return (i - 1 + n) % n;
  if (key === 'Home' || key === 'PageUp') return 0;
  if (key === 'End' || key === 'PageDown') return n - 1;
  // a letter: the next item whose name starts with it (after the current one, wrapping)
  if (key.length === 1 && /\S/.test(key)) {
    const k = key.toLocaleLowerCase();
    for (let d = 1; d <= n; d++) { const j = (i + d) % n; if (labels[j]?.trim().toLocaleLowerCase().startsWith(k)) return j; }
  }
  return null;
}

interface Props {
  lang: Lang;
  themes: Theme[];
  theme: string;
  onTheme: (id: string) => void;
  onLang: () => void;
  table: boolean;
  onTable: () => void;
  /** The animations' switch (WCAG 2.2.2); left out when the system already asks for reduced motion. */
  still?: { on: boolean; onToggle: () => void };
  onCopyLink: () => Promise<boolean> | boolean;
  /** Opens the Share panel (the bar's Share button). */
  onShare?: () => void;
  onKeys: () => void;
  /** The "How-to guides" item, only with `?f=howto` (off by default). */
  howto?: boolean;
  /** The "Open a file..." item ("Your data"), only with `?f=fisierul-tau` (off by default). */
  openFile?: boolean;
  /** The Theme item and its dialog (the full list of themes); off in the public build, where the Style picker is the
   *  only theme choice. */
  themeItem?: boolean;
}

interface Item { id: string; label: string; icon: ReactNode; run: () => void; checked?: boolean; hint?: string; lang?: Lang }

export function MoreMenu({ lang, themes, theme, onTheme, onLang, table, onTable, still, onCopyLink, onShare, onKeys, howto = howtoOn(), openFile = fileOn(), themeItem = !PUBLIC }: Props) {
  const t = MORE_TEXT[lang];
  const id = useId();
  const [open, setOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [said, setSaid] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const pick = useRef<HTMLSelectElement>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const first = useRef<'first' | 'last'>('first');
  const icon = (I: typeof Share2) => <I size={16} strokeWidth={1.5} aria-hidden="true" />;
  const items: Item[] = [
    ...(onShare ? [{ id: 'share', label: t.share, icon: icon(Share2), run: onShare }] : []),
    { id: 'link', label: t.link, icon: icon(Link2), run: () => { void Promise.resolve(onCopyLink()).then((ok) => { if (ok) { setSaid(t.copied); window.setTimeout(() => setSaid(''), 6000); } }); } },
    { id: 'lang', label: `${t.lang}: ${t.other}`, icon: icon(Languages), run: onLang, lang: lang === 'en' ? 'ro' : 'en' },
    ...(themeItem ? [{ id: 'theme', label: t.theme, icon: icon(Palette), run: () => setThemeOpen(true), hint: themes.find((th) => th.id === theme)?.name[lang] }] : []),
    { id: 'table', label: t.table, icon: icon(Table2), run: onTable, checked: table },
    ...(openFile ? [{ id: 'file', label: FILE_ITEM[lang], icon: icon(FileUp), run: openFilePanel }] : []),
    ...(still ? [{ id: 'still', label: t.still, icon: icon(Pause), run: still.onToggle, checked: still.on }] : []),
    { id: 'keys', label: t.keys, icon: icon(Keyboard), run: onKeys, hint: '?' },
    { id: 'tour', label: t.tour, icon: icon(CircleHelp), run: requestTour },
    ...(howto ? [{ id: 'howto', label: HOWTO_TEXT[lang].guides, icon: icon(BookOpen), run: () => window.location.assign(HOWTO_INDEX) }] : []),
  ];
  const nodes = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
  const focusAt = (i: number) => nodes()[i]?.focus();
  const close = (focusButton = true) => { setOpen(false); if (focusButton) button.current?.focus(); };
  // the menu opens on its first (or last) item
  useEffect(() => { if (open) focusAt(first.current === 'first' ? 0 : items.length - 1); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // a click outside closes the menu and the theme dialog
  useEffect(() => {
    if (!open && !themeOpen) return;
    const on = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) { setOpen(false); setThemeOpen(false); } };
    document.addEventListener('pointerdown', on);
    return () => document.removeEventListener('pointerdown', on);
  }, [open, themeOpen]);
  useEffect(() => { if (themeOpen) pick.current?.focus(); }, [themeOpen]);
  // One menu of the bar at a time (Share, "...", the account, the place)
  useExclusive('bar', 'more', open || themeOpen, () => { setOpen(false); setThemeOpen(false); });
  const onButtonKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); first.current = e.key === 'ArrowDown' ? 'first' : 'last'; if (open) focusAt(first.current === 'first' ? 0 : items.length - 1); else setOpen(true); }
  };
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    const list = nodes();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const j = menuMove(e.key, i < 0 ? -1 : i, list.length, items.map((x) => x.label));
    if (j !== null) { e.preventDefault(); e.stopPropagation(); list[j]?.focus(); }
  };
  const choose = (it: Item) => () => {
    // the theme dialog keeps the focus; everything else gives it back to the button
    close(it.id !== 'theme' && it.id !== 'share');
    it.run();
  };
  const families = ['oras', 'propuse', 'graphic'].map((g) => ({ g, list: themes.filter((th) => (th.group ?? 'oras') === g) })).filter((f) => f.list.length);
  const closeTheme = () => { setThemeOpen(false); button.current?.focus(); };
  return (
    <span ref={wrap} className="od-more">
      <button ref={button} id={`${id}-btn`} type="button" className="chip od-more-btn" aria-label={t.more} title={t.more} aria-haspopup="menu" aria-expanded={open} aria-controls={`${id}-menu`}
        onClick={() => { first.current = 'first'; setThemeOpen(false); setOpen((o) => !o); }} onKeyDown={onButtonKey}>
        {icon(Ellipsis)}
      </button>
      <div ref={menu} id={`${id}-menu`} className="od-more-menu panel" role="menu" aria-labelledby={`${id}-btn`} hidden={!open} onKeyDown={onMenuKey}>
        {items.map((it, i) => (
          <Fragment key={it.id}>
            {(it.id === (themeItem ? 'theme' : 'table') || it.id === 'keys') && i > 0 && <div role="separator" />}
            <button type="button" className="od-more-item" role={it.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={it.checked} tabIndex={-1} data-item={it.id} onClick={choose(it)}>
              {it.icon}<span lang={it.lang}>{it.label}</span>{it.hint && <span className="od-more-hint" aria-hidden="true">{it.hint}</span>}
            </button>
          </Fragment>
        ))}
      </div>
      {themeItem && themeOpen && (
        <div className="od-theme-pop panel" role="dialog" aria-modal="false" aria-labelledby={`${id}-theme`} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeTheme(); } }}>
          <div className="od-panel-head">
            <h2 id={`${id}-theme`}>{t.themeTitle}</h2>
            <button type="button" className="od-close" aria-label={t.close} onClick={closeTheme}>×</button>
          </div>
          <label className="visually-hidden" htmlFor={`${id}-pick`}>{t.themeTitle}</label>
          <select ref={pick} id={`${id}-pick`} value={theme} onChange={(e) => onTheme(e.target.value)}>
            {families.map((f) => (
              <optgroup key={f.g} label={t.groups[f.g as keyof typeof t.groups]}>
                {f.list.map((th) => <option key={th.id} value={th.id}>{th.name[lang]}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      )}
      <span className="visually-hidden" role="status">{said}</span>
    </span>
  );
}

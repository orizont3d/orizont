// The top status rail: place, day and theme of the day, objective, what was unlocked, time, and the switches.
// A status bar, not a navbar.
import { sharedView } from '../core/share-link';
import { useEffect, useState } from 'react';
import { productName, productLine, collectionName, PUBLIC_PREVIEW } from '../core/demo';
import { Check, Globe, Moon, Pause, Play, Sun, Table2, Link2 } from 'lucide-react';
import { chooseStill, stillChosen, systemReducedMotion } from '../core/motion';
import { shareNote } from '../core/share-note';
import { PUBLIC } from '../core/public-build';
import { ModePill, type Mode } from './ModePill';
import { MoreMenu } from './MoreMenu';
import { ModeSwitch } from './ModeSwitch';
import type { MapMode } from '../core/lite-mode';
import type { Story } from '../core/stories';
import type { AppState, Lang, Place, Theme } from '../core/types';

import { text, catalogPair } from '../i18n';
interface Props {
  /** The place search, rendered in the bar. */
  search?: React.ReactNode;
  lang: Lang;
  state: AppState;
  place: Place;
  places: Place[];
  themes: Theme[];
  story?: Story;
  timeLabel: string;
  sunLabel: string;
  onChange: (patch: Partial<AppState>) => void;
  /** Back to the globe. */
  onHome?: () => void;
  /** The modes as a segmented pill. */
  modes?: { current: Mode; available: Mode[]; onMode: (m: Mode) => void };
  /** The share disclosure (ui/SharePanel.tsx), after the copy-link chip. */
  share?: React.ReactNode;
  /** The account button / menu (src/adopt/conturi/AccountMenu.tsx), only with `?f=conturi`, in every build; after the share disclosure. */
  account?: React.ReactNode;
  /** The simple interface (core/ui-simple.ts): no MODE / OBJECTIVE / TIME cells outside a story, the place as a
   *  switcher (`placeSwitch`), the panel tabs (`tabs`) after the search. */
  simple?: boolean;
  placeSwitch?: React.ReactNode;
  tabs?: React.ReactNode;
  /** The simple interface: the Keyboard shortcuts list, for the "..." menu (ui/MoreMenu.tsx). */
  onKeys?: () => void;
  /** The map's 2D / 3D switch (the light mode for phones); without it the projection is only named. */
  mapMode?: { lite: boolean; onMode: (mode: MapMode) => void };
  /** The Style picker (ui/StylePicker.tsx), in the simple bar while exploring a place. */
  stylePicker?: React.ReactNode;
  /** The full list of themes (the "..." menu's Theme item, the old bar's theme select); off in the public build, where
   *  the Style picker is the only theme choice. */
  themeList?: boolean;
}

const T = catalogPair('topHud');

/** The unlocked chip: a short reveal (opacity, 4 px, border pulse), then "✓ available". */
function Unlocked({ story, lang }: { story: Story; lang: Lang }) {
  const t = T[lang];
  // Mounted with key={story.id} by the parent, so a new story starts the reveal again.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), 2500);
    return () => window.clearTimeout(timer);
  }, []);
  if (!story.unlocked) return null;
  return (
    <div className="hud-cell hud-unlocked">
      <span className="eyebrow accent">{t.unlocked}</span>
      <strong className={`unlock ${settled ? 'is-settled' : ''}`}>
        {settled && <Check size={14} strokeWidth={1.5} aria-hidden="true" />}
        {story.unlocked[lang]}{settled ? ` · ${t.available}` : ''}
      </strong>
    </div>
  );
}

export function TopHud({ lang, state, place, places, themes, story, timeLabel, sunLabel, onChange, search, onHome, modes, share, account, simple = false, placeSwitch, tabs, onKeys, mapMode, stylePicker, themeList = !PUBLIC }: Props) {
  const [copied, setCopied] = useState(false);
  const copyLink = () => {
    navigator.clipboard?.writeText(window.location.href).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 6000); }).catch(() => { /* clipboard blocked: the address bar still has the link */ });
  };
  const t = T[lang];
  // The theme dropdown lists every theme by family (oras, propuse, graphic), in the order of the themes folder.
  const families = ['oras', 'propuse', 'graphic'].map((g) => ({ g, list: themes.filter((th) => (th.group ?? 'oras') === g) })).filter((f) => f.list.length);
  const dark = themes.find((th) => th.id === state.theme)?.mode === 'dark';
  return (
    <header className={simple ? 'top-hud is-simple' : 'top-hud'} aria-label={productLine(lang)}>
      <div className="hud-cell brand">
        <button type="button" className="brand-mark" aria-label={text(lang, 'shell.backToTheGlobe')} onClick={onHome}>
          {/* The open O, its colour by the theme (--brand-symbol), the orange dot fixed. */}
          <svg viewBox="0 0 100 100" width="32" height="32" aria-hidden="true"><path d="M79.3 39.9A31 31 0 1 1 60.1 20.7" fill="none" stroke="var(--brand-symbol)" strokeWidth="13.5" strokeLinecap="round" /><circle cx="73.7" cy="26.3" r="6.8" fill="#ff6a00" /></svg>
        </button>
        <div>
          <strong style={{ fontSize: 16, fontWeight: 600 }}>{productName(lang)}</strong>
          {/* A constant label, drawn with the name from the first paint (no shift), the bar's own text colour (AA). */}
          {PUBLIC_PREVIEW && <span className="preview-badge">{text(lang, 'shell.publicPreview')}</span>}
          {/* The collection and the place share one line on a wide simple bar (simple-ui-css.ts), so the brand's lines fit its 64 px; one under the other elsewhere */}
          <div className="brand-line">
          {collectionName() && <span className="small muted brand-collection" style={{ display: 'block', fontSize: 12, lineHeight: 1.2 }}>{collectionName()}</span>}
          {/* On the globe no place is open, so neither bar names one (the places are on the start panel). */}
          {state.home ? null : simple && placeSwitch ? placeSwitch : (
          <label className="hud-select">
            <span className="visually-hidden">{t.place}</span>
            <select value={state.place} onChange={(e) => onChange({ place: e.target.value, cam: undefined })}>
              {places.map((p) => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}
            </select>
          </label>
          )}
          </div>
        </div>
      </div>
      {(!simple || (story && story.day > 0)) && !(PUBLIC && story) && <div className="hud-cell">
        <span className="eyebrow">{story && story.day > 0 ? t.day : t.mode}</span>
        <strong className="mono">{story && story.day > 0 ? `${String(story.day).padStart(2, '0')} / 30` : t.explore}</strong>
        <small>{story ? story.challenge : t.none}</small>
      </div>}
      {/* simple: the objective only inside a story; the time lives in the Time tab */}
      {(!simple || story) && <div className="hud-cell hud-objective">
        <span className="eyebrow accent">{t.objective}</span>
        {/* L13: the full bar keeps the cell on the globe (hidden there), without the place's name. */}
        <strong>{story ? story.objective[lang] : state.home ? null : place.name[lang]}</strong>
      </div>}
      {story && !PUBLIC ? <Unlocked key={story.id} story={story} lang={lang} /> : story || simple ? null : <div className="hud-cell" />}
      {!simple && <div className="hud-cell hud-time">
        <span className="eyebrow">{t.time}</span>
        <strong className="mono">{timeLabel}</strong>
        <small>{sunLabel}</small>
      </div>}
      {search}
      {simple && tabs}
      {modes && modes.available.length > 1 && <div className="hud-cell"><ModePill current={modes.current} available={modes.available} lang={lang} onMode={modes.onMode} /></div>}
      {simple && onKeys ? (
      // the simple interface (study L8): Share stays, the rest goes in "..." with its name
      <div className="hud-cell hud-actions">
        <span className="share-wrap" data-tour="share">{share}</span>
        {stylePicker}
        {mapMode && <ModeSwitch lite={mapMode.lite} lang={lang} onMode={mapMode.onMode} />}
        {account}
        <MoreMenu lang={lang} themes={themes} theme={state.theme} onTheme={(id) => onChange({ theme: id })} onLang={() => onChange({ lang: lang === 'ro' ? 'en' : 'ro' })}
          table={state.view === 'list'} onTable={() => onChange({ view: state.view === 'list' ? 'map' : 'list' })}
          still={systemReducedMotion() ? undefined : { on: stillChosen(), onToggle: () => chooseStill(!stillChosen()) }}
          onCopyLink={() => (navigator.clipboard ? navigator.clipboard.writeText(sharedView(window.location.href)).then(() => true, () => false) : false)}
          onShare={share ? () => { const b = document.querySelector<HTMLButtonElement>('.top-hud .share-panel-wrap > button'); b?.focus(); b?.click(); } : undefined}
          onKeys={onKeys} themeItem={themeList} />
      </div>
      ) : (
      <div className="hud-cell hud-actions">
        <span className="share-wrap" data-tour="share">
          <button type="button" className="chip" title={`${t.copy}. ${shareNote('link', lang)}`} aria-label={copied ? t.copied : t.copy} aria-describedby="share-link-note" onClick={copyLink}>
            {copied ? <Check size={13} strokeWidth={1.5} aria-hidden="true" /> : <Link2 size={13} strokeWidth={1.5} aria-hidden="true" />} {copied ? t.copied : t.link}
          </button>
          {/* What the link carries, said when it is copied (and read with the button). */}
          <span id="share-link-note" className="visually-hidden">{shareNote('link', lang)}</span>
          <span className={copied ? 'share-note panel small' : 'visually-hidden'} role="status">{copied ? shareNote('link', lang) : ''}</span>
        </span>
        {share}
        {account}
        <button type="button" className="chip" title={t.lang} onClick={() => onChange({ lang: lang === 'ro' ? 'en' : 'ro' })}>{lang.toUpperCase()}</button>
        {/*  / WCAG 2.2.2: every animation that runs on its own can be stopped (as the system's reduced motion). */}
        {!systemReducedMotion() && (
          <button type="button" className="chip" aria-pressed={stillChosen()} title={stillChosen() ? t.moving : t.still} aria-label={t.still} onClick={() => chooseStill(!stillChosen())}>
            {stillChosen() ? <Play size={13} strokeWidth={1.5} aria-hidden="true" /> : <Pause size={13} strokeWidth={1.5} aria-hidden="true" />}
          </button>
        )}
        {mapMode ? <ModeSwitch lite={mapMode.lite} lang={lang} onMode={mapMode.onMode} />
          : <span className="chip is-static" title={t.projection}>{state.projection === 'globe' ? <><Globe size={13} strokeWidth={1.5} aria-hidden="true" /> {t.globe}</> : '3D'}</span>}
        {themeList && <label className="chip theme-pick" title={t.theme}>
          {dark ? <Moon size={13} strokeWidth={1.5} aria-hidden="true" /> : <Sun size={13} strokeWidth={1.5} aria-hidden="true" />}
          <span className="visually-hidden">{t.theme}</span>
          <select value={state.theme} onChange={(e) => onChange({ theme: e.target.value })}>
            {families.map((f) => (
              <optgroup key={f.g} label={t.groups[f.g as keyof typeof t.groups]}>
                {f.list.map((th) => <option key={th.id} value={th.id}>{th.name[lang]}</option>)}
              </optgroup>
            ))}
          </select>
        </label>}
        <button type="button" className="chip" aria-pressed={state.view === 'list'} onClick={() => onChange({ view: state.view === 'list' ? 'map' : 'list' })}>
          <Table2 size={13} strokeWidth={1.5} aria-hidden="true" /> {state.view === 'list' ? t.map : t.table}
        </button>
      </div>
      )}
    </header>
  );
}

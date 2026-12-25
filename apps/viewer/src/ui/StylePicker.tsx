// A "Style" button in the top bar opens a small non-modal panel (a bottom sheet up to 840 px, no circular menu) with
// two radio groups: the level (Simple, Medium, Realistic) and its variants (day, night, colours), each with a swatch
// drawn in CSS from the theme's own palette (no picture). A choice changes only the theme, through the app's one
// switch (`onTheme`, the same as the "..." menu's Theme): no source is made again and no layer reloaded here. Shown
// only while exploring a place (the caller leaves it out on the globe and in a story, whose theme stays the story's).
// In the public build it is the only theme choice (the "..." menu has no Theme item there). A theme that is none of
// its variants (a story's, a link's `?theme=`) leaves both groups unchecked: the level group keeps one tab stop, the
// variants show once a level is chosen. WAI-ARIA APG Radio Group: one tab stop per group (the checked radio, else the
// first that is on); arrows move and check (wrapping, skipping a radio that is off), Home / End; a click checks at
// once, a key after a short rest, so arrowing across Realistic does not build every look on the way. Escape closes and
// gives the focus back to the button. On a low GPU tier (core/gpu-tier.ts) Realistic keeps only its light variant, the
// others say why.
import './style-picker.css';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Palette, X } from 'lucide-react';
import { ALL_LEVELS, KEY_REST_MS, STYLE_TEXT, levelLimited, radioMove, levelOn, offeredLevels, styleOf, variantFor, variantOn, type StyleLevel, type StyleVariant, type Tier } from './style-levels';
import type { Lang, Theme } from '../core/types';
import { saveChosenStyle } from '../core/chosen-style';

interface Props {
  lang: Lang;
  /** The themes of this build (the picker offers only those). */
  themes: Theme[];
  /** The theme now. */
  theme: string;
  onTheme: (id: string) => void;
  /** The GPU tier, when known (null: no limit). */
  tier: Tier;
  /** The levels (default: core/style-levels.json). */
  levels?: readonly StyleLevel[];
}

function Swatch({ theme }: { theme: Theme | undefined }) {
  const p = theme?.palette;
  if (!p) return <span className="od-style-swatch" aria-hidden="true" />;
  const ramp = p.ramp?.length ? p.ramp : [p.accent];
  return (
    <span className="od-style-swatch" aria-hidden="true" style={{ background: p.bg, borderColor: p.ink }}>
      <span className="od-style-swatch-ramp">{ramp.slice(0, 4).map((c, i) => <span key={i} style={{ background: c }} />)}</span>
      <span className="od-style-swatch-ink" style={{ background: p.ink }} />
      <span className="od-style-swatch-dot" style={{ background: p.accent }} />
    </span>
  );
}

/** Up to 840 px the panel is a sheet at the bottom of the screen: drawn in <body>, since the top bar's backdrop filter
 *  would make it the box a fixed panel is placed in. */
export const SHEET_QUERY = '(max-width: 840px)';
function useSheet(): boolean {
  const [sheet, setSheet] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(SHEET_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(SHEET_QUERY);
    if (!mq) return;
    const on = () => setSheet(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return sheet;
}

export function StylePicker({ lang, themes, theme, onTheme, tier, levels = ALL_LEVELS }: Props) {
  const t = STYLE_TEXT[lang];
  const id = useId();
  const [open, setOpen] = useState(false);
  const offered = offeredLevels(levels, themes.map((th) => th.id));
  const now = styleOf(offered, theme);
  // the level shown in the panel: the theme's, or the one just moved to with the keys (before its theme is applied)
  const [shownLevel, setShownLevel] = useState<string | null>(now?.level.id ?? null);
  const [shownVariant, setShownVariant] = useState<string | null>(now?.variant.id ?? null);
  // a new theme (from here, the "..." menu or the link) resets what the panel shows, during the render (no effect)
  const [seen, setSeen] = useState(theme);
  if (seen !== theme) { setSeen(theme); setShownLevel(now?.level.id ?? null); setShownVariant(now?.variant.id ?? null); }
  const button = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const sheet = useSheet();
  const levelRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const variantRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const close = (focus = true) => { setOpen(false); if (focus) requestAnimationFrame(() => button.current?.focus()); };
  // a click outside closes the panel (the focus stays where the click put it)
  useEffect(() => {
    if (!open) return;
    const on = (e: PointerEvent) => { const el = e.target as Node; if (!wrap.current?.contains(el) && !pop.current?.contains(el)) setOpen(false); };
    document.addEventListener('pointerdown', on);
    return () => document.removeEventListener('pointerdown', on);
  }, [open]);
  const level = offered.find((l) => l.id === shownLevel) ?? null;
  const levelIdx = level ? offered.indexOf(level) : -1;
  const levelsOn = offered.map((l) => levelOn(l, tier));
  // the panel opens with the focus on the checked level (else the first one that is on)
  useEffect(() => { if (open) requestAnimationFrame(() => levelRefs.current[levelIdx >= 0 ? levelIdx : Math.max(0, levelsOn.indexOf(true))]?.focus()); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!offered.length) return null;
  const apply = (v: StyleVariant, later: boolean) => {
    window.clearTimeout(timer.current);
    const go = () => { saveChosenStyle(v.theme); if (v.theme !== theme) onTheme(v.theme); };
    if (later) timer.current = window.setTimeout(go, KEY_REST_MS); else go();
  };
  const pickLevel = (l: StyleLevel, later: boolean) => {
    if (!levelOn(l, tier)) return;
    const v = variantFor(l, shownVariant, tier);
    setShownLevel(l.id);
    if (v) { setShownVariant(v.id); apply(v, later); }
  };
  const pickVariant = (v: StyleVariant, later: boolean) => {
    if (!level || !variantOn(level, v, tier)) return;
    setShownVariant(v.id);
    apply(v, later);
  };
  const onLevelKey = (e: KeyboardEvent<HTMLElement>, i: number) => {
    const j = radioMove(e.key, i, levelsOn);
    if (j === null) return;
    e.preventDefault();
    levelRefs.current[j]?.focus();
    pickLevel(offered[j], true);
  };
  const variants = level?.variants ?? [];
  const variantsOn = variants.map((v) => !!level && variantOn(level, v, tier));
  const variantIdx = variants.findIndex((v) => v.id === shownVariant);
  const onVariantKey = (e: KeyboardEvent<HTMLElement>, i: number) => {
    const j = radioMove(e.key, i, variantsOn);
    if (j === null) return;
    e.preventDefault();
    variantRefs.current[j]?.focus();
    pickVariant(variants[j], true);
  };
  const themeOf = (v: StyleVariant) => themes.find((th) => th.id === v.theme);
  const levelTab = levelIdx >= 0 && levelsOn[levelIdx] ? levelIdx : levelsOn.indexOf(true);
  const variantTab = variantIdx >= 0 && variantsOn[variantIdx] ? variantIdx : variantsOn.indexOf(true);
  const panelNode = (
      <div ref={pop} id={`${id}-pop`} className={`od-style-pop panel${sheet ? ' is-sheet' : ''}`} role="dialog" aria-modal="false" aria-labelledby={`${id}-title`} hidden={!open}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
        <div className="od-panel-head od-style-head">
          <h2 id={`${id}-title`}>{t.title}</h2>
          <button type="button" className="od-close od-style-close" aria-label={t.close} onClick={() => close()}><X size={18} strokeWidth={1.5} aria-hidden="true" /></button>
        </div>
        <p id={`${id}-lvl`} className="od-style-label">{t.level}</p>
        <div className="od-style-levels" role="radiogroup" aria-labelledby={`${id}-lvl`}>
          {offered.map((l, i) => {
            const on = levelsOn[i];
            const why = !on ? t.gpu : levelLimited(l, tier) ? t.gpuLight : null;
            return (
              <button key={l.id} ref={(el) => { levelRefs.current[i] = el; }} type="button" role="radio" className="od-style-level" data-level={l.id}
                aria-checked={l.id === shownLevel} aria-disabled={on ? undefined : true} tabIndex={i === levelTab ? 0 : -1}
                aria-describedby={why ? `${id}-why-${l.id}` : undefined}
                onClick={() => pickLevel(l, false)} onKeyDown={(e) => onLevelKey(e, i)}>
                <span className="od-style-level-name">{l.name[lang]}</span>
                <span className="od-style-level-hint">{l.hint[lang]}</span>
                {why && <span id={`${id}-why-${l.id}`} className="od-style-why">{why}</span>}
              </button>
            );
          })}
        </div>
        {level && (
          <>
            <p id={`${id}-var`} className="od-style-label">{t.variant}: {level.name[lang]}</p>
            <div className="od-style-variants" role="radiogroup" aria-labelledby={`${id}-var`}>
              {variants.map((v, i) => {
                const on = variantsOn[i];
                return (
                  <button key={v.id} ref={(el) => { variantRefs.current[i] = el; }} type="button" role="radio" className="od-style-variant" data-variant={v.id} data-theme={v.theme}
                    aria-checked={v.id === shownVariant} aria-disabled={on ? undefined : true} tabIndex={i === variantTab ? 0 : -1}
                    aria-describedby={on ? undefined : `${id}-why-${level.id}`}
                    onClick={() => pickVariant(v, false)} onKeyDown={(e) => onVariantKey(e, i)}>
                    <Swatch theme={themeOf(v)} />
                    <span>{v.name[lang]}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
  );
  return (
    <span ref={wrap} className="od-style">
      <button ref={button} type="button" className="chip od-style-btn" aria-expanded={open} aria-controls={`${id}-pop`} title={t.title}
        onClick={() => setOpen((o) => !o)}>
        <Palette size={16} strokeWidth={1.5} aria-hidden="true" /><span className="od-style-btn-text">{t.button}</span>
      </button>
      {sheet && typeof document !== 'undefined' ? createPortal(panelNode, document.body) : panelNode}
    </span>
  );
}

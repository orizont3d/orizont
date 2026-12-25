// The simple interface's stylesheet, installed once as a style element (the entry stylesheet is at its budget, as
// for core/panel-fold.ts). Every target is at least 44 x 44 px; text on the panel colors of the theme
// (--text-primary / --text-secondary on --surface-panel), so the contrast is the theme's checked one. Nothing moves
// unless the visitor allows motion (the tour's bubble fades in only under no-preference).
import { PUBLIC } from '../core/public-build';
import { media } from '../core/breakpoints';

export function simpleUiCss(isPublic: boolean = PUBLIC): string {
  return `
.od-tabs { display: flex; align-items: stretch; gap: 0; margin: 0; padding: 0; list-style: none; border: 1px solid var(--border-default); border-radius: var(--radius-sm); overflow: hidden; background: var(--surface-panel); }
.od-tabs li { display: flex; }
.od-tab { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; min-width: 44px; padding: 0 12px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--text-secondary); font: 600 13px var(--font-ui); cursor: pointer; white-space: nowrap; }
.od-tab:hover { color: var(--text-primary); background: var(--surface-selected, rgba(127,127,127,.12)); }
.od-tab[aria-expanded="true"] { color: var(--text-primary); background: var(--surface-selected, rgba(127,127,127,.16)); border-bottom-color: var(--accent-graphic, var(--accent-primary)); }
.od-tab .od-badge { min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent-primary); color: var(--text-on-accent, #fff); font: 600 12px/18px var(--font-mono); }
.od-tab .mono { font-family: var(--font-mono); }
.hud-tabs { display: flex; align-items: center; }
.app-shell.is-narrow .hud-tabs, .app-shell.is-home .hud-tabs { display: none; }
.od-bottom-bar { position: absolute; z-index: 20; left: 0; right: 0; bottom: 0; background: var(--surface-panel); border-top: 1px solid var(--border-strong); }
.od-bottom-bar .od-tabs { border: 0; border-radius: 0; display: grid; grid-template-columns: repeat(5, 1fr); }
.od-bottom-bar .od-tab { flex-direction: column; gap: 2px; min-height: 56px; padding: 4px 2px; font-size: 12px; border-bottom: 0; border-top: 2px solid transparent; }
.od-bottom-bar .od-tab[aria-expanded="true"] { border-top-color: var(--accent-graphic, var(--accent-primary)); }
.app-shell.is-home .od-bottom-bar, .app-shell.is-photo .od-bottom-bar, html.od-map-only .od-bottom-bar { display: none; }
.od-side-panel { position: absolute; z-index: 12; right: var(--gutter); top: var(--gutter); width: var(--inspector-width); max-height: calc(100% - 2 * var(--gutter) - 40px); overflow: auto; padding: var(--space-3) var(--space-4); }
.od-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 8px; }
.od-panel-head h2 { margin: 0; font-size: var(--font-md, 15px); }
.od-close { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; border: 0; background: transparent; color: var(--text-secondary); cursor: pointer; border-radius: var(--radius-sm); }
.od-close:hover { color: var(--text-primary); }
.od-tool { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 0 10px; border: 0; background: transparent; color: var(--text-primary); font: 500 14px var(--font-ui); text-align: left; cursor: pointer; border-radius: var(--radius-sm); }
.od-tool:hover, .od-tool[aria-pressed="true"] { background: var(--surface-selected, rgba(127,127,127,.12)); }
.od-side-panel h3, .od-tools-group h3 { margin: 10px 0 4px; font: 600 max(11px, var(--text-floor, 0px)) var(--font-mono); letter-spacing: .06em; text-transform: uppercase; color: var(--text-secondary); }
/* The map's controls stand at the bottom right on a wide screen too; the tool column stands beside them, on their left
 * (44 px + 8 px), never over them, and above the credits however many lines they take */
.od-simple-tools { position: absolute; z-index: 13; right: calc(var(--gutter) + 52px); bottom: calc(var(--gutter) + 18px + var(--od-attrib-h, 22px)); display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
.od-maptools { display: grid; gap: 4px; }
.od-maptool { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; width: 56px; min-height: 52px; padding: 4px; border: 1px solid var(--border-default); border-radius: var(--radius-sm); background: var(--surface-panel); color: var(--text-primary); font: 600 max(11px, var(--text-floor, 0px)) var(--font-ui); cursor: pointer; }
.od-maptool[aria-pressed="true"], .od-maptool[aria-expanded="true"] { border-color: var(--accent-graphic, var(--accent-primary)); background: var(--surface-selected, var(--surface-panel)); }
.od-tools-menu { position: absolute; right: calc(100% + 8px); bottom: 0; width: 320px; max-height: min(70vh, 640px); overflow: auto; padding: var(--space-3); }
.od-tools-menu[hidden] { display: none; }
.app-shell.is-right-open .maplibregl-ctrl-bottom-right { right: calc(var(--inspector-width) + var(--gutter) + var(--space-3)); }
.app-shell.is-right-open .od-simple-tools { right: calc(var(--inspector-width) + var(--gutter) + var(--space-3) + 52px); }
.app-shell.is-home .od-simple-tools, .app-shell.is-photo .od-simple-tools, html.od-map-only .od-simple-tools { display: none; }
.app-shell.is-home .maplibregl-ctrl-bottom-right .maplibregl-ctrl-group, .app-shell.is-photo .maplibregl-ctrl-bottom-right .maplibregl-ctrl-group, html.od-map-only .maplibregl-ctrl-bottom-right .maplibregl-ctrl-group { display: none; }
.map-stage .maplibregl-ctrl-bottom-right { right: var(--gutter); }
.map-stage .maplibregl-ctrl-bottom-right .maplibregl-ctrl-group { margin: 0 0 8px 0; }
/* the crows' pause chip (right of the map, under the top bar): at the edge, and left of an open right panel */
.app-shell .crows-pause { right: var(--gutter); }
.app-shell.has-right-panel .crows-pause { right: calc(var(--inspector-width) + var(--gutter) + var(--space-3)); }
.maplibregl-ctrl-group button { width: 44px; height: 44px; }
.maplibregl-ctrl-group button + button { border-top: 1px solid var(--border-default); }
.maplibregl-ctrl button .maplibregl-ctrl-icon { background-size: 24px 24px; }
.maplibregl-ctrl button:focus-visible { outline: 2px solid var(--focus-ring, var(--accent-primary)); outline-offset: 2px; }
.app-shell.is-narrow .od-simple-tools { right: var(--space-3); bottom: calc(56px + 50vh + 8px); }
.app-shell.is-narrow:not(.is-sheet-open) .od-simple-tools { bottom: calc(56px + 200px); }
html.tinte44 .app-shell.is-narrow:not(.is-sheet-open) .od-simple-tools { right: calc(var(--space-3) + 52px); }
.app-shell.is-narrow .map-stage .maplibregl-ctrl-bottom-right { right: var(--space-3); bottom: 64px; }
.app-shell.is-narrow .map-stage .maplibregl-ctrl-bottom-left { bottom: 60px; }
/* On a phone the attribution wraps over the width; the scale and the tech line stand above it (its measured height,
 * ui/chrome-insets.ts), the tech line left of the map's buttons */
.app-shell.is-narrow:not(.is-photo) .map-stage .maplibregl-ctrl-bottom-left { bottom: calc(64px + var(--od-attrib-h, 22px) + 4px); }
.app-shell.is-narrow:not(.is-photo) .tech-badge { bottom: calc(64px + var(--od-attrib-h, 22px) + 5px); right: calc(var(--space-3) + 52px); }
.app-shell.is-narrow.is-sheet-open .map-stage .maplibregl-ctrl-bottom-right { display: none; }
.od-sheet.sheet { position: absolute; left: 0; right: 0; bottom: 56px; z-index: 19; height: 50vh; display: flex; flex-direction: column; background: var(--surface-panel); border-top: 1px solid var(--border-strong); border-radius: 12px 12px 0 0; }
.od-sheet.sheet.is-full { height: calc(90vh - 56px); }
.od-sheet.sheet[hidden], .place-switch-pop[hidden] { display: none; }
.od-sheet .od-panel-head { padding: 4px var(--space-3) 0; }
.od-start { position: absolute; z-index: 12; left: var(--gutter); bottom: calc(var(--od-attrib-h, 22px) + 28px); min-height: 44px; padding: 0 14px; border: 1px solid var(--border-control); border-radius: 22px; background: var(--surface-panel); color: var(--text-primary); font: 600 13px var(--font-ui); cursor: pointer; }
.app-shell.is-narrow .od-start { bottom: calc(92px + var(--od-attrib-h, 22px)); left: var(--space-3); }
.app-shell.is-home .od-start:not([data-public]), .app-shell.is-photo .od-start, html.od-map-only .od-start { display: none; }
/* Nothing floats over the open Stories list; "Start here" waits until the list is closed */
.app-shell:not(.is-home) .od-start[data-list-open] { display: none; }
/* the public build's start screen has the button too: at the right, off the start card */
/* Above the globe's credit and signature (their measured height, ui/chrome-insets.ts), never over a line of it */
.app-shell.is-home .od-start[data-public] { left: auto; right: var(--gutter); bottom: max(34px, calc(var(--od-start-foot-h, 26px) + 8px)); }
.app-shell.is-narrow.is-home .od-start[data-public] { right: var(--space-3); bottom: auto; top: 76px; }
/* On a phone's start the tour waits in "..." (Take the tour), so the globe keeps its corner */
@media ${media('--compact')} { .app-shell.is-home .od-start[data-public] { display: none; } }
.od-tour { position: fixed; z-index: 60; width: min(340px, calc(100vw - 32px)); padding: var(--space-3) var(--space-4); border: 1px solid var(--border-strong); border-radius: var(--radius-md, 10px); background: var(--surface-panel); color: var(--text-primary); box-shadow: 0 8px 24px rgba(0,0,0,.25); }
.od-tour h2 { margin: 0 0 6px; font-size: 16px; }
.od-tour p { margin: 0 0 10px; font-size: 14px; line-height: 1.45; }
.od-tour .od-tour-steps { font: 500 max(11px, var(--text-floor, 0px)) var(--font-mono); color: var(--text-secondary); }
.od-tour .od-tour-buttons { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.od-tour .od-tour-buttons button { min-height: 44px; min-width: 44px; padding: 0 12px; }
.od-tour .od-tour-more a { display: inline-flex; align-items: center; min-height: 44px; }
.od-tour-target { outline: 3px solid var(--accent-graphic, var(--accent-primary)) !important; outline-offset: 2px; }
@media (prefers-reduced-motion: no-preference) { .od-tour { animation: od-tour-in .18s ease-out; } @keyframes od-tour-in { from { opacity: 0; } to { opacity: 1; } } }
html.still .od-tour { animation: none; }
@media ${media('--large-up')} { .top-hud.is-simple { grid-template-columns: auto minmax(220px, 1fr) auto auto auto; } .top-hud.is-simple:has(.hud-objective) { grid-template-columns: auto auto minmax(0, 1fr) auto minmax(200px, 1fr) auto auto auto; } }
.place-switch { position: relative; }
.place-switch-btn { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; padding: 0 6px; border: 0; background: transparent; color: var(--text-primary); font: 600 13px var(--font-ui); cursor: pointer; }
/* On a wide simple bar the brand is two lines, the name with "Public Preview" beside it (as meant), then the
 * collection with the place's button beside it; the button is 24 px high and its target 44 px (the band above and
 * below it, over no other control) */
@media ${media('--large-up')} {
  .top-hud.is-simple > .brand > div { display: flex; flex-wrap: wrap; align-items: center; min-width: 0; }
  .top-hud.is-simple > .brand > div > strong { flex: 0 1 auto; min-width: 0; }
  .top-hud.is-simple > .brand > div > .preview-badge { flex: none; }
  .top-hud.is-simple > .brand .brand-line { flex: 1 0 100%; display: flex; align-items: center; gap: 6px; min-width: 0; }
  .top-hud.is-simple > .brand .brand-line:empty { display: none; }
  .top-hud.is-simple > .brand .place-switch { display: flex; }
  .top-hud.is-simple > .brand .place-switch-btn { position: relative; min-height: 24px; padding: 0 2px; }
  .top-hud.is-simple > .brand .place-switch-btn::before { content: ""; position: absolute; inset: -10px -6px; }
}
/* The place menu is in <body>, fixed under its button (ui/PlaceSwitcher.tsx menuPlace), above every panel and the top
 * bar's menus (45), under the tour (60) and the dialogs */
.place-switch-pop.panel { position: fixed; z-index: 50; top: 72px; left: 12px; width: min(300px, calc(100vw - 24px)); max-height: 70vh; overflow: auto; padding: var(--space-3); }
.place-tree ul { list-style: none; margin: 0; padding: 0; }
.place-tree ul[role="group"] { padding-left: 16px; }
.place-tree-filter input { width: 100%; min-height: 44px; box-sizing: border-box; margin: 0 0 8px; }
.place-tree-item { outline-offset: -2px; }
.place-tree-row { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 6px; cursor: pointer; border-radius: var(--radius-sm); }
.place-tree-item.level-3 > .place-tree-row:hover { background: var(--surface-selected, rgba(127,127,127,.12)); }
.place-tree-item.is-current > .place-tree-row { background: var(--surface-selected, rgba(127,127,127,.16)); box-shadow: inset 3px 0 0 var(--accent-graphic, var(--accent-primary)); font-weight: 600; }
.place-tree-count { margin-left: auto; }
.place-tree-now { margin-left: auto; color: var(--text-secondary); }
.place-tree-item:focus-visible > .place-tree-row { outline: 2px solid var(--focus-ring, var(--accent-primary)); }
.place-switch-sample { margin-top: 8px; }
.layer-row .layer-note { grid-column: 2 / -1; color: var(--text-secondary); font-size: 12px; line-height: 1.35; }
.app-shell .edge-chip { min-height: 44px; display: inline-flex; align-items: center; }
.od-more { position: relative; display: inline-flex; }
.od-more-btn { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }
.od-more-menu { position: absolute; z-index: 45; top: calc(100% + 4px); right: 0; min-width: 260px; margin: 0; padding: 4px; list-style: none; }
.od-more-menu[hidden] { display: none; }
.od-more-menu [role="separator"] { height: 1px; margin: 4px 0; background: var(--border-default); }
.od-more-item { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 0 10px; border: 0; background: transparent; color: var(--text-primary); font: 500 14px var(--font-ui); text-align: left; cursor: pointer; border-radius: var(--radius-sm); }
.od-more-item:hover, .od-more-item:focus-visible { background: var(--surface-selected, rgba(127,127,127,.12)); }
.od-more-item:focus-visible { outline: 2px solid var(--focus-ring, var(--accent-primary)); outline-offset: -2px; }
.od-more-item .od-more-hint { margin-left: auto; color: var(--text-secondary); font: 500 12px var(--font-mono); }
.od-theme-pop { position: absolute; z-index: 45; top: calc(100% + 4px); right: 0; width: 280px; padding: var(--space-3); }
.od-theme-pop select { width: 100%; min-height: 44px; }
${isPublic ? `/* The actions in the interface face at 14 px, capital first; small mono capitals stay for labels (eyebrows) only */
html:root .chip { font: 500 14px var(--font-ui); letter-spacing: 0; text-transform: none; }
` : ''}`;
}

export function installSimpleUiCss(doc: Document = document): void {
  if (doc.getElementById('od-simple-ui-css')) return;
  const el = doc.createElement('style');
  el.id = 'od-simple-ui-css';
  el.textContent = simpleUiCss();
  doc.head.appendChild(el);
}

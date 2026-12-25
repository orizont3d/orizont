// Text that cannot be selected in the interface: the controls and the chrome (buttons, chips, tabs, the top bar, the
// tool column, the map's own controls) do not start a text selection when dragged or double clicked; everything a
// person may want to copy stays selectable: the stories' words, cards, answers, tables, reports, fields, code, the
// credits and the legal pages. Installed as a small style element (not in the entry stylesheet, which is at its
// budget). Never `user-select: none` on a container that holds readable text.
export const NO_SELECT = [
  'button', '.chip', '.icon-button', '.primary-action', '.text-button', '[role="tab"]', '[role="button"]', 'summary',
  '.top-hud', '.tool-column', '.panel-fold-btn', '.segmented', '.playback', '.edge-chip', '.bare-toggle',
  '.maplibregl-ctrl-group', '.maplibregl-ctrl-scale', '.time-control', '.sheet-handle', '.skip-link',
];

/** What stays selectable inside the above (a button with a field, a chip with a code) and across the interface. */
export const KEEP_SELECT = [
  'input', 'textarea', 'select', '[contenteditable="true"]', '.selectable', 'code', 'pre', 'kbd', 'samp',
  '.data-view', '.report', '.share-embed', '.maplibregl-ctrl-attrib', 'table', 'article', 'p', 'li', 'dd',
];

/** The stylesheet text: controls none, the keep list text (the keep rules come last and are more specific by `:is`). */
export function noSelectCss(): string {
  const keep = KEEP_SELECT.flatMap((k) => [k, `${k} *`]).join(', ');
  return `${NO_SELECT.join(', ')} { -webkit-user-select: none; user-select: none; }\n:is(${keep}) { -webkit-user-select: text; user-select: text; }\n`;
}

/** Puts the style in the document once; returns the element. */
export function installNoSelect(doc: Document = document): HTMLStyleElement {
  const have = doc.querySelector<HTMLStyleElement>('style[data-od="no-select"]');
  if (have) return have;
  const el = doc.createElement('style');
  el.dataset.od = 'no-select';
  el.textContent = noSelectCss();
  doc.head.appendChild(el);
  return el;
}

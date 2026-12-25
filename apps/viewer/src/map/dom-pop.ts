// The stop's quiz in MapLibre's own
// popup (maplibregl.Popup, its HTML over the map, anchored on the "?"), the same in the story, in Play and in the
// export (which copies it into the frame, map/dom-pop-raster.ts). Its answers and "Go to next stop" are real buttons:
// the user's clicks and the clip's (map/clip-clicks.ts dispatches real mouse events on them) both press them.
import { Popup, type Map as MLMap } from 'maplibre-gl';
import type { AskPop } from '../core/quiz-clip';

const C = { ink: '#0f2a3a', ink2: '#3d5566', sea: '#0e7c86', coral: '#e2603c', line: '#d9d2c3' };
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export interface DomPopHandlers { pick: (k: number) => void; next: () => void; close?: () => void }

interface State { popup: Popup; key: string; body: HTMLDivElement; buttons: HTMLButtonElement[]; next: HTMLButtonElement | null; h: DomPopHandlers }
const states = new WeakMap<MLMap, State>();

function build(s: State, p: AskPop) {
  const el = s.body;
  el.replaceChildren();
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', p.title);
  el.style.cssText = `font: 400 14px ${FONT}; color: ${C.ink}; width: 290px; border-left: 4px solid ${C.coral}; padding: 2px 4px 4px 12px; transform-origin: 0 50%;`;
  const kicker = document.createElement('div');
  kicker.textContent = p.kicker; kicker.style.cssText = `font-weight: 700; font-size: max(11px, var(--text-floor, 0px)); letter-spacing: .04em; color: ${C.sea}; margin-bottom: 4px;`;
  const title = document.createElement('div');
  title.textContent = p.title; title.style.cssText = 'font-weight: 750; font-size: 17px; margin-bottom: 10px;';
  el.append(kicker, title);
  s.buttons = p.options.map((label, k) => {
    const lit = k === p.answer && p.revealed > 0.5, wrong = p.wrong === k, muted = p.revealed > 0.5 && k !== p.answer;
    const b = document.createElement('button');
    b.type = 'button'; b.disabled = p.revealed > 0.5;
    const letter = document.createElement('span');
    letter.textContent = String.fromCharCode(65 + k); letter.style.cssText = `font-weight: 800; color: ${lit ? '#fff' : wrong ? C.coral : C.sea}; margin-right: 10px;`;
    b.append(letter, document.createTextNode(label));
    if (lit) { const tick = document.createElement('span'); tick.textContent = '✓'; tick.style.cssText = 'margin-left: auto;'; b.append(tick); }
    b.style.cssText = `display: flex; align-items: center; width: 100%; text-align: left; margin: 0 0 6px; padding: 9px 14px; border-radius: 999px; border: 1px solid ${lit ? C.sea : wrong ? C.coral : C.line}; background: ${lit ? C.sea : '#fff'}; color: ${lit ? '#fff' : wrong ? C.coral : muted ? C.ink2 : C.ink}; opacity: ${muted ? 0.75 : 1}; font: 650 14px ${FONT}; cursor: pointer;`;
    b.onclick = () => s.h.pick(k);
    el.append(b);
    return b;
  });
  if (p.name) {
    const name = document.createElement('div'); name.textContent = p.name; name.style.cssText = `font-weight: 750; font-size: 15px; margin-top: 6px; color: ${C.ink};`;
    const line = document.createElement('div'); line.textContent = p.text ?? ''; line.style.cssText = `margin-top: 4px; line-height: 1.4; font-size: 13px; color: ${C.ink2};`;
    el.append(name, line);
  }
  s.next = null;
  if (p.next) {
    const n = document.createElement('button');
    n.type = 'button'; n.textContent = `${p.next}  →`;
    n.style.cssText = `display: block; width: 100%; margin-top: 10px; padding: 9px 14px; border: 0; border-radius: 999px; background: ${p.press ? '#0a5f67' : C.sea}; color: #fff; font: 700 14px ${FONT}; cursor: pointer;`;
    n.onclick = () => s.h.next();
    el.append(n);
    s.next = n;
  }
}

/** Shows (null: hides) the quiz popup on the map, rebuilt only when its content changes; its pop-in and fade are styles. */
export function showDomPop(m: MLMap, p: AskPop | null, h: DomPopHandlers, anchor?: 'left' | 'right', focus = false) {
  let s = states.get(m);
  if (!p) { if (s?.key) { const had = s.body.contains(document.activeElement); s.popup.remove(); s.key = ''; if (had) m.getCanvas().focus(); } return; }
  if (!s) {
    const body = document.createElement('div');
    const popup = new Popup({ closeButton: true, closeOnClick: false, closeOnMove: false, maxWidth: '330px', offset: 20, focusAfterOpen: false, className: 'od-ask-popup' });
    popup.setDOMContent(body);
    s = { popup, key: '', body, buttons: [], next: null, h };
    popup.on('close', () => { if (s!.key) { s!.key = ''; s!.h.close?.(); } });
    states.set(m, s);
  }
  s.h = h;
  const key = JSON.stringify({ ...p, opacity: 0, scale: 0, at: 0, revealed: p.revealed > 0.5 });
  if (key !== s.key) { build(s, p); s.key = key; }
  if (anchor) s.popup.options.anchor = anchor;
  s.popup.setLngLat(p.at);
  const opening = !s.popup.isOpen();
  if (opening) s.popup.addTo(m);
  // the story's popup takes the focus on its first option (APG dialog), the clip's leaves it where it is
  if (opening && focus) (s.buttons[0] ?? s.next)?.focus();
  const el = s.popup.getElement();
  if (el) el.style.opacity = String(p.opacity);
  s.body.style.transform = `scale(${(p.scale ?? 1).toFixed(4)})`;
}

/** An option's (or "Go to next stop"'s) button on the popup shown now, and its centre in the map's CSS pixels. */
export function domPopTarget(m: MLMap, k: number | 'next'): { el: HTMLElement; x: number; y: number } | null {
  const s = states.get(m);
  if (!s?.key) return null;
  const el = k === 'next' ? s.next : s.buttons[k];
  if (!el) return null;
  const r = el.getBoundingClientRect(), c = m.getContainer().getBoundingClientRect();
  return { el, x: r.left - c.left + r.width * 0.62, y: r.top - c.top + r.height / 2 };
}

/** The popup's element while it is shown (the export copies it into the frame). */
export function domPopElement(m: MLMap): HTMLElement | null {
  const s = states.get(m);
  return s?.key && s.popup.isOpen() ? s.popup.getElement() : null;
}

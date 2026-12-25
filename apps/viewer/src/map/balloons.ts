// Hot air balloons released by a click (fx.balloons; core/balloons.ts): the layer, the map's click while the
// look is on, and the keyboard's way to the same thing: a real button over the map that lets one go at the view's
// center and says so (aria-live). Off: no layer, no listener, no button.
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { fxOf } from '../core/fx';
import { balloonTexts } from '../core/balloons';

interface State { layer: import('../three/balloons-layer').BalloonsLayer; click: (e: MapMouseEvent) => void; box: HTMLDivElement; button: HTMLButtonElement; said: HTMLSpanElement }
const states = new WeakMap<MLMap, State>();
const loading = new WeakSet<MLMap>();

function drop(m: MLMap) {
  const s = states.get(m);
  if (!s) return;
  m.off('click', s.click);
  const had = s.box.contains(document.activeElement);
  s.box.remove();
  if (had) m.getCanvas().focus();
  if (m.getLayer('three:balloons')) m.removeLayer('three:balloons');
  states.delete(m);
}

/** The button and its live region, in the map's container (bottom left, over the canvas); hidden in a clip. */
function controls(m: MLMap, press: () => void) {
  const lang = document.documentElement.lang === 'ro' ? 'ro' : 'en', tx = balloonTexts(lang);
  const box = document.createElement('div');
  box.className = 'od-balloons';
  box.style.cssText = 'position: absolute; left: 12px; bottom: 44px; z-index: 3;';
  const button = document.createElement('button');
  button.type = 'button'; button.textContent = tx.button; button.title = tx.hint; button.setAttribute('aria-label', tx.hint);
  button.style.cssText = 'min-height: 44px; padding: 8px 14px; border: 1px solid #0f2a3a; border-radius: 999px; background: #ffffff; color: #0f2a3a; font: 600 14px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; cursor: pointer;';
  button.onclick = press;
  const said = document.createElement('span');
  said.className = 'visually-hidden'; said.setAttribute('role', 'status'); said.setAttribute('aria-live', 'polite');
  box.append(button, said);
  m.getContainer().append(box);
  return { box, button, said, tx };
}

export async function setBalloons(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).balloons;
  if (!look.enabled) { drop(m); return; }
  const has = states.get(m);
  if (has) { has.layer.setLook(look); if (!m.getLayer('three:balloons')) m.addLayer(has.layer, before); return; }
  if (loading.has(m)) return;
  loading.add(m);
  try {
    const { BalloonsLayer } = await import('../three/balloons-layer');
    if (states.get(m) || !m.getStyle()) return;
    const layer = new BalloonsLayer(look);
    m.addLayer(layer, before);
    const click = (e: MapMouseEvent) => layer.launch(e.lngLat);
    m.on('click', click);
    const c = controls(m, () => { layer.launch(m.getCenter()); c.said.textContent = c.tx.said(layer.count); });
    states.set(m, { layer, click, box: c.box, button: c.button, said: c.said });
  } catch (e) { console.warn('balloons unavailable', e); } finally { loading.delete(m); }
}

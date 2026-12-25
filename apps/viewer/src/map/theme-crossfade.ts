// The theme crossfade: when the theme changes, the last frame of the old look is copied to a canvas over the map and
// fades out once the new look has drawn, instead of the map jumping from one to the other. Live only (the export
// draws its own frames); off with 0 seconds or under reduced motion.
import type { Map as MLMap } from 'maplibre-gl';

/** Copies the map as it is now over itself and fades the copy out over `seconds` once the map is idle again. Call it
 *  before the new theme is applied (a layout effect): `redraw` renders the old look at once, so the WebGL buffer can
 *  be read in the same task without preserveDrawingBuffer. */
export function crossfadeTheme(m: MLMap, seconds: number) {
  if (!(seconds > 0)) return;
  const src = m.getCanvas();
  if (!src.width || !src.height) return;
  const copy = document.createElement('canvas');
  copy.width = src.width; copy.height = src.height;
  try { m.redraw(); copy.getContext('2d')?.drawImage(src, 0, 0); } catch { return; }
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '1', transition: `opacity ${seconds}s ease-in-out` });
  m.getContainer().querySelector('.od-crossfade')?.remove();
  copy.className = 'od-crossfade';
  m.getCanvasContainer().insertAdjacentElement('afterend', copy);
  let gone = false;
  const fade = () => {
    if (gone) return;
    gone = true;
    window.clearTimeout(cap);
    copy.style.opacity = '0';
    window.setTimeout(() => copy.remove(), seconds * 1000 + 100);
  };
  // Wait a moment so the new style is on its way (an idle before it would fade to the old look), then for the map to
  // settle; 3 s at most, so a slow tile never keeps the old frame up.
  window.setTimeout(() => m.once('idle', fade), 150);
  const cap = window.setTimeout(fade, 3000);
}

// Saved viewpoints: a viewer's own camera views of a place, kept in this browser only (a convenience, not
// data: a private window or cleared storage starts empty). Up to eight per place, the newest last.
import type { Camera } from './types';

export const MAX_VIEWS = 8;
const key = (place: string) => `od:views:${place}`;

export function loadViews(place: string): Camera[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(place)) ?? '[]');
    return Array.isArray(v) ? v.filter((c) => c && typeof c.lng === 'number' && typeof c.lat === 'number' && typeof c.zoom === 'number').slice(-MAX_VIEWS) : [];
  } catch { return []; }
}

export function storeViews(place: string, views: Camera[]) {
  try { localStorage.setItem(key(place), JSON.stringify(views.slice(-MAX_VIEWS))); } catch { /* storage off: the views live for this visit */ }
}

/** The list with this camera added (rounded; the oldest dropped past the limit, a repeat of the last one ignored). */
export function withView(views: Camera[], cam: Camera): Camera[] {
  const r = { lng: +cam.lng.toFixed(5), lat: +cam.lat.toFixed(5), zoom: +cam.zoom.toFixed(2), bearing: Math.round(cam.bearing), pitch: Math.round(cam.pitch) };
  const last = views[views.length - 1];
  if (last && JSON.stringify(last) === JSON.stringify(r)) return views;
  return [...views, r].slice(-MAX_VIEWS);
}

// The activity pictograms as map images `act-<kind>`: a Lucide icon (lucide-react, ISC) in white on a neutral dark
// disc with a white ring, 2x for sharpness; one set, monochrome, so the trails keep the color.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Map as MLMap } from 'maplibre-gl';
import { Binoculars, Bike, CableCar, Castle, Droplet, Droplets, Flag, Footprints, House, Landmark, Lamp, Link, Mountain, Sailboat, Tent, Trees, Triangle, Wind } from 'lucide-react';

const ICONS: Record<string, typeof Footprints> = {
  hike: Footprints, climb: Mountain, cave: Lamp, castle: Castle, viewpoint: Binoculars, hut: House, camp: Tent, waterfall: Droplets,
  reserve: Trees, peak: Triangle, spring: Droplet, museum: Landmark, monument: Flag, paraglide: Wind, ski: CableCar, lake: Sailboat, bike: Bike, ferrata: Link,
};
const SIZE = 52;

function load(svg: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
}

export async function ensureActivityIcons(m: MLMap): Promise<void> {
  for (const [kind, Icon] of Object.entries(ICONS)) {
    const id = `act-${kind}`;
    if (m.hasImage(id)) continue;
    const svg = renderToStaticMarkup(createElement(Icon, { color: '#ffffff', size: 28, strokeWidth: 2.2, xmlns: 'http://www.w3.org/2000/svg' } as never));
    const im = await load(svg).catch(() => null);
    const c = document.createElement('canvas'); c.width = SIZE; c.height = SIZE;
    const g = c.getContext('2d')!;
    g.fillStyle = '#3d4650'; g.beginPath(); g.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
    if (im) g.drawImage(im, (SIZE - 28) / 2, (SIZE - 28) / 2, 28, 28);
    if (!m.hasImage(id)) m.addImage(id, g.getImageData(0, 0, SIZE, SIZE), { pixelRatio: 2 });
  }
}

export async function ensurePhotoBubbles(m: MLMap, url: string): Promise<void> {
  const fc = await fetch(url).then((r) => r.json()).catch(() => null) as { features: { properties: { id: string; photo: string } }[] } | null;
  for (const f of fc?.features ?? []) {
    const id = `photo-${f.properties.id}`;
    if (m.hasImage(id)) continue;
    const im = await new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url.replace(/[^/]+$/, '') + f.properties.photo.split('/').slice(-2).join('/'); });
    if (!im) continue;
    const D = 120, STEM = 140, W = D + 8, H = D + 8 + STEM;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.strokeStyle = '#ccc'; g.lineWidth = 4; g.beginPath(); g.moveTo(W / 2, D + 4); g.lineTo(W / 2, H - 4); g.stroke();
    g.fillStyle = '#ccc'; g.beginPath(); g.arc(W / 2, H - 5, 5, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.arc(W / 2, D / 2 + 4, D / 2, 0, Math.PI * 2); g.clip(); g.drawImage(im, 4, 4, D, D); g.restore();
    g.strokeStyle = '#ccc'; g.lineWidth = 4; g.beginPath(); g.arc(W / 2, D / 2 + 4, D / 2, 0, Math.PI * 2); g.stroke();
    if (!m.hasImage(id)) m.addImage(id, g.getImageData(0, 0, W, H), { pixelRatio: 2 });
  }
}

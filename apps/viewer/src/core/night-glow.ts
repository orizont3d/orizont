// The relative night light of a place, read in the browser from NASA's Black Marble 2016 tiles (GIBS, CORS open):
// the same 5 x 5 pixel patch at zoom 7 the pipeline samples for the region's cells (pipeline/sources/region_reach.py).

export const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png';

/** The relative night glow (0..1) of a 5 x 5 pixel patch of Black Marble 2016 at zoom 7 around a point. */
export function readGlow(lng: number, lat: number): Promise<number | null> {
  const z = 7, n = 2 ** z;
  const fx = (lng + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n;
  const x = Math.floor(fx), y = Math.floor(fy), px = Math.min(255, Math.floor((fx - x) * 256)), py = Math.min(255, Math.floor((fy - y) * 256));
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(Math.max(0, px - 2), Math.max(0, py - 2), 5, 5).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        resolve(sum / (d.length / 4));
      } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = GIBS.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
  });
}


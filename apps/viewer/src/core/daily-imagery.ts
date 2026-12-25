// G10, daily imagery (GLOBAL-VIEW F2): NASA GIBS MODIS Terra true color as raster tiles the map pulls itself (no proxy,
// no key; CORS open). The day asked is the last complete UTC day: the current day is mostly empty in the world's west.
// A day without imagery shows as empty tiles, which live-status reports as no data (never an older day in its place).
export const DAILY_IMAGERY_LAYER = 'MODIS_Terra_CorrectedReflectance_TrueColor';
export const DAILY_IMAGERY_MAX_ZOOM = 9;

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** The UTC day to ask for: the day before `now`, or the UTC day of a past moment. */
export function imageryDay(at: Date | null, now: Date): string {
  return at ? ymd(at) : ymd(new Date(now.getTime() - 86400000));
}

/** The XYZ template MapLibre reads (GIBS orders the path as {z}/{y}/{x}). */
export function dailyImageryTiles(day: string): string {
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${DAILY_IMAGERY_LAYER}/default/${day}/GoogleMapsCompatible_Level${DAILY_IMAGERY_MAX_ZOOM}/{z}/{y}/{x}.jpg`;
}

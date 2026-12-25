// Lng / lat to metres and back around an origin (flat earth). A leaf: no imports from the repo.
export type LngLat = [number, number];

export const M_LAT = 111_320;
const rad = Math.PI / 180;
export const mLng = (lat: number) => M_LAT * Math.cos(lat * rad);

/** Lng / lat to metres east / north of `origin` (flat earth: right to a part in a thousand over a few kilometres). */
export const toMetres = (origin: LngLat, p: LngLat): [number, number] => [(p[0] - origin[0]) * mLng(origin[1]), (p[1] - origin[1]) * M_LAT];
export const fromMetres = (origin: LngLat, m: [number, number]): LngLat => [origin[0] + m[0] / mLng(origin[1]), origin[1] + m[1] / M_LAT];

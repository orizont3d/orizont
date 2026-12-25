// Types for the vendored h3-js 4.1.0 (the parts this app uses). h3-js.es.js sha256
// bcf736c523f78c0e6edd0639143f9273823d714ca4a6dd639934a2f35a4b342b, checked by apps/viewer/src/privacy/public-position.test.ts.
export function latLngToCell(lat: number, lng: number, res: number): string;
/** With formatAsGeoJson true: [lng, lat] pairs, the ring closed. */
export function cellToBoundary(h3Index: string, formatAsGeoJson?: boolean): [number, number][];
export function cellToLatLng(h3Index: string): [number, number];
export function getResolution(h3Index: string): number;
export function isValidCell(h3Index: string): boolean;

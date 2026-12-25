// The check reads the same VITE_VITALS_URL from its environment: set = the sender must be there, toward that URL;
// unset = no sender, no endpoint anywhere in the build. Used by check-public-dist.mjs.

export const VITALS_ENDPOINTS = ['https://vitals.maptheclouds.com/'];
const HOST = /https:\/\/vitals(?:-staging)?\.maptheclouds\.com\/?/g;
/** What only the sender's code carries once minified: its kill switch and the beacon call. */
const isSender = (js) => js.includes('vitals-off') && js.includes('sendBeacon');

/** `files`: path inside the build -> text, for every .js file plus `_headers`. `expected`: VITE_VITALS_URL of the
 *  build, or empty. Returns the sender's files, the endpoints found and the problems (none = PASS). */
export function vitalsProblems(files, expected) {
  const js = Object.entries(files).filter(([f]) => f.endsWith('.js'));
  const sender = js.filter(([, t]) => isSender(t)).map(([f]) => f).sort();
  const found = [...new Set(js.flatMap(([, t]) => t.match(HOST) ?? []).map((u) => (u.endsWith('/') ? u : `${u}/`)))].sort();
  const want = expected ? (expected.endsWith('/') ? expected : `${expected}/`) : '';
  const problems = [];
  if (!want) {
    if (sender.length) problems.push(`the sender is in the build without VITE_VITALS_URL: ${sender.join(', ')}`);
    if (found.length) problems.push(`an endpoint is in the build without VITE_VITALS_URL: ${found.join(', ')}`);
  } else {
    if (!VITALS_ENDPOINTS.includes(want)) problems.push(`VITE_VITALS_URL is not one of the known endpoints: ${want}`);
    if (!sender.length) problems.push('VITE_VITALS_URL is set but the sender is not in the build');
    if (found.join() !== want) problems.push(`the build points at ${found.join(', ') || 'no endpoint'}, not ${want}`);
    const csp = /connect-src ([^;\n]+)/.exec(files._headers ?? '')?.[1]?.split(' ') ?? [];
    if (!csp.includes(want.replace(/\/$/, ''))) problems.push(`${want.replace(/\/$/, '')} is not in _headers connect-src`);
  }
  return { sender, found, problems };
}

// "Remix this": the look changed in the Tune panel, carried in the link (`look=`, base64url JSON), so a view with its
// tuning can be shared and reopened. Only the fx, palette, ui and sky parts are taken from a link (never the basemap
// overrides, whose matches are regular expressions), each value a plain JSON value; anything else is dropped.
const KEYS = ['fx', 'palette', 'ui', 'sky'] as const;
const MAX = 6000;

const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

export function encodeLook(look: Record<string, unknown>): string {
  const kept = Object.fromEntries(KEYS.filter((k) => look[k] && typeof look[k] === 'object').map((k) => [k, look[k]]));
  return Object.keys(kept).length ? b64url(JSON.stringify(kept)) : '';
}

export function decodeLook(s: string | null): Record<string, unknown> | null {
  if (!s || s.length > MAX) return null;
  try {
    const v = JSON.parse(unb64url(s)) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const out = Object.fromEntries(KEYS.filter((k) => (v as Record<string, unknown>)[k] && typeof (v as Record<string, unknown>)[k] === 'object' && !Array.isArray((v as Record<string, unknown>)[k])).map((k) => [k, (v as Record<string, unknown>)[k]]));
    return Object.keys(out).length ? out : null;
  } catch { return null; }
}

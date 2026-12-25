// The manifest lists, per layer, the files as built with the first 16 hex characters of their SHA-256 (pipeline/verify.py
// checks them before anything is published). This is the same check in the viewer: a file whose bytes do not match is
// reported as "unavailable: <reason>" so the layer is left out instead of drawing something else than the data that was
// verified. SHA-256 through Web Crypto (a standard; nothing of our own). The digest length (16) is the pipeline's.
export const DIGEST_LENGTH = 16;

export type DigestCheck = { ok: true } | { ok: false; reason: 'changed' | 'no-crypto' | 'bad-digest' };

const HEX = /^[0-9a-f]+$/;

export async function digestOf(bytes: ArrayBuffer | Uint8Array, length = DIGEST_LENGTH): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const out = new Uint8Array(await subtle.digest('SHA-256', view as unknown as BufferSource));
  return Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, length);
}

/** Does the file match the digest the manifest wrote? Without Web Crypto (an insecure page) the check is not made and says so. */
export async function checkDigest(bytes: ArrayBuffer | Uint8Array, expected: string | undefined): Promise<DigestCheck> {
  if (!expected || !HEX.test(expected.toLowerCase())) return { ok: false, reason: 'bad-digest' };
  const got = await digestOf(bytes, expected.length);
  if (got === null) return { ok: false, reason: 'no-crypto' };
  return got === expected.toLowerCase() ? { ok: true } : { ok: false, reason: 'changed' };
}

/** What the layer's card says when the check fails: a reason, never an empty drawing. */
export function unavailableText(check: DigestCheck, lang: 'ro' | 'en'): string | null {
  if (check.ok) return null;
  const en = { changed: 'the file changed since the data was checked', 'no-crypto': 'this page cannot check the file', 'bad-digest': 'the manifest has no usable digest for the file' }[check.reason];
  const ro = { changed: 'fișierul s-a schimbat de la verificarea datelor', 'no-crypto': 'această pagină nu poate verifica fișierul', 'bad-digest': 'manifestul nu are o amprentă utilizabilă pentru fișier' }[check.reason];
  return lang === 'ro' ? `Strat indisponibil: ${ro}` : `Layer unavailable: ${en}`;
}

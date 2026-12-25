import type { CrsInfo, Format } from './types';

export interface UserSource {
  id: string;
  provider: 'user';
  tier: 'U';
  name: string;
  /** Declared by the person; the app never verifies it. */
  licence: string;
  licenceDeclaredByUser: true;
  /** ISO date of the load. */
  date: string;
  origin: { kind: 'file' | 'url'; ref: string };
  format: Format;
  crs: CrsInfo;
  features: number;
  /** SHA-256 of the bytes: a chain that uses the layer can say "the data changed" (the study, sect. 7). */
  contentHash: string;
  attribution: string;
  verified: false;
}

export const ATTRIBUTION = 'User-provided data, not verified';

export async function sha256Hex(b: ArrayBuffer | Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return '';
  const d = await subtle.digest('SHA-256', b as ArrayBuffer);
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function makeSource(p: { name: string; licence: string; origin: UserSource['origin']; format: Format; crs: CrsInfo; features: number; contentHash: string; now?: Date }): UserSource {
  const date = (p.now ?? new Date()).toISOString();
  return {
    id: `user:${(p.contentHash || date).slice(0, 12)}`, provider: 'user', tier: 'U', name: p.name, licence: p.licence, licenceDeclaredByUser: true, date,
    origin: p.origin, format: p.format, crs: p.crs, features: p.features, contentHash: p.contentHash, attribution: ATTRIBUTION, verified: false,
  };
}

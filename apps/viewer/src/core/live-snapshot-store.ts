// Where the recorded snapshots live: stories/snapshots/<name>.json, bundled with the app (a lazy chunk each), so playing
// one is a file of the app itself and never a call to a live service.
import { privateModule } from './private-slots';

const files = import.meta.glob<unknown>('../../../../stories/snapshots/*.json', { import: 'default' });
export const snapshotNames = (): string[] => Object.keys(files).map((p) => p.split('/').pop()!.replace(/\.json$/, ''));
export const bundledSnapshot = async (name: string): Promise<unknown | null> => {
  const key = Object.keys(files).find((p) => p.endsWith(`/${name}.json`));
  if (key) return files[key]();
  // The readings of the private templates, in every build except the public one.
  if (import.meta.env.VITE_PUBLIC === '1') return null;
  const priv = (await privateModule('privateContent'))?.privateSnapshotFiles;
  if (!priv) return null;
  const pk = Object.keys(priv).find((p) => p.endsWith(`/${name}.json`));
  return pk ? priv[pk]() : null;
};

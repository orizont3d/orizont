// The start globe's textures, loaded once per page and kept (as the loader cache of the first version did): a second
// visit to the start, or the ending's still after it, finds them in at once. Each renderer uploads them on its own.
import { Texture, TextureLoader } from "three";

const cache = new Map<string, Promise<Texture>>();
const loader = new TextureLoader();

export function loadTexture(url: string): Promise<Texture> {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url);
    cache.set(url, p);
    // A failed load is tried again next time, not remembered.
    p.catch(() => cache.delete(url));
  }
  return p;
}

// Real thumbnails of the first frame (stories/thumbs/<id>.webp, made by `npm run thumbs`), by story id; a story without
// one draws its minimap instead.
const files = import.meta.glob<string>('../../../../stories/thumbs/*.webp', { eager: true, import: 'default', query: '?url' });
export const thumbs: Record<string, string> = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.webp$/, ''), url]));

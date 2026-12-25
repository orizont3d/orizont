// The storyboard's stills (stories/thumbs/steps/<id>/<n>-start-16x9.webp, made by `npm run thumbs -- --steps`), keyed `<id>/<n>`.
const files = import.meta.glob<string>('../../../../stories/thumbs/steps/*/*-start-16x9.webp', { eager: true, import: 'default', query: '?url' });
export const stills: Record<string, string> = Object.fromEntries(Object.entries(files).map(([path, url]) => {
  const [, id, file] = /steps\/([^/]+)\/(\d+)-start-16x9\.webp$/.exec(path) ?? [];
  return [`${id}/${file}`, url];
}));

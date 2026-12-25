// The story scene's content module (`virtual:scene-content`, read by packages/story-scene/src/scene/host.tsx, the Map
// Stories examples' scene engine as is). The examples' scene build puts the published stories, the places, the themes
// and the modules into it (their engine carries its own content); the app has all of them loaded already
// (core/load-content.ts), so here it is empty and the scene reads the app's own content.
const ID = 'virtual:scene-content', RESOLVED = '\0virtual:scene-content';

export function sceneContent(): { name: string; enforce: 'pre'; resolveId(id: string): string | null; load(id: string): string | null } {
  return {
    name: 'od-scene-content',
    enforce: 'pre',
    resolveId: (id) => (id === ID ? RESOLVED : null),
    load: (id) => (id === RESOLVED ? 'export default { stories: {}, themes: {}, places: {}, modules: {} };' : null),
  };
}

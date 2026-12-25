// A dev build's link to every step of a story, the Story-only ones too (the steps the Video leaves out, hidden until
// each is checked: @orizont3d/maplibre-story/layout/story-settings.js), so each can be checked in place. Never in a
// public build: every caller asks `import.meta.env.VITE_PUBLIC !== '1' && ...`, so the public bundle holds none of it
// (check:public, scripts/check-public-steps.mjs, fails on the flag's name in it).
export const ALL_STEPS = 'all-steps';

/** Whether the link asks for every step (`?all-steps=1`). */
export function allStepsAsked(search: string): boolean {
  return new URLSearchParams(search).get(ALL_STEPS) === '1';
}

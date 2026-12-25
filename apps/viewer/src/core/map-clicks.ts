// A story with `mapClicks: "story"` turns the map's own clicks off (picking a building, its card, a module's view by
// click) while it is open; only what the story asks for answers.
let on = true;
export const defaultClicksOn = () => on;
export const setDefaultClicks = (v: boolean) => { on = v; };

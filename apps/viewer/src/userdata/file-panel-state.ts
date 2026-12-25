// Whether the "Your data" dialog is open: a tiny store, so the "..." menu (in the top bar) opens what the map overlay
// shows without a prop through the app. The layers themselves are in registry.ts (memory only).
type Listener = () => void;
let open = false;
const listeners = new Set<Listener>();
const set = (v: boolean) => { if (open !== v) { open = v; listeners.forEach((l) => l()); } };

export const filePanelOpen = () => open;
export const subscribeFilePanel = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const openFilePanel = () => set(true);
export const closeFilePanel = () => set(false);

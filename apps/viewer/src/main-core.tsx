// The entry of Orizont: the content (themes, stories, places, layers) loads as one chunk, then the viewer
// renders. First, the registration of the pieces an app built on Core adds (core/private-slots.ts): the part of Core,
// not the full app's panels and tools; in this repository's public build, and in the public repository, an empty
// module.
import 'virtual:od-private-core';
import { privateReady } from './core/private-slots';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import AppCore from './AppCore';
import { takeDataFail, takeError } from './core/errors';
import { seenOf } from './core/error-code';
import { reloadAfterUpdate } from './core/chunk-error';
import { onDataUnavailable } from '@orizont3d/data/get-data';
import { loadContent } from './core/load-content';
import { stillChosen } from './core/motion';
import { ErrorBoundary } from './ui/ErrorBoundary';
privateReady();

// Errors nobody caught are kept for the notice over the map (core/errors.ts), never sent anywhere. What the
// visitor sees is a sentence and a reference code computed from the same fields as the report.
window.addEventListener('error', (e) => takeError(seenOf(e), Date.now()));
window.addEventListener('unhandledrejection', (e) => takeError(seenOf(e), Date.now()));
// A part of the code a new version replaced (Vite's preload of a lazy part failed): one reload, guarded, no
// message (core/chunk-error.ts); when the guard says no, the error goes on to the notice or the boundary's card.
window.addEventListener('vite:preloadError', (e) => { if (reloadAfterUpdate()) e.preventDefault(); });
// A data file on the launch path that did not arrive (@orizont3d/data/get-data) is said in the same notice.
// Reported in a build that reports; a layer's file (`background`) never in the notice.
onDataUnavailable((f) => takeDataFail(f, Date.now()));
if (stillChosen()) document.documentElement.classList.add('still');

void loadContent().then(() => {
  createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><AppCore /></ErrorBoundary></StrictMode>);
});

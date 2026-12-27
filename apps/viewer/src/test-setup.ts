// Every test sees the themes and the stories, as the app does after loadContent (main.tsx). And the private pieces
// registered first, as the app's entry does (core/private-slots.ts): the tests of the full app run with every panel,
// tool and effect it has (in the public repository the module is empty).
import 'virtual:od-private';
import { privateReady } from '@orizont3d/viewer/core/private-slots';
import { loadContent } from '@orizont3d/viewer/core/load-content';

privateReady();
await loadContent();

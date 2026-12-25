import { viewerBus as sharedViewerBus } from '@orizont3d/core/commands/shared';

// The same bus as core/commands/shared.ts, so the page keeps one history.
export const viewerBus = sharedViewerBus();

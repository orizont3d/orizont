// The build-time switch of the story-step probe (app/step-probe.ts): true only when the build runs with OD_STEP_STATE=1
// (vite.config.ts `define`), so every other build drops the probe as dead code.
declare const __OD_STEP_STATE__: boolean;

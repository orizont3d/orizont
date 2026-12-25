import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "ortofoto",
  level: "complete",
  inputs: {
    sources: [
      { id: "ortho", required: true },
      { id: "terrain", required: true }
    ],
    manifest: ["ortho"],
    fx: ["imagery"]
  },
  outputs: {
    layers: ["ortofoto"],
    legend: 1
  }
});

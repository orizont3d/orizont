import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "contururi-cartiere",
  level: "complete",
  inputs: {
    sources: [
      { id: "districts", required: true }
    ],
    manifest: ["districts"]
  },
  outputs: {
    layers: ["contururi-cartiere"],
    legend: 1
  }
});

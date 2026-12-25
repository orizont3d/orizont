import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros-flori",
  level: "complete",
  inputs: {
    sources: [
      { id: "smells", required: true, fields: ["family", "how", "intensity", "profile"] }
    ],
    manifest: ["smells"]
  },
  outputs: {
    layers: ["miros-flori"],
    legend: 2
  }
});

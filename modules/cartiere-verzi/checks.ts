import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "cartiere-verzi",
  level: "complete",
  inputs: {
    sources: [
      { id: "green-districts", required: true }
    ],
    manifest: ["green-districts"]
  },
  outputs: {
    layers: ["cartiere-limite"],
    legend: 1
  }
});

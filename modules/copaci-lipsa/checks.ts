import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "copaci-lipsa",
  level: "complete",
  inputs: {
    sources: [
      { id: "missing-trees", required: true, fields: ["cls"] }
    ],
    manifest: ["missing-trees"]
  },
  outputs: {
    layers: ["copaci-lipsa-casing", "copaci-lipsa"],
    legend: 3
  }
});

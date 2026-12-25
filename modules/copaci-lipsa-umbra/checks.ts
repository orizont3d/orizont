import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "copaci-lipsa-umbra",
  level: "complete",
  inputs: {
    sources: [
      { id: "missing-trees", required: true, fields: ["low"] }
    ],
    manifest: ["missing-trees"]
  },
  outputs: {
    layers: ["copaci-lipsa-umbra"],
    legend: 2
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "ape",
  level: "complete",
  inputs: {
    sources: [
      { id: "water", required: true, fields: ["hidden", "kind", "name"] }
    ],
    manifest: ["water"],
    fx: ["water", "waterLabels"]
  },
  outputs: {
    layers: ["ape-lacuri", "ape-halo", "ape", "ape-ascunse", "ape-nume"],
    legend: 3
  }
});

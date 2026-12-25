import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "paine-ursus",
  level: "complete",
  inputs: {
    sources: [
      { id: "smells", required: true, fields: ["family"] }
    ],
    manifest: ["smells"]
  },
  outputs: {
    layers: ["paine-ursus-halo", "paine-ursus"],
    legend: 3
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "nume-inzel",
  level: "complete",
  inputs: {
    sources: [
      { id: "rivers", required: true, fields: ["id"] }
    ],
    manifest: ["rivers"]
  },
  outputs: {
    layers: ["nume-inzel"],
    legend: 0
  }
});

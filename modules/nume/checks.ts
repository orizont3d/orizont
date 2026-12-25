import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "nume",
  level: "complete",
  inputs: {
    sources: [
      { id: "names", required: true, fields: ["de", "hu", "kind", "name", "old"] }
    ],
    manifest: ["names"]
  },
  outputs: {
    layers: ["nume-strazi", "nume-locuri"],
    legend: 1
  }
});

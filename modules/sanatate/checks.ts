import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "sanatate",
  level: "complete",
  inputs: {
    sources: [
      { id: "services", required: true, fields: ["cat", "kind", "name"] }
    ],
    manifest: ["services"]
  },
  outputs: {
    layers: ["sanatate-zone", "sanatate", "sanatate-nume"],
    legend: 4
  }
});

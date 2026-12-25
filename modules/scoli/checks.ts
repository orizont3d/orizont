import { defineChecks } from '@opencity/viewer/core/module-checks.ts';

export default defineChecks({
  module: "scoli",
  level: "complete",
  inputs: {
    sources: [
      { id: "services", required: true, fields: ["cat", "kind", "name"] }
    ],
    manifest: ["services"]
  },
  outputs: {
    layers: ["scoli-zone", "scoli", "scoli-nume"],
    legend: 3
  }
});

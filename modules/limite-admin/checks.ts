import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "limite-admin",
  level: "complete",
  inputs: {
    sources: [
      { id: "tour-admin", required: true, fields: ["kind"] }
    ],
    manifest: ["tour-admin"]
  },
  outputs: {
    layers: ["limite-judet"],
    legend: 1
  }
});

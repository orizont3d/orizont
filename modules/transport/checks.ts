import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "transport",
  level: "complete",
  inputs: {
    sources: [
      { id: "transit", required: true, fields: ["colour", "mode"] }
    ],
    manifest: ["transit"]
  },
  outputs: {
    layers: ["transport-halo", "transport-casing", "transport", "transport-statii"],
    legend: 7
  }
});

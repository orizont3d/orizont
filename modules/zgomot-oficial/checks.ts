import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "zgomot-oficial",
  level: "complete",
  inputs: {
    sources: [
      { id: "noise-pa", required: true, fields: ["db", "period"] }
    ],
    manifest: ["noise-pa"]
  },
  outputs: {
    layers: ["zgomot-oficial"],
    legend: 7
  }
});

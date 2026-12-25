import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "zgomot-acord",
  level: "complete",
  inputs: {
    sources: [
      { id: "noise-agree", required: true, fields: ["cat"] }
    ],
    manifest: ["noise-agree"]
  },
  outputs: {
    layers: ["zgomot-acord", "zgomot-acord-oficial", "zgomot-acord-noi"],
    legend: 4
  }
});

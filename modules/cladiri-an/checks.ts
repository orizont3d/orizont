import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "cladiri-an",
  level: "complete",
  inputs: {
    sources: [
      { id: "buildings", required: true, fields: ["year"] }
    ],
    manifest: ["buildings"]
  },
  outputs: {
    layers: ["cladiri-an"],
    legend: 6
  }
});

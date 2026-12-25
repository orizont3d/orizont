import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "frecventa",
  level: "complete",
  inputs: {
    sources: [
      { id: "segments", required: true, fields: ["tph"] }
    ],
    manifest: ["segments"]
  },
  outputs: {
    layers: ["frecventa"],
    legend: 2
  }
});

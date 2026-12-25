import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "viata-deschis",
  level: "complete",
  inputs: {
    sources: [
      { id: "species-hex-a", required: true, fields: ["alien_n", "group", "n", "species"] }
    ],
    manifest: ["species-hex-a"]
  },
  outputs: {
    layers: ["viata-deschis"],
    legend: 4
  }
});

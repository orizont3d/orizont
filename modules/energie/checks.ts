import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "energie",
  level: "complete",
  inputs: {
    sources: [
      { id: "power", required: true, fields: ["kind", "source"] },
      { id: "buildings", required: true, fields: ["fp_ha", "h", "roof"] }
    ],
    manifest: ["power"]
  },
  outputs: {
    layers: ["energie-acoperisuri", "energie-halo", "energie", "energie-noduri"],
    legend: 3
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "servicii",
  level: "complete",
  inputs: {
    sources: [
      { id: "pois", required: true, fields: ["culture", "education", "food", "group", "health", "market", "public", "shop", "sport"] },
      { id: "knots", required: false, fields: ["dominant", "lead", "n", "name", "stable"] }
    ],
    manifest: ["pois"],
    fx: ["heat", "serviceRings"]
  },
  outputs: {
    layers: ["servicii-noduri", "servicii-noduri-linie", "servicii-noduri-nestabil", "servicii-cluster", "servicii-inel", "servicii", "servicii-noduri-nume"],
    legend: 10
  }
});

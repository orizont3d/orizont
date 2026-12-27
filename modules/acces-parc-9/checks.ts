import { defineChecks } from '@orizont3d/viewer/core/module-checks.ts';

export default defineChecks({
  module: "acces-parc-9",
  level: "complete",
  inputs: {
    sources: [
      { id: "park-access", required: true, fields: ["density_km2", "pop", "res", "walk_pct"] }
    ],
    manifest: ["park-access"]
  },
  outputs: {
    layers: ["acces-parc-9"],
    legend: 4
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "cladiri-3d",
  level: "complete",
  inputs: {
    sources: [
      { id: "buildings", required: true, fields: ["base", "colour", "h", "parts", "roof", "roof_h", "roof_src"] },
      { id: "building-parts", required: false, fields: ["base", "colour", "h", "roof", "roof_h", "roof_src"] }
    ],
    manifest: ["buildings"],
    fx: ["extrusion", "ghost", "ink", "maquettes", "roofs", "seen"]
  },
  outputs: {
    layers: ["cladiri-3d"],
    legend: 2
  }
});

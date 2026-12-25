import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "hexagoane",
  level: "complete",
  inputs: {
    sources: [
      { id: "hex", required: true, fields: ["buildings", "pois", "total", "trees"] }
    ],
    manifest: ["hex"],
    fx: ["extrusion", "hex"]
  },
  outputs: {
    layers: ["hexagoane"],
    legend: 4
  }
});

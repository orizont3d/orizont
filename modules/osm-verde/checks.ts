import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "osm-verde",
  level: "complete",
  inputs: {
    sources: [
      { id: "green", required: true, fields: ["uat"] }
    ],
    manifest: ["green"]
  },
  outputs: {
    layers: ["osm-verde-fill", "osm-verde-contur"],
    legend: 1
  }
});

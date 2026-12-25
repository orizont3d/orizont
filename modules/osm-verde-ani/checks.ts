import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "osm-verde-ani",
  level: "complete",
  inputs: {
    sources: [
      { id: "green", required: true }
    ],
    manifest: ["green"]
  },
  outputs: {
    layers: [],
    legend: 1
  }
});

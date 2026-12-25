import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "arii-in-oras",
  level: "complete",
  inputs: {
    sources: [
      { id: "protected", required: true, fields: ["in_place_ha"] },
      { id: "protected-labels", required: true, fields: ["in_place_ha", "label"] }
    ],
    manifest: ["protected"]
  },
  outputs: {
    layers: ["arii-in-oras-contur", "arii-in-oras-nume"],
    legend: 1
  }
});

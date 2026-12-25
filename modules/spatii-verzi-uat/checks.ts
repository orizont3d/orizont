import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "spatii-verzi-uat",
  level: "complete",
  inputs: {
    sources: [
      { id: "green", required: true },
      { id: "green-boundaries", required: true, fields: ["uat"] }
    ],
    manifest: ["green"]
  },
  outputs: {
    layers: ["spatii-verzi-fill", "spatii-verzi-contur", "spatii-verzi-limita", "spatii-verzi-limita-margine", "spatii-verzi-limita-floresti"],
    legend: 3
  }
});

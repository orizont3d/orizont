import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "limite-uat",
  level: "complete",
  inputs: {
    sources: [
      { id: "green", required: true },
      { id: "green-boundaries", required: true, fields: ["uat"] },
      { id: "budget-neighbors-points", required: true, fields: ["name"] }
    ],
    manifest: ["green"]
  },
  outputs: {
    layers: ["limite-uat-linie", "limite-uat-oras", "limite-uat-nume"],
    legend: 1
  }
});

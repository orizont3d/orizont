import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "limite-uat-tema",
  level: "complete",
  inputs: {
    sources: [
      { id: "green", required: true },
      { id: "green-boundaries", required: true },
      { id: "uat-shared-border", required: true }
    ],
    manifest: ["green"]
  },
  outputs: {
    layers: ["limite-uat-granita-halo", "limite-uat-granita", "limite-uat-tema-linie"],
    legend: 0
  }
});

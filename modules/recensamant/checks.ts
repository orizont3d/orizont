import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "recensamant",
  level: "complete",
  inputs: {
    sources: [
      { id: "census-grid", required: true, fields: ["census", "gap_pct"] }
    ],
    manifest: ["census-grid"]
  },
  outputs: {
    layers: ["recensamant", "recensamant-contur"],
    legend: 3
  }
});

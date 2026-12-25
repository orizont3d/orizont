import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "bani-vecini",
  level: "complete",
  inputs: {
    sources: [
      { id: "budget-neighbors", required: true, fields: ["cls", "is_place", "no_data"] },
      { id: "budget-neighbors-points", required: true, fields: ["mean_lei_m", "name", "no_data", "value_line"] }
    ],
    manifest: ["budget-neighbors"]
  },
  outputs: {
    layers: ["bani-vecini-fill", "bani-vecini-contur", "bani-vecini-contur-gol", "bani-vecini-cerc", "bani-vecini-nume"],
    legend: 5
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "bani-orase",
  level: "complete",
  inputs: {
    sources: [
      { id: "budget-cities", required: true, fields: ["cls", "gray", "is_place", "label_en", "labeled", "mean_lei_m", "mean_per_resident", "name", "name_en", "reference", "value_line"] }
    ],
    manifest: ["budget-cities"]
  },
  outputs: {
    layers: ["bani-orase-cerc", "bani-orase-reper", "bani-orase-reper-nume", "bani-orase-nume"],
    legend: 4
  }
});

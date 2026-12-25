import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "copaci",
  level: "complete",
  inputs: {
    sources: [
      { id: "trees", required: true, fields: ["dbh", "src"] },
      { id: "trees-groups", required: false },
      { id: "trees-canopy", required: false, fields: ["f", "h"] }
    ],
    manifest: ["trees"]
  },
  outputs: {
    layers: ["copaci-padure", "copaci-coroane-glow", "copaci-coroane", "copaci-glow", "copaci-halo", "copaci", "copaci-group-glow", "copaci-group-ring", "copaci-group-count"],
    legend: 1
  }
});

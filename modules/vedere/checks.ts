import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "vedere",
  level: "complete",
  inputs: {
    sources: [
      { id: "viewshed", required: true },
      { id: "terrain", required: false }
    ],
    manifest: ["viewshed"]
  },
  outputs: {
    layers: ["vedere", "vedere-contur"],
    legend: 3
  }
});

import { defineChecks } from '@opencity/viewer/core/module-checks.ts';

export default defineChecks({
  module: "batimetrie",
  level: "complete",
  inputs: {
    sources: [
      { id: "terrain", required: true }
    ],
    manifest: ["terrain"]
  },
  outputs: {
    layers: ["batimetrie"],
    legend: 3
  }
});

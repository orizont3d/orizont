import { defineChecks } from '@opencity/viewer/core/module-checks.ts';

export default defineChecks({
  module: "caldura",
  level: "complete",
  inputs: {
    sources: [
      { id: "lst", required: true }
    ],
    manifest: ["lst"]
  },
  outputs: {
    layers: ["caldura"],
    legend: 3
  }
});

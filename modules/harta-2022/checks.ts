import { defineChecks } from '@orizont3d/viewer/core/module-checks.ts';

export default defineChecks({
  module: "harta-2022",
  level: "complete",
  inputs: {
    sources: [
      { id: "historic-2022", required: true }
    ],
    manifest: ["historic-2022"]
  },
  outputs: {
    layers: ["harta-2022"],
    legend: 1
  }
});

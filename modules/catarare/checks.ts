import { defineChecks } from '@orizont3d/viewer/core/module-checks.ts';

export default defineChecks({
  module: "catarare",
  level: "complete",
  inputs: {
    sources: [
      { id: "climbing", required: true, fields: ["routes", "type", "zone"] }
    ],
    manifest: ["climbing"]
  },
  outputs: {
    layers: ["catarare-halou", "catarare", "catarare-zone", "catarare-nume"],
    legend: 1
  }
});

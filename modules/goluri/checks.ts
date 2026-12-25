import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "goluri",
  level: "complete",
  inputs: {
    sources: [
      { id: "reach", required: true, fields: ["k", "pop"] }
    ],
    manifest: ["reach"]
  },
  outputs: {
    layers: ["goluri"],
    legend: 3
  }
});

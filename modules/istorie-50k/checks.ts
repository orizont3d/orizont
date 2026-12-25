import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "istorie-50k",
  level: "complete",
  inputs: {
    sources: [
      { id: "historic-s-50k", required: true }
    ],
    manifest: ["historic-s-50k"]
  },
  outputs: {
    layers: ["istorie-50k"],
    legend: 1
  }
});

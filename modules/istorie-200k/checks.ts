import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "istorie-200k",
  level: "complete",
  inputs: {
    sources: [
      { id: "historic-s-200k", required: true }
    ],
    manifest: ["historic-s-200k"]
  },
  outputs: {
    layers: ["istorie-200k"],
    legend: 1
  }
});

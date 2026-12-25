import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "istorie",
  level: "complete",
  inputs: {
    sources: [
      { id: "historic", required: true }
    ],
    manifest: ["historic"]
  },
  outputs: {
    layers: ["istorie"],
    legend: 1
  }
});

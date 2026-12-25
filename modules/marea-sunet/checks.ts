import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "marea-sunet",
  level: "complete",
  inputs: {
    sources: [
      { id: "noise", required: true }
    ],
    manifest: ["noise"]
  },
  outputs: {
    layers: ["marea-sunet"],
    legend: 7
  }
});

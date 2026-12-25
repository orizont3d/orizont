import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "relief-real",
  level: "complete",
  inputs: {
    sources: [
      { id: "terrain", required: true }
    ],
    manifest: ["terrain"]
  },
  outputs: {
    layers: ["relief-umbra"],
    legend: 1
  }
});

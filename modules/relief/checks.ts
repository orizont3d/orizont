import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "relief",
  level: "complete",
  inputs: {
    sources: [
      { id: "terrain", required: true }
    ],
    manifest: ["terrain"],
    fx: ["hillshade", "relief"]
  },
  outputs: {
    layers: ["relief-umbra"],
    legend: 1
  }
});

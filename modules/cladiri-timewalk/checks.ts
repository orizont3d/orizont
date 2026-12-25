import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "cladiri-timewalk",
  level: "complete",
  inputs: {
    sources: [
      { id: "buildings", required: true }
    ],
    manifest: ["buildings"]
  },
  outputs: {
    layers: ["cladiri-timewalk"],
    legend: 7
  }
});

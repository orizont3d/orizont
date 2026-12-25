import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "step-free-stations",
  level: "complete",
  inputs: {
    sources: [
      { id: "stations-ada", required: true, fields: ["ada", "name"] }
    ],
    manifest: ["stations-ada"]
  },
  outputs: {
    layers: ["step-free-stations", "step-free-stations-name"],
    legend: 3
  }
});

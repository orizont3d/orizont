import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "zboruri",
  level: "complete",
  inputs: {
    sources: [
      { id: "flights", required: true, fields: ["kind"] }
    ],
    manifest: ["flights"]
  },
  outputs: {
    layers: ["zboruri"],
    legend: 3
  }
});

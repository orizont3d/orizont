import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "limite-2011",
  level: "complete",
  inputs: {
    sources: [
      { id: "limite-2011", required: true }
    ],
    manifest: ["limite-2011"]
  },
  outputs: {
    layers: ["limite-2011"],
    legend: 1
  }
});

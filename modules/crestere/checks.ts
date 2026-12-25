import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "crestere",
  level: "complete",
  inputs: {
    sources: [
      { id: "growth", required: true, fields: ["epoch"] }
    ],
    manifest: ["growth"]
  },
  outputs: {
    layers: ["crestere", "crestere-nou"],
    legend: 11
  }
});

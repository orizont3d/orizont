import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros",
  level: "minimal",
  todo: "fields, manifest stats, fx, layers and legend not declared (not a launch module)",
  inputs: {
    sources: [
      { id: "smells", required: true }
    ],
    manifest: []
  },
  outputs: {
    layers: [],
    legend: 0
  }
});

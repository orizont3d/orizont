import { defineChecks } from '@orizont3d/viewer/core/module-checks.ts';

export default defineChecks({
  module: "acoperire",
  level: "minimal",
  todo: "fields, manifest stats, fx, layers and legend not declared (not a launch module)",
  inputs: {
    sources: [
      { id: "landcover", required: true }
    ],
    manifest: []
  },
  outputs: {
    layers: [],
    legend: 0
  }
});

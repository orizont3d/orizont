import { defineChecks } from '@orizont3d/viewer/core/module-checks.ts';

export default defineChecks({
  module: "hazarde",
  level: "minimal",
  todo: "fields, manifest stats, fx, layers and legend not declared (not a launch module)",
  inputs: {
    sources: [
      { id: "quake", required: true },
      { id: "quake-points", required: false }
    ],
    manifest: []
  },
  outputs: {
    layers: [],
    legend: 0
  }
});

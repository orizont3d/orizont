import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros-goluri",
  level: "complete",
  inputs: {
    sources: [
      { id: "smell-green", required: true, fields: ["kind", "name"] }
    ],
    manifest: ["smell-green"]
  },
  outputs: {
    layers: ["miros-goluri-gol", "miros-goluri-padure", "miros-goluri-nume"],
    legend: 2
  }
});

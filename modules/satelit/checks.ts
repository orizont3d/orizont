import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "satelit",
  level: "complete",
  inputs: {
    sources: [
      { id: "s2", required: true },
      { id: "terrain", required: true }
    ],
    manifest: ["s2"],
    fx: ["imagery"]
  },
  outputs: {
    layers: ["satelit"],
    legend: 1
  }
});

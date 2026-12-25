import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "zgomot",
  level: "complete",
  inputs: {
    sources: [
      { id: "noise", required: true, fields: ["db"] }
    ],
    manifest: ["noise"]
  },
  outputs: {
    layers: ["zgomot-halo", "zgomot"],
    legend: 7
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "zgomot-benzi",
  level: "complete",
  inputs: {
    sources: [
      { id: "noise-bands", required: true, fields: ["db"] }
    ],
    manifest: ["noise-bands"]
  },
  outputs: {
    layers: ["zgomot-benzi"],
    legend: 6
  }
});

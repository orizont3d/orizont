import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "activitati",
  level: "complete",
  inputs: {
    sources: [
      { id: "activities", required: true, fields: ["kind", "name"] }
    ],
    manifest: ["activities"]
  },
  outputs: {
    layers: ["activitati", "activitati-trasee"],
    legend: 1
  }
});

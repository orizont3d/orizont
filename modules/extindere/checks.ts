import { defineChecks } from '@opencity/viewer/core/module-checks.ts';

export default defineChecks({
  module: "extindere",
  level: "complete",
  inputs: {
    sources: [
      { id: "expansion", required: true, fields: ["epoch"] }
    ],
    manifest: ["expansion"]
  },
  outputs: {
    layers: ["extindere"],
    legend: 4
  }
});

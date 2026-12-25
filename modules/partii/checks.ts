import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "partii",
  level: "complete",
  inputs: {
    sources: [
      { id: "ski", required: true, fields: ["kind"] }
    ],
    manifest: ["ski"]
  },
  outputs: {
    layers: ["partii-casing", "partii", "partii-instalatii"],
    legend: 2
  }
});

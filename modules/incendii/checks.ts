import { defineChecks } from '@orizont3d/viewer/core/module-checks.ts';

export default defineChecks({
  module: "incendii",
  level: "complete",
  inputs: {
    sources: [
      { id: "fires", required: true, fields: ["conf", "frp", "n"] }
    ],
    manifest: ["fires"]
  },
  outputs: {
    layers: ["incendii-hex", "incendii"],
    legend: 7
  }
});

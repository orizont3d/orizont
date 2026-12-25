import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "geologie",
  level: "complete",
  inputs: {
    sources: [
      { id: "geology", required: true, fields: ["color", "label"] }
    ],
    manifest: ["geology"]
  },
  outputs: {
    layers: ["geologie", "geologie-limite", "geologie-simbol"],
    legend: 14
  }
});

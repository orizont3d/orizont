import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "cetateni",
  level: "complete",
  inputs: {
    sources: [
      { id: "petitions", required: true, fields: ["signatures", "theme"] }
    ],
    manifest: ["petitions"]
  },
  outputs: {
    layers: ["cetateni"],
    legend: 2
  }
});

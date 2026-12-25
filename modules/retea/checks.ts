import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "retea",
  level: "complete",
  inputs: {
    sources: [
      { id: "transit-schematic", required: true, fields: ["color", "offset", "station"] }
    ],
    manifest: ["transit-schematic"]
  },
  outputs: {
    layers: ["retea", "retea-statii", "retea-nume"],
    legend: 2
  }
});

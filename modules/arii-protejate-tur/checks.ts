import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "arii-protejate-tur",
  level: "complete",
  inputs: {
    sources: [
      { id: "protected-areas", required: true, fields: ["name"] }
    ],
    manifest: ["protected-areas"]
  },
  outputs: {
    layers: ["arii-linie", "arii-nume"],
    legend: 1
  }
});

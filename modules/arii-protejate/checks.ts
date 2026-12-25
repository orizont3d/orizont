import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "arii-protejate",
  level: "complete",
  inputs: {
    sources: [
      { id: "protected", required: true, fields: ["code", "kind", "name"] }
    ],
    manifest: ["protected"]
  },
  outputs: {
    layers: ["arii-protejate", "arii-protejate-n2k", "arii-protejate-contur", "arii-protejate-nume"],
    legend: 3
  }
});

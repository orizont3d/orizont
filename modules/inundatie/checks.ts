import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "inundatie",
  level: "complete",
  inputs: {
    sources: [
      { id: "flood", required: true, fields: ["level"] }
    ],
    manifest: ["flood"]
  },
  outputs: {
    layers: ["inundatie", "inundatie-margine"],
    legend: 1
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "locuri-tur",
  level: "complete",
  inputs: {
    sources: [
      { id: "tour-sights", required: true, fields: ["kind", "name", "rank"] }
    ],
    manifest: ["tour-sights"]
  },
  outputs: {
    layers: ["locuri-tur-nume"],
    legend: 1
  }
});

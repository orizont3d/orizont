import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "sectiune-chei",
  level: "complete",
  inputs: {
    sources: [
      { id: "section-chei-line", required: true, fields: ["kind", "label"] }
    ],
    manifest: ["section-chei-line"]
  },
  outputs: {
    layers: ["sectiune-chei-halo", "sectiune-chei", "sectiune-chei-capete", "sectiune-chei-litere"],
    legend: 1
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "izocrone-mers",
  level: "complete",
  inputs: {
    sources: [
      { id: "walk-iso-areas", required: true, fields: ["band"] },
      { id: "walk-iso-places", required: true, fields: ["access", "for"] }
    ],
    manifest: ["walk-iso-areas"]
  },
  outputs: {
    layers: ["izocrone-arie-3", "izocrone-arie-2", "izocrone-arie-1", "izocrone-arie-0", "izocrone-drum"],
    legend: 4
  }
});

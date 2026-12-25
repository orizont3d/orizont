import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "inundatii-oficiale",
  level: "complete",
  inputs: {
    sources: [
      { id: "flood-anar", required: true, fields: ["rp"] }
    ],
    manifest: ["flood-anar"]
  },
  outputs: {
    layers: ["inundatii-oficiale-1000", "inundatii-oficiale-100", "inundatii-oficiale-10", "inundatii-oficiale-urcare-1000", "inundatii-oficiale-urcare-100", "inundatii-oficiale-urcare-10", "inundatii-oficiale-margine-1000", "inundatii-oficiale-margine-100", "inundatii-oficiale-margine-10"],
    legend: 3
  }
});

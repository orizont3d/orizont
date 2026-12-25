import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros-depozit-toamna",
  level: "complete",
  inputs: {
    sources: [
      { id: "smell-green", required: true, fields: ["k", "kind", "name", "of", "season", "waste_autumn_pct", "waste_autumn_ratio"] }
    ],
    manifest: ["smell-green"]
  },
  outputs: {
    layers: ["miros-depozit-toamna-izo-arie", "miros-depozit-toamna-izo", "miros-depozit-toamna-roza-egal", "miros-depozit-toamna-roza", "miros-depozit-toamna-cartier", "miros-depozit-toamna-cartier-nume", "miros-depozit-toamna", "miros-depozit-toamna-nume"],
    legend: 3
  }
});

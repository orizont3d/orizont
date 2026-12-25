import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros-depozit-expusi",
  level: "complete",
  inputs: {
    sources: [
      { id: "smell-green", required: true, fields: ["k", "kind", "name", "of", "season", "waste_winter_pct", "waste_winter_ratio"] }
    ],
    manifest: ["smell-green"]
  },
  outputs: {
    layers: ["miros-depozit-expusi-izo-arie", "miros-depozit-expusi-izo", "miros-depozit-expusi-cartier", "miros-depozit-expusi-cartier-nume", "miros-depozit-expusi", "miros-depozit-expusi-nume"],
    legend: 3
  }
});

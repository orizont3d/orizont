import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros-depozit-vara",
  level: "complete",
  inputs: {
    sources: [
      { id: "smell-green", required: true, fields: ["k", "kind", "name", "of", "season", "waste_summer_pct", "waste_summer_ratio"] }
    ],
    manifest: ["smell-green"]
  },
  outputs: {
    layers: ["miros-depozit-vara-izo-arie", "miros-depozit-vara-izo", "miros-depozit-vara-roza-egal", "miros-depozit-vara-roza", "miros-depozit-vara-cartier", "miros-depozit-vara-cartier-nume", "miros-depozit-vara", "miros-depozit-vara-nume"],
    legend: 3
  }
});

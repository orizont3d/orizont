import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros-depozit-iarna",
  level: "complete",
  inputs: {
    sources: [
      { id: "smell-green", required: true, fields: ["k", "kind", "name", "of", "season", "waste_winter_pct", "waste_winter_ratio"] }
    ],
    manifest: ["smell-green"]
  },
  outputs: {
    layers: ["miros-depozit-iarna-izo-arie", "miros-depozit-iarna-izo", "miros-depozit-iarna-roza-egal", "miros-depozit-iarna-roza", "miros-depozit-iarna-cartier", "miros-depozit-iarna-cartier-nume", "miros-depozit-iarna", "miros-depozit-iarna-nume"],
    legend: 3
  }
});

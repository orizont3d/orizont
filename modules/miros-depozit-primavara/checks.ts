import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros-depozit-primavara",
  level: "complete",
  inputs: {
    sources: [
      { id: "smell-green", required: true, fields: ["k", "kind", "name", "of", "season", "waste_spring_pct", "waste_spring_ratio"] }
    ],
    manifest: ["smell-green"]
  },
  outputs: {
    layers: ["miros-depozit-primavara-izo-arie", "miros-depozit-primavara-izo", "miros-depozit-primavara-roza-egal", "miros-depozit-primavara-roza", "miros-depozit-primavara-cartier", "miros-depozit-primavara-cartier-nume", "miros-depozit-primavara", "miros-depozit-primavara-nume"],
    legend: 3
  }
});

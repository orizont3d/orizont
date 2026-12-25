import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "miros-verde",
  level: "complete",
  inputs: {
    sources: [
      { id: "smell-green", required: true, fields: ["downwind_pct", "k", "kind", "name", "of", "ratio", "season"] }
    ],
    manifest: ["smell-green"]
  },
  outputs: {
    layers: ["miros-verde-padure", "miros-verde-contur", "miros-verde-izo-arie", "miros-verde-izo", "miros-verde-roza-egal", "miros-verde-roza", "miros-verde-cartier", "miros-verde-cartier-nume", "miros-verde-nume"],
    legend: 2
  }
});

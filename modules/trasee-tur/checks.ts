import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "trasee-tur",
  level: "complete",
  inputs: {
    sources: [
      { id: "hiking", required: true, fields: ["main", "mark", "mark_shape"] },
      { id: "tour-zones-outline", required: false }
    ],
    manifest: ["hiking"]
  },
  outputs: {
    layers: ["tur-halo", "tur-casing", "tur-galben-casing", "trasee-tur", "trasee-tur-secundar"],
    legend: 2
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "semne-tur",
  level: "complete",
  inputs: {
    sources: [
      { id: "hiking", required: true, fields: ["mark_color", "mark_shape"] },
      { id: "activities", required: false, fields: ["kind"] },
      { id: "tour-sights", required: false, fields: ["ele", "kind", "name"] },
      { id: "tour-zones-outline", required: false }
    ],
    manifest: ["hiking"]
  },
  outputs: {
    layers: ["semne-tur-start", "semne-tur-scut", "semne-tur-varf"],
    legend: 2
  }
});

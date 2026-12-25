import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "etichete-tur",
  level: "complete",
  inputs: {
    sources: [
      { id: "tour-labels", required: true, fields: ["ele", "kind", "name"] }
    ],
    manifest: ["tour-labels"]
  },
  outputs: {
    layers: ["etichete-tur-rau", "etichete-tur-varf", "etichete-tur-sat"],
    legend: 0
  }
});

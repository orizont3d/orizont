import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "ortofoto-lin",
  level: "complete",
  inputs: {
    sources: [
      { id: "ortho-mapn", required: true }
    ],
    manifest: ["ortho-mapn"]
  },
  outputs: {
    layers: ["ortofoto-lin"],
    legend: 1
  }
});

import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "ziduri",
  level: "complete",
  inputs: {
    sources: [
      { id: "citywalls", required: true, fields: ["kind", "name"] }
    ],
    manifest: ["citywalls"]
  },
  outputs: {
    layers: ["ziduri", "ziduri-turnuri", "ziduri-nume"],
    legend: 2
  }
});

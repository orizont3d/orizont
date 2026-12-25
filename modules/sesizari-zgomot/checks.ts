import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "sesizari-zgomot",
  level: "complete",
  inputs: {
    sources: [
      { id: "noise-reports", required: true, fields: ["n"] }
    ],
    manifest: ["noise-reports"]
  },
  outputs: {
    layers: ["sesizari-zgomot"],
    legend: 1
  }
});

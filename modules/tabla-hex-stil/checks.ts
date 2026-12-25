import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "tabla-hex-stil",
  level: "complete",
  inputs: {
    sources: [
      { id: "play", required: true },
      { id: "hex", required: false },
      { id: "terrain", required: false }
    ],
    manifest: ["play"]
  },
  outputs: {
    layers: [],
    legend: 13
  }
});

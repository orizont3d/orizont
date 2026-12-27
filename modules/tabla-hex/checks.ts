import { defineChecks } from '@orizont3d/viewer/core/module-checks.ts';

export default defineChecks({
  module: "tabla-hex",
  level: "complete",
  inputs: {
    sources: [
      { id: "play", required: true, fields: ["park_ok_pct", "pop"] },
      { id: "hex", required: false },
      { id: "terrain", required: false }
    ],
    manifest: ["play"]
  },
  outputs: {
    layers: ["tabla-hex", "tabla-hex-fara-date"],
    legend: 7
  }
});

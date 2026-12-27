import { defineChecks } from '@orizont3d/viewer/core/module-checks.ts';

export default defineChecks({
  module: "vreme",
  level: "complete",
  inputs: {
    sources: [
      { id: "weather", required: true, fields: ["anomaly_c"] },
      { id: "weather-warnings", required: false, fields: ["level"] }
    ],
    manifest: ["weather"]
  },
  outputs: {
    layers: ["vreme-warn", "vreme-warn-y", "vreme-warn-o", "vreme-warn-r", "vreme"],
    legend: 6
  }
});

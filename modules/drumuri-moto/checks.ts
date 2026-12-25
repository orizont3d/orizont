import { defineChecks } from '../../apps/viewer/src/core/module-checks.ts';

export default defineChecks({
  module: "drumuri-moto",
  level: "complete",
  inputs: {
    sources: [
      { id: "moto-roads", required: true, fields: ["curvy", "highway", "ref", "surface_class"] }
    ],
    manifest: ["moto-roads"]
  },
  outputs: {
    layers: ["drumuri-moto-halo", "drumuri-moto-casing", "drumuri-moto", "drumuri-moto-neasfaltat", "drumuri-moto-necunoscut"],
    legend: 3
  }
});

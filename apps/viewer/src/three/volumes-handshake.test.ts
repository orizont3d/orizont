// The module's extrusions and the shader's volumes hand the city over to each other, never both
// drawn, never neither: checked on the text, since neither MapLibre nor the GPU run here.
import { describe, expect, it } from 'vitest';
import volumesSource from '@orizont3d/viewer/three/volumes-layer.ts?raw';
import moduleSource from '@orizont3d/modules/cladiri-3d/index.ts?raw';

describe('the extrusions stay until the volumes are ready', () => {
  it('adds the module\'s extrusion layers visible even with fx.extrusion.shader', () => {
    expect(moduleSource).toContain("visibility: 'visible' as 'none' | 'visible'");
    expect(moduleSource).not.toContain("shader ? 'none' : 'visible'");
  });
  it('hides them only from a mesh built on loaded tiles, and brings them back at a cut, a restyle and on removal', () => {
    const build = volumesSource.slice(volumesSource.indexOf('private async build('), volumesSource.indexOf('render(_gl'));
    expect(build).toContain('loaded = settled || m.isSourceLoaded(this.buildings)'); // The idle build is complete (the export waits for that idle)
    // Fallback 'mesh' (keepMesh) keeps the volumes built so far, with no plain extrusions between.
    expect(build).toContain('this.mesh.visible = loaded || this.keepMesh;\n    this.showExtrusions(!loaded && !this.keepMesh);');
    expect(build).toContain("if (!loaded) this.lastKey = '';");
    for (const fn of ['private onMove = () =>', 'restyle() {', 'onRemove() {']) {
      const body = volumesSource.slice(volumesSource.indexOf(fn), volumesSource.indexOf(fn) + 700);
      expect(body, fn).toContain('this.showExtrusions(true)');
    }
    const move = volumesSource.slice(volumesSource.indexOf('private onMove = () =>'), volumesSource.indexOf('private showExtrusions'));
    expect(move).toContain('this.mesh.visible = false');
  });
});

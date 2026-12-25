// The bloom and the vignette over the start globe: bloom 2.5 from luminance 0 with a
// 0.9 smoothing and the mipmap blur, added (BlendFunction.ADD); vignette offset 0.15, darkness 0.8; 8x multisampling on
// half-float buffers; the renderer without tone mapping while the composer draws. Made with the postprocessing
// library directly, with the values and the blend of the first version.
import { HalfFloatType, NoToneMapping, type Camera, type Scene, type WebGLRenderer } from "three";
import { BlendFunction, BloomEffect, EffectComposer, EffectPass, RenderPass, VignetteEffect } from "postprocessing";

export interface Effects {
  setSize(width: number, height: number): void;
  /** One frame: the scene through the effects, on the cleared canvas. */
  render(delta: number): void;
  dispose(): void;
}

export function createEffects(renderer: WebGLRenderer, scene: Scene, camera: Camera): Effects {
  const composer = new EffectComposer(renderer, { multisampling: 8, frameBufferType: HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 2.5, luminanceThreshold: 0.0, luminanceSmoothing: 0.9, mipmapBlur: true });
  const vignette = new VignetteEffect({ eskil: false, offset: 0.15, darkness: 0.8 });
  composer.addPass(new EffectPass(camera, bloom, vignette));
  renderer.toneMapping = NoToneMapping;
  return {
    setSize: (w, h) => composer.setSize(w, h),
    render: (delta) => {
      const autoClear = renderer.autoClear;
      renderer.autoClear = true;
      composer.render(delta);
      renderer.autoClear = autoClear;
    },
    dispose: () => { composer.dispose(); bloom.dispose(); vignette.dispose(); },
  };
}

// Orchestration: build the scene, paint the four layers, compose them on paper.
import { makeScene } from './scene.js';
import { paintPass, makeFadeMask, PASSES } from './painter.js';
import { paperPixels, granulePixels, textureCanvas } from './paper.js';

export function prepareEnv(scene, env) {
  const size = Math.max(64, Math.round(384 * scene.u));
  const gsize = Math.max(64, Math.round(256 * scene.u));
  return {
    ...env,
    fadeMask: makeFadeMask(scene, env),
    paper: textureCanvas(env, paperPixels(scene.seed, size), size),
    granule: textureCanvas(env, granulePixels(scene.seed, gsize), gsize),
  };
}

export function renderLayers(lot, W, H, env) {
  const scene = makeScene(lot, W, H);
  const e = prepareEnv(scene, env);
  const layers = PASSES.map((_, i) => {
    const c = env.createCanvas(W, H);
    paintPass(i, c.getContext('2d'), scene, e);
    return c;
  });
  return { scene, env: e, layers };
}

// z-order on paper: values, colour, details, then the pen on top
export const Z = [
  { pass: 1, op: 'multiply' },
  { pass: 2, op: 'multiply' },
  { pass: 3, op: 'source-over' },
  { pass: 0, op: 'multiply' },
];

export function drawPaper(ctx, W, H, paper) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = ctx.createPattern(paper, 'repeat');
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

export function compose(ctx, scene, env, layers, visible = [true, true, true, true]) {
  const { W, H } = scene;
  drawPaper(ctx, W, H, env.paper);
  for (const { pass, op } of Z) {
    if (!visible[pass]) continue;
    ctx.save();
    ctx.globalCompositeOperation = op;
    ctx.drawImage(layers[pass], 0, 0);
    ctx.restore();
  }
}

// Print export: layers are painted one at a time into a single scratch canvas to keep memory flat.
export function renderPrint(lot, W, H, env, visible = [true, true, true, true]) {
  const scene = makeScene(lot, W, H);
  const e = prepareEnv(scene, env);
  const out = env.createCanvas(W, H);
  const ctx = out.getContext('2d');
  drawPaper(ctx, W, H, e.paper);
  const scratch = env.createCanvas(W, H);
  const sx = scratch.getContext('2d');
  for (const { pass, op } of Z) {
    if (!visible[pass]) continue;
    paintPass(pass, sx, scene, e);
    ctx.save();
    ctx.globalCompositeOperation = op;
    ctx.drawImage(scratch, 0, 0);
    ctx.restore();
  }
  return { canvas: out, scene };
}

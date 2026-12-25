// Build-up animation: each pass arrives along its own timing field, from the lot outward,
// with a ragged front. The colour pass gets a darker wet rim right behind the front.
export function timeField(scene, pass, div = 4) {
  const w = Math.ceil(scene.W / div), h = Math.ceil(scene.H / div);
  const t = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const mx = ((i + 0.5) * div - scene.W / 2) / scene.s;
      const my = (scene.H / 2 - (j + 0.5) * div) / scene.s;
      t[j * w + i] = scene.timing(mx, my, pass);
    }
  }
  return { w, h, t };
}

// alpha mask for progress p in [0, 1]; band > 0 returns only the rim just behind the front
export function frontMask(field, p, img, { rag = 0.07, band = 0 } = {}) {
  const { t } = field;
  const d = img.data;
  const front = p * (1 + rag);
  for (let k = 0; k < t.length; k++) {
    let a = (front - t[k]) / rag;
    a = a < 0 ? 0 : a > 1 ? 1 : a;
    if (band > 0) {
      const behind = (front - t[k]) / band;
      a = behind > 0 && behind < 1 ? (1 - behind) * a : 0;
    }
    d[k * 4 + 3] = a * 255;
  }
  return img;
}

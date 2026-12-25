// A style image drawn on a canvas frame by frame (MapLibre's StyleImageInterface): `draw` paints the frame and says
// whether it changed (false: MapLibre keeps the last one, e.g. a still image under reduced motion).
export function canvasImage(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => boolean) {
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return {
    width: size, height: size, data: new Uint8ClampedArray(size * size * 4),
    onAdd() { /* nothing to prepare */ },
    render(this: { data: Uint8ClampedArray }) {
      if (!draw(ctx, size)) return false;
      this.data = ctx.getImageData(0, 0, size, size).data;
      return true;
    },
  };
}

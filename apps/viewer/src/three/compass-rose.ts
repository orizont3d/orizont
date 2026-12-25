// A wind rose drawn once on a canvas (north at the top), laid on the floor of the sky dome and on the map around the
// spot the sky is seen from: the arms of the rose (4 cardinal, 4 intercardinal, 8 more), ticks every 5 degrees,
// numbers every 30, the letters (north warm). Light with a dark halo, so it reads on a night ground and a light map.
export function compassRose(lang: 'ro' | 'en', size = 1024): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = size / 2, cx = r, cy = r;
  const outer = r * 0.96, ring = r * 0.78;
  const light = 'rgba(210,255,255,0.9)', warm = 'rgba(255,209,102,1)', halo = 'rgba(2,6,10,0.75)';
  // Each mark twice: a wide dark halo, then the light line.
  const stroke = (draw: () => void, w: number, colour = light) => {
    g.lineCap = 'round';
    g.strokeStyle = halo; g.lineWidth = w + size / 256; draw(); g.stroke();
    g.strokeStyle = colour; g.lineWidth = w; draw(); g.stroke();
  };
  stroke(() => { g.beginPath(); g.arc(cx, cy, ring, 0, Math.PI * 2); }, size / 512);
  stroke(() => { g.beginPath(); g.arc(cx, cy, outer, 0, Math.PI * 2); }, size / 700);
  for (let d = 0; d < 360; d += 5) {
    const a = (d * Math.PI) / 180;
    const len = d % 90 === 0 ? 0.16 : d % 30 === 0 ? 0.11 : d % 10 === 0 ? 0.07 : 0.035;
    const x = (k: number) => cx + Math.sin(a) * outer * k, y = (k: number) => cy - Math.cos(a) * outer * k;
    stroke(() => { g.beginPath(); g.moveTo(x(1), y(1)); g.lineTo(x(1 - len), y(1 - len)); }, d % 30 === 0 ? size / 400 : size / 800, d === 0 ? warm : light);
  }
  // The arms of the rose: 16 shorter points behind, 8 intercardinal ones, then the 4 long cardinal ones on top. Each
  // point is a kite split down its length, one half lit and one in shade, as on an old chart; the north tip warm.
  const arm = (d: number, length: number, width: number, lit: string, shade: string) => {
    const a = (d * Math.PI) / 180, side = Math.PI / 2;
    const tip = [cx + Math.sin(a) * length, cy - Math.cos(a) * length];
    const l = [cx + Math.sin(a - side) * width, cy - Math.cos(a - side) * width];
    const rr = [cx + Math.sin(a + side) * width, cy - Math.cos(a + side) * width];
    for (const [half, colour] of [[l, lit], [rr, shade]] as const) {
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(half[0], half[1]); g.lineTo(tip[0], tip[1]); g.closePath();
      g.fillStyle = colour; g.fill();
      g.strokeStyle = halo; g.lineWidth = size / 700; g.stroke();
    }
  };
  for (let d = 22.5; d < 360; d += 45) arm(d, ring * 0.42, ring * 0.035, 'rgba(159,211,214,0.55)', 'rgba(40,70,80,0.65)');
  for (let d = 45; d < 360; d += 90) arm(d, ring * 0.62, ring * 0.06, 'rgba(159,211,214,0.8)', 'rgba(30,60,70,0.85)');
  for (let d = 0; d < 360; d += 90) arm(d, ring * 0.92, ring * 0.085, d === 0 ? 'rgba(255,209,102,1)' : 'rgba(210,255,255,0.95)', d === 0 ? 'rgba(170,110,20,1)' : 'rgba(40,80,90,0.95)');
  const text = (s: string, d: number, k: number, px: number, colour: string) => {
    const a = (d * Math.PI) / 180;
    g.save();
    g.translate(cx + Math.sin(a) * ring * k, cy - Math.cos(a) * ring * k);
    g.rotate(a);
    g.font = `600 ${px}px Inter, system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = px / 6; g.strokeStyle = halo; g.strokeText(s, 0, 0);
    g.fillStyle = colour; g.fillText(s, 0, 0);
    g.restore();
  };
  const cards = lang === 'ro' ? ['N', 'E', 'S', 'V'] : ['N', 'E', 'S', 'W'];
  cards.forEach((s, i) => text(s, i * 90, 1.0, size * 0.08, i === 0 ? warm : light));
  const inter = lang === 'ro' ? ['NE', 'SE', 'SV', 'NV'] : ['NE', 'SE', 'SW', 'NW'];
  inter.forEach((s, i) => text(s, 45 + i * 90, 0.74, size * 0.04, light));
  for (let d = 30; d < 360; d += 30) if (d % 90) text(`${d}°`, d, 1.12, size * 0.032, light);
  // The spot itself: a small cross.
  stroke(() => { g.beginPath(); g.moveTo(cx - r * 0.05, cy); g.lineTo(cx + r * 0.05, cy); g.moveTo(cx, cy - r * 0.05); g.lineTo(cx, cy + r * 0.05); }, size / 600);
  return c;
}

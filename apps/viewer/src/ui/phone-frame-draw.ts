// Paints the phone frame over a finished export frame: the frame is copied, the canvas cleared to the gradient, the
// phone drawn with its shadow, and the copy laid into its screen (cropped to fill).
import { phoneRect, type PhoneFrameLook } from '../core/phone-frame';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
let copy: OffscreenCanvas | null = null;

const rounded = (g: Ctx, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

export function drawPhoneFrame(g: Ctx, w: number, h: number, look: PhoneFrameLook) {
  if (!copy || copy.width !== w || copy.height !== h) copy = new OffscreenCanvas(w, h);
  const cg = copy.getContext('2d')!;
  cg.clearRect(0, 0, w, h); cg.drawImage(g.canvas as CanvasImageSource, 0, 0);
  const p = phoneRect(w, h);
  g.save();
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, look.from); grad.addColorStop(1, look.to);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = Math.round(w * 0.04); g.shadowOffsetY = Math.round(w * 0.015);
  g.fillStyle = '#111214'; rounded(g, p.x, p.y, p.pw, p.ph, p.r); g.fill();
  g.shadowColor = 'transparent';
  rounded(g, p.screen.x, p.screen.y, p.screen.w, p.screen.h, p.screen.r); g.clip();
  // Fill the screen with the frame, cropping the sides (the frame is wider than the screen).
  const scale = Math.max(p.screen.w / w, p.screen.h / h), dw = w * scale, dh = h * scale;
  g.drawImage(copy, p.screen.x + (p.screen.w - dw) / 2, p.screen.y + (p.screen.h - dh) / 2, dw, dh);
  g.restore();
}

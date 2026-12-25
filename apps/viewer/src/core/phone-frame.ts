export interface PhoneFrameLook { enabled: boolean; from: string; to: string }
export const PHONE_FRAME: PhoneFrameLook = { enabled: false, from: '#e8337a', to: '#3a2a9c' };

/** The phone's outer box and its screen inside a w x h frame: the phone as tall as 84 % of the frame, screen 9:19.5
 *  aspect inside a bezel of 2.2 % of the phone width, corners in proportion. */
export function phoneRect(w: number, h: number): { x: number; y: number; pw: number; ph: number; r: number; screen: { x: number; y: number; w: number; h: number; r: number } } {
  const ph = Math.round(h * 0.84), pw = Math.round(ph * (9 / 19.5) + ph * 0.044);
  const x = Math.round((w - pw) / 2), y = Math.round((h - ph) / 2);
  const bezel = Math.round(pw * 0.022), r = Math.round(pw * 0.12);
  return { x, y, pw, ph, r, screen: { x: x + bezel, y: y + bezel, w: pw - 2 * bezel, h: ph - 2 * bezel, r: r - bezel } };
}

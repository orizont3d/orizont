// Map/style-layers.ts addModules removes the module's layers and adds them again whenever a step changes their
// variant, before the first label, which is OVER the lit windows' layer (three:city, added once at the first load).
// The windows write no depth (a transparent pass), so the buildings' extrusion drawn after them covered every window:
// the layer was there, lit, drawn (3 calls, 24-94 k triangles a frame), and painted over. This puts the windows back
// right over the highest module extrusion, only when one has got above them; true when it moved something.
type OrderMap = { getLayersOrder(): string[]; getLayer(id: string): { type?: string } | undefined; moveLayer(id: string, before?: string): unknown };
export const WINDOWS_LAYER = 'three:city';
export function liftWindows(m: OrderMap): boolean {
  const order = m.getLayersOrder(), city = order.indexOf(WINDOWS_LAYER);
  if (city < 0) return false;
  let last = -1;
  order.forEach((id, i) => { if (id.startsWith('od:') && m.getLayer(id)?.type === 'fill-extrusion') last = i; });
  if (last < city) return false;
  if (last === order.length - 1) m.moveLayer(WINDOWS_LAYER); else m.moveLayer(WINDOWS_LAYER, order[last + 1]);
  return true;
}

// The street step's traffic is ONE simulation run once in the pipeline (pipeline/sources/street_sim_24.py: IDM on the
// lane store, the east crossing's signal, give-way at the ring, inflow from the SUMO evening flow), written as a
// table: every vehicle's position every `sample` simulated seconds. Here it is only READ, at the frame's step second
// (map/node-click.ts stepSecondNow), so Play and the export draw the same cars at the same frame (the study's section
// 0e: nothing integrated in the render loop, no randomness).

export interface StreetSimVehicle { id: number; kind: 'car' | 'moto'; colour: number; k0: number; x: number[]; y: number[]; h: number[]; /** The body's pitch and roll (rad) and the wheels' angle, from pipeline/sources/street_physics_24.py */ p?: number[]; r?: number[]; w?: number[] }
export interface StreetSim {
  origin: [number, number]; k: number; m: number; sample: number; stepDt: number;
  /** The simulated second at each step second (every `stepDt`), the step's own clock. */
  tau: number[];
  signal: { at: [number, number]; offset: number; cycle: [number, number, string][] };
  vehicles: StreetSimVehicle[];
}
export interface SimPose { id: number; kind: 'car' | 'moto'; colour: number; lng: number; lat: number; /** degrees from north */ bearing: number; /** rad: + nose down; + leaning to the right of travel; the wheels' angle */ pitch: number; roll: number; wheel: number }

/** The simulated second at step second `u` (clamped to the step), linear between the table's entries. Pure. */
export function simTauAt(sim: StreetSim, u: number, key?: string): number {
  // A cut with its own pace reads its own mapping (`tauTikTok`), the others `tau`
  const tau = (key && (sim as unknown as Record<string, number[] | undefined>)[key]) || sim.tau, n = tau.length;
  if (!n) return 0;
  const x = Math.max(0, Math.min(n - 1, u / sim.stepDt)), i = Math.min(n - 2, Math.floor(x)), f = x - i;
  return n === 1 ? tau[0] : tau[i] + (tau[i + 1] - tau[i]) * f;
}

/** Every vehicle present at simulated second `tau`: its position (linear between two samples, the heading the short way
 *  round), as the pipeline's check reads it. Pure. */
export function simPosesAt(sim: StreetSim, tau: number): SimPose[] {
  const out: SimPose[] = [], x = tau / sim.sample;
  for (const v of sim.vehicles) {
    const r = x - v.k0, n = v.x.length;
    if (r < 0 || r > n - 1 + 1e-6) continue;
    const i = Math.min(n - 1, Math.floor(r)), f = r - i, j = Math.min(n - 1, i + 1);
    const px = v.x[i] + (v.x[j] - v.x[i]) * f, py = v.y[i] + (v.y[j] - v.y[i]) * f;
    let dh = v.h[j] - v.h[i];
    dh = ((dh + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const h = v.h[i] + dh * f;
    const lerp = (a?: number[]) => (a && a.length === n ? a[i] + (a[j] - a[i]) * f : 0);
    let w = 0; if (v.w && v.w.length === n) { let dw = v.w[j] - v.w[i]; if (dw < -Math.PI) dw += 2 * Math.PI; w = v.w[i] + dw * f; }
    out.push({ id: v.id, kind: v.kind, colour: v.colour, lng: sim.origin[0] + px / sim.k, lat: sim.origin[1] + py / sim.m, bearing: ((h * 180) / Math.PI + 360) % 360, pitch: lerp(v.p), roll: lerp(v.r), wheel: w });
  }
  return out;
}

/** The signal's phase at simulated second `tau` (by the simulated clock, the cycle's offset applied). Pure. */
export function simPhaseAt(sim: StreetSim, tau: number): 'green' | 'amber' | 'red' | 'redamber' {
  const len = sim.signal.cycle.reduce((m, c) => Math.max(m, c[1]), 0) || 70;
  const x = (((tau + sim.signal.offset) % len) + len) % len;
  for (const [a, b, p] of sim.signal.cycle) if (x >= a && x < b) return p as 'green' | 'amber' | 'red' | 'redamber';
  return 'red';
}

/** The street's simulation is the moving traffic on its own roads, so the afternoon scenario's vehicles
 *  (three/traffic-sumo-layer.ts) are not drawn where it runs. Its roads as cells of CELL m: every sampled position of
 *  every vehicle, and the cells around it (a lane's width beside the track, the gap between two samples). Set by
 *  three/cars-layer.ts while a step draws the simulation, null otherwise. */
const CELL = 8;
let covered: { sim: StreetSim; cells: Set<number> } | null = null;
const cellKey = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);
export function setStreetSimArea(sim: StreetSim | null) {
  if (!sim) { covered = null; return; }
  if (covered?.sim === sim) return;
  const cells = new Set<number>();
  for (const v of sim.vehicles) for (let i = 0; i < v.x.length; i++) {
    const cx = Math.floor(v.x[i] / CELL), cy = Math.floor(v.y[i] / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) cells.add(cellKey(cx + dx, cy + dy));
  }
  covered = { sim, cells };
}
/** Whether the street's simulation runs at this point (false when no step draws it). Pure on the set area. */
export function streetSimCovers(lng: number, lat: number): boolean {
  if (!covered) return false;
  const { sim, cells } = covered;
  return cells.has(cellKey(Math.floor(((lng - sim.origin[0]) * sim.k) / CELL), Math.floor(((lat - sim.origin[1]) * sim.m) / CELL)));
}

const files = new Map<string, Promise<StreetSim | null>>();
/** The table, fetched once per url. */
export function loadStreetSim(url: string): Promise<StreetSim | null> {
  let p = files.get(url);
  if (!p) { p = fetch(url).then((r) => (r.ok ? (r.json() as Promise<StreetSim>) : null)).catch(() => null); files.set(url, p); }
  return p;
}

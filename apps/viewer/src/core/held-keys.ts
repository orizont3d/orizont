// The keys held right now, by code. Two keys can drive the same action (W and the up arrow); the action stays on while
// any of its keys is down, so releasing one of them does not stop the car while the other is still held.
export class HeldKeys<A extends string> {
  private readonly down = new Set<string>();
  private readonly map: Readonly<Record<string, A>>;
  constructor(map: Readonly<Record<string, A>>) { this.map = map; }
  /** Record a key going down or up; false when the code drives no action. */
  set(code: string, on: boolean): boolean {
    if (!(code in this.map)) return false;
    if (on) this.down.add(code); else this.down.delete(code);
    return true;
  }
  has(action: A): boolean {
    for (const code of this.down) if (this.map[code] === action) return true;
    return false;
  }
  clear(): void { this.down.clear(); }
}

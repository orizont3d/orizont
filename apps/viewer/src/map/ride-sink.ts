// The ride talks to the map without going through React state: 60 updates a second would re-render the app.
// The map registers a sink; the ride panel pushes the rider's state into it each frame.
export interface RideFrame { lng: number; lat: number; bearing: number; route: [number, number][]; done: number; follow: boolean; /** Metres along the route (the walker's stride). */ d?: number }
export const rideSink: { current: ((f: RideFrame | null) => void) | null } = { current: null };

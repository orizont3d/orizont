// The radius of a UAT's circle on the map, in CSS pixels, from its yearly spending on code 67.05.03 in MILLION lei
// (the 2022 to 2025 average over the years with data): linear in the SQUARE ROOT of the amount (the circle's AREA is
// proportional), from a 1.5 px dot at zero, so the smallest commune stays visible next to Cluj-Napoca. The map layer
// (modules/bani-vecini) and the clip's size legend (core/step-legend.ts AREA_SCALES) read this one table. 17:45: the
// same line carried on to 1,024 million lei (Bucharest, city hall and sectors, near 989 million), so Cluj-Napoca's
// circle keeps its size from the neighbors' map to Romania's (one radius function for both steps) Radius = k *
// sqrt(million lei) with a 3 px floor (a threshold, not added), so the areas compare true; 150 million lei = 40 px as
// before
export const BUDGET_STOPS: [number, number][] = [[0, 3], [12.25, 40]];   // the floor, then the anchor [sqrt(million lei), radius px]
export const BUDGET_K = BUDGET_STOPS[1][1] / BUDGET_STOPS[1][0];
export const budgetRadiusExpr = () => ['max', BUDGET_STOPS[0][1], ['*', BUDGET_K, ['sqrt', ['coalesce', ['get', 'mean_lei_m'], 0]]]];
export function budgetRadius(millionLei: number): number { return Math.max(BUDGET_STOPS[0][1], BUDGET_K * Math.sqrt(Math.max(0, millionLei))); }

// The cities' circles sized by LEI PER RESIDENT a year (the story is per resident: "Cluj-Napoca third"); a point symbol sized
// by a rate is accepted practice (the normalization problem is for areas). Linear in the square root (the AREA proportional), from a 3 px dot at
// zero (Baia Mare's 1.6 lei stays visible, gray, outlined) to 34 px at 600 lei. The map layer (modules/bani-orase), the clip's size legend
// (AREA_SCALES 'per-resident') and the framing (cities-layout.ts cityRadius) read this one table.
export const PER_RESIDENT_STOPS: [number, number][] = [[0, 3], [Math.sqrt(600), 34]];   // the floor, then the anchor (600 lei = 34 px)
export const PER_RESIDENT_K = PER_RESIDENT_STOPS[1][1] / PER_RESIDENT_STOPS[1][0];
export const perResidentRadiusExpr = () => ['max', PER_RESIDENT_STOPS[0][1], ['*', PER_RESIDENT_K, ['sqrt', ['coalesce', ['get', 'mean_per_resident'], 0]]]];
export function perResidentRadius(lei: number): number { return Math.max(PER_RESIDENT_STOPS[0][1], PER_RESIDENT_K * Math.sqrt(Math.max(0, lei))); }

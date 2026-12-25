// The hooks the realistic facade (volumes-layer.ts) leaves for the greenery. The integration fills these
// two GLSL functions (the roof gardens and the plants on the storeys); the facade calls them in place, so the green is
// part of the one surface (lit, hazed and blended with the windows like the wall itself). Default: no change.
export const FACADE_HOOKS_GLSL = /* glsl */ `
// Green on the facade (planters, climbers): c the wall's colour so far (lit), uv metres along the wall from its corner
// and above the ground, cell / f the bay grid (which window, where in its cell), seed the building's, world the point
// in the layer's local metres. Returns the colour to draw.
vec3 facadeGreen(vec3 c, vec2 uv, vec2 cell, vec2 f, float seed, vec3 world) { return c; }
// A garden on a flat roof: c the roof's colour so far (lit), world the point (z = the roof's height above the sea),
// seed the building's, sunUp 0..1 how much the sun is up. Returns the colour to draw.
vec3 roofGarden(vec3 c, vec3 world, float seed, float sunUp) { return c; }
`;

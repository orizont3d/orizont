import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'buildingStyle', label: 'Building style kit (toy-brick, rainbow by height, neon night, illustrated toon, ink)', params: [
    sel('fx.buildingStyle.style', 'style (rainbow / neon only on mono or grey buildings)', ['off', 'brick', 'rainbow', 'neon', 'toon', 'ink']), n('fx.buildingStyle.strength', 'strength', 0, 1, 0.05),
    n('fx.buildingStyle.brick.module', 'brick: stud pitch m', 0.4, 6, 0.1), n('fx.buildingStyle.brick.relief', 'brick: joints and bevel', 0, 1, 0.05), n('fx.buildingStyle.brick.jitter', 'brick: lightness from brick to brick', 0, 0.5, 0.02),
    b('fx.buildingStyle.brick.studs', 'brick: studs on flat roofs'), n('fx.buildingStyle.brick.studsFromZoom', 'brick: studs from zoom', 13, 19, 0.5), n('fx.buildingStyle.brick.maxStuds', 'brick: studs at most', 0, 60000, 1000),
    n('fx.buildingStyle.rainbow.span', 'rainbow: meters for the whole run', 10, 400, 5), n('fx.buildingStyle.rainbow.bands', 'rainbow: meters per band (0 = smooth)', 0, 30, 0.5),
    n('fx.buildingStyle.rainbow.hueLow', 'rainbow: hue at the ground', 0, 1, 0.01), n('fx.buildingStyle.rainbow.hueHigh', 'rainbow: hue at the top', 0, 1, 0.01),
    n('fx.buildingStyle.rainbow.saturation', 'rainbow: saturation', 0, 1, 0.05), n('fx.buildingStyle.rainbow.value', 'rainbow: brightness', 0, 1, 0.05), n('fx.buildingStyle.rainbow.speed', 'rainbow: hue turns / s (0 = still)', 0, 0.5, 0.01),
    c('fx.buildingStyle.rainbow.unknown', 'rainbow: unknown height color'),
    c('fx.buildingStyle.neon.colorA', 'neon: color A'), c('fx.buildingStyle.neon.colorB', 'neon: color B'), n('fx.buildingStyle.neon.spacing', 'neon: meters between floor lines', 1, 12, 0.1),
    n('fx.buildingStyle.neon.width', 'neon: line width m', 0.05, 1, 0.01), n('fx.buildingStyle.neon.glow', 'neon: glow', 0, 3, 0.05), n('fx.buildingStyle.neon.wall', 'neon: wall darkening', 0, 1, 0.05),
    n('fx.buildingStyle.neon.flicker', 'neon: share of buildings that blink', 0, 1, 0.05), b('fx.buildingStyle.neon.always', 'neon: by day too'),
    n('fx.buildingStyle.toon.light', 'toon: roofs lighter', 0, 0.5, 0.02), n('fx.buildingStyle.toon.shade', 'toon: shaded walls darker', 0, 0.6, 0.02), n('fx.buildingStyle.toon.step', 'toon: lit / shaded step', -1, 1, 0.05),
    n('fx.buildingStyle.toon.azimuth', 'toon: light from (degrees from north)', 0, 360, 5), b('fx.buildingStyle.toon.windows', 'toon: windows (measured heights only)'),
    n('fx.buildingStyle.toon.floor', 'toon: meters per floor', 2.5, 6, 0.1), n('fx.buildingStyle.toon.bay', 'toon: meters per window bay', 1.5, 8, 0.1), n('fx.buildingStyle.toon.windowDark', 'toon: window darkness', 0, 0.6, 0.02),
    n('fx.buildingStyle.toon.outline', 'toon: outline width m', 0, 1.5, 0.05), n('fx.buildingStyle.toon.outlineDark', 'toon: outline darkness', 0, 1, 0.05),
  ] };

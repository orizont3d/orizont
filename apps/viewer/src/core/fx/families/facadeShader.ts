import { n, b, type FxFamily } from '../params';

export const family: FxFamily = { id: 'facadeShader', label: 'Facade look: styles, brickwork, soot, sashes, units (needs fx.realFacade)', params: [
    b('fx.facadeShader.enabled', 'on'), n('fx.facadeShader.colour', 'style colour over the theme\'s (a tagged colour always wins)', 0, 1, 0.05), n('fx.facadeShader.brick', 'running bond brickwork', 0, 1, 0.05), n('fx.facadeShader.soot', 'soot streaks', 0, 1, 0.05),
    n('fx.facadeShader.beltEvery', 'band course every N storeys (0 = none)', 0, 12, 1), n('fx.facadeShader.sash', 'double-hung sashes', 0, 1, 0.05), n('fx.facadeShader.ac', 'share of windows with a unit (decorative)', 0, 0.5, 0.01),
    n('fx.facadeShader.grime', 'glazing grime', 0, 1, 0.05), n('fx.facadeShader.party', 'party walls in common brick and parging', 0, 1, 0.05), n('fx.facadeShader.roof', 'roofs in the trim\'s dark tone', 0, 1, 0.05),
    n('fx.facadeShader.mechEvery', 'curtain walls: plant storey every N (0 = none; decorative)', 0, 32, 1), n('fx.facadeShader.towers', 'curtain walls: tower silhouettes in the reflection (invented skyline)', 0, 1, 0.05)] };

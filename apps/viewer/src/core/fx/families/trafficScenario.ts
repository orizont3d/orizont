import { n, c, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'trafficScenario', label: 'Traffic source: the hourly model, or the SUMO scenario Cluj-Floresti', params: [
    sel('fx.trafficScenario.source', 'source', ['model', 'sumo-pm', 'sumo-base']), b('fx.trafficScenario.cars', 'the scenario\'s vehicles'), b('fx.trafficScenario.ribbons', 'the scenario\'s ribbons of light'),
    sel('fx.trafficScenario.rest', 'streets not simulated', ['none', 'model']), n('fx.trafficScenario.max', 'most vehicles drawn', 100, 5000, 50), n('fx.trafficScenario.run', 'simulated seconds per second on a standing clock', 0, 60, 1),
    n('fx.trafficScenario.bodyZoom', 'bodies from zoom', 12, 19, 0.25), n('fx.trafficScenario.dotZoom', 'points of light from zoom', 9, 19, 0.25), n('fx.trafficScenario.dotPx', 'least point size (px)', 0.5, 8, 0.1),
    n('fx.trafficScenario.dayLights', 'lights by day', 0, 1, 0.05), b('fx.trafficScenario.realistic', 'car-shaped bodies'),
    c('fx.trafficScenario.color', 'ribbon light'), n('fx.trafficScenario.gain', 'ribbon strength', 0, 3, 0.05), n('fx.trafficScenario.fullFlow', 'flow at full strength (veh/h)', 300, 4000, 50), n('fx.trafficScenario.ribbonPx', 'least ribbon width (px)', 0.5, 12, 0.25),
    n('fx.trafficScenario.start', 'seconds past the clock a standing step starts at', 0, 3600, 1), n('fx.trafficScenario.ribbonShare', 'ribbon: share of the road width at street level', 0.02, 1, 0.02), n('fx.trafficScenario.headlights', 'vehicles lit at street level (0 = none)', 0, 32, 1), c('fx.trafficScenario.pulseColor', 'the ring pulse'),
    sel('fx.trafficScenario.colorBy', 'ribbon colour by', ['one', 'load']),
    sel('fx.trafficScenario.node', 'one node\'s bundle', ['', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8']), n('fx.trafficScenario.restGain', 'the rest of the network', 0, 1, 0.01),
    c('fx.trafficScenario.bundleColor', 'lit bundle: trunk'), c('fx.trafficScenario.bundleGlow', 'lit bundle: glow'), c('fx.trafficScenario.bundleEnd', 'lit bundle: thin ends'), c('fx.trafficScenario.bundlePast', 'bundles clicked before (faded)'), sel('fx.trafficScenario.bundleStyle', 'lit bundle: style', ['organic', 'wide']),
    b('fx.trafficScenario.cycles', 'light cycles: each vehicle with its trail (length = speed, colour = the street\'s load)'), n('fx.trafficScenario.cycleSeconds', 'trail: simulated seconds behind the vehicle', 1, 240, 1), n('fx.trafficScenario.cycleMetres', 'trail width (m)', 0.5, 8, 0.1), n('fx.trafficScenario.cyclePx', 'trail never thinner than (px)', 0.5, 8, 0.25), n('fx.trafficScenario.cycleGain', 'trail strength', 0, 3, 0.05),
    b('fx.trafficScenario.boot', 'the network comes on behind the scan ring (fx.cyberCity.scan with scan.tau)'),
  ] };

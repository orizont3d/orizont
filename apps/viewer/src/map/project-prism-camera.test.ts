// MapLibre 6.13 keeps the transform on the map's camera, `map.transform` is undefined; projectPrism read it there and
// threw, so the tallest tree's mark and the species labels were never drawn.
import { describe, expect, it } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { projectPrism } from './project-share';

const box = { clientWidth: 200, clientHeight: 100 };
// a MapLibre 6.13 map as the page has it: no `transform` of its own, the camera's transform with its pixel matrix
const map = (transform: unknown) => ({ getContainer: () => box, _camera: { transform } }) as unknown as MLMap;
const mercator = { coordinatePoint: (_c: unknown, z = 0) => ({ x: 50, y: 80 - z }) };

describe('projectPrism on the camera\'s transform', () => {
  it('projects the foot and the top through the camera\'s transform, the map having none of its own', () => {
    expect(projectPrism(map(mercator), [23.6, 46.77], 30)).toEqual({ base: [0.25, 0.8], top: [0.25, 0.5] });
  });
  it('gives null on a transform without the pixel matrix (the globe), without throwing', () => {
    expect(projectPrism(map({}), [23.6, 46.77], 30)).toBeNull();
  });
});

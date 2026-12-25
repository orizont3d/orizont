import { afterEach, describe, expect, it } from 'vitest';
import { privateRoute, privateRouteNames, registerPrivateRoute, resetPrivateRoutes } from './private-routes';

const Page = () => null;
const Other = () => null;

describe('private routes', () => {
  afterEach(resetPrivateRoutes);

  it('nothing registered: no route exists, whatever the link asks for', () => {
    expect(privateRouteNames()).toEqual([]);
    for (const name of ['work', 'ops', '', null, undefined]) expect(privateRoute(name)).toBeNull();
  });

  it('a registered page is found by its name only', () => {
    registerPrivateRoute('work', Page);
    expect(privateRoute('work')).toBe(Page);
    expect(privateRoute('ops')).toBeNull();
    expect(privateRoute('WORK')).toBeNull();
    expect(privateRouteNames()).toEqual(['work']);
  });

  it('a missing page registers nothing; the last registration of a name wins', () => {
    registerPrivateRoute('ops', null);
    registerPrivateRoute('ops', undefined);
    expect(privateRoute('ops')).toBeNull();
    registerPrivateRoute('ops', Page);
    registerPrivateRoute('ops', Other);
    expect(privateRoute('ops')).toBe(Other);
  });
});

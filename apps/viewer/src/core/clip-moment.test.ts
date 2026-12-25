import { describe, expect, it } from 'vitest';
import { clipMoment } from './clip-moment';

describe('clipAt= opens Play held at a moment of the clip', () => {
  const steps = [{ duration: 5 }, { duration: 10, clip: false }, { duration: 19 }];
  it('finds the step and the seconds into it, the steps out of the clip skipped', () => {
    expect(clipMoment('?clipAt=0', steps)).toEqual({ step: 0, into: 0 });
    expect(clipMoment('?clipAt=12.5', steps)).toEqual({ step: 2, into: 7.5 });
    expect(clipMoment('?clipAt=99', steps)).toEqual({ step: 2, into: 18.999 });
  });
  it('nothing without it, or with a time that is not one', () => {
    expect(clipMoment('', steps)).toBeNull();
    expect(clipMoment('?clipAt=', steps)).toBeNull();
    expect(clipMoment('?clipAt=-1', steps)).toBeNull();
    expect(clipMoment('?clipAt=x', steps)).toBeNull();
  });
});

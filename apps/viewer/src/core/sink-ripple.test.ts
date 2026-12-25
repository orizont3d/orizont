// The rings mark the change's moments, never on today or after.
import { describe, expect, it } from 'vitest';
import { SINK_RIPPLE, ripplesAt } from './sink-ripple';

describe('the ripples, a cue in place of a sound', () => {
  it('run out as the asphalt starts to sink and once as the green completes, never on today or after', () => {
    expect(ripplesAt(1, 0, SINK_RIPPLE)).toHaveLength(0);
    expect(ripplesAt(0.8, 0, SINK_RIPPLE).length).toBeGreaterThan(0);
    expect(ripplesAt(0, 1, SINK_RIPPLE)).toHaveLength(0);
    const done = ripplesAt(0, 0.95, SINK_RIPPLE).filter((r) => r.done);
    expect(done).toHaveLength(1); expect(done[0].r).toBeLessThanOrEqual(SINK_RIPPLE.reach * 1.4);
  });
});

import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GroundSkyBar } from './GroundSkyBar';
import { SKY_LABELS } from '../core/sky-labels';
import { MapLost, NullCard } from './MapNotices';

const sky = { lng: 23.59, lat: 46.77, when: new Date('2026-10-20T19:30:00Z'), glow: null, figures: true, spin: false };
const noop = () => {};

describe('GroundSkyBar', () => {
  it('shows the local hour and the pressed state of the toggles', () => {
    const html = renderToStaticMarkup(<GroundSkyBar sky={sky} lang="en" timeZone="Europe/Bucharest" reducedMotion={false} onChange={noop} onDome={noop} onLeave={noop} />);
    expect(html).toContain('The sky from here · 22:30');
    expect(html).toContain('aria-pressed="true">Constellations');
    expect(html).toContain('aria-pressed="false">Slow turn');
  });

  it('has the names button only when the look has the names on, pressed until turned off', () => {
    const look = { ...SKY_LABELS, enabled: true };
    const off = renderToStaticMarkup(<GroundSkyBar sky={sky} lang="en" timeZone="Europe/Bucharest" reducedMotion={false} onChange={noop} onDome={noop} onLeave={noop} labels={SKY_LABELS} />);
    expect(off).not.toContain('Names');
    expect(off).not.toContain('role="status"');
    const en = renderToStaticMarkup(<GroundSkyBar sky={sky} lang="en" timeZone="Europe/Bucharest" reducedMotion={false} onChange={noop} onDome={noop} onLeave={noop} labels={look} />);
    expect(en).toContain('aria-pressed="true">Names');
    expect(en).toContain('role="status"');
    const ro = renderToStaticMarkup(<GroundSkyBar sky={{ ...sky, labels: false }} lang="ro" timeZone="Europe/Bucharest" reducedMotion={false} onChange={noop} onDome={noop} onLeave={noop} labels={look} />);
    expect(ro).toContain('aria-pressed="false">Nume');
  });

  it('has no slow turn with reduced motion', () => {
    const html = renderToStaticMarkup(<GroundSkyBar sky={sky} lang="ro" timeZone="Europe/Bucharest" reducedMotion onChange={noop} onDome={noop} onLeave={noop} />);
    expect(html).not.toContain('Rotire lenta');
    expect(html).toContain('Înapoi la hartă');
  });
});

describe('map notices', () => {
  it('NULL is a status, the lost map an alert', () => {
    expect(renderToStaticMarkup(<NullCard layer="Trees" place="Manhattan" lang="en" />)).toMatch(/role="status".*Trees: no records in Manhattan/);
    expect(renderToStaticMarkup(<MapLost lang="ro" />)).toMatch(/role="alert".*Harta s-a oprit/);
  });
});

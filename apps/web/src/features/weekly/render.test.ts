import type { StatusFacts } from '@planner/schema';
import { describe, expect, it } from 'vitest';
import { statusHtml, statusMarkdown } from './render';

const facts: StatusFacts = {
  weekOf: '2026-12-07',
  health: 'amber',
  healthReason: 'Amber: slipping 2 working days against the baseline',
  percentComplete: 41.6,
  launch: { forecast: '2027-01-15', kind: 'concrete', target: '2027-01-13', varianceWd: 2 },
  milestones: [
    { code: 'M1', name: 'Beta <ready>', forecast: '2026-12-30', kind: 'concrete', variance: 0 },
  ],
  finished: [],
  started: [],
  slips: [],
  newRaid: [],
  escalatedRaid: [],
};
const sections = {
  highlights: 'Shipped beta\n\n  Fixed login',
  lowlights: '',
  asks: 'Need a reviewer',
};

describe('status rendering', () => {
  it('writes markdown with the facts and only the sections that have text', () => {
    const md = statusMarkdown('Portal', facts, sections);
    expect(md).toContain('## Portal: week of Mon 12/7');
    expect(md).toContain('**Health:** amber');
    expect(md).toContain('Launch: Fri 1/15, target Wed 1/13, +2 wd');
    expect(md).toContain('Progress: 42% complete');
    expect(md).toContain('- M1 Beta <ready>: Wed 12/30, on baseline');
    expect(md).toContain('**Highlights**\n- Shipped beta\n- Fixed login');
    expect(md).not.toContain('Lowlights');
    expect(md).toContain('**Asks**\n- Need a reviewer');
  });

  it('writes HTML that escapes what people typed', () => {
    const html = statusHtml('Portal & Co', facts, sections);
    expect(html).toContain('<h2>Portal &amp; Co: week of Mon 12/7</h2>');
    expect(html).toContain('Beta &lt;ready&gt;');
    expect(html).toContain('<li>Shipped beta</li>');
    expect(html).not.toContain('<ready>');
  });

  it('says so when there is no launch forecast', () => {
    const md = statusMarkdown(
      'P',
      { ...facts, launch: { forecast: null, kind: 'none', target: null, varianceWd: null } },
      sections,
    );
    expect(md).toContain('Launch: no forecast');
  });
});

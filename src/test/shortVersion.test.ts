import { describe, expect, it } from 'vitest';
import { buildShortVersion, shortCompanyDescription, type ShortVersionInput } from '@/lib/decision/shortVersion';
import { peerHealth, shortBusinessNotes } from '@/lib/decision/fundamentalNotes';

const input: ShortVersionInput = { return3m: -47, return1y: 38, businessAnswer: null, businessStatus: 'bad', businessNotes: ['Sales have shrunk 4 years in a row', 'the core business lost money last fiscal year'], signedIn: true, blockers: 3, rulesKnown: true, worstDropPct: 40 };
describe('Short version uses existing facts and explicit gaps', () => {
  it('keeps opposite price signs and summarizes supplied business notes', () => {
    const s = buildShortVersion(input);
    expect(s[0]).toEqual({ text: 'The price is down 47.0% over the last 3 months and up 38.0% over the last year.', tone: 'bad' });
    expect(s[1].text).toBe('Sales have shrunk 4 years in a row; the core business lost money last fiscal year.');
    expect(s[2].text).toBe('Buying now is blocked by 3 of your own rules.');
  });
  it('preserves genuine zeros', () => expect(buildShortVersion({ ...input, return3m: 0, return1y: 0 })[0].text).toBe('The price is unchanged over the last 3 months and unchanged over the last year.'));
  it('discloses all missing data', () => {
    const s = buildShortVersion({ ...input, return3m: null, return1y: null, businessNotes: [], businessStatus: 'unknown', signedIn: false, worstDropPct: null });
    expect(s.map(x => x.text)).toEqual(['The 3-month and yearly price returns are not available yet.', 'Business data is not available yet, so its health cannot be checked.', 'The worst drop on $1,000 is not available yet.']);
  });
  it('discloses each partially missing period', () => {
    expect(buildShortVersion({ ...input, return1y: null })[0].text).toContain('the yearly return is not available');
    expect(buildShortVersion({ ...input, return3m: null })[0].text).toContain('the 3-month return is not available');
  });
  it('rejects nonfinite returns', () => expect(buildShortVersion({ ...input, return3m: NaN, return1y: Infinity })[0].text).toContain('not available'));
  it('shows guest drawdown on exactly $1,000', () => expect(buildShortVersion({ ...input, signedIn: false })[2].text).toBe('At its worst drop over the last year, $1,000 would have fallen by $400.'));
  it('reports checked limits only when all enabled checks are known', () => {
    expect(buildShortVersion({ ...input, blockers: 0 })[2].text).toBe('Buying this amount fits within your checked limits.');
    expect(buildShortVersion({ ...input, blockers: 0, rulesKnown: false })[2].text).toContain('cannot all be checked');
  });
  it('uses the existing business answer when notes are missing', () => expect(buildShortVersion({ ...input, businessNotes: [], businessAnswer: 'Profit is below peers.' })[1].text).toBe('Profit is below peers.'));
  it('shortens company copy at word boundaries and keeps the first sentence', () => {
    expect(shortCompanyDescription('Makes chips. A longer second sentence.')).toBe('Makes chips.');
    const s = shortCompanyDescription('The company manufactures and distributes sophisticated industrial equipment for businesses across many countries worldwide.');
    expect(s.length).toBeLessThanOrEqual(90);
    expect(s).not.toContain('countries');
    expect(shortCompanyDescription()).toContain('not available');
  });
  it('counts only available directional peer comparisons, reversing debt and shares', () => {
    expect(peerHealth({ revenue: 50, debt_equity: 2, capex_pct: 0.2 }, { revenue: { median: 100 }, debt_equity: { median: 1 }, capex_pct: { median: 0.1 } })).toEqual({ count: 2, worse: 2, text: '2 of 2 worse than peers' });
    expect(peerHealth({}, {}).text).toBe('Peer comparison unavailable');
  });
  it('summarizes SEC sales trend and operating losses without filling missing values', () => {
    expect(shortBusinessNotes([{ values: { revenue: 100 } }, { values: { revenue: 80, operating_margin: -0.1 } }])).toEqual(['Sales have shrunk 1 year in a row', 'the core business lost money last fiscal year']);
    expect(shortBusinessNotes([{ values: {} }])).toEqual([]);
  });
});
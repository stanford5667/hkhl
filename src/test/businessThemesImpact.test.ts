import { describe, expect, it } from 'vitest';
import { compareToPeers, howToUse, trendOf, trendTone, MEASURES } from '@/lib/decision/fundamentalNotes';
import { freeCashFlow, shareChange, annualSeries, median } from '../../supabase/functions/_shared/businessMath';
import { validateThemes, mentionCount } from '../../supabase/functions/_shared/themeValidation';
import { portfolioValues, riskStats, reportCard, groupShare } from '@/lib/decision/portfolioImpact';

describe('fundamentalNotes', () => {
  it('four years of shrinking sales', () => {
    const t = trendOf([79, 63, 54, 53.1, 52.9]);
    expect(t).toEqual({ dir: 'down', streak: 4 });
    expect(howToUse('revenue', 'above', t, 52.9)).toBe('Four years of shrinking sales. A turnaround story needs this line to bend up first.');
  });
  it('peer bands and tones', () => {
    expect(compareToPeers(0.35, 0.46)).toBe('below');
    expect(compareToPeers(0.465, 0.46)).toBe('near');
    expect(compareToPeers(null, 0.46)).toBeNull();
    const debt = MEASURES.find(m => m.id === 'debt_equity')!;
    expect(trendTone(debt, { dir: 'up', streak: 2 })).toBe('bad');
    expect(trendTone(MEASURES.find(m => m.id === 'rnd_pct')!, { dir: 'up', streak: 2 })).toBe('unknown');
  });
  it('negative cash flow and dilution notes', () => {
    expect(howToUse('fcf', 'below', { dir: 'down', streak: 1 }, -4.9e9)).toMatch(/^Spends more cash than it brings in/);
    expect(howToUse('share_change', null, { dir: 'up', streak: 1 }, 0.058)).toMatch(/smaller slice/);
    expect(howToUse('gross_margin', 'below', { dir: 'down', streak: 1 }, null)).toMatch(/Not reported/);
  });
});

describe('business math', () => {
  it('free cash flow = OCF − |capex|; share change', () => {
    expect(freeCashFlow(29456, 18733)).toBe(10723);
    expect(freeCashFlow(100, -30)).toBe(70);
    expect(freeCashFlow(null, 5)).toBeNull();
    expect(shareChange(4090, 4232)).toBeCloseTo(-0.03355, 4);
    expect(shareChange(10, 0)).toBeNull();
    expect(median([3, 1, 2, 10])).toBe(2.5);
  });
  it('annual series keeps 10-K full-year facts, newest filing wins', () => {
    const s = annualSeries([
      { start: '2024-01-01', end: '2024-12-31', val: 1, form: '10-K', filed: '2025-01-01' },
      { start: '2024-01-01', end: '2024-12-31', val: 2, form: '10-K', filed: '2026-01-01' },
      { start: '2024-10-01', end: '2024-12-31', val: 9, form: '10-K', filed: '2025-01-01' },
      { start: '2024-01-01', end: '2024-12-31', val: 7, form: '10-Q', filed: '2025-01-01' },
    ], 'Revenues');
    expect(s.map(x => x.value)).toEqual([2]);
  });
});

describe('theme validation', () => {
  const allowed = new Set(['https://sec.gov/a', 'https://news/b']);
  const ev = (url: string) => ({ source_type: 'news', title: 't', url, date: '2026-12-01', quote: 'q' });
  it('rejects themes with fewer than 2 cited collected sources', () => {
    const r = validateThemes([
      { title: 'Good', direction: 'tailwind', what: 'w', watch_for: 'x', keyword: 'k', evidence: [ev('https://sec.gov/a'), ev('https://news/b')] },
      { title: 'Invented URL', direction: 'headwind', what: 'w', watch_for: 'x', keyword: 'k', evidence: [ev('https://sec.gov/a'), ev('https://made.up/c')] },
      { title: 'Same URL twice', direction: 'mixed', what: 'w', watch_for: 'x', keyword: 'k', evidence: [ev('https://sec.gov/a'), ev('https://sec.gov/a')] },
      { title: 'Bad dir', direction: 'up', what: 'w', watch_for: 'x', keyword: 'k', evidence: [ev('https://sec.gov/a'), ev('https://news/b')] },
    ], allowed);
    expect(r.themes.map(t => t.title)).toEqual(['Good']);
    expect(r.rejected.map(t => t.title)).toEqual(['Invented URL', 'Same URL twice', 'Bad dir']);
  });
  it('counts mentions case-insensitively', () => { expect(mentionCount('Foundry, foundry and FOUNDRY', 'foundry')).toBe(3); });
});

describe('portfolio impact', () => {
  const days = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2024, 0, 1) + i * 864e5).toISOString().slice(0, 10), close: f(i) }));
  it('beta of a 2× levered copy of SPY is 2; worst drop measured from value series', () => {
    const spy = days(300, i => 100 * (1 + 0.01 * Math.sin(i / 5)) * (1 + i * 0.0005));
    const r = spy.map((b, i) => (i ? b.close / spy[i - 1].close - 1 : 0));
    let v = 100; const lev = spy.map((b, i) => ({ date: b.date, close: (v *= 1 + 2 * r[i]) }));
    const vals = portfolioValues([{ ticker: 'L', shares: 1 }], { L: lev });
    const s = riskStats(vals, spy);
    expect(s.enough).toBe(true);
    expect(s.beta).toBeCloseTo(2, 6);
    expect(s.worstDrop!).toBeLessThan(0);
  });
  it('less than a year of history is not enough', () => {
    const spy = days(100, i => 100 + i);
    expect(riskStats(spy, spy)).toMatchObject({ enough: false, beta: null, worstDrop: null });
  });
  it('report card uses average risk-free rate and sector shares before/after', () => {
    const spy = days(300, i => 100 + i);
    const card = reportCard(spy, spy, [{ date: '2024-03-01', value: 5 }]);
    expect(card[0].year).toBe(2024); expect(card[0].riskFree).toBeCloseTo(0.05);
    const g = groupShare([{ ticker: 'A', shares: 10, sector: 'Tech', industry: 'Chips' }, { ticker: 'B', shares: 10, sector: 'Energy', industry: null }],
      { A: [{ date: 'd', close: 10 }], B: [{ date: 'd', close: 30 }] }, 'sector', { ticker: 'C', shares: 0, sector: 'Tech', industry: 'Chips' }, 100);
    expect(g.now).toBeCloseTo(0.25); expect(g.after).toBeCloseTo(200 / 500);
  });
});

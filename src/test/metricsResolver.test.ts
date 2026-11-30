import { describe, expect, it } from 'vitest';
import { resolveMetrics } from '@/lib/metrics/resolveMetrics';
import type { PeerStatsResponse } from '@/lib/evaluation/types';
import type { PriceBar } from '@/lib/decision/priceStats';

// Live INTC values from sector-peer-stats (Nov 2026). The page used to show different numbers for the same metric
// (fundamentals beta −0.06, 3Y volatility 68.8%, ROE 1.48%, revenue growth −14.0%). The resolver must use one source each.
const INTC: PeerStatsResponse = {
  available: true, sector: 'Technology', fundamentalsYear: 2025, currentPe: 143.5, peHistory: [],
  own: { pe: null, revenue_growth: -0.004670345, eps_growth: null, net_margin: -0.0050517, roe: -0.0023363, momentum_6m: -0.4994768, volatility_1y: 0.86985961, max_drawdown_1y: -0.63615723, beta_1y: 3.12838574 },
};

const bars = (closes: number[]): PriceBar[] => closes.map((c, i) => ({ date: new Date(Date.UTC(2025, 0, 2 + i)).toISOString().slice(0, 10), close: c }));

describe('resolveMetrics — one source per metric', () => {
  const m = resolveMetrics(INTC, []);
  it('beta comes from 1Y prices vs SPY, not the fundamentals field', () => {
    expect(m.beta.value).toBeCloseTo(3.13, 2);
    expect(m.beta.period).toBe('1 year vs SPY');
  });
  it('volatility is the 1-year annualised value, as a percent', () => {
    expect(m.volatility_1y.value).toBeCloseTo(87.0, 1);
    expect(m.volatility_1y.unit).toBe('pct');
  });
  it('ROE is SEC fiscal-year net income ÷ equity, as a percent', () => {
    expect(m.roe.value).toBeCloseTo(-0.23, 2);
    expect(m.roe.period).toContain('2025');
  });
  it('revenue growth reads revenue_growth, not net margin', () => {
    expect(m.revenue_growth.value).toBeCloseTo(-0.47, 2);
    expect(m.net_margin.value).toBeCloseTo(-0.51, 2);
    expect(m.revenue_growth.value).not.toBe(m.net_margin.value);
  });
  it('missing values say why instead of inventing a number', () => {
    expect(m.pe.value).toBeNull();
    expect(m.pe).toHaveProperty('reason');
  });
  it('worst drop comes from the snapshot bars over the past 12 months', () => {
    const series = Array.from({ length: 300 }, (_, i) => (i < 150 ? 100 + i * 0.1 : i < 200 ? 115 - (i - 150) * 1.15 : 57.5 + (i - 200) * 0.2));
    const r = resolveMetrics(INTC, bars(series));
    expect(r.max_drawdown_1y.value).toBeLessThan(-40);
    expect(r.max_drawdown_1y.source).toBe('Polygon daily closes');
  });
});

// SEC XBRL frames for INTC (CIK 50863), filing 0000050863-26-000011: FY2025 revenue $52.853B, FY2024 $53.101B,
// FY2025 net income −$267M, equity at FY2025 end $114.281B. The old −14.0% was FY2023 vs FY2022 ($54.2B vs $63.1B).
describe('secRatios — INTC FY2025 from SEC filings', () => {
  it('revenue growth is revenue ÷ prior-year revenue − 1, not net margin', async () => {
    const { secRatios } = await import('../../supabase/functions/_shared/evaluationMath');
    const r = secRatios({ rev: 52_853e6, revPrev: 53_101e6, ni: -267e6, equity: 114_281e6 });
    expect(r.revenue_growth! * 100).toBeCloseTo(-0.467, 3);
    // Changing net income must not move revenue growth.
    expect(secRatios({ rev: 52_853e6, revPrev: 53_101e6, ni: 5_000e6, equity: 114_281e6 }).revenue_growth).toBe(r.revenue_growth);
    expect(r.net_margin! * 100).toBeCloseTo(-0.505, 3);
  });
  it('ROE is net income ÷ shareholders\' equity, as a percent', async () => {
    const { secRatios } = await import('../../supabase/functions/_shared/evaluationMath');
    expect(secRatios({ rev: 52_853e6, revPrev: 53_101e6, ni: -267e6, equity: 114_281e6 }).roe! * 100).toBeCloseTo(-0.234, 3);
    expect(secRatios({ rev: 1, revPrev: 1, ni: 1, equity: -5 }).roe).toBeNull();
  });
});

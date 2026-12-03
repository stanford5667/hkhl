import { describe, expect, it } from 'vitest';
import { combineLots, correlationLabel, gain, holdingCorrelation, portfolioMeaning, portfolioView, rowAudit, weight, wholePortfolioChecks } from '@/lib/decision/myPortfolio';
import { presetSettings } from '@/lib/rules/catalog';
import type { CloseBar } from '../../supabase/functions/_shared/evaluationMath';
const lot = { ticker: 'INTC', shares: 10, cost: 200, kind: 'long-term' as const, sector: 'Tech', industry: 'Chips' };
const bars = (n: number): CloseBar[] => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10), close: 100 + i + Math.sin(i) * 5 }));
describe('My portfolio math', () => {
  it('combines the same stock held long-term and in multiple open trades once', () => {
    const rows = combineLots([lot, { ...lot, shares: 3, cost: 90, kind: 'trade' }, { ...lot, ticker: 'intc', shares: 2, cost: 50, kind: 'trade' }]);
    expect(rows).toHaveLength(1); expect(rows[0].tag).toBe('Both'); expect(rows[0].shares).toBe(15); expect(rows[0].longShares).toBe(10); expect(rows[0].tradeShares).toBe(5); expect(rows[0].cost).toBe(340);
    expect(rows.filter(r => r.longShares > 0)).toHaveLength(1); expect(rows.filter(r => r.tradeShares > 0)).toHaveLength(1);
  });
  it('weights use invested money and gains use combined cost', () => {
    expect(weight(300, 1000)).toBe(.3); expect(gain(300, 400)).toBe(-.25); expect(gain(200, 200)).toBe(0);
    expect(gain(100, null)).toBeNull(); expect(weight(100, null)).toBeNull(); expect(gain(100, 0)).toBeNull();
  });
  it('missing cost in any lot makes the combined gain unavailable', () => {
    expect(combineLots([lot, { ...lot, kind: 'trade', cost: null }])[0].cost).toBeNull();
  });
  it('labels correlations at the exact 0.6 and 0.3 boundaries', () => {
    expect(correlationLabel(.6)).toBe('moves closely'); expect(correlationLabel(.599)).toBe('0.60'); expect(correlationLabel(.3)).toBe('0.30'); expect(correlationLabel(.299)).toBe('moves differently'); expect(correlationLabel(-.7)).toBe('moves differently'); expect(correlationLabel(null)).toBe('—');
  });
  it('requires 120 shared closes and limits correlation to 12 months', () => {
    const a = bars(400); const end = a[a.length - 1].date;
    const x = holdingCorrelation(a, a, end); expect(x.value).toBeCloseTo(1); expect(x.days).toBeLessThan(400); expect(x.days).toBeGreaterThanOrEqual(120);
    expect(holdingCorrelation(a.slice(-119), a, end).value).toBeNull(); expect(holdingCorrelation(a.slice(-120), a, end).value).toBeCloseTo(1); expect(x.inputs).toHaveLength(x.days);
  });
  it('builds the close-holdings sentence without inventing industries', () => {
    expect(portfolioMeaning('INTC', ['NVDA', 'AMD'], 'Tech', .92, .25, true)).toBe('You already own 2 stocks (NVDA, AMD) that move closely with INTC, and Tech is 92.0% of your invested money. Adding INTC would add more of what you already have.');
  });
  it('explains diversification only with complete comparisons and sector below its limit', () => {
    expect(portfolioMeaning('INTC', [], 'Tech', .2, .25, true)).toContain('moves differently');
    expect(portfolioMeaning('INTC', [], 'Tech', .25, .25, true)).toContain('increase that sector share');
    expect(portfolioMeaning('INTC', [], 'Tech', .2, .25, false)).toContain('Not enough');
    expect(portfolioMeaning('INTC', [], null, null, .25, true)).toContain('Not enough');
  });
  it('reproduces shares × close, invested weights, gain and four-way split', () => {
    const rows = combineLots([lot, { ...lot, shares: 2, cost: 40, kind: 'trade' }]);
    const view = portfolioView(rows, { INTC: [{ date: '2026-12-02', close: 24 }, { date: '2026-12-03', close: 25 }] }, 'INTC', 200, 20);
    expect(view.invested).toBe(300); expect(view.account).toBe(500); expect(view.rows[0].weight).toBe(1); expect(view.rows[0].gain).toBe(.25);
    expect(view.daily).toBe(12); expect(view.longInvested).toBe(250); expect(view.trades).toBe(50); expect(view.longCash).toBe(150); expect(view.tradingCash).toBe(50);
    const audit = rowAudit(view.rows[0], 300, 'INTC'); expect(audit.steps.find(s => s.label === 'Value')?.formula).toBe('12 × 25'); expect(audit.steps.find(s => s.label === '% of invested money')?.formula).toBe('300 ÷ 300');
  });
  it('does not invent zero cash or silently exclude unpriced holdings', () => {
    const rows = combineLots([lot, { ...lot, ticker: 'AMD' }]);
    const view = portfolioView(rows, { INTC: [{ date: '2026-12-03', close: 25 }] }, 'INTC', null, 20);
    expect(view.invested).toBeNull(); expect(view.account).toBeNull(); expect(view.rows[0].weight).toBeNull(); expect(view.rows[1].value).toBeNull();
    expect(portfolioView([rows[0]], { INTC: [{ date: '2026-12-03', close: 25 }] }, 'INTC', null, 20).account).toBeNull();
  });
  it('daily account change is unavailable when prior closes cover different sessions', () => {
    const rows = combineLots([lot, { ...lot, ticker: 'AMD' }]);
    const view = portfolioView(rows, { INTC: [{ date: '2026-12-02', close: 24 }, { date: '2026-12-03', close: 25 }], AMD: [{ date: '2026-12-01', close: 30 }, { date: '2026-12-03', close: 35 }] }, 'INTC', 0, 20);
    expect(view.daily).toBeNull();
  });
  it('portfolio one-stock diagnostics use invested money, not cash or allocation size', () => {
    const rows = combineLots([lot, { ...lot, ticker: 'AMD', shares: 90 }]);
    const view = portfolioView(rows, { INTC: [{ date: '2026-12-03', close: 10 }], AMD: [{ date: '2026-12-03', close: 10 }] }, 'INTC', 9000, 20);
    const result = wholePortfolioChecks(view, presetSettings('balanced')).find(x => x.key === 'one_stock');
    expect(result?.status).toBe('✕ Fails'); expect(result?.text).toContain('2 stocks'); expect(result?.text).toContain('INTC 10.0%');
  });
});
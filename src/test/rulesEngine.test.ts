import { describe, it, expect } from 'vitest';
import { RULE_BY_KEY, evaluateAll, presetFromProfile, presetSettings, seedSettings, solve, split, saveBlockers, type RuleCtx } from '@/lib/rules/catalog';

const base = (o: Partial<RuleCtx> = {}): RuleCtx => ({
  mode: 'own', amount: 1000, account: 100_000, holdingsValue: 100_000, cash: null, tradingPct: 20, ticker: 'INTC', sectorName: 'Tech', industryName: 'Chips',
  heldValue: 0, heldBelowCost: false, holdingsCount: 4, sectorValue: 10_000, industryValue: 5_000, closest: { ticker: 'AMD', correlation: 0.5 },
  portfolioDrawdown: -0.05, stockWorstDrop1y: -0.5, betaPortfolio: 1, betaStock: 1, worstDrop3yAt: () => -0.2, netMargin: 5, pe: 20, peAvg5y: 18, hasExit: true, hasNote: false, ...o,
});
const S = presetSettings('balanced');
const ev = (key: string, c: RuleCtx) => RULE_BY_KEY[key].evaluate(c, S[key]);

describe('money split', () => {
  it('splits the account by trading part %', () => {
    expect(split(100_000, 20)).toEqual({ account: 100_000, longTerm: 80_000, trading: 20_000 });
    expect(split(null, 20).trading).toBeNull();
  });
});

describe('presets', () => {
  it('seeds from the questionnaire, Balanced by default', () => {
    expect(presetFromProfile('Aggressive', null)).toBe('growth');
    expect(presetFromProfile('Moderate', null)).toBe('balanced');
    expect(presetFromProfile(null, 10)).toBe('conservative');
    expect(presetFromProfile(null, null)).toBe('balanced');
  });
  it('uses the table values', () => {
    const c = presetSettings('conservative');
    expect([c.one_stock.value, c.sector_limit.value, c.industry_limit.value, c.drawdown_brake.value, c.loss_budget.value, c.risk_per_trade.value, c.total_open_risk.value]).toEqual([5, 20, 10, 8, 1, 0.5, 2]);
    expect([c.beta_range.min, c.beta_range.max]).toEqual([0.6, 0.9]);
    expect(presetSettings('growth').sector_limit.value).toBe(35);
  });
  it('migrates legacy trade rules and marks custom when they differ', () => {
    const r = seedSettings('balanced', { risk_per_trade_pct: 2, hold_days: 10, rule_with_trend: false, trade_rules_updated_at: '2026-01-01' });
    expect(r.preset).toBe('custom');
    expect(r.settings.risk_per_trade.value).toBe(2);
    expect(r.settings.time_limit.value).toBe(10);
    expect(r.settings.with_trend.enabled).toBe(false);
    expect(seedSettings('growth', {}).preset).toBe('growth');
  });
});

describe('shared rules', () => {
  it('sector limit fails when already over', () => expect(ev('sector_limit', base({ sectorValue: 90_000 })).result).toBe('fails'));
  it('sector limit caps the amount', () => {
    const o = ev('sector_limit', base({ sectorValue: 20_000, amount: 50_000 }));
    expect(o.result).toBe('capped');
    expect(o.maxAmount).toBeCloseTo(6666.67, 0); // (0.25·100k − 20k) ÷ 0.75
  });
  it('industry limit passes inside', () => expect(ev('industry_limit', base()).result).toBe('pass'));
  it('closest match fails above 0.80', () => expect(ev('closest_match', base({ closest: { ticker: 'AMD', correlation: 0.85 } })).result).toBe('fails'));
  it('cash floor needs a cash balance, then caps', () => {
    expect(ev('cash_floor', base()).result).toBe('unknown');
    expect(ev('cash_floor', base({ cash: 6000, account: 106_000, amount: 2000 })).result).toBe('capped');
  });
  it('drawdown brake', () => {
    expect(ev('drawdown_brake', base({ portfolioDrawdown: -0.13 })).result).toBe('fails');
    expect(ev('drawdown_brake', base({ portfolioDrawdown: -0.11 })).result).toBe('pass');
  });
  it('exit first and adding to a loser are process checks', () => {
    expect(ev('exit_first', base({ hasExit: false })).result).toBe('warn');
    expect(ev('no_add_loser', base({ heldBelowCost: true })).result).toBe('warn');
    expect(ev('no_add_loser', base({ heldBelowCost: true, hasNote: true })).result).toBe('pass');
  });
});

describe('long-term rules', () => {
  it('one-stock limit measures the long-term part', () => {
    const o = ev('one_stock', base({ amount: 10_000 }));
    expect(o.result).toBe('capped');
    expect(o.maxAmount).toBeCloseTo(6400); // 8% × 80k
  });
  it('loss budget = amount × worst drop ≤ budget', () => {
    const o = ev('loss_budget', base({ amount: 5000 }));
    expect(o.result).toBe('capped');
    expect(o.maxAmount).toBeCloseTo(4000); // 2% × 100k ÷ 0.5
  });
  it('beta range uses value-weighted betas', () => {
    expect(ev('beta_range', base({ betaPortfolio: 1, betaStock: 3, amount: 50_000 })).result).toBe('fails'); // 1.67
    expect(ev('beta_range', base({ betaPortfolio: 1.2, betaStock: 0.5, amount: 10_000 })).result).toBe('warn'); // moving toward
  });
  it('worst drop 3y', () => expect(ev('worst_drop_3y', base({ worstDrop3yAt: a => (a > 0 ? -0.3 : -0.2) })).result).toBe('fails'));
  it('rebalance band warns off target', () => expect(ev('rebalance_band', base({ amount: 30_000 })).result).toBe('warn'));
  it('quality floor warns, not fails', () => expect(ev('quality_floor', base({ netMargin: -3 })).result).toBe('warn'));
  it('price vs history', () => expect(RULE_BY_KEY.pe_vs_history.evaluate(base({ pe: 40, peAvg5y: 20 }), { enabled: true, value: 1.5 }).result).toBe('fails'));
});

const trade = (o: Partial<RuleCtx> = {}) => base({ mode: 'trade', shares: 10, amount: 500, trade: { entry: 50, stop: 45, target: 65, withTrend: true, edgeN: 40, edgeReal: true, earningsInHold: false, openRisk: 0, openCost: 0, weekLoss: null, oldestOpenDays: null }, ...o });
describe('trading rules', () => {
  it('risk per trade measures the trading part', () => {
    const o = ev('risk_per_trade', trade({ shares: 50, amount: 2500 }));
    expect(o.result).toBe('capped'); // 1% × 20k = $200 ÷ $5 = 40 shares
    expect(o.maxAmount).toBe(40 * 50);
  });
  it('total open risk includes open trades', () => expect(ev('total_open_risk', trade({ trade: { ...trade().trade!, openRisk: 800 } })).result).toBe('fails'));
  it('gain vs loss ≥ 2:1', () => expect(ev('reward_risk', trade({ trade: { ...trade().trade!, target: 55 } })).result).toBe('fails'));
  it('buy only when rising', () => expect(ev('with_trend', trade({ trade: { ...trade().trade!, withTrend: false } })).result).toBe('fails'));
  it('proven pattern needs n ≥ 30 and edge', () => expect(RULE_BY_KEY.proven_pattern.evaluate(trade({ trade: { ...trade().trade!, edgeN: 12 } }), { enabled: true, value: 30 }).result).toBe('fails'));
  it('no earnings before you sell', () => expect(ev('no_earnings', trade({ trade: { ...trade().trade!, earningsInHold: true } })).result).toBe('fails'));
  it('weekly loss and time limit monitors warn', () => {
    expect(ev('weekly_loss', trade({ trade: { ...trade().trade!, weekLoss: 700 } })).result).toBe('warn');
    expect(ev('time_limit', trade({ trade: { ...trade().trade!, oldestOpenDays: 25 } })).result).toBe('warn');
  });
  it('trading part size', () => expect(ev('trading_part_size', trade({ trade: { ...trade().trade!, openCost: 20_000 } })).result).toBe('fails'));
});

describe('solver', () => {
  it('names the binding rule and the next limit without it', () => {
    const r = solve(base({ sectorValue: 90_000, industryValue: 60_000 }), S, 80_000);
    expect(r.max).toBe(0);
    expect(r.text).toBe('$0 · blocked by your sector limit and industry limit');
    expect(r.without?.max).toBe(4000);
    expect(r.without?.binding.map(d => d.key)).toEqual(['loss_budget']);
    expect(r.withoutText).toBe('Without the sector limit and industry limit rules: $4,000, set by your loss budget');
  });
  it('finds the largest $10 step', () => {
    const r = solve(base({ stockWorstDrop1y: -0.33 }), S, 80_000);
    expect(r.max).toBe(6060); // 2000 ÷ 0.33 = 6060.6 → $6,060; one-stock 6,400; sector room 20k
    expect(r.binding[0].key).toBe('loss_budget');
  });
  it('trade solver returns shares', () => {
    const r = solve(trade(), S, 20_000);
    expect(r.unit).toBe('shares');
    expect(r.max).toBe(40);
    expect(r.binding[0].key).toBe('risk_per_trade');
  });
  it('save blockers list failing gates', () => {
    const c = base({ sectorValue: 90_000 });
    expect(saveBlockers(evaluateAll(c, S), solve(c, S, 80_000))).toContain('Sector limit');
  });
});

import { journalTotals } from '@/lib/rules/context';
describe('journal totals', () => {
  it('sums open risk/cost and this week\'s closed losses', () => {
    const now = new Date('2026-12-02T12:00:00Z'); // Wednesday
    const t = journalTotals([
      { entry: 50, stop: 45, shares: 10, opened_at: '2026-11-20T00:00:00Z', exit_price: null, exited_at: null },
      { entry: 20, stop: 18, shares: 100, opened_at: '2026-11-25T00:00:00Z', exit_price: 17, exited_at: '2026-12-01T12:00:00Z' },
    ], now);
    expect(t.openRisk).toBe(50); expect(t.openCost).toBe(500); expect(t.weekLoss).toBe(300); expect(t.oldestOpenDays).toBe(8);
  });
});

import { monitorHits } from '../../supabase/functions/_shared/rulesMonitor';
describe('rule monitors', () => {
  it('flags drawdown, weekly loss, rebalance and time limit', () => {
    const closes = (a: number[]) => a.map((c, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, close: c }));
    const hits = monitorHits(
      [{ ticker: 'A', shares: 10, closes: closes([100, 100, 80]) }, { ticker: 'B', shares: 1, closes: closes([100, 100, 100]) }],
      [{ id: 't1', ticker: 'A', entry: 50, shares: 10, opened_at: '2026-10-01T00:00:00Z', exit_price: null, exited_at: null },
       { id: 't2', ticker: 'B', entry: 50, shares: 10, opened_at: '2026-11-20T00:00:00Z', exit_price: 40, exited_at: '2026-12-01T00:00:00Z' }],
      { drawdown_brake: 12, weekly_loss: 3, rebalance_band: 5, time_limit: 20, tradingPct: 20, cash: 0 }, new Date('2026-12-02T12:00:00Z'));
    expect(hits.map(h => h.key).sort()).toEqual(['drawdown_brake', 'rebalance_band', 'rebalance_band', 'time_limit', 'weekly_loss']);
  });
});

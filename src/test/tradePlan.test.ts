import { describe, expect, it } from 'vitest';
import { buildTradePlan, DEFAULT_TRADE_RULES, roundStop, snapPrice, tradingExitDate, validPrices, validRules } from '@/lib/decision/tradePlan';
import { pastDropsStudy, similarSetupStudy, type PriceBar } from '@/lib/decision/priceStats';
import { readFileSync } from 'node:fs';
const bars: PriceBar[] = Array.from({ length: 220 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10), close: 100, high: 101, low: 99, open: 100 }));
const plan = { entry: 100, stop: 95, target: 110 };
describe('trade plan defaults and sizing', () => {
  it('uses the 14-day average true range, 1.3 multiplier and rounds stop DOWN to $0.10', () => {
    const p = buildTradePlan(bars, 10000, DEFAULT_TRADE_RULES);
    expect(p.atr).toBe(2); expect(p.suggested?.entry).toBe(100); expect(p.suggested?.stop).toBe(97.4);
    expect(roundStop(58.249999)).toBe(58.2);
    expect(p.audit.steps.find(s => s.label === 'Suggested sell-if before rounding')?.value).toBe('97.4');
  });
  it('uses the highest high over six months above entry as target', () => {
    const p = buildTradePlan(bars, null, DEFAULT_TRADE_RULES); expect(p.suggested?.target).toBe(101); expect(p.floor).toBe(99);
  });
  it('falls back to two times the price loss when no high is above entry', () => {
    const p = buildTradePlan(bars.map(b => ({ ...b, high: 100 })), null, DEFAULT_TRADE_RULES);
    expect(p.suggested?.stop).toBe(98.7); expect(p.suggested?.target).toBeCloseTo(102.6);
  });
  it('picks the position cap when it gives fewer shares', () => {
    const p = buildTradePlan(bars, 10000, DEFAULT_TRADE_RULES, plan);
    expect(p.riskShares).toBe(20); expect(p.positionShares).toBe(10); expect(p.shares).toBe(10); expect(p.limiting).toBe('position');
    expect(p.loss).toBe(50); expect(p.lossPct).toBe(0.5); expect(p.gainPct).toBe(1); expect(p.cost).toBe(1000);
  });
  it('picks the loss cap when it gives fewer shares, flooring both counts', () => {
    const p = buildTradePlan(bars, 10001, { ...DEFAULT_TRADE_RULES, maxPositionPct: 50 }, plan);
    expect(p.shares).toBe(20); expect(p.limiting).toBe('loss'); expect(p.lossPct).toBeCloseTo(100 / 10001 * 100);
  });
  it('does not invent account dollars, share count or account percentages', () => {
    const p = buildTradePlan(bars, null, DEFAULT_TRADE_RULES, plan);
    expect(p.stopPct).toBeCloseTo(-5); expect(p.targetPct).toBeCloseTo(10);
    expect(p.shares).toBeNull(); expect(p.lossPct).toBeNull(); expect(p.gainPct).toBeNull(); expect(p.loss).toBeNull();
  });
  it('does not substitute high and low values when OHLC inputs are missing', () => {
    const p = buildTradePlan(bars.map(({ date, close }) => ({ date, close })), 10000, DEFAULT_TRADE_RULES);
    expect(p.atr).toBeNull(); expect(p.prices).toBeNull(); expect(p.shares).toBeNull();
  });
  it('labels untouched rules as default and saved rules with their supplied timestamp', () => {
    const p = buildTradePlan(bars, 10000, DEFAULT_TRADE_RULES);
    expect(p.audit.steps.find(s => s.label === 'Loss limit (%)')?.source).toBe('Your settings · default');
    const saved = buildTradePlan(bars, 10000, { ...DEFAULT_TRADE_RULES, updatedAt: '2026-12-02T06:00:00Z' });
    expect(saved.audit.steps.find(s => s.label === 'Loss limit (%)')?.asOf).toBe('2026-12-02T06:00:00Z');
  });
  it('snaps dragged prices to $0.05 and rejects inverted plans', () => {
    expect(snapPrice(58.234)).toBe(58.25); expect(validPrices({ entry: 100, stop: 101, target: 110 })).toBe(false);
  });
  it('adds holding days after entry, skipping weekends and supplied holidays', () => {
    expect(tradingExitDate('2026-12-04', 1)).toBe('2026-12-07'); expect(tradingExitDate('2026-12-04', 1, ['2026-12-07'])).toBe('2026-12-08');
  });
  it('validates saved rule bounds', () => {
    expect(validRules({ ...DEFAULT_TRADE_RULES, riskPct: 0 })).toBe(false); expect(validRules({ ...DEFAULT_TRADE_RULES, maxPositionPct: 101 })).toBe(false); expect(validRules({ ...DEFAULT_TRADE_RULES, holdDays: 1.5 })).toBe(false);
  });
});
describe('20-day past drops', () => {
  it('counts any daily low reaching the relative sell-if before the 20th close', () => {
    const p = pastDropsStudy(bars, -1); expect(p.n).toBe(181); expect(p.stopFirst).toBe(181); expect(p.median).toBe(0);
    const deeper = pastDropsStudy(bars, -2); expect(deeper.stopFirst).toBe(0);
    expect(p.todayGap).toBe(similarSetupStudy(bars).todayGap);
  });
  it('does not invent stop touches without daily lows or a plan threshold', () => {
    expect(pastDropsStudy(bars.map(({ date, close }) => ({ date, close })), -1).stopFirst).toBeNull(); expect(pastDropsStudy(bars, null).stopFirst).toBeNull();
  });
  it('excludes events without all 20 future sessions', () => {
    const p = pastDropsStudy(bars.slice(0, 40), -1); expect(p.n).toBe(1); expect(p.rows[0].date).toBe(bars[19].date);
  });
});
describe('owner-only plan storage', () => {
  const sql = readFileSync('drizzle/migrations/0004_stock_trade_plans.sql', 'utf8');
  it('uniquely saves a plan per owner and ticker, with no guest grants', () => { expect(sql).toContain('UNIQUE(user_id, ticker)'); expect(sql).not.toMatch(/GRANT[^;]+TO anon/); });
  for (const command of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) it(`limits ${command} to the authenticated owner`, () => { expect(sql).toMatch(new RegExp(`FOR ${command} TO authenticated (?:USING|WITH CHECK) \\(user_id = \\(select auth\\.uid\\(\\)\\)\\)`)); });
  it('retains all four price/share values with a saved decision', () => { for (const field of ['trade_entry', 'trade_stop', 'trade_target', 'trade_shares']) expect(sql).toContain(`ADD COLUMN ${field}`); });
});

describe('live plan precision', () => {
  it('audits a small nonzero account loss without displaying a false zero', () => {
    const p = buildTradePlan(bars, 50000, { ...DEFAULT_TRADE_RULES, maxPositionPct: 15 }, { entry: 62.54, stop: 62.35, target: 142.35 });
    expect(p.lossPct).toBeCloseTo(119 * (62.54 - 62.35) / 50000 * 100);
    expect(p.audit.result).toBe('−0.05% of account');
    expect(p.audit.steps.find(s => s.label === 'Loss (% of account)')?.value).toBe(String(p.lossPct));
  });
});

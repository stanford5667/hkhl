import { lastMonths, type PriceBar } from './priceStats';
import type { Audit, AuditStep } from './provenance';
export const TRADE_PLAN_VERSION = 'v1.0';
/** Retain small genuine percentages instead of rounding them to a false zero. */
export const tradePercentNumber = (x: number) => x.toFixed(x !== 0 && Math.abs(x) < 0.1 ? Math.min(8, Math.max(2, Math.ceil(-Math.log10(Math.abs(x))))) : 1);
export const tradePercent = (x: number | null) => x == null ? '—' : `${x < 0 ? '−' : x > 0 ? '+' : ''}${tradePercentNumber(Math.abs(x))}%`;
export interface TradePrices { entry: number; stop: number; target: number }
export interface TradeRules { riskPct: number; maxPositionPct: number; holdDays: number; withTrend: boolean; noEarnings: boolean; updatedAt?: string | null }
export const DEFAULT_TRADE_RULES: TradeRules = { riskPct: 1, maxPositionPct: 10, holdDays: 20, withTrend: true, noEarnings: true };
export const validPrices = (p: TradePrices) => [p.entry, p.stop, p.target].every(v => Number.isFinite(v) && v > 0) && p.stop < p.entry && p.entry < p.target;
export const validRules = (r: TradeRules) => Number.isFinite(r.riskPct) && r.riskPct > 0 && r.riskPct <= 100 && Number.isFinite(r.maxPositionPct) && r.maxPositionPct > 0 && r.maxPositionPct <= 100 && Number.isInteger(r.holdDays) && r.holdDays >= 1 && r.holdDays <= 252;
export const snapPrice = (p: number) => Math.round(p * 20) / 20;
export const roundStop = (p: number) => Math.floor((p + 1e-9) * 10) / 10;
/** Weekday-only fallback; callers may supply verified exchange holiday dates. */
export function tradingExitDate(start: string, days: number, holidays: string[] = []) {
  const d = new Date(start.slice(0, 10) + 'T00:00:00Z');
  let count = 0;
  while (count < days) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !holidays.includes(d.toISOString().slice(0, 10))) count++; }
  return d.toISOString().slice(0, 10);
}
export interface TradePlanResult {
  prices: TradePrices | null; suggested: TradePrices | null; atr: number | null; floor: number | null;
  shares: number | null; riskShares: number | null; positionShares: number | null; limiting: 'position' | 'loss' | 'rules' | null; rulesNote?: string;
  loss: number | null; gain: number | null; cost: number | null; lossPct: number | null; gainPct: number | null;
  stopPct: number | null; targetPct: number | null; rewardRisk: number | null; exitDate: string;
  audit: Audit;
}
export function buildTradePlan(bars: PriceBar[], account: number | null, rules: TradeRules, edited: TradePrices | null = null, computedAt = new Date().toISOString(), settingsAt?: string | null, planAt?: string | null, override?: { shares: number; by: string; steps: AuditStep[] }): TradePlanResult {
  const last = bars[bars.length - 1], asOf = last?.date;
  const steps: AuditStep[] = [];
  const add = (label: string, value: unknown, formula?: string, kind: AuditStep['kind'] = 'calculated', source = 'Polygon.io daily bars + Your settings', time: string | null | undefined = asOf) => steps.push({ label, value: value == null ? '—' : String(value), formula, kind, source, asOf: time ?? undefined });
  add('Account size', account, undefined, 'user', 'Your settings', settingsAt ?? null);
  for (const [label, value] of [['Loss limit (%)', rules.riskPct], ['Position limit (%)', rules.maxPositionPct], ['Hold trading days', rules.holdDays], ['Buy only when rising', rules.withTrend], ['No earnings while holding', rules.noEarnings]] as const) add(label, value, undefined, 'user', rules.updatedAt ? 'Your settings' : 'Your settings · default', rules.updatedAt ?? null);
  const maxLoss = account && account > 0 ? account * rules.riskPct / 100 : null;
  add('Maximum loss dollars', maxLoss, `${account ?? '—'} × ${rules.riskPct} ÷ 100`);
  add('Latest close', last?.close, undefined, 'provider', 'Polygon.io');
  const trs: number[] = [];
  const tail = bars.slice(-15);
  if (tail.length === 15) for (let i = 1; i < tail.length; i++) {
    const b = tail[i], prev = tail[i - 1];
    add(`Daily high ${b.date}`, b.high, undefined, 'provider', 'Polygon.io', b.date);
    add(`Daily low ${b.date}`, b.low, undefined, 'provider', 'Polygon.io', b.date);
    add(`Previous close ${prev.date}`, prev.close, undefined, 'provider', 'Polygon.io', prev.date);
    if (b.high == null || b.low == null || ![b.high, b.low, prev.close].every(Number.isFinite)) continue;
    const tr = Math.max(b.high - b.low, Math.abs(b.high - prev.close), Math.abs(b.low - prev.close));
    trs.push(tr); add(`True range ${b.date}`, tr, `max(${b.high} − ${b.low}, abs(${b.high} − ${prev.close}), abs(${b.low} − ${prev.close}))`, 'calculated', 'Polygon.io high, low, previous close', b.date);
  }
  const atr = trs.length === 14 ? trs.reduce((s, x) => s + x, 0) / 14 : null;
  add('Typical daily move (14 days)', atr, trs.length === 14 ? `(${trs.join(' + ')}) ÷ 14` : 'Need 14 complete true ranges');
  const entry = last?.close ?? null;
  const rawStop = entry != null && atr != null ? entry - 1.3 * atr : null;
  const stop = rawStop == null ? null : roundStop(rawStop);
  add('Suggested sell-if before rounding', rawStop, `${entry ?? '—'} − 1.3 × ${atr ?? '—'}`);
  add('Suggested sell-if rounded down', stop, `floor(${rawStop ?? '—'} × 10) ÷ 10; rounded DOWN to $0.10`);
  const lows = lastMonths(bars, 3), highs = lastMonths(bars, 6);
  const lowsComplete = lows.length > 0 && lows.every(b => b.low != null), highsComplete = highs.length > 0 && highs.every(b => b.high != null);
  const minLow = lowsComplete ? Math.min(...lows.map(b => b.low ?? Infinity)) : null;
  const maxHigh = highsComplete ? Math.max(...highs.map(b => b.high ?? -Infinity)) : null;
  const floor = minLow != null && entry != null && minLow < entry ? minLow : null;
  add('Floor below buy price', floor, `${minLow ?? '—'} < ${entry ?? '—'}; omit when no low below buy`);
  add('3-month lowest low', minLow, `min(lows ${lows[0]?.date ?? '—'} through ${asOf ?? '—'}; CSV includes raw bars)`);
  add('6-month highest high', maxHigh, `max(highs ${highs[0]?.date ?? '—'} through ${asOf ?? '—'}; CSV includes raw bars)`);
  const target = entry != null && stop != null && highsComplete ? maxHigh != null && maxHigh > entry ? maxHigh : entry + 2 * (entry - stop) : null;
  add('Suggested take-profit', target, maxHigh != null && entry != null && maxHigh > entry ? `highest high ${maxHigh} > buy ${entry}` : `${entry ?? '—'} + 2 × (${entry ?? '—'} − ${stop ?? '—'})`);
  const candidate = entry != null && stop != null && target != null ? { entry, stop, target } : null;
  const suggested = candidate && validPrices(candidate) ? candidate : null;
  const prices = edited && validPrices(edited) ? edited : suggested;
  if (prices) for (const k of ['entry', 'stop', 'target'] as const) add(k === 'entry' ? 'Buy at' : k === 'stop' ? 'Sell if it falls to' : 'Take profit at', prices[k], edited ? 'Editable plan price; chart drag snaps to $0.05' : 'Suggested price from calculation above', edited ? 'user' : 'calculated', edited ? 'Your trade plan' : 'Polygon.io daily bars', edited ? planAt ?? null : asOf);
  const perShare = prices ? prices.entry - prices.stop : null;
  const stopPct = prices ? (prices.stop / prices.entry - 1) * 100 : null;
  const targetPct = prices ? (prices.target / prices.entry - 1) * 100 : null;
  add('Drop (% of stock price)', stopPct, `(${prices?.stop ?? '—'} ÷ ${prices?.entry ?? '—'} − 1) × 100`);
  add('Gain (% of stock price)', targetPct, `(${prices?.target ?? '—'} ÷ ${prices?.entry ?? '—'} − 1) × 100`);
  const riskShares = maxLoss != null && perShare != null ? Math.floor(maxLoss / perShare) : null;
  const positionShares = account && prices ? Math.floor(account * rules.maxPositionPct / 100 / prices.entry) : null;
  const shares = override ? override.shares : riskShares != null && positionShares != null ? Math.min(riskShares, positionShares) : null;
  const limiting = override ? 'rules' as const : shares == null ? null : positionShares != null && riskShares != null && positionShares < riskShares ? 'position' : 'loss';
  if (override) { for (const st of override.steps) steps.push(st); }
  add('Shares by loss limit', riskShares, `floor(${maxLoss ?? '—'} ÷ (${prices?.entry ?? '—'} − ${prices?.stop ?? '—'}))`);
  add('Shares by position limit', positionShares, `floor(${account ?? '—'} × ${rules.maxPositionPct} ÷ 100 ÷ ${prices?.entry ?? '—'})`);
  add('Shares you can buy', shares, override ? `Most shares keeping every enabled rule; ${override.by}` : `min(${riskShares ?? '—'}, ${positionShares ?? '—'}); decided by ${limiting ?? '—'} limit`);
  const loss = shares != null && perShare != null ? shares * perShare : null, gain = shares != null && prices ? shares * (prices.target - prices.entry) : null, cost = shares != null && prices ? shares * prices.entry : null;
  const lossPct = loss != null && account ? loss / account * 100 : null, gainPct = gain != null && account ? gain / account * 100 : null;
  const rewardRisk = prices && perShare ? (prices.target - prices.entry) / perShare : null;
  add('Position cost', cost, `${shares ?? '—'} × ${prices?.entry ?? '—'}`);
  add('Loss dollars', loss, `${shares ?? '—'} × (${prices?.entry ?? '—'} − ${prices?.stop ?? '—'})`);
  add('Gain dollars', gain, `${shares ?? '—'} × (${prices?.target ?? '—'} − ${prices?.entry ?? '—'})`);
  add('Loss (% of account)', lossPct, `${loss ?? '—'} ÷ ${account ?? '—'} × 100`);
  add('Gain (% of account)', gainPct, `${gain ?? '—'} ÷ ${account ?? '—'} × 100`);
  add('Could gain / could lose', rewardRisk, `(${prices?.target ?? '—'} − ${prices?.entry ?? '—'}) ÷ (${prices?.entry ?? '—'} − ${prices?.stop ?? '—'})`);
  const exitDate = tradingExitDate(computedAt, rules.holdDays);
  add('Entry date', computedAt.slice(0, 10), 'Today, not the last close date', 'calculated', 'Calculation time', computedAt);
  add('Planned sell date', exitDate, `Add ${rules.holdDays} weekdays after entry date; skip weekends. Market holiday calendar not supplied.`, 'calculated', 'Your settings + weekday calendar', computedAt);
  const audit: Audit = { result: lossPct == null ? stopPct == null ? '—' : `${tradePercent(stopPct)} of stock price` : `${tradePercent(-lossPct)} of account`, rule: 'Use the smaller whole-share count from the loss and position limits.', method: 'Average 14 daily true ranges, use a 1.3× move sell-if rounded down to ten cents, and use the six-month high or a two-to-one fallback. Shares are rounded down. Losses exclude fees, gaps and slippage: execution at the sell-if price is not guaranteed. Display percentages to one decimal; dollars to cents or whole dollars.', verify: 'Download the daily high, low and close values. Repeat each formula above and compare your saved prices and rules.', methodVersion: TRADE_PLAN_VERSION, computedAt, steps, rows: [...steps.map(s => ({ label: s.label, value: s.value, formula: s.formula ?? '', kind: s.kind, source: s.source, asOf: s.asOf ?? '' })), ...bars.map(b => ({ date: b.date, close: b.close, high: b.high ?? '', low: b.low ?? '' }))] };
  return { rulesNote: override?.by, prices, suggested, atr, floor, shares, riskShares, positionShares, limiting, loss, gain, cost, lossPct, gainPct, stopPct, targetPct, rewardRisk, exitDate, audit };
}

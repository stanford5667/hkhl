// Investor rules engine: pure, shared by the stock page, Portfolio impact and tests.
import type { AuditStep } from '@/lib/decision/provenance';

export type Scope = 'shared' | 'core' | 'trading';
export type Kind = 'gate' | 'size' | 'monitor' | 'process';
export type Result = 'pass' | 'capped' | 'fails' | 'warn' | 'unknown';
export type Preset = 'conservative' | 'balanced' | 'growth';
export type Mode = 'own' | 'trade';
export const RULES_VERSION = 'v1.0';
export const RESULT_LABEL: Record<Result, string> = { pass: '✓ Pass', capped: '! Capped', fails: '✕ Fails', warn: '! Warn', unknown: '— Can\'t check yet' };
export const KIND_LABEL: Record<Kind, string> = { gate: 'Gate', size: 'Size', monitor: 'Monitor', process: 'Process' };
export const SCOPE_LABEL: Record<Scope, string> = { shared: 'Shared · whole account', core: 'Long-term part', trading: 'Trading part' };
export const PRESET_LABEL: Record<Preset | 'custom', string> = { conservative: 'Conservative', balanced: 'Balanced', growth: 'Growth', custom: 'Custom' };

/** value: one number (percent points, ratio or days); range rules use min/max. */
export interface Setting { enabled: boolean; value: number | null; min?: number; max?: number }
export type Settings = Record<string, Setting>;

export interface RuleCtx {
  mode: Mode;
  /** Dollars added (Own) or shares × buy price (Trade). */
  amount: number;
  shares?: number;
  /** Holdings value + cash (cash 0 when not entered). */
  account: number | null;
  holdingsValue: number | null;
  cash: number | null;
  tradingPct: number;
  ticker: string;
  sectorName: string | null; industryName: string | null;
  heldValue: number; heldBelowCost: boolean; holdingsCount: number;
  sectorValue: number | null; industryValue: number | null;
  closest: { ticker: string; correlation: number } | null;
  portfolioDrawdown: number | null; // current fall from peak, negative fraction
  stockWorstDrop1y: number | null; // negative fraction
  betaPortfolio: number | null; betaStock: number | null;
  worstDrop3yAt: ((amount: number) => number | null) | null; // negative fraction
  netMargin: number | null; pe: number | null; peAvg5y: number | null;
  trade?: { entry: number; stop: number; target: number; withTrend: boolean | null; edgeN: number | null; edgeReal: boolean | null; earningsInHold: boolean | null; openRisk: number; openCost: number; weekLoss: number | null; oldestOpenDays: number | null };
  hasExit: boolean; hasNote: boolean;
  asOf?: string;
}

export interface RuleOutcome { key: string; result: Result; before: string; after: string; limit: string; text: string; maxAmount?: number; auditSteps: AuditStep[] }
export interface RuleDef {
  key: string; scope: Scope; kind: Kind; name: string; description: string; why: string;
  unit: 'pct' | 'ratio' | 'days' | 'range' | 'none';
  modes: Mode[];
  defaults: Record<Preset, Omit<Setting, 'enabled'>>; defaultOn: boolean;
  evaluate: (c: RuleCtx, s: Setting) => RuleOutcome;
}

const usd = (v: number | null | undefined) => v == null || !Number.isFinite(v) ? '—' : `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const pc = (v: number | null | undefined, d = 1) => v == null || !Number.isFinite(v) ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(d)}%`;
const n2 = (v: number | null | undefined) => v == null || !Number.isFinite(v) ? '—' : v.toFixed(2);
const all = (v: Omit<Setting, 'enabled'>): Record<Preset, Omit<Setting, 'enabled'>> => ({ conservative: v, balanced: v, growth: v });
const by = (c: number, b: number, g: number) => ({ conservative: { value: c }, balanced: { value: b }, growth: { value: g } });
const step = (label: string, value: string, formula?: string, kind: AuditStep['kind'] = 'calculated', source = 'Your rules + portfolio'): AuditStep => ({ label, value, formula, kind, source });
const lim = (label: string, s: Setting, unit = '%') => step(`${label} (your rule)`, `${s.value ?? '—'}${unit}`, undefined, 'user', 'Your rules');

export const split = (account: number | null, tradingPct: number) => account == null ? { account: null, longTerm: null, trading: null }
  : { account, longTerm: account * (1 - tradingPct / 100), trading: account * tradingPct / 100 };

/** Total after buying: cash moves into stock; with no cash entered the purchase is new money. */
const totalAfter = (c: RuleCtx) => c.account == null ? null : c.cash != null && c.cash > 0 ? c.account : c.account + c.amount;
const unknown = (key: string, reason: string, limit = '—'): RuleOutcome => ({ key, result: 'unknown', before: '—', after: '—', limit, text: reason, auditSteps: [step('Missing input', reason, undefined, 'calculated', 'Your rules')] });
/** Size rule: cap at `room` dollars. */
function sized(key: string, c: RuleCtx, room: number, before: string, after: string, limit: string, passText: string, capText: (max: number) => string, steps: AuditStep[]): RuleOutcome {
  const max = Math.max(0, room);
  const result: Result = c.amount <= max + 1e-6 ? 'pass' : max > 0 ? 'capped' : 'fails';
  return { key, result, before, after, limit, text: result === 'pass' ? passText : capText(max), maxAmount: max, auditSteps: [...steps, step('Most this rule allows', usd(max))] };
}

function groupRule(key: 'sector_limit' | 'industry_limit', label: string): RuleDef['evaluate'] {
  return (c, s) => {
    const val = key === 'sector_limit' ? c.sectorValue : c.industryValue;
    const name = (key === 'sector_limit' ? c.sectorName : c.industryName) ?? label;
    if (val == null || c.account == null || !c.account) return unknown(key, `Add holdings with share counts to check your ${label} share.`, `${s.value}%`);
    const L = (s.value ?? 0) / 100, before = val / c.account, total = totalAfter(c)!, after = (val + c.amount) / total;
    const steps = [step(`${name} value now`, usd(val), 'Σ shares × last close', 'calculated', 'Polygon.io closes + your holdings'), step('Account', usd(c.account), 'holdings + cash'), step('Share now', pc(before), `${usd(val)} ÷ ${usd(c.account)}`), step('Share after', pc(after), `(${usd(val)} + ${usd(c.amount)}) ÷ ${usd(total)}`), lim(`${label} limit`, s)];
    const room = c.cash != null && c.cash > 0 ? L * total - val : (L * c.account - val) / (1 - L);
    const o = sized(key, c, room, pc(before, 0), pc(after, 0), `${s.value}%`, `${name} would be ${pc(after, 0)} of your account, inside your ${s.value}% limit.`,
      max => before >= L ? `${name} is already ${pc(before, 0)} of your account, above your ${s.value}% limit.` : `Up to ${usd(max)} keeps ${name} inside your ${s.value}% limit.`, steps);
    return { ...o, result: o.result === 'capped' ? 'capped' : o.result };
  };
}

export const RULES: RuleDef[] = [
  { key: 'sector_limit', scope: 'shared', kind: 'gate', unit: 'pct', modes: ['own', 'trade'], defaultOn: true, defaults: by(20, 25, 35), name: 'Sector limit', description: 'Most of your account in one sector', why: 'One bad year for a sector should not sink the whole account.', evaluate: groupRule('sector_limit', 'sector') },
  { key: 'industry_limit', scope: 'shared', kind: 'gate', unit: 'pct', modes: ['own', 'trade'], defaultOn: true, defaults: by(10, 15, 20), name: 'Industry limit', description: 'Most in one SEC industry', why: 'Companies in the same industry often fall together.', evaluate: groupRule('industry_limit', 'industry') },
  { key: 'closest_match', scope: 'shared', kind: 'gate', unit: 'ratio', modes: ['own', 'trade'], defaultOn: true, defaults: all({ value: 0.8 }), name: 'Closest-match limit', description: 'How closely it can move with something you own', why: 'Two stocks that move together are close to one bet.', evaluate: (c, s) => {
    if (!c.closest) return unknown('closest_match', 'Need holdings with a year of shared prices to compare.', n2(s.value));
    const ok = c.closest.correlation <= (s.value ?? 1);
    return { key: 'closest_match', result: ok ? 'pass' : 'fails', before: `${c.closest.ticker} ${n2(c.closest.correlation)}`, after: `${c.closest.ticker} ${n2(c.closest.correlation)}`, limit: `≤ ${n2(s.value)}`,
      text: ok ? `It moves most like ${c.closest.ticker} (${n2(c.closest.correlation)}), under your ${n2(s.value)} limit.` : `It moves almost in step with ${c.closest.ticker} (${n2(c.closest.correlation)}), above your ${n2(s.value)} limit.`,
      maxAmount: ok ? undefined : 0, auditSteps: [step(`1-year daily-return correlation with ${c.closest.ticker}`, n2(c.closest.correlation), 'Pearson correlation of daily returns', 'calculated', 'Polygon.io daily closes'), step('Limit (your rule)', n2(s.value), undefined, 'user', 'Your rules')] };
  } },
  { key: 'cash_floor', scope: 'shared', kind: 'gate', unit: 'pct', modes: ['own', 'trade'], defaultOn: true, defaults: all({ value: 5 }), name: 'Cash floor', description: 'Cash you always keep', why: 'Cash lets you act in a sell-off without selling at the bottom.', evaluate: (c, s) => {
    if (c.cash == null || c.account == null) return unknown('cash_floor', 'Add your cash balance in Edit rules to check this.', `${s.value}%`);
    const L = (s.value ?? 0) / 100, after = (c.cash - c.amount) / c.account;
    return sized('cash_floor', c, c.cash - L * c.account, pc(c.cash / c.account, 0), pc(after, 0), `≥ ${s.value}%`, `Cash would be ${pc(after, 0)} of your account, above your ${s.value}% floor.`, max => `Spending more than ${usd(max)} takes cash below your ${s.value}% floor.`,
      [step('Cash (you entered)', usd(c.cash), undefined, 'user', 'Your settings'), step('Cash after', pc(after), `(${usd(c.cash)} − ${usd(c.amount)}) ÷ ${usd(c.account)}`), lim('Cash floor', s)]);
  } },
  { key: 'drawdown_brake', scope: 'shared', kind: 'gate', unit: 'pct', modes: ['own', 'trade'], defaultOn: true, defaults: by(8, 12, 18), name: 'Drawdown brake', description: 'Pause new buys when the account is down this much from its peak', why: 'Stops you adding risk while already losing.', evaluate: (c, s) => {
    if (c.portfolioDrawdown == null) return unknown('drawdown_brake', 'Need a year of prices for your holdings.', `−${s.value}%`);
    const hit = c.portfolioDrawdown <= -(s.value ?? 100) / 100;
    return { key: 'drawdown_brake', result: hit ? 'fails' : 'pass', before: pc(c.portfolioDrawdown, 0), after: pc(c.portfolioDrawdown, 0), limit: `−${s.value}%`, maxAmount: hit ? 0 : undefined,
      text: hit ? `Your holdings are ${pc(c.portfolioDrawdown, 0)} from their peak, past your −${s.value}% brake. New buys wait until you review.` : `Your holdings are ${pc(c.portfolioDrawdown, 0)} from their peak, inside your −${s.value}% brake.`,
      auditSteps: [step('Fall from peak', pc(c.portfolioDrawdown), 'latest value ÷ highest value − 1 (current share counts)', 'calculated', 'Polygon.io closes + your holdings'), lim('Brake', s)] };
  } },
  { key: 'exit_first', scope: 'shared', kind: 'process', unit: 'none', modes: ['own', 'trade'], defaultOn: true, defaults: all({ value: null }), name: 'Write your exit before buying', description: 'Needs a sell-if price or a sell condition', why: 'Deciding when to sell before you buy avoids hoping later.', evaluate: c => ({ key: 'exit_first', result: c.hasExit ? 'pass' : 'warn', before: '—', after: '—', limit: 'required',
    text: c.hasExit ? (c.mode === 'trade' ? 'Your plan has a sell-if price.' : 'You have a sell condition written.') : 'Write a sell condition in "Notes & setup" before saving Buy.', auditSteps: [step('Exit written', c.hasExit ? 'yes' : 'no', undefined, 'user', 'Your notes / plan')] }) },
  { key: 'no_add_loser', scope: 'shared', kind: 'process', unit: 'none', modes: ['own', 'trade'], defaultOn: true, defaults: all({ value: null }), name: 'No adding to a loser without a review', description: 'If you hold it below cost, write a note first', why: 'Averaging down should be a decision, not a reflex.', evaluate: c => ({ key: 'no_add_loser', result: !c.heldBelowCost || c.hasNote ? 'pass' : 'warn', before: '—', after: '—', limit: 'note required',
    text: !c.heldBelowCost ? `You don't hold ${c.ticker} below what you paid.` : c.hasNote ? 'You hold it below cost and wrote a note.' : `You hold ${c.ticker} below what you paid. Add a note before saving Buy.`, auditSteps: [step('Held below cost', c.heldBelowCost ? 'yes' : 'no', 'last close < your cost per share', 'calculated', 'Your holdings + Polygon.io')] }) },

  { key: 'one_stock', scope: 'core', kind: 'size', unit: 'pct', modes: ['own'], defaultOn: true, defaults: by(5, 8, 10), name: 'One-stock limit', description: 'Most of the long-term part in one stock', why: 'No single company can do too much damage.', evaluate: (c, s) => {
    const p = split(c.account, c.tradingPct).longTerm;
    if (p == null || !p) return unknown('one_stock', 'Add holdings or an account size to check.', `${s.value}%`);
    const L = (s.value ?? 0) / 100, after = (c.heldValue + c.amount) / p;
    return sized('one_stock', c, L * p - c.heldValue, pc(c.heldValue / p), pc(after), `${s.value}%`, `${usd(c.heldValue + c.amount)} would be ${pc(after)} of your long-term part, inside your ${s.value}% limit.`, max => `Up to ${usd(max)} keeps ${c.ticker} inside ${s.value}% of your long-term part.`,
      [step('Long-term part', usd(p), `account × (1 − ${c.tradingPct}%)`), step(`${c.ticker} you already hold`, usd(c.heldValue)), step('Share after', pc(after), `(${usd(c.heldValue)} + ${usd(c.amount)}) ÷ ${usd(p)}`), lim('One-stock limit', s)]);
  } },
  { key: 'loss_budget', scope: 'core', kind: 'size', unit: 'pct', modes: ['own'], defaultOn: true, defaults: by(1, 2, 3), name: 'Loss budget', description: 'Amount × its worst 1-year drop, as % of the account', why: 'Keeps a repeat of its worst year to a loss you chose in advance.', evaluate: (c, s) => {
    if (c.stockWorstDrop1y == null || c.account == null) return unknown('loss_budget', c.account == null ? 'Add holdings or an account size to check.' : 'Not enough price history for its worst drop.', `${s.value}%`);
    const dd = Math.abs(c.stockWorstDrop1y), budget = c.account * (s.value ?? 0) / 100, loss = c.amount * dd;
    return sized('loss_budget', c, dd ? budget / dd : Infinity, '—', pc(loss / c.account), `${s.value}%`, `If it repeats its worst drop (${pc(-dd, 0)}), you'd lose ${usd(loss)}, inside your ${usd(budget)} budget.`, max => `Above ${usd(max)}, a repeat of its ${pc(-dd, 0)} worst drop costs more than your ${usd(budget)} budget.`,
      [step('Worst drop, last 12 months', pc(-dd), undefined, 'calculated', 'Polygon.io daily bars'), step('Budget', usd(budget), `${usd(c.account)} × ${s.value}%`), step('Loss if repeated', usd(loss), `${usd(c.amount)} × ${pc(dd)}`)]);
  } },
  { key: 'beta_range', scope: 'core', kind: 'gate', unit: 'range', modes: ['own'], defaultOn: true, defaults: { conservative: { value: null, min: 0.6, max: 0.9 }, balanced: { value: null, min: 0.8, max: 1.1 }, growth: { value: null, min: 0.9, max: 1.3 } }, name: 'Portfolio beta range', description: 'How much the account moves with the market', why: 'Keeps the account swinging about as much as you planned.', evaluate: (c, s) => {
    if (c.betaPortfolio == null || c.betaStock == null || !c.holdingsValue) return unknown('beta_range', 'Need 1 year of prices for your holdings and this stock.', `${s.min}–${s.max}`);
    const v = c.holdingsValue, after = (v * c.betaPortfolio + c.amount * c.betaStock) / (v + c.amount);
    const inside = after >= (s.min ?? -9) && after <= (s.max ?? 9), toward = Math.abs(after - clamp(after, s)) < Math.abs(c.betaPortfolio - clamp(c.betaPortfolio, s));
    return { key: 'beta_range', result: inside ? 'pass' : toward ? 'warn' : 'fails', before: n2(c.betaPortfolio), after: n2(after), limit: `${s.min}–${s.max}`, maxAmount: inside || toward ? undefined : 0,
      text: inside ? `Account beta would be ${n2(after)}, inside your ${s.min}–${s.max} range.` : toward ? `Account beta ${n2(c.betaPortfolio)} is outside ${s.min}–${s.max}; adding moves it closer (${n2(after)}).` : `Account beta would be ${n2(after)}, outside your ${s.min}–${s.max} range.`,
      auditSteps: [step('Account beta now', n2(c.betaPortfolio), 'slope of daily returns vs SPY', 'calculated', 'Polygon.io closes'), step(`${c.ticker} beta`, n2(c.betaStock), undefined, 'calculated', 'Polygon.io closes'), step('Beta after', n2(after), `(${usd(v)} × ${n2(c.betaPortfolio)} + ${usd(c.amount)} × ${n2(c.betaStock)}) ÷ ${usd(v + c.amount)}`)] };
  } },
  { key: 'worst_drop_3y', scope: 'core', kind: 'gate', unit: 'pct', modes: ['own'], defaultOn: true, defaults: all({ value: 25 }), name: 'Portfolio worst drop (3 years)', description: 'Largest past fall of the account with this stock added', why: 'Checks the whole account, not just this stock.', evaluate: (c, s) => {
    const after = c.worstDrop3yAt?.(c.amount) ?? null, before = c.worstDrop3yAt?.(0) ?? null;
    if (after == null) return unknown('worst_drop_3y', 'Need 1+ year of shared prices for your holdings.', `−${s.value}%`);
    const ok = after >= -(s.value ?? 100) / 100;
    return { key: 'worst_drop_3y', result: ok ? 'pass' : 'fails', before: pc(before, 0), after: pc(after, 0), limit: `−${s.value}%`,
      text: ok ? `With it added, the account's worst past drop is ${pc(after, 0)}, inside −${s.value}%.` : `With it added, the account's worst past drop would be ${pc(after, 0)}, beyond −${s.value}%.`,
      auditSteps: [step('Worst drop before', pc(before), 'largest peak-to-trough of Σ shares × close', 'calculated', 'Polygon.io closes'), step('Worst drop after', pc(after), 'same with the amount added at today’s price'), lim('Limit', s)] };
  } },
  { key: 'rebalance_band', scope: 'core', kind: 'monitor', unit: 'pct', modes: ['own'], defaultOn: true, defaults: all({ value: 5 }), name: 'Rebalance band', description: '± points from its target weight (equal weight until you set targets)', why: 'A reminder to trim winners and top up laggards.', evaluate: (c, s) => {
    const p = split(c.account, c.tradingPct).longTerm;
    if (!p) return unknown('rebalance_band', 'Add holdings to check.', `±${s.value} pts`);
    const n = c.holdingsCount + (c.heldValue > 0 ? 0 : 1), target = 1 / Math.max(1, n), w = (c.heldValue + c.amount) / p, gap = (w - target) * 100;
    const ok = Math.abs(gap) <= (s.value ?? 100);
    return { key: 'rebalance_band', result: ok ? 'pass' : 'warn', before: pc(c.heldValue / p, 0), after: pc(w, 0), limit: `${pc(target, 0)} ± ${s.value}`, text: ok ? `${pc(w, 0)} vs a ${pc(target, 0)} equal-weight target, inside ±${s.value} points.` : `${pc(w, 0)} vs a ${pc(target, 0)} equal-weight target, ${Math.abs(gap).toFixed(0)} points off.`,
      auditSteps: [step('Target (equal weight)', pc(target), `1 ÷ ${n} holdings`), step('Weight after', pc(w), `(${usd(c.heldValue)} + ${usd(c.amount)}) ÷ ${usd(p)}`)] };
  } },
  { key: 'quality_floor', scope: 'core', kind: 'gate', unit: 'none', modes: ['own'], defaultOn: true, defaults: all({ value: 0 }), name: 'Quality floor', description: 'Warn when the company lost money last year (net margin ≤ 0)', why: 'Losses are not a no, but they deserve a second look.', evaluate: c => c.netMargin == null ? unknown('quality_floor', 'Profit margin not in the latest annual report.', '> 0%')
    : { key: 'quality_floor', result: c.netMargin > 0 ? 'pass' : 'warn', before: pc(c.netMargin / 100), after: pc(c.netMargin / 100), limit: '> 0%', text: c.netMargin > 0 ? `It kept ${pc(c.netMargin / 100)} of sales as profit.` : `It lost money last year (margin ${pc(c.netMargin / 100)}). Not a block, just a flag.`, auditSteps: [step('Net margin (SEC annual report)', pc(c.netMargin / 100), 'net income ÷ revenue', 'calculated', 'SEC annual filings')] } },
  { key: 'pe_vs_history', scope: 'core', kind: 'gate', unit: 'ratio', modes: ['own'], defaultOn: false, defaults: all({ value: 1.5 }), name: 'Price vs its own history', description: 'Price vs profit at most this many times its 5-year average', why: 'Avoids paying far more than usual for the same business.', evaluate: (c, s) => {
    if (c.pe == null || c.peAvg5y == null || c.pe <= 0 || c.peAvg5y <= 0) return unknown('pe_vs_history', 'Profits near zero or missing, so price vs profit can\'t be judged.', `≤ ${s.value}×`);
    const r = c.pe / c.peAvg5y, ok = r <= (s.value ?? 99);
    return { key: 'pe_vs_history', result: ok ? 'pass' : 'fails', before: `${r.toFixed(2)}×`, after: `${r.toFixed(2)}×`, limit: `≤ ${s.value}×`, maxAmount: ok ? undefined : 0, text: `Price vs profit is ${r.toFixed(1)}× its 5-year average (limit ${s.value}×).`, auditSteps: [step('P/E now', n2(c.pe), undefined, 'calculated', 'SEC filings + Polygon.io'), step('5-year average', n2(c.peAvg5y)), step('Ratio', r.toFixed(2), `${n2(c.pe)} ÷ ${n2(c.peAvg5y)}`)] };
  } },

  { key: 'risk_per_trade', scope: 'trading', kind: 'size', unit: 'pct', modes: ['trade'], defaultOn: true, defaults: by(0.5, 1, 1), name: 'Risk per trade', description: 'Loss if it hits your sell-if, % of the trading part', why: 'Many small, fixed losses are survivable.', evaluate: (c, s) => tradeSize('risk_per_trade', c, s, t => (t.entry - t.stop), 0, 'loss if stopped') },
  { key: 'total_open_risk', scope: 'trading', kind: 'size', unit: 'pct', modes: ['trade'], defaultOn: true, defaults: by(2, 4, 6), name: 'Total open risk', description: 'All open trades\' losses if stopped, % of the trading part', why: 'Several trades can go wrong on the same day.', evaluate: (c, s) => tradeSize('total_open_risk', c, s, t => (t.entry - t.stop), c.trade?.openRisk ?? 0, 'open risk') },
  { key: 'weekly_loss', scope: 'trading', kind: 'monitor', unit: 'pct', modes: ['trade'], defaultOn: true, defaults: all({ value: 3 }), name: 'Weekly loss limit', description: 'Stop and review after losing this much of the trading part in a week', why: 'A losing streak is the time to slow down.', evaluate: (c, s) => {
    const p = split(c.account, c.tradingPct).trading;
    if (!c.trade || c.trade.weekLoss == null || !p) return unknown('weekly_loss', 'No closed trades this week.', `${s.value}%`);
    const r = c.trade.weekLoss / p, hit = r >= (s.value ?? 100) / 100;
    return { key: 'weekly_loss', result: hit ? 'warn' : 'pass', before: pc(-r), after: pc(-r), limit: `${s.value}%`, text: hit ? `You've lost ${usd(c.trade.weekLoss)} this week, past your ${s.value}% limit. Review before the next trade.` : `This week's closed trades: ${usd(-c.trade.weekLoss)}.`, auditSteps: [step('Closed-trade loss this week', usd(c.trade.weekLoss), 'Σ (entry − exit) × shares, losing trades since Monday', 'calculated', 'Your journal'), step('Trading part', usd(p))] };
  } },
  { key: 'reward_risk', scope: 'trading', kind: 'gate', unit: 'ratio', modes: ['trade'], defaultOn: true, defaults: all({ value: 2 }), name: 'Gain vs loss', description: 'Could gain at least this many times what you could lose', why: 'You can be wrong more often than right and still come out ahead.', evaluate: (c, s) => {
    if (!c.trade) return unknown('reward_risk', 'Need a trade plan.', `≥ ${s.value}:1`);
    const t = c.trade, r = (t.target - t.entry) / (t.entry - t.stop), ok = r >= (s.value ?? 0);
    return { key: 'reward_risk', result: ok ? 'pass' : 'fails', before: `${r.toFixed(1)}:1`, after: `${r.toFixed(1)}:1`, limit: `≥ ${s.value}:1`, maxAmount: ok ? undefined : 0, text: ok ? `Could gain ${r.toFixed(1)}× what it could lose.` : `Could gain only ${r.toFixed(1)}× what it could lose; your rule asks for ${s.value}×.`, auditSteps: [step('Gain vs loss', r.toFixed(2), `(${t.target} − ${t.entry}) ÷ (${t.entry} − ${t.stop})`, 'calculated', 'Your trade plan')] };
  } },
  { key: 'with_trend', scope: 'trading', kind: 'gate', unit: 'none', modes: ['trade'], defaultOn: true, defaults: all({ value: null }), name: 'Buy only when rising', description: 'Price above its 50-day average and rising', why: 'Buying falling stocks is where most trading losses come from.', evaluate: c => c.trade?.withTrend == null ? unknown('with_trend', 'Not enough price history for the trend.', 'rising')
    : { key: 'with_trend', result: c.trade.withTrend ? 'pass' : 'fails', before: c.trade.withTrend ? 'rising' : 'falling', after: '—', limit: 'rising', maxAmount: c.trade.withTrend ? undefined : 0, text: c.trade.withTrend ? 'The price is rising.' : 'The price is falling; your rule says buy only when rising.', auditSteps: [step('Price direction', c.trade.withTrend ? 'rising' : 'falling', 'from the price-direction answer', 'calculated', 'Polygon.io daily bars')] } },
  { key: 'proven_pattern', scope: 'trading', kind: 'gate', unit: 'none', modes: ['trade'], defaultOn: false, defaults: all({ value: 30 }), name: 'Proven pattern', description: 'At least 30 past cases and passes the edge check', why: 'Small samples look like patterns but usually aren\'t.', evaluate: (c, s) => c.trade?.edgeN == null ? unknown('proven_pattern', 'Need 260+ days of history for the pattern test.', `n ≥ ${s.value}`)
    : (() => { const ok = c.trade!.edgeN! >= (s.value ?? 30) && !!c.trade!.edgeReal; return { key: 'proven_pattern', result: ok ? 'pass' : 'fails', before: `n = ${c.trade!.edgeN}`, after: '—', limit: `n ≥ ${s.value} + edge check`, maxAmount: ok ? undefined : 0, text: ok ? `${c.trade!.edgeN} past cases and it passes the edge check.` : `${c.trade!.edgeN} past cases${c.trade!.edgeReal ? '' : '; it does not pass the edge check'}.`, auditSteps: [step('Past cases', String(c.trade!.edgeN), undefined, 'calculated', 'Polygon.io daily bars'), step('Edge check', c.trade!.edgeReal ? 'real' : 'not real')] }; })() },
  { key: 'no_earnings', scope: 'trading', kind: 'gate', unit: 'none', modes: ['trade'], defaultOn: true, defaults: all({ value: null }), name: 'No earnings before you sell', description: 'No earnings report inside the holding period', why: 'Earnings can jump the price past your sell-if.', evaluate: c => c.trade?.earningsInHold == null ? unknown('no_earnings', 'No earnings date on file.', 'none')
    : { key: 'no_earnings', result: c.trade.earningsInHold ? 'fails' : 'pass', before: c.trade.earningsInHold ? 'inside' : 'after', after: '—', limit: 'none while holding', maxAmount: c.trade.earningsInHold ? 0 : undefined, text: c.trade.earningsInHold ? 'An earnings report falls before your planned sell date.' : 'The next earnings report is after your planned sell date.', auditSteps: [step('Earnings inside holding period', c.trade.earningsInHold ? 'yes' : 'no', 'report date ≤ planned sell date', 'calculated', 'Earnings calendar + your plan')] } },
  { key: 'time_limit', scope: 'trading', kind: 'monitor', unit: 'days', modes: ['trade'], defaultOn: true, defaults: all({ value: 20 }), name: 'Time limit', description: 'Alert when an open trade passes this many trading days', why: 'A trade that goes nowhere ties up money and attention.', evaluate: (c, s) => c.trade?.oldestOpenDays == null ? { key: 'time_limit', result: 'pass', before: '—', after: '—', limit: `${s.value} days`, text: `No open trades; new trades get a ${s.value}-day limit.`, auditSteps: [lim('Days', s, ' days')] }
    : { key: 'time_limit', result: c.trade.oldestOpenDays > (s.value ?? 999) ? 'warn' : 'pass', before: `${c.trade.oldestOpenDays} d`, after: '—', limit: `${s.value} days`, text: c.trade.oldestOpenDays > (s.value ?? 999) ? `An open trade has run ${c.trade.oldestOpenDays} trading days, past your ${s.value}.` : `Oldest open trade: ${c.trade.oldestOpenDays} of ${s.value} trading days.`, auditSteps: [step('Oldest open trade', `${c.trade.oldestOpenDays} weekdays`, 'weekdays since opened', 'calculated', 'Your journal')] } },
  { key: 'trading_part_size', scope: 'trading', kind: 'size', unit: 'none', modes: ['trade'], defaultOn: true, defaults: all({ value: null }), name: 'Trading part size', description: 'Open trades\' cost stays inside the trading part', why: 'Keeps trading money separate from long-term money.', evaluate: c => {
    const p = split(c.account, c.tradingPct).trading;
    if (p == null || !c.trade) return unknown('trading_part_size', 'Add holdings or an account size to check.');
    const open = c.trade.openCost, after = open + c.amount;
    return sized('trading_part_size', c, p - open, usd(open), usd(after), usd(p), `Open trades would cost ${usd(after)} of your ${usd(p)} trading part.`, max => max > 0 ? `Only ${usd(max)} of your ${usd(p)} trading part is free.` : `Your ${usd(p)} trading part is already in open trades.`,
      [step('Trading part', usd(p), `account × ${c.tradingPct}%`), step('Open trades cost', usd(open), 'Σ entry × shares (open journal)', 'calculated', 'Your journal'), step('After', usd(after), `${usd(open)} + ${usd(c.amount)}`)]);
  } },
];
export const RULE_BY_KEY = Object.fromEntries(RULES.map(r => [r.key, r])) as Record<string, RuleDef>;

function clamp(v: number, s: Setting) { return Math.min(s.max ?? v, Math.max(s.min ?? v, v)); }
function tradeSize(key: string, c: RuleCtx, s: Setting, perShare: (t: NonNullable<RuleCtx['trade']>) => number, existing: number, what: string): RuleOutcome {
  const p = split(c.account, c.tradingPct).trading;
  if (!c.trade || p == null || !p) return unknown(key, 'Add holdings or an account size to check.', `${s.value}%`);
  const ps = perShare(c.trade), budget = p * (s.value ?? 0) / 100, shares = c.shares ?? c.amount / c.trade.entry, risk = existing + shares * ps;
  const roomShares = ps > 0 ? Math.floor((budget - existing) / ps + 1e-9) : Infinity;
  const room = roomShares * c.trade.entry;
  const o = sized(key, c, room, usd(existing), usd(risk), `${s.value}% · ${usd(budget)}`, `${what[0].toUpperCase() + what.slice(1)} ${usd(risk)}, inside ${s.value}% of your trading part (${usd(budget)}).`, () => roomShares > 0 ? `At most ${roomShares} shares keeps ${what} inside ${usd(budget)}.` : `Open trades already use your ${usd(budget)} ${what} budget.`,
    [step('Trading part', usd(p), `account × ${c.tradingPct}%`), step('Budget', usd(budget), `${usd(p)} × ${s.value}%`), ...(existing ? [step('Already open', usd(existing), 'Σ (entry − stop) × shares', 'calculated', 'Your journal')] : []), step('Per share', `$${ps.toFixed(2)}`, `${c.trade.entry} − ${c.trade.stop}`, 'calculated', 'Your trade plan'), step('Max shares', String(roomShares), `floor((${usd(budget)} − ${usd(existing)}) ÷ ${ps.toFixed(2)})`)]);
  return o;
}

export function presetSettings(p: Preset): Settings {
  return Object.fromEntries(RULES.map(r => [r.key, { enabled: r.defaultOn, ...r.defaults[p] }]));
}
export const PRESET_TRADING_PCT: Record<Preset, number> = { conservative: 5, balanced: 20, growth: 20 };

/** Questionnaire → starting set; Balanced when nothing is known. */
export function presetFromProfile(riskProfile: string | null | undefined, tolerancePct: number | null | undefined): Preset {
  const r = (riskProfile ?? '').toLowerCase();
  if (r.includes('conserv')) return 'conservative';
  if (r.includes('aggress') || r.includes('growth')) return 'growth';
  if (r.includes('moder') || r.includes('balanc')) return 'balanced';
  if (tolerancePct != null) return tolerancePct <= 15 ? 'conservative' : tolerancePct >= 30 ? 'growth' : 'balanced';
  return 'balanced';
}

/** First-load seeding: preset values, then legacy phase-2 trade rules on top; any legacy difference → custom. */
export function seedSettings(preset: Preset, legacy: { risk_per_trade_pct?: number | null; max_position_pct?: number | null; hold_days?: number | null; rule_with_trend?: boolean | null; rule_no_earnings_in_hold?: boolean | null; trade_rules_updated_at?: string | null }) {
  const s = presetSettings(preset);
  if (!legacy.trade_rules_updated_at) return { settings: s, preset: preset as Preset | 'custom' };
  const before = JSON.stringify(s);
  if (legacy.risk_per_trade_pct != null) s.risk_per_trade.value = Number(legacy.risk_per_trade_pct);
  if (legacy.max_position_pct != null) s.one_stock.value = Number(legacy.max_position_pct);
  if (legacy.hold_days != null) s.time_limit.value = Number(legacy.hold_days);
  if (legacy.rule_with_trend != null) s.with_trend.enabled = legacy.rule_with_trend;
  if (legacy.rule_no_earnings_in_hold != null) s.no_earnings.enabled = legacy.rule_no_earnings_in_hold;
  return { settings: s, preset: JSON.stringify(s) === before ? preset : 'custom' as const };
}

export function evaluateAll(c: RuleCtx, s: Settings): (RuleOutcome & { def: RuleDef; enabled: boolean })[] {
  return RULES.filter(r => r.modes.includes(c.mode)).map(def => ({ ...def.evaluate(c, s[def.key] ?? { enabled: def.defaultOn, ...def.defaults.balanced }), def, enabled: s[def.key]?.enabled ?? def.defaultOn }));
}

const blocks = (o: RuleOutcome) => o.result === 'fails' || o.result === 'capped';
export interface SolverResult { max: number; unit: 'usd' | 'shares'; binding: RuleDef[]; without: { max: number; binding: RuleDef[] } | null; perRule: { def: RuleDef; max: number }[]; text: string; withoutText: string | null; auditSteps: AuditStep[] }

/** Largest amount ($10 steps, Own) or share count (Trade) where every enabled gate/size rule passes. */
export function solve(base: RuleCtx, s: Settings, upper: number): SolverResult {
  const trade = base.mode === 'trade', unit = trade ? 'shares' as const : 'usd' as const, stepSize = trade ? 1 : 10;
  const entry = base.trade?.entry ?? 1;
  const at = (n: number): RuleCtx => trade ? { ...base, shares: n, amount: n * entry } : { ...base, amount: n };
  const defs = RULES.filter(r => r.modes.includes(base.mode) && (r.kind === 'gate' || r.kind === 'size') && (s[r.key]?.enabled ?? r.defaultOn));
  const top = Math.max(0, Math.floor(upper / stepSize));
  const perRule = defs.map(def => {
    const st = s[def.key] ?? { enabled: true, ...def.defaults.balanced };
    const ok = (k: number) => !blocks(def.evaluate(at(k * stepSize), st));
    if (ok(top)) return { def, max: Infinity };
    if (!ok(1)) return { def, max: 0 };
    let lo = 1, hi = top; // ok(lo), !ok(hi)
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ok(m)) lo = m; else hi = m; }
    return { def, max: lo * stepSize };
  });
  const minOf = (rows: typeof perRule) => { const m = Math.min(top * stepSize, ...rows.map(r => r.max)); return { max: m, binding: rows.filter(r => r.max === m).map(r => r.def) }; };
  const main = minOf(perRule);
  const rest = perRule.filter(r => !main.binding.includes(r.def));
  const without = main.binding.length ? minOf(rest) : null;
  const fmt = (v: number) => trade ? `${v} share${v === 1 ? '' : 's'}` : usd(v);
  const names = (d: RuleDef[]) => d.length ? d.map(x => x.name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1') : trade ? 'the money in your trading part' : 'the money available';
  const by = (d: RuleDef[]) => d.length ? `your ${names(d)}` : names(d);
  const text = main.max === 0 ? `${fmt(0)} · blocked by ${by(main.binding)}` : `${fmt(main.max)} · set by ${by(main.binding)}`;
  const withoutText = without && main.binding.length ? `Without the ${names(main.binding)} rule${main.binding.length > 1 ? 's' : ''}: ${fmt(without.max)}, set by ${by(without.binding)}` : null;
  const auditSteps: AuditStep[] = [
    { label: 'Search', value: `${trade ? '1 share' : '$10'} steps from 0 to ${fmt(top * stepSize)}`, formula: 'largest step where every enabled gate/size rule passes (binary search per rule)', kind: 'calculated', source: 'Your rules' },
    ...perRule.map(r => ({ label: `Most allowed by ${r.def.name}`, value: r.max === Infinity ? 'no limit in range' : fmt(r.max), kind: 'calculated' as const, source: 'Your rules + portfolio' })),
    { label: 'Result', value: fmt(main.max), formula: `min(${perRule.map(r => r.max === Infinity ? '∞' : String(r.max)).join(', ') || '—'}, ${top * stepSize})`, kind: 'calculated', source: 'Your rules' },
  ];
  return { max: main.max, unit, binding: main.binding, without: without && main.binding.length ? without : null, perRule, text, withoutText, auditSteps };
}

/** Rules that must hold before Buy can be saved (process rules included). */
export function saveBlockers(outcomes: (RuleOutcome & { def: RuleDef; enabled: boolean })[], solved: SolverResult | null) {
  const out: string[] = [];
  if (solved && solved.max <= 0) for (const d of solved.binding) out.push(d.name);
  for (const o of outcomes) if (o.enabled && (o.def.kind === 'gate' || o.def.kind === 'size') && blocks(o) && !out.includes(o.def.name)) out.push(o.def.name);
  return out;
}

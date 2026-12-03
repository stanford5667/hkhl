import { correlation, type CloseBar } from '../../../supabase/functions/_shared/evaluationMath';
import { pairedReturns, portfolioValues, riskStats } from './portfolioImpact';
import type { Audit, AuditStep } from './provenance';
import { RULE_BY_KEY, type Settings } from '@/lib/rules/catalog';

export interface PortfolioLot { ticker: string; shares: number; cost: number | null; kind: 'long-term' | 'trade'; name?: string | null; sector?: string | null; industry?: string | null; asOf?: string | null; start?: string | null }
export interface PortfolioRow { ticker: string; name: string | null; sector: string | null; industry: string | null; shares: number; cost: number | null; longShares: number; tradeShares: number; tag: 'Long-term' | 'Trade' | 'Both'; lots: PortfolioLot[] }
export const money = (v: number | null) => v == null ? '—' : v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
export const percent = (v: number | null) => v == null ? '—' : `${(v * 100).toFixed(1)}%`;
export const gain = (value: number | null, cost: number | null) => value == null || cost == null || cost <= 0 ? null : (value - cost) / cost;
export const weight = (value: number | null, invested: number | null) => value == null || invested == null || invested <= 0 ? null : value / invested;
export function combineLots(lots: PortfolioLot[]): PortfolioRow[] {
  const groups = new Map<string, PortfolioLot[]>();
  for (const lot of lots) {
    if (!lot.ticker || !Number.isFinite(lot.shares) || lot.shares <= 0) continue;
    const ticker = lot.ticker.toUpperCase();
    groups.set(ticker, [...(groups.get(ticker) ?? []), { ...lot, ticker }]);
  }
  return [...groups].map(([ticker, items]) => {
    const longShares = items.filter(l => l.kind === 'long-term').reduce((n, l) => n + l.shares, 0);
    const tradeShares = items.filter(l => l.kind === 'trade').reduce((n, l) => n + l.shares, 0);
    return { ticker, lots: items, shares: longShares + tradeShares, longShares, tradeShares,
      cost: items.every(l => l.cost != null && Number.isFinite(l.cost)) ? items.reduce((n, l) => n + (l.cost ?? 0), 0) : null,
      name: items.find(l => l.name)?.name ?? null, sector: items.find(l => l.sector)?.sector ?? null, industry: items.find(l => l.industry)?.industry ?? null,
      tag: longShares > 0 && tradeShares > 0 ? 'Both' : tradeShares > 0 ? 'Trade' : 'Long-term' };
  });
}
export const correlationLabel = (v: number | null) => v == null ? '—' : v >= 0.6 ? 'moves closely' : v < 0.3 ? 'moves differently' : v.toFixed(2);
export function holdingCorrelation(a: CloseBar[], b: CloseBar[], end: string | null) {
  const boundary = end ? new Date(`${end}T00:00:00Z`) : null;
  boundary?.setUTCFullYear(boundary.getUTCFullYear() - 1);
  const from = boundary?.toISOString().slice(0, 10) ?? '';
  const clean = (bars: CloseBar[]) => bars.filter(x => x.date >= from && (!end || x.date <= end) && x.close > 0 && Number.isFinite(x.close)).sort((x, y) => x.date.localeCompare(y.date));
  const first = clean(a), other = new Map(clean(b).map(x => [x.date, x.close]));
  const shared = first.filter(x => other.has(x.date));
  const pairs = pairedReturns(shared, shared.map(x => ({ date: x.date, close: other.get(x.date) ?? 0 })));
  return { value: pairs.days >= 120 ? correlation(pairs.a, pairs.b) : null, days: pairs.days, returns: pairs.a.length,
    from: shared[0]?.date ?? null, to: shared.slice(-1)[0]?.date ?? null,
    inputs: shared.map(x => ({ date: x.date, holdingClose: x.close, viewedClose: other.get(x.date) ?? 0 })) };
}
export function portfolioMeaning(ticker: string, close: string[], sector: string | null, share: number | null, limit: number | null, complete: boolean) {
  if (share == null || !sector || limit == null || !complete) return `— · Not enough price history or sector information to explain how ${ticker} fits.`;
  if (close.length) return `You already own ${close.length} ${close.length === 1 ? 'stock' : 'stocks'} (${close.join(', ')}) that ${close.length === 1 ? 'moves' : 'move'} closely with ${ticker}, and ${sector} is ${percent(share)} of your invested money. Adding ${ticker} would add more of what you already have.`;
  if (share < limit) return `${ticker} would add something that moves differently from what you own. ${sector} is ${percent(share)} of your invested money (limit ${percent(limit)}).`;
  return `${sector} is already ${percent(share)} of your invested money (limit ${percent(limit)}). Adding ${ticker} would increase that sector share.`;
}
export function portfolioView(rows: PortfolioRow[], series: Record<string, CloseBar[]>, ticker: string, cash: number | null, tradingPct: number) {
  const last = (t: string) => series[t]?.slice(-1)[0] ?? null;
  const end = last(ticker)?.date ?? null;
  const valued = rows.map(r => {
    const bar = last(r.ticker), price = bar && Number.isFinite(bar.close) && bar.close > 0 ? bar.close : null;
    const value = price == null ? null : r.shares * price;
    return { ...r, price, date: bar?.date ?? null, value, longValue: price == null ? null : r.longShares * price, tradeValue: price == null ? null : r.tradeShares * price,
      gain: gain(value, r.cost), correlation: holdingCorrelation(series[r.ticker] ?? [], series[ticker] ?? [], end) };
  });
  const complete = valued.every(r => r.value != null);
  const invested = complete ? valued.reduce((n, r) => n + (r.value ?? 0), 0) : null;
  const account = invested != null && cash != null ? invested + cash : null;
  const sum = (k: 'longValue' | 'tradeValue') => complete ? valued.reduce((n, r) => n + (r[k] ?? 0), 0) : null;
  const longInvested = sum('longValue'), trades = sum('tradeValue');
  const longCash = account != null && longInvested != null ? account * (1 - tradingPct / 100) - longInvested : null;
  const tradingCash = account != null && trades != null ? account * tradingPct / 100 - trades : null;
  const dates = new Set(valued.map(r => r.date));
  const previousDates = new Set(valued.map(r => series[r.ticker]?.slice(-2)[0]?.date));
  const daily = complete && dates.size === 1 && previousDates.size === 1 && valued.every(r => (series[r.ticker]?.length ?? 0) >= 2) ? valued.reduce((n, r) => {
    const bars = series[r.ticker] ?? [], previous = bars.slice(-2)[0];
    return n + (previous && r.price != null ? r.shares * (r.price - previous.close) : 0);
  }, 0) : null;
  const values = complete && rows.length ? portfolioValues(rows, series) : [];
  const risk = values.length ? riskStats(values, series.SPY ?? []) : null;
  const year = end ? values.filter(b => b.date >= (() => { const d = new Date(`${end}T00:00:00Z`); d.setUTCFullYear(d.getUTCFullYear() - 1); return d.toISOString().slice(0, 10); })()) : [];
  const peak = year.length >= 120 ? Math.max(...year.map(b => b.close)) : null;
  const drawdown = peak && year.slice(-1)[0] ? (year.slice(-1)[0]?.close ?? peak) / peak - 1 : null;
  return { rows: valued.map(r => ({ ...r, weight: weight(r.value, invested) })), invested, account, daily, longInvested, trades, longCash, tradingCash, risk, drawdown,
    date: dates.size === 1 ? valued[0]?.date ?? null : null, values, historyInputs: values.map(b => ({ date: b.date, portfolioValue: b.close, spyClose: series.SPY?.find(s => s.date === b.date)?.close ?? '—',
      ...Object.fromEntries(rows.map(r => [`${r.ticker} close`, series[r.ticker]?.find(s => s.date === b.date)?.close ?? '—'])) })) };
}
export type PortfolioView = ReturnType<typeof portfolioView>;
export function portfolioAudit(title: string, result: string, steps: AuditStep[], inputs?: Audit['rows']): Audit {
  return { result, rule: title, method: title, verify: 'Repeat the formulas with the unrounded inputs. Download CSV for the daily closes.', methodVersion: 'my-portfolio-v1', computedAt: new Date().toISOString(), steps, rows: inputs };
}
export function rowAudit(r: PortfolioView['rows'][number], invested: number | null, ticker: string): Audit {
  const steps: AuditStep[] = r.lots.map((l, i) => ({ label: `${l.kind} lot ${i + 1}`, value: `${l.shares} shares; total cost ${l.cost ?? '—'}`, kind: 'user', source: l.kind === 'trade' ? 'Your open trade journal' : 'Your holdings', asOf: l.asOf ?? undefined }));
  if (r.value == null && r.price != null) steps.push({ label: 'Missing share count', value: 'Another holding in this ticker has no share count; combined value and gain cannot be computed.', kind: 'user', source: 'Your holdings' });
  steps.push({ label: 'Close', value: String(r.price ?? '—'), kind: 'provider', source: 'Polygon.io daily closes', asOf: r.date ?? undefined },
    { label: 'Value', value: String(r.value ?? '—'), formula: `${r.shares} × ${r.price ?? '—'}`, kind: 'calculated', source: 'Shares × close', asOf: r.date ?? undefined },
    { label: 'Invested money', value: String(invested ?? '—'), kind: 'calculated', source: 'Sum of all holding values', asOf: r.date ?? undefined },
    { label: '% of invested money', value: String(r.weight ?? '—'), formula: `${r.value ?? '—'} ÷ ${invested ?? '—'}`, kind: 'calculated', source: 'Value ÷ invested money', asOf: r.date ?? undefined },
    { label: 'Since buying', value: String(r.gain ?? '—'), formula: `(${r.value ?? '—'} − ${r.cost ?? '—'}) ÷ ${r.cost ?? '—'}`, kind: 'calculated', source: 'Combined value and total cost; equivalent to cost-weighted lot returns', asOf: r.date ?? undefined },
    { label: `Moves with ${ticker}`, value: String(r.correlation.value ?? '—'), kind: 'calculated', source: 'Polygon.io shared daily closes', asOf: r.correlation.to ?? undefined,
      formula: 'return = close / prior shared close − 1; Pearson = Σ((x−mean x)(y−mean y)) / sqrt(Σ(x−mean x)² × Σ(y−mean y)²)' },
    { label: 'Shared history', value: `${r.correlation.from ?? '—'} to ${r.correlation.to ?? '—'}; ${r.correlation.days} closes, ${r.correlation.returns} returns`, kind: 'provider', source: 'Polygon.io; last 12 months, at least 120 shared closes', asOf: r.correlation.to ?? undefined });
  return portfolioAudit(`${r.ticker} holding`, money(r.value), steps, r.correlation.inputs);
}
/** Portfolio-only diagnostics use the user's existing thresholds and an explicitly invested-money base; purchase gates remain unchanged. */
export function wholePortfolioChecks(v: PortfolioView, settings: Settings) {
  const diagnostic = (key: string, value: number | null, limit: number | null, text: string, formula: string, inputs: AuditStep[], lower = false) => ({ key, text, status: value == null || limit == null ? '—' : (lower ? value >= limit : value <= limit) ? '✓ Pass' : '✕ Fails',
    audit: portfolioAudit(key, text, [...inputs, { label: 'Observed', value: String(value ?? '—'), kind: 'calculated', source: 'Portfolio closes / values', formula, asOf: v.date ?? undefined }, { label: 'Limit', value: String(limit ?? '—'), kind: 'user', source: 'Your investor rules' }]) });
  const base: AuditStep[] = v.rows.flatMap(r => rowAudit(r, v.invested, '').steps.slice(0, r.lots.length + 2));
  base.push({ label: 'Invested money', value: String(v.invested ?? '—'), kind: 'calculated', source: 'Σ shares × close', asOf: v.date ?? undefined });
  const checks = (['sector_limit', 'industry_limit'] as const).filter(k => settings[k]?.enabled).map(key => {
    const field = key === 'sector_limit' ? 'sector' : 'industry';
    const groups = new Map<string, number>();
    for (const r of v.rows) if (r[field] && r.value != null) groups.set(r[field], (groups.get(r[field]) ?? 0) + r.value);
    const biggest = [...groups].sort((a, b) => b[1] - a[1])[0];
    const share = v.rows.every(r => r[field]) && biggest ? weight(biggest[1], v.invested) : null;
    const limit = settings[key]?.value == null ? null : (settings[key].value ?? 0) / 100;
    return diagnostic(key, share, limit, share == null ? `— · ${field} or price information is missing.` : `${biggest?.[0]} is ${percent(share)} of your invested money (limit ${percent(limit)}).`, 'sum of values in group ÷ invested money', base);
  });
  if (settings.one_stock?.enabled) {
    const limit = settings.one_stock.value == null ? null : settings.one_stock.value / 100;
    const over = v.rows.filter(r => r.weight != null && limit != null && r.weight > limit);
    const largest = v.invested ? Math.max(...v.rows.map(r => r.weight ?? 0)) : null;
    checks.push(diagnostic('one_stock', largest, limit, largest == null ? '— · Holding prices are missing.' : `${over.length} stocks are over your ${percent(limit)} one-stock limit (of invested money)${over.length ? `: ${over.map(r => `${r.ticker} ${percent(r.weight)}`).join(', ')}` : '.'}`, 'each value ÷ invested money', base));
  }
  for (const key of ['beta_range', 'drawdown_brake']) {
    const s = settings[key]; if (!s?.enabled) continue;
    const beta = v.risk?.beta ?? null;
    const value = key === 'beta_range' ? beta : v.drawdown;
    const text = value == null ? `— · Not enough shared price history for ${key === 'beta_range' ? 'market movement' : 'the fall from peak'}.` : key === 'beta_range' ? `Your invested money moves ${value.toFixed(2)}× with the S&P 500 (range ${s.min}–${s.max}).` : `Your invested money is ${percent(value)} from its 12-month peak (brake −${s.value}%). Current shares held throughout.`;
    const item = diagnostic(key, value, key === 'beta_range' ? s.max ?? null : s.value == null ? null : -s.value / 100, text, key === 'beta_range' ? 'covariance(portfolio returns, SPY returns) ÷ variance(SPY returns)' : 'latest Σ shares × close ÷ peak Σ shares × close − 1', base, key === 'drawdown_brake');
    if (key === 'beta_range') item.status = beta == null || s.min == null || s.max == null ? '—' : beta >= s.min && beta <= s.max ? '✓ Pass' : '✕ Fails';
    item.audit.steps.push({ label: RULE_BY_KEY[key].name, value: key === 'beta_range' ? `${s.min}–${s.max}` : String(s.value), kind: 'user', source: 'Your investor rules' });
    item.audit.rows = v.historyInputs;
    checks.push(item);
  }
  return checks;
}
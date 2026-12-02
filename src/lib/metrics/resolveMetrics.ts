import type { AuditStep } from '@/lib/decision/provenance';
import type { PeerStatsResponse } from '@/lib/evaluation/types';
import { METRIC_REGISTRY, SOURCES, type MetricId, type MetricUnit } from './registry';
import { dailyMoves, drawdownPath, lastMonths, lastSma, percentile, returnBetween, rollingReturns, type PriceBar } from '@/lib/decision/priceStats';

export type ResolvedMetric = { auditSteps?: AuditStep[]; auditRows?: Record<string, string | number>[] } & (
  | { value: number; unit: MetricUnit; period: string; source: string; asOf: string | null }
  | { value: null; reason: string; unit: MetricUnit; period: string; source: string });
export type ResolvedMetrics = Record<MetricId, ResolvedMetric>;

const PEER_KEY: Partial<Record<MetricId, keyof PeerStatsResponse['own']>> = {
  beta: 'beta_1y', volatility_1y: 'volatility_1y', momentum_6m: 'momentum_6m',
  roe: 'roe', net_margin: 'net_margin', revenue_growth: 'revenue_growth', eps_growth: 'eps_growth', pe: 'pe',
};

/**
 * Pure resolver. Peer-stat values arrive as fractions and are returned as percents;
 * price-derived values come only from the verified snapshot bars. No other source is consulted.
 */
export function resolveMetrics(peer: PeerStatsResponse | null | undefined, bars: PriceBar[] | null | undefined): ResolvedMetrics {
  const out = {} as ResolvedMetrics;
  const b = bars ?? [];
  const lastDate = b.length ? b[b.length - 1].date : null;
  const year = lastMonths(b, 12);
  const dd = drawdownPath(year);
  const steps: Partial<Record<MetricId, AuditStep[]>> = {};
  const input = (label: string, value: number, date?: string): AuditStep => ({ label, value: String(value), kind: 'provider', source: 'Polygon.io', asOf: date });
  const calc = (label: string, value: number | null, formula: string): AuditStep => ({ label, value: value == null ? '—' : String(value), formula, kind: 'calculated', source: 'Polygon.io verified daily closes', asOf: lastDate ?? undefined });
  const returns = (horizon: number) => b.slice(horizon).flatMap((bar, i) => b[i].close > 0 ? [{ date: bar.date, startDate: b[i].date, start: b[i].close, end: bar.close, value: bar.close / b[i].close - 1 }] : []);
  const selected = (id: MetricId, horizon: number, p: number | null) => {
    const rows = returns(horizon).sort((a, b) => a.value - b.value);
    const index = p == null ? 0 : Math.floor((p / 100) * (rows.length - 1));
    const row = rows[index];
    if (b.length <= 260 || !row) return null;
    steps[id] = [calc('Rolling windows checked', rows.length, `${b.length} − ${horizon}`),
      calc('Selected sorted window (zero-based)', index, p == null ? 'first (lowest) return' : `floor(${p} ÷ 100 × (${rows.length} − 1))`),
      input('Start close', row.start, row.startDate), input('End close', row.end, row.date), calc('Stock price change (%)', row.value * 100, `(${row.end} ÷ ${row.start} − 1) × 100`)];
    return row.value * 100;
  };
  const badMonth = selected('bad_month', 21, 5), badTwo = selected('bad_two_weeks', 10, 10), worstTwo = selected('worst_two_weeks', 10, null);
  for (const [id, n] of [['sma50', 50], ['sma200', 200]] as const) {
    const tail = b.slice(-n), value = lastSma(b, n);
    const sum = tail.reduce((total, bar) => total + bar.close, 0);
    steps[id] = value == null ? [] : [input(`${n} dated closes`, n, lastDate ?? undefined), calc(`Sum of ${n} closes`, sum, `Add the ${n} most recent daily closes in the CSV`), calc(`${n}-day average`, value, `${sum} ÷ ${n}`)];
  }
  for (const [id, range] of [['return_3m', lastMonths(b, 3)], ['return_1y', year]] as const) {
    const first = range[0], last = range.slice(-1)[0];
    if (first && last) steps[id] = [input('Start close', first.close, first.date), input('End close', last.close, last.date), calc('Stock price change (%)', pctOrNull(returnBetween(range)), `(${last.close} ÷ ${first.close} − 1) × 100`)];
  }
  if (dd) steps.max_drawdown_1y = [input('Highest close before the low', dd.peak.price, dd.peak.date), input('Lowest close after that high', dd.low.price, dd.low.date), calc('Worst stock price drop (%)', dd.depth * 100, `(${dd.low.price} ÷ ${dd.peak.price} − 1) × 100`)];
  const yearMoves = dailyMoves(year).map(Math.abs);
  const fromBars: Partial<Record<MetricId, number | null>> = {
    max_drawdown_1y: dd ? dd.depth * 100 : null,
    return_3m: b.length > 40 ? Number(steps.return_3m?.slice(-1)[0]?.value ?? NaN) : null,
    return_1y: year.length > 200 ? Number(steps.return_1y?.slice(-1)[0]?.value ?? NaN) : null,
    sma50: steps.sma50?.length ? Number(steps.sma50.slice(-1)[0]?.value) : null,
    sma200: steps.sma200?.length ? Number(steps.sma200.slice(-1)[0]?.value) : null,
    typical_day: year.length > 100 ? pctOrNull(percentile(yearMoves, 50)) : null,
    biggest_day_1y: year.length > 100 ? pctOrNull(Math.max(...yearMoves)) : null,
    bad_month: badMonth,
    bad_two_weeks: badTwo,
    worst_two_weeks: worstTwo,
  };
  for (const id of Object.keys(METRIC_REGISTRY) as MetricId[]) {
    const reg = METRIC_REGISTRY[id];
    const base = { unit: reg.unit, period: reg.source === 'peer_sec' && peer?.fundamentalsYear ? `${reg.period} ${peer.fundamentalsYear}` : reg.period, source: SOURCES[reg.source] };
    let value: number | null | undefined;
    if (reg.source === 'snapshot') value = fromBars[id];
    else {
      const key = PEER_KEY[id];
      const raw = key ? peer?.own?.[key] : null;
      value = raw == null || !Number.isFinite(raw) ? null : reg.unit === 'pct' ? raw * 100 : raw;
    }
    const f = peer?.fundamentalInputs;
    const fundamental = id === 'revenue_growth' ? [f?.rev, f?.revPrev] : id === 'net_margin' ? [f?.ni, f?.rev] : id === 'roe' ? [f?.ni, f?.equity] : id === 'eps_growth' ? [f?.eps, f?.epsPrev] : id === 'pe' ? [f?.price, f?.eps] : null;
    if (fundamental && f) {
      const [a, d] = fundamental;
      const labels = id === 'revenue_growth' ? ['Annual revenue', 'Prior-year revenue'] : id === 'net_margin' ? ['Annual net income', 'Annual revenue'] : id === 'roe' ? ['Annual net income', 'Year-end shareholders equity'] : id === 'eps_growth' ? ['Annual earnings per share', 'Prior-year earnings per share'] : ['Share price', 'Annual earnings per share'];
      steps[id] = fundamental.map((n, i) => ({ label: labels[i], value: n == null ? '—' : String(n), kind: 'provider' as const, source: id === 'pe' && i === 0 ? 'Polygon.io' : `${f.source} · ${f.period ?? 'period unavailable'}`, asOf: id === 'pe' && i === 0 ? f.priceDate ?? undefined : peer?.fetchedAt }));
      steps[id]?.push({ label: reg.period, value: value == null ? '—' : String(value), kind: 'calculated', source: `${f.source}${id === 'pe' ? ' + Polygon.io' : ''}`, formula: a == null || d == null ? undefined : id === 'pe' ? `${a} ÷ ${d}` : `(${a} ÷ ${d}${id.endsWith('growth') ? ' − 1' : ''}) × 100`, asOf: peer?.fetchedAt });
    }
    const auditSteps = steps[id] ?? [{ label: reg.period, value: value == null ? '—' : String(value), kind: 'calculated' as const, source: base.source, asOf: lastDate ?? undefined, formula: id === 'typical_day' ? 'Sort absolute daily % changes; select floor(0.5 × (count − 1))' : id === 'biggest_day_1y' ? 'Largest absolute daily % change in the last 12 months' : undefined }];
    const auditRows = reg.source === 'snapshot' ? b.map(x => ({ date: x.date, close: x.close, ...(x.open != null ? { open: x.open } : {}), ...(x.volume != null ? { volume: x.volume } : {}) })) : undefined;
    out[id] = value == null || !Number.isFinite(value)
      ? { ...base, auditSteps, auditRows, value: null, reason: reasonFor(id, peer, b.length) }
      : { ...base, auditSteps, auditRows, value, asOf: reg.source === 'snapshot' ? lastDate : peer?.fundamentalsYear ? String(peer.fundamentalsYear) : lastDate };
  }
  return out;
}

const pctOrNull = (v: number | null) => (v == null ? null : v * 100);

function reasonFor(id: MetricId, peer: PeerStatsResponse | null | undefined, bars: number): string {
  if (METRIC_REGISTRY[id].source === 'snapshot') return bars ? 'Not enough price history' : 'Price history unavailable';
  if (!peer) return 'Not loaded yet';
  if (id === 'pe') return 'Earnings are zero or negative, so P/E can\'t be used';
  return 'Not reported in SEC filings';
}

export function metricValue(m: ResolvedMetric | undefined): number | null { return m && m.value != null ? m.value : null; }

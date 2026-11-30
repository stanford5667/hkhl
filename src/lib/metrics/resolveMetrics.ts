import type { PeerStatsResponse } from '@/lib/evaluation/types';
import { METRIC_REGISTRY, SOURCES, type MetricId, type MetricUnit } from './registry';
import { dailyMoves, drawdownPath, lastMonths, lastSma, percentile, returnBetween, rollingReturns, type PriceBar } from '@/lib/decision/priceStats';

export type ResolvedMetric =
  | { value: number; unit: MetricUnit; period: string; source: string; asOf: string | null }
  | { value: null; reason: string; unit: MetricUnit; period: string; source: string };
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
  const yearMoves = dailyMoves(year).map(Math.abs);
  const fromBars: Partial<Record<MetricId, number | null>> = {
    max_drawdown_1y: dd ? dd.depth * 100 : null,
    return_3m: b.length > 40 ? pctOrNull(returnBetween(lastMonths(b, 3))) : null,
    return_1y: year.length > 200 ? pctOrNull(returnBetween(year)) : null,
    sma50: lastSma(b, 50), sma200: lastSma(b, 200),
    typical_day: year.length > 100 ? pctOrNull(percentile(yearMoves, 50)) : null,
    biggest_day_1y: year.length > 100 ? pctOrNull(Math.max(...yearMoves)) : null,
    bad_month: b.length > 260 ? pctOrNull(percentile(rollingReturns(b, 21), 5)) : null,
    bad_two_weeks: b.length > 260 ? pctOrNull(percentile(rollingReturns(b, 10), 10)) : null,
    worst_two_weeks: b.length > 260 ? pctOrNull(Math.min(...rollingReturns(b, 10))) : null,
  };
  for (const id of Object.keys(METRIC_REGISTRY) as MetricId[]) {
    const reg = METRIC_REGISTRY[id];
    const base = { unit: reg.unit, period: reg.source === 'peer_sec' && peer?.fundamentalsYear ? `${reg.period} ${peer.fundamentalsYear}` : reg.period, source: SOURCES[reg.source] };
    let value: number | null | undefined;
    if (reg.source === 'snapshot') value = fromBars[id];
    else {
      const raw = peer?.own?.[PEER_KEY[id]!];
      value = raw == null || !Number.isFinite(raw) ? null : reg.unit === 'pct' ? raw * 100 : raw;
    }
    out[id] = value == null || !Number.isFinite(value)
      ? { ...base, value: null, reason: reasonFor(id, peer, b.length) }
      : { ...base, value, asOf: reg.source === 'snapshot' ? lastDate : peer?.fundamentalsYear ? String(peer.fundamentalsYear) : lastDate };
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

import { percentileRank } from '../../../supabase/functions/_shared/evaluationMath';
import type { AuditStep } from '@/lib/decision/provenance';
import { MIN_PEERS, type Band, type FactorId, type Grade, type PeerMetric, type PeerStatsResponse } from './types';

/** Higher-is-better direction for each metric (false = lower is better). */
const HIGHER_IS_BETTER: Record<PeerMetric, boolean> = {
  pe: false, revenue_growth: true, eps_growth: true, net_margin: true, roe: true,
  momentum_6m: true, volatility_1y: false, max_drawdown_1y: true,
};

export const FACTOR_METRICS: Record<FactorId, PeerMetric[]> = {
  quality: ['net_margin', 'roe'],
  valuation: ['pe'],
  growth: ['revenue_growth', 'eps_growth'],
  momentum: ['momentum_6m'],
  risk: ['volatility_1y', 'max_drawdown_1y'],
};

export interface MetricScore {
  metric: PeerMetric;
  value: number;
  /** Share of peers with a lower raw value, 0–100. */
  percentile: number;
  /** 0–100 where higher is better for the investor. */
  goodness: number;
  peerCount: number;
  band: Band;
  auditSteps?: AuditStep[];
}

export interface FactorScore {
  factor: FactorId;
  grade: Grade | null;
  goodness: number | null;
  metrics: MetricScore[];
  unavailableReason: string | null;
}

export function gradeFromGoodness(g: number): Grade {
  if (g >= 80) return 'A';
  if (g >= 60) return 'B';
  if (g >= 40) return 'C';
  if (g >= 20) return 'D';
  return 'F';
}

export function bandFromPercentile(p: number): Band {
  if (p >= 67) return 'high';
  if (p <= 33) return 'low';
  return 'typical';
}

export function scoreMetric(metric: PeerMetric, data: PeerStatsResponse | null | undefined): MetricScore | null {
  const value = data?.own?.[metric];
  const stat = data?.stats?.[metric];
  if (!data?.available || value == null || !Number.isFinite(value) || !stat || stat.peerCount < MIN_PEERS) return null;
  const percentile = percentileRank(stat.values, value);
  if (percentile == null) return null;
  const goodness = HIGHER_IS_BETTER[metric] ? percentile : 100 - percentile;
  const below = stat.values.filter(x => x < value).length, equal = stat.values.filter(x => x === value).length;
  const source = `SEC EDGAR XBRL annual frames${metric === 'pe' ? ' + Polygon.io' : ''}`;
  return { metric, value, percentile, goodness, peerCount: stat.peerCount, band: bandFromPercentile(percentile), auditSteps: [
    { label: `${metric}: peers checked`, value: String(stat.peerCount), kind: 'provider', source, asOf: stat.asOf },
    { label: `${metric}: peers below / equal`, value: `${below} / ${equal}`, kind: 'calculated', source, asOf: stat.asOf },
    { label: `${metric}: rank (%)`, value: String(percentile), kind: 'calculated', source, asOf: stat.asOf, formula: `(${below} + ${equal} ÷ 2) ÷ ${stat.values.length} × 100` },
    { label: `${metric}: comparison score`, value: String(goodness), kind: 'calculated', source, asOf: stat.asOf, formula: HIGHER_IS_BETTER[metric] ? `${percentile} (higher is higher-ranked)` : `100 − ${percentile}` },
  ] };
}

export function scoreFactor(factor: FactorId, data: PeerStatsResponse | null | undefined): FactorScore {
  if (!data?.available) {
    return { factor, grade: null, goodness: null, metrics: [], unavailableReason: data?.reason ?? 'Peer data unavailable for this stock.' };
  }
  const metrics = FACTOR_METRICS[factor].map(m => scoreMetric(m, data)).filter((m): m is MetricScore => m != null);
  if (metrics.length === 0) {
    return { factor, grade: null, goodness: null, metrics, unavailableReason: `Not enough ${data.sector} peer data (need ${MIN_PEERS}+ peers with this metric).` };
  }
  const goodness = metrics.reduce((s, m) => s + m.goodness, 0) / metrics.length;
  return { factor, grade: gradeFromGoodness(goodness), goodness, metrics, unavailableReason: null };
}

/** Average P/E across prior fiscal years (excludes the most recent year). */
export function ownHistoryAveragePe(history: PeerStatsResponse['peHistory'] | undefined): { avg: number; years: number } | null {
  const prior = (history ?? []).slice(1, 6).filter(h => Number.isFinite(h.pe) && h.pe > 0);
  if (prior.length < 3) return null;
  return { avg: prior.reduce((s, h) => s + h.pe, 0) / prior.length, years: prior.length };
}

const LABELS: Record<PeerMetric, string> = {
  pe: 'P/E', revenue_growth: 'Revenue growth', eps_growth: 'EPS growth', net_margin: 'Net margin', roe: 'ROE',
  momentum_6m: '6-month return', volatility_1y: 'Volatility', max_drawdown_1y: 'Max drawdown',
};

export function formatMetric(metric: PeerMetric, v: number): string {
  if (metric === 'pe') return `${v.toFixed(1)}×`;
  const p = v * 100;
  return `${metric === 'momentum_6m' || metric.endsWith('growth') ? (p > 0 ? '+' : '') : ''}${p.toFixed(1)}%`;
}

/** Plain sentence comparing a metric with sector peers (and, for P/E, its own history). */
export function describeMetric(s: MetricScore, sector: string | null, peHistory?: PeerStatsResponse['peHistory'], currentPe?: number | null): string {
  const pct = Math.round(s.percentile);
  const peers = `${s.peerCount} ${sector ?? 'sector'} peers`;
  const head = `${LABELS[s.metric]} ${formatMetric(s.metric, s.value)}`;
  let cmp: string;
  if (s.metric === 'pe') cmp = `more expensive than ${pct}% of ${peers}`;
  else if (s.metric === 'volatility_1y') cmp = pct >= 50 ? `swings more than ${pct}% of ${peers}` : `calmer than ${100 - pct}% of ${peers}`;
  else if (s.metric === 'max_drawdown_1y') cmp = pct >= 50 ? `a shallower drop than ${pct}% of ${peers}` : `a deeper drop than ${100 - pct}% of ${peers}`;
  else cmp = `higher than ${pct}% of ${peers}`;
  let out = `${head} — ${cmp}.`;
  if (s.metric === 'pe') {
    const hist = ownHistoryAveragePe(peHistory);
    if (hist && currentPe) {
      out += ` On its latest annual earnings it trades at ${currentPe.toFixed(1)}×, ${currentPe > hist.avg ? 'above' : 'below'} its own ${hist.years}-yr average of ${hist.avg.toFixed(1)}×.`;
    } else {
      out += ' Not enough annual filings to compare with its own history.';
    }
  }
  return out;
}

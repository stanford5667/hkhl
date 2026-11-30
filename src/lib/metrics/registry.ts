// One source per metric. Every panel on the stock decision page reads values through resolveMetrics.
export type MetricId =
  | 'beta' | 'volatility_1y' | 'max_drawdown_1y' | 'momentum_6m' | 'return_3m' | 'return_1y'
  | 'roe' | 'net_margin' | 'revenue_growth' | 'eps_growth' | 'pe'
  | 'sma50' | 'sma200' | 'typical_day' | 'bad_month' | 'bad_two_weeks' | 'worst_two_weeks' | 'biggest_day_1y';

export type MetricUnit = 'pct' | 'x' | 'usd';
export type SourceId = 'peer_prices' | 'peer_sec' | 'snapshot';

export const SOURCES: Record<SourceId, string> = {
  peer_prices: 'Polygon daily closes',
  peer_sec: 'SEC annual filings',
  snapshot: 'Polygon daily closes',
};

export const METRIC_REGISTRY: Record<MetricId, { unit: MetricUnit; source: SourceId; period: string }> = {
  beta: { unit: 'x', source: 'peer_prices', period: '1 year vs SPY' },
  volatility_1y: { unit: 'pct', source: 'peer_prices', period: '1 year, annualised' },
  momentum_6m: { unit: 'pct', source: 'peer_prices', period: '6 months' },
  roe: { unit: 'pct', source: 'peer_sec', period: 'fiscal year' },
  net_margin: { unit: 'pct', source: 'peer_sec', period: 'fiscal year' },
  revenue_growth: { unit: 'pct', source: 'peer_sec', period: 'fiscal year vs prior' },
  eps_growth: { unit: 'pct', source: 'peer_sec', period: 'fiscal year vs prior' },
  pe: { unit: 'x', source: 'peer_sec', period: 'price ÷ fiscal-year EPS' },
  max_drawdown_1y: { unit: 'pct', source: 'snapshot', period: 'past 12 months' },
  return_3m: { unit: 'pct', source: 'snapshot', period: '3 months' },
  return_1y: { unit: 'pct', source: 'snapshot', period: '12 months' },
  sma50: { unit: 'usd', source: 'snapshot', period: '50 sessions' },
  sma200: { unit: 'usd', source: 'snapshot', period: '200 sessions' },
  typical_day: { unit: 'pct', source: 'snapshot', period: 'median daily move, 12 months' },
  bad_month: { unit: 'pct', source: 'snapshot', period: 'worst 5% of 21-session spans, 5 years' },
  bad_two_weeks: { unit: 'pct', source: 'snapshot', period: 'worst 10% of 10-session spans, 5 years' },
  worst_two_weeks: { unit: 'pct', source: 'snapshot', period: 'worst 10-session span, 5 years' },
  biggest_day_1y: { unit: 'pct', source: 'snapshot', period: 'largest daily move, 12 months' },
};

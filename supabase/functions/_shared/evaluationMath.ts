// Pure math shared by the evaluation edge functions and the browser.
export interface CloseBar { date: string; close: number }

export function dailyReturns(bars: CloseBar[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const prev = bars[i - 1].close;
    if (prev > 0 && bars[i].close > 0) out.push(bars[i].close / prev - 1);
  }
  return out;
}

export function annualizedVolatility(returns: number[]): number | null {
  if (returns.length < 60) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const v = returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(v) * Math.sqrt(252);
}

/** Max peak-to-trough loss as a negative fraction (e.g. -0.32). */
export function maxDrawdownFromReturns(returns: number[]): number | null {
  if (returns.length < 20) return null;
  let nav = 1, peak = 1, mdd = 0;
  for (const r of returns) { nav *= 1 + r; peak = Math.max(peak, nav); mdd = Math.min(mdd, nav / peak - 1); }
  return mdd;
}

export function periodReturn(bars: CloseBar[], tradingDays: number): number | null {
  if (bars.length <= tradingDays) return null;
  const start = bars[bars.length - 1 - tradingDays].close;
  const end = bars[bars.length - 1].close;
  return start > 0 ? end / start - 1 : null;
}

export function correlation(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 60) return null;
  const x = a.slice(-n), y = b.slice(-n);
  const mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = x[i] - mx, dy = y[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

/** Share of peers strictly below value plus half of ties, 0–100. */
export function percentileRank(sortedValues: number[], value: number): number | null {
  if (sortedValues.length === 0 || !Number.isFinite(value)) return null;
  let below = 0, equal = 0;
  for (const v of sortedValues) { if (v < value) below++; else if (v === value) equal++; }
  return ((below + equal / 2) / sortedValues.length) * 100;
}

/** Align several close series on shared dates, returning per-series daily returns. */
export function alignedReturns(series: Record<string, CloseBar[]>): Record<string, number[]> {
  const keys = Object.keys(series);
  if (keys.length === 0) return {};
  const dateSets = keys.map(k => new Set(series[k].map(b => b.date)));
  const shared = series[keys[0]].map(b => b.date).filter(d => dateSets.every(s => s.has(d)));
  const out: Record<string, number[]> = {};
  for (const k of keys) {
    const byDate = new Map(series[k].map(b => [b.date, b.close]));
    out[k] = dailyReturns(shared.map(d => ({ date: d, close: byDate.get(d)! })));
  }
  return out;
}

/** Regression beta of asset returns on market returns. */
export function betaOf(asset: number[], market: number[]): number | null {
  const n = Math.min(asset.length, market.length);
  if (n < 60) return null;
  const a = asset.slice(-n), m = market.slice(-n);
  const ma = a.reduce((s, v) => s + v, 0) / n, mm = m.reduce((s, v) => s + v, 0) / n;
  let cov = 0, vm = 0;
  for (let i = 0; i < n; i++) { cov += (a[i] - ma) * (m[i] - mm); vm += (m[i] - mm) ** 2; }
  return vm > 0 ? cov / vm : null;
}

/**
 * Fiscal-year ratios from SEC values: revenue growth = revenue ÷ prior-year revenue − 1 (revenue field only),
 * net margin = net income ÷ revenue, ROE = net income ÷ year-end shareholders' equity. Fractions; null when inputs are missing.
 */
export function secRatios(v: { rev: number | null; revPrev: number | null; ni: number | null; equity: number | null }) {
  const { rev, revPrev, ni, equity } = v;
  return {
    revenue_growth: rev != null && revPrev != null && revPrev > 0 ? rev / revPrev - 1 : null,
    net_margin: ni != null && rev ? ni / rev : null,
    roe: ni != null && equity != null && equity > 0 ? ni / equity : null,
  };
}

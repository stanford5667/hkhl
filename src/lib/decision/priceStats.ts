// Pure price-history statistics from verified daily closes. Values are fractions (0.05 = 5%).
export interface PriceBar { date: string; open?: number; high?: number; low?: number; close: number; volume?: number | null }

export function lastSessions<T>(bars: T[], n: number): T[] { return bars.slice(Math.max(0, bars.length - n)); }

export function sinceDate<T extends { date: string }>(bars: T[], date: string): T[] { return bars.filter(b => b.date >= date); }

/** Bars within the last N calendar months of the newest bar. */
export function lastMonths<T extends { date: string }>(bars: T[], months: number): T[] {
  if (!bars.length) return [];
  const d = new Date(bars[bars.length - 1].date + 'T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() - months);
  return sinceDate(bars, d.toISOString().slice(0, 10));
}

export function smaSeries(bars: PriceBar[], n: number): (number | null)[] {
  const out: (number | null)[] = [];
  let sum = 0;
  bars.forEach((b, i) => {
    sum += b.close;
    if (i >= n) sum -= bars[i - n].close;
    out.push(i >= n - 1 ? sum / n : null);
  });
  return out;
}

export function lastSma(bars: PriceBar[], n: number): number | null {
  if (bars.length < n) return null;
  return lastSessions(bars, n).reduce((s, b) => s + b.close, 0) / n;
}

export function returnBetween(bars: PriceBar[]): number | null {
  if (bars.length < 2 || bars[0].close <= 0) return null;
  return bars[bars.length - 1].close / bars[0].close - 1;
}

export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * (s.length - 1))));
  return s[idx];
}

/** Returns over every rolling window of `horizon` sessions. */
export function rollingReturns(bars: PriceBar[], horizon: number): number[] {
  const out: number[] = [];
  for (let i = horizon; i < bars.length; i++) if (bars[i - horizon].close > 0) out.push(bars[i].close / bars[i - horizon].close - 1);
  return out;
}

export function dailyMoves(bars: PriceBar[]): number[] { return rollingReturns(bars, 1); }

export interface DrawdownPath {
  depth: number; // negative fraction
  peak: { date: string; price: number };
  low: { date: string; price: number };
  now: { date: string; price: number };
  belowPeakNow: number; // negative fraction or 0
}

/** Deepest peak-to-low fall in the bars, with the real dates and prices. */
export function drawdownPath(bars: PriceBar[]): DrawdownPath | null {
  if (bars.length < 20) return null;
  let peakI = 0, best = 0, bestPeak = 0, bestLow = 0;
  for (let i = 1; i < bars.length; i++) {
    if (bars[i].close > bars[peakI].close) peakI = i;
    const dd = bars[i].close / bars[peakI].close - 1;
    if (dd < best) { best = dd; bestPeak = peakI; bestLow = i; }
  }
  const now = bars[bars.length - 1];
  const peak = bars[bestPeak];
  return {
    depth: best,
    peak: { date: peak.date, price: peak.close },
    low: { date: bars[bestLow].date, price: bars[bestLow].close },
    now: { date: now.date, price: now.close },
    belowPeakNow: Math.min(0, now.close / peak.close - 1),
  };
}

export interface StudyCounts {
  n: number; wins: number; // cases matching the condition, and how many were up `horizon` sessions later
  baseN: number; baseWins: number; // every session (the stock's normal baseline)
  recentN: number; recentWins: number; // matching cases in the last 252 sessions
}

/** Forward "up after `horizon` sessions" counts when `condition(i)` holds, vs every session. */
export function forwardStudy(bars: PriceBar[], condition: (i: number) => boolean, horizon = 5): StudyCounts {
  const c: StudyCounts = { n: 0, wins: 0, baseN: 0, baseWins: 0, recentN: 0, recentWins: 0 };
  const recentFrom = bars.length - 252;
  for (let i = 1; i + horizon < bars.length; i++) {
    const up = bars[i + horizon].close > bars[i].close;
    c.baseN++; if (up) c.baseWins++;
    if (condition(i)) {
      c.n++; if (up) c.wins++;
      if (i >= recentFrom) { c.recentN++; if (up) c.recentWins++; }
    }
  }
  return c;
}

/** "Up a week after a 2% drop": condition is a daily fall of 2% or more. */
export function dropStudy(bars: PriceBar[], drop = 0.02): StudyCounts {
  return forwardStudy(bars, i => bars[i].close / bars[i - 1].close - 1 <= -drop);
}

/** Sessions whose distance from the 20-day average is within ±1 point of today's. */
export function similarSetupStudy(bars: PriceBar[]): StudyCounts & { todayGap: number | null } {
  const sma = smaSeries(bars, 20);
  const gap = (i: number) => { const avg = sma[i]; return avg ? bars[i].close / avg - 1 : null; };
  const today = gap(bars.length - 1);
  if (today == null) return { n: 0, wins: 0, baseN: 0, baseWins: 0, recentN: 0, recentWins: 0, todayGap: null };
  const s = forwardStudy(bars, i => { const g = gap(i); return g != null && Math.abs(g - today) <= 0.01; });
  return { ...s, todayGap: today };
}

/** Same ±1-point distance condition as similarSetupStudy; separate 20-session sample. */
export function pastDropsStudy(bars: PriceBar[], stopPct: number | null, horizon = 20) {
  const sma = smaSeries(bars, 20), avg = sma[sma.length - 1], last = bars[bars.length - 1];
  const todayGap = avg && last ? last.close / avg - 1 : null;
  const rows: { date: string; close: number; average: number; gap: number; end_close: number; return_pct: number; stop_price: number | string; stop_first: number | string; path: string }[] = [];
  for (let i = 19; i + horizon < bars.length; i++) {
    const mean = sma[i];
    if (!mean || todayGap == null || bars[i].close <= 0) continue;
    const gap = bars[i].close / mean - 1;
    if (Math.abs(gap - todayGap) > 0.01) continue;
    const path = bars.slice(i + 1, i + horizon + 1);
    const stop = stopPct == null ? null : bars[i].close * (1 + stopPct / 100);
    const known = stop != null && path.every(b => b.low != null);
    rows.push({ date: bars[i].date, close: bars[i].close, average: mean, gap, end_close: bars[i + horizon].close, return_pct: (bars[i + horizon].close / bars[i].close - 1) * 100, stop_price: stop ?? '', stop_first: known ? path.some(b => b.low != null && stop != null && b.low <= stop) ? 1 : 0 : '', path: path.map(b => `${b.date}: low=${b.low ?? '—'}, close=${b.close}`).join('; ') });
  }
  const sorted = rows.map(r => r.return_pct).sort((a, b) => a - b), n = rows.length;
  const median = n ? n % 2 ? sorted[Math.floor(n / 2)] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2 : null;
  // Daily lows can establish touch before the horizon close, not intraday target/stop ordering.
  const stopFirst = n && rows.every(r => r.stop_first !== '') ? rows.reduce((s, r) => s + Number(r.stop_first), 0) : null;
  return { n, median, stopFirst, todayGap, rows, horizon, first: bars[0]?.date, last: last?.date };
}

/**
 * Drops bars whose high or low sits more than 3× the median daily range away from the close —
 * bad provider ticks (e.g. an unadjusted print), not real trading. The median comes from the
 * surrounding 21 bars so a stock that became more volatile is not flagged. Returns what was ignored.
 */
export function filterBadBars<T extends PriceBar>(bars: T[]): { bars: T[]; ignored: T[] } {
  const range = (b: PriceBar) => b.high != null && b.low != null && b.high >= b.low ? b.high - b.low : null;
  if (bars.length < 5) return { bars, ignored: [] };
  const ignored: T[] = []; const kept: T[] = [];
  bars.forEach((b, i) => {
    const near = bars.slice(Math.max(0, i - 10), i + 11).filter((_, j) => j !== Math.min(i, 10)).map(range).filter((r): r is number => r != null).sort((x, y) => x - y);
    const median = near.length ? near[Math.floor(near.length / 2)] : 0;
    const limit = 3 * median;
    const bad = (b.low != null && b.low <= 0) || (median > 0 && ((b.high != null && b.high - b.close > limit) || (b.low != null && b.close - b.low > limit)));
    (bad ? ignored : kept).push(b);
  });
  return { bars: kept, ignored };
}

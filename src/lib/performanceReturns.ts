export interface PerformanceReturns {
  day1: number | null;
  week1: number | null;
  month1: number | null;
  month3: number | null;
  month6: number | null;
  year1: number | null;
  year3: number | null;
  year5: number | null;
}

export function signedRiskAdjustedReturn(expectedReturn: number, riskFreeRate: number, volatility: number): number | null {
  if (![expectedReturn, riskFreeRate, volatility].every(Number.isFinite) || volatility <= 0) return null;
  return (expectedReturn - riskFreeRate) / volatility;
}

/** Signed close-to-close returns; missing coverage is null, never zero. */
export function calculatePerformanceReturns(history: { date: string; close: number }[]): PerformanceReturns {
  const result: PerformanceReturns = { day1: null, week1: null, month1: null, month3: null, month6: null, year1: null, year3: null, year5: null };
  const bars = history.filter(bar => Number.isFinite(bar.close) && bar.close > 0 && /^\d{4}-\d{2}-\d{2}$/.test(bar.date))
    .slice().sort((a, b) => a.date.localeCompare(b.date));
  const latest = bars[bars.length - 1];
  if (!latest || bars.length < 2) return result;
  const signedReturn = (price: number) => Math.round((latest.close / price - 1) * 10000) / 100;
  result.day1 = signedReturn(bars[bars.length - 2].close);
  const windows = { week1: ['days', 7], month1: ['months', 1], month3: ['months', 3], month6: ['months', 6], year1: ['years', 1], year3: ['years', 3], year5: ['years', 5] } as const;
  for (const key of Object.keys(windows) as (keyof typeof windows)[]) {
    const [unit, count] = windows[key];
    const target = new Date(`${latest.date}T00:00:00Z`);
    if (unit === 'days') target.setUTCDate(target.getUTCDate() - count);
    else {
      const day = target.getUTCDate();
      target.setUTCDate(1);
      if (unit === 'months') target.setUTCMonth(target.getUTCMonth() - count);
      else target.setUTCFullYear(target.getUTCFullYear() - count);
      const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
      target.setUTCDate(Math.min(day, lastDay));
    }
    const targetDate = target.toISOString().slice(0, 10);
    const past = bars.slice().reverse().find(bar => bar.date <= targetDate);
    // A weekend/holiday is acceptable, a stale quote months away is not.
    if (past && target.getTime() - Date.parse(past.date) <= 7 * 86400000) result[key] = signedReturn(past.close);
  }
  return result;
}
// Read-only "what adding this stock does" math: buy-and-hold value series from current share counts.
import { betaOf, dailyReturns, maxDrawdownFromReturns, type CloseBar } from '../../../supabase/functions/_shared/evaluationMath';

export interface ImpactHolding { ticker: string; shares: number; sector: string | null; industry: string | null }
export interface RatePoint { date: string; value: number }

/** Portfolio value on dates every series shares: Σ shares × close. */
export function portfolioValues(holdings: { ticker: string; shares: number }[], closes: Record<string, CloseBar[]>): CloseBar[] {
  const used = holdings.filter(h => h.shares > 0 && (closes[h.ticker]?.length ?? 0) > 0);
  if (!used.length) return [];
  const maps = used.map(h => new Map(closes[h.ticker].map(b => [b.date, b.close])));
  return closes[used[0].ticker].map(b => b.date).filter(d => maps.every(m => m.has(d)))
    .map(d => ({ date: d, close: used.reduce((s, h, i) => s + h.shares * maps[i].get(d)!, 0) }));
}

/** Align two value series on shared dates and return their daily returns. */
export function pairedReturns(a: CloseBar[], b: CloseBar[]) {
  const mb = new Map(b.map(x => [x.date, x.close]));
  const shared = a.filter(x => mb.has(x.date));
  return { a: dailyReturns(shared), b: dailyReturns(shared.map(x => ({ date: x.date, close: mb.get(x.date)! }))), days: shared.length };
}

export interface RiskStats { beta: number | null; worstDrop: number | null; days: number; enough: boolean }
export function riskStats(values: CloseBar[], spy: CloseBar[]): RiskStats {
  const p = pairedReturns(values, spy);
  const enough = p.days >= 252;
  return { beta: enough ? betaOf(p.a, p.b) : null, worstDrop: enough ? maxDrawdownFromReturns(p.a) : null, days: p.days, enough };
}

export interface YearReport { year: number; ret: number | null; worstDrop: number | null; beta: number | null; sharpe: number | null; riskFree: number | null; days: number }
/** Calendar-year report: return from prior year-end, worst drop, beta vs SPY, Sharpe with average 3-month Treasury yield. */
export function reportCard(values: CloseBar[], spy: CloseBar[], rates: RatePoint[]): YearReport[] {
  const yearsSet = [...new Set(values.map(v => Number(v.date.slice(0, 4))))].sort();
  return yearsSet.map(year => {
    const prevEnd = [...values].reverse().find(v => Number(v.date.slice(0, 4)) < year);
    const inYear = values.filter(v => Number(v.date.slice(0, 4)) === year);
    const series = prevEnd ? [prevEnd, ...inYear] : inYear;
    const p = pairedReturns(series, spy);
    const r = p.a;
    const rf = rates.filter(x => Number(x.date.slice(0, 4)) === year).map(x => x.value);
    const riskFree = rf.length ? rf.reduce((s, x) => s + x, 0) / rf.length / 100 : null;
    let sharpe: number | null = null;
    if (r.length >= 60 && riskFree != null) {
      const mean = r.reduce((s, x) => s + x, 0) / r.length;
      const sd = Math.sqrt(r.reduce((s, x) => s + (x - mean) ** 2, 0) / (r.length - 1));
      sharpe = sd > 0 ? (mean * 252 - riskFree) / (sd * Math.sqrt(252)) : null;
    }
    return { year, ret: series.length > 1 ? series[series.length - 1]!.close / series[0].close - 1 : null, worstDrop: r.length >= 20 ? maxDrawdownFromReturns(r) : null,
      beta: r.length >= 60 ? betaOf(r, p.b) : null, sharpe, riskFree, days: r.length };
  }).filter(y => y.days >= 5);
}

/** Share of portfolio value in holdings matching a key (sector or industry), before and after adding. */
export function groupShare(holdings: ImpactHolding[], closes: Record<string, CloseBar[]>, key: 'sector' | 'industry', candidate: ImpactHolding, addValue: number) {
  const last = (t: string) => (closes[t]?.[closes[t].length - 1])?.close ?? null;
  const vals = holdings.map(h => ({ h, v: last(h.ticker) != null ? h.shares * last(h.ticker)! : 0 }));
  const total = vals.reduce((s, x) => s + x.v, 0);
  const match = (h: ImpactHolding) => !!candidate[key] && h[key] === candidate[key];
  const inGroup = vals.reduce((s, x) => s + (match(x.h) ? x.v : 0), 0);
  if (!(total > 0) || !candidate[key]) return { now: null, after: null, total };
  return { now: inGroup / total, after: (inGroup + addValue) / (total + addValue), total };
}

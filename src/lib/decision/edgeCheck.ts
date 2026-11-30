import type { StudyCounts } from './priceStats';

export type EdgeVerdict = 'real' | 'weak' | 'noise';
export const EDGE_LABEL: Record<EdgeVerdict, string> = { real: 'Real pattern', weak: 'Weak', noise: 'Probably noise' };
export const MIN_CASES = 30;
export const MIN_LIFT = 0.05; // 5 points above the stock's normal up-rate

export interface EdgeResult {
  rate: number | null; baseRate: number | null; recentRate: number | null; p: number | null; adjustedP: number | null;
  checks: { beatsBaseline: boolean; enoughCases: boolean; stillTrue: boolean; notLuck: boolean };
  verdict: EdgeVerdict;
}

function normalSf(z: number): number {
  // Survival function of the standard normal (Abramowitz–Stegun 7.1.26 via erf).
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  const cdf = 0.5 * (1 + Math.sign(z) * erf);
  return 1 - cdf;
}

/** One-sided p-value that the up-rate beats `p0`, normal approximation with continuity correction. */
export function upRatePValue(wins: number, n: number, p0: number): number | null {
  if (n <= 0 || p0 <= 0 || p0 >= 1) return null;
  const z = (wins - 0.5 - n * p0) / Math.sqrt(n * p0 * (1 - p0));
  return Math.min(1, Math.max(0, normalSf(z)));
}

/** Benjamini–Hochberg adjusted p-values (same order as input); nulls stay null. */
export function bhAdjust(ps: (number | null)[]): (number | null)[] {
  const idx = ps.map((p, i) => ({ p, i })).filter((x): x is { p: number; i: number } => x.p != null).sort((a, b) => a.p - b.p);
  const m = idx.length;
  const out: (number | null)[] = ps.map(() => null);
  let running = 1;
  for (let k = m - 1; k >= 0; k--) {
    running = Math.min(running, (idx[k].p * m) / (k + 1));
    out[idx[k].i] = Math.min(1, running);
  }
  return out;
}

export function edgeCheck(s: StudyCounts, adjustedP: number | null): EdgeResult {
  const rate = s.n ? s.wins / s.n : null;
  const baseRate = s.baseN ? s.baseWins / s.baseN : null;
  const recentRate = s.recentN ? s.recentWins / s.recentN : null;
  const checks = {
    beatsBaseline: rate != null && baseRate != null && rate - baseRate >= MIN_LIFT,
    enoughCases: s.n >= MIN_CASES,
    stillTrue: recentRate != null && baseRate != null && s.recentN >= 5 && recentRate > baseRate,
    notLuck: adjustedP != null && adjustedP < 0.05,
  };
  const passed = Object.values(checks).filter(Boolean).length;
  const verdict: EdgeVerdict = passed === 4 ? 'real' : checks.beatsBaseline && passed >= 2 ? 'weak' : 'noise';
  return { rate, baseRate, recentRate, p: baseRate != null ? upRatePValue(s.wins, s.n, baseRate) : null, adjustedP, checks, verdict };
}

/** Runs the Edge check over several studies at once, correcting for multiple testing. */
export function edgeCheckAll(studies: StudyCounts[]): EdgeResult[] {
  const raw = studies.map(s => (s.baseN ? upRatePValue(s.wins, s.n, s.baseWins / s.baseN) : null));
  const adj = bhAdjust(raw);
  return studies.map((s, i) => edgeCheck(s, adj[i]));
}

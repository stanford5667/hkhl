// Pure helpers for the Business tab: annual SEC facts, derived measures and peer medians.
export interface Fact { end: string; start?: string; val: number; form?: string; fp?: string; fy?: number; accn?: string; filed?: string }
export interface YearValue { end: string; fy: number | null; value: number; accn: string | null; filed: string | null; concept: string }

const days = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 864e5;

/** One value per fiscal year end from 10-K facts; duration facts must span ~1 year. Newest filing wins. */
export function annualSeries(facts: Fact[] | undefined, concept: string, instant = false): YearValue[] {
  const byEnd = new Map<string, Fact>();
  for (const f of facts ?? []) {
    if (!f.form?.startsWith('10-K') || !Number.isFinite(Number(f.val))) continue;
    if (!instant) { if (!f.start) continue; const d = days(f.start, f.end); if (d < 330 || d > 400) continue; }
    const prev = byEnd.get(f.end);
    if (!prev || String(f.filed ?? '') > String(prev.filed ?? '')) byEnd.set(f.end, f);
  }
  return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end))
    .map(f => ({ end: f.end, fy: f.fy ?? null, value: Number(f.val), accn: f.accn ?? null, filed: f.filed ?? null, concept }));
}

/** First concept with data for each end date (concepts in priority order). */
export function firstAvailable(series: YearValue[][]): YearValue[] {
  const m = new Map<string, YearValue>();
  for (const s of series) for (const v of s) if (!m.has(v.end)) m.set(v.end, v);
  return [...m.values()].sort((a, b) => a.end.localeCompare(b.end));
}

/** Free cash flow = operating cash flow − capital spending (capex reported as a positive outflow). */
export function freeCashFlow(ocf: number | null, capex: number | null): number | null {
  return ocf != null && capex != null ? ocf - Math.abs(capex) : null;
}

/** Diluted share count change vs prior year as a fraction; negative = fewer shares (buybacks). */
export function shareChange(shares: number | null, prev: number | null): number | null {
  return shares != null && prev != null && prev > 0 ? shares / prev - 1 : null;
}

export const ratio = (a: number | null, b: number | null) => (a != null && b != null && b !== 0 ? a / b : null);

export function median(values: number[]): number | null {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

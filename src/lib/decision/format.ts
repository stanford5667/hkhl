export const usd = (v: number, digits = 0) => `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export const pct = (v: number, digits = 1, signed = true) => `${signed && v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}%`;
export const times = (v: number) => `${v.toFixed(1)}×`;
export const shortDate = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** One-line price summary for the chart heading and its accessible label, from resolved metrics. */
export function priceSummary(r3: number | null, r1: number | null, price: number | null, sma50: number | null): string {
  const move = (v: number, span: string) => `${v >= 0 ? 'Up' : 'Down'} ${Math.abs(v).toFixed(0)}% ${span}`;
  const parts: string[] = [];
  if (r3 != null) parts.push(move(r3, 'in 3 months'));
  if (r1 != null) parts.push(move(r1, 'over the year'));
  if (price != null && sma50 != null) parts.push(`${price >= sma50 ? 'above' : 'below'} its 50-day average ${usd(sma50, 2)}`);
  return parts.join(' · ');
}

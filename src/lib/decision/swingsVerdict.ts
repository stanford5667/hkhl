export type SwingsVerdict = 'yes' | 'smaller' | 'likely_not';

/** ratio = worst drop ÷ the user's drop limit. Drives chip tone only (≤1 good, ≤2.5 mixed, otherwise bad); copy stays descriptive. */
export function swingsVerdict(drawdown: number, limitPct: number): { ratio: number; verdict: SwingsVerdict } {
  const ratio = (Math.abs(drawdown) * 100) / limitPct;
  const verdict: SwingsVerdict = ratio <= 1 ? 'yes' : ratio <= 2.5 ? 'smaller' : 'likely_not';
  return { ratio, verdict };
}

/** Amount that keeps the worst drop inside the limit: amount × limit ÷ worst drop, capped at the amount. */
export function amountWithinLimit(amount: number, limitPct: number, drawdown: number): number {
  const dd = Math.abs(drawdown) * 100;
  return dd <= 0 ? amount : Math.min(amount, (amount * limitPct) / dd);
}

export type SwingsVerdict = 'yes' | 'smaller' | 'likely_not';
export const SWINGS_LABEL: Record<SwingsVerdict, string> = {
  yes: 'Yes, within your limit',
  smaller: 'Only at a smaller size',
  likely_not: 'Likely not at this size',
};

/** ratio = worst drop ÷ the user's drop limit. ≤1 yes, ≤2.5 smaller size, otherwise likely not. */
export function swingsVerdict(drawdown: number, limitPct: number): { ratio: number; verdict: SwingsVerdict; label: string } {
  const ratio = (Math.abs(drawdown) * 100) / limitPct;
  const verdict: SwingsVerdict = ratio <= 1 ? 'yes' : ratio <= 2.5 ? 'smaller' : 'likely_not';
  return { ratio, verdict, label: SWINGS_LABEL[verdict] };
}

export type Goal = 'own' | 'trade' | 'hold' | 'learn';
export const GOALS: { id: Goal; label: string }[] = [
  { id: 'own', label: 'Own for years' },
  { id: 'trade', label: 'Trade now' },
  { id: 'hold', label: 'Keep holding?' },
  { id: 'learn', label: 'Just learning' },
];
export const isGoal = (v: unknown): v is Goal => v === 'own' || v === 'trade' || v === 'hold' || v === 'learn';

/** Short horizons in the investor questionnaire mean trading. */
export const isShortHorizon = (h: string | null | undefined) => !!h && /(under_1|less_than_1|0_1|lt_1|short|weeks|months)/i.test(h);

/** Saved choice → Keep holding when owned → questionnaire horizon → Own for years. "Keep holding" needs a holding. */
export function chooseDefaultGoal(i: { saved?: Goal | null; holdsTicker: boolean; horizon?: string | null }): Goal {
  if (i.saved && (i.saved !== 'hold' || i.holdsTicker)) return i.saved;
  if (i.holdsTicker) return 'hold';
  if (isShortHorizon(i.horizon)) return 'trade';
  return 'own';
}

export const DROP_CHIPS = [10, 20, 30, 50] as const;
export const AMOUNT_CHIPS = [500, 1000, 5000] as const;
/** Nearest chip to the questionnaire's drawdown tolerance; 20% when unknown. */
export function dropLimitFromQuestionnaire(tol: number | null | undefined): number {
  if (tol == null || !Number.isFinite(tol) || tol <= 0) return 20;
  return DROP_CHIPS.reduce((best, c) => (Math.abs(c - tol) < Math.abs(best - tol) ? c : best), 20);
}

export const DECISIONS: Record<Goal, { id: string; label: string; meaning: string }[]> = {
  own: [
    { id: 'buy', label: 'Buy', meaning: 'Add it within your limits' },
    { id: 'watch', label: 'Watch', meaning: 'Revisit after news' },
    { id: 'pass', label: 'Pass', meaning: 'Not for you now' },
  ],
  learn: [
    { id: 'buy', label: 'Buy', meaning: 'Add it within your limits' },
    { id: 'watch', label: 'Watch', meaning: 'Revisit after news' },
    { id: 'pass', label: 'Pass', meaning: 'Not for you now' },
  ],
  trade: [
    { id: 'take', label: 'Take it', meaning: 'Trade within your limits' },
    { id: 'watch', label: 'Watch', meaning: 'Wait for a better setup' },
    { id: 'pass', label: 'Pass', meaning: 'Skip this one' },
  ],
  hold: [
    { id: 'keep', label: 'Keep', meaning: 'Your reason still holds' },
    { id: 'trim', label: 'Trim', meaning: 'Bring it back to your limit' },
    { id: 'sell', label: 'Sell', meaning: 'Your reason no longer holds' },
  ],
};

export const STEP_TITLE: Record<Goal, (t: string) => string> = {
  own: t => `Should I own ${t}?`,
  learn: t => `Learning with ${t}`,
  trade: t => `Is ${t} a trade now?`,
  hold: t => `Keep holding ${t}?`,
};
export const FINAL_LABEL: Record<Goal, string> = { own: 'Your decision', learn: 'Your decision', trade: 'Your trade plan', hold: 'Your review' };
export const LAST_NEXT: Record<Goal, string> = { own: 'See my summary', learn: 'See my summary', trade: 'Build my trade plan', hold: 'Review my position' };

/** Next check-in: the day after the next earnings report, otherwise 90 days out. */
export function recheckDate(nextEarnings: string | null | undefined, now = new Date()): string {
  if (nextEarnings) { const d = new Date(nextEarnings + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); if (d > now) return d.toISOString(); }
  const d = new Date(now); d.setUTCDate(d.getUTCDate() + 90); return d.toISOString();
}

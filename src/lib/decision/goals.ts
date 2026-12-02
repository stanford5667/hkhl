export type Goal = 'own' | 'trade' | 'hold' | 'learn';
export const GOALS: { id: Goal; label: string; sub: string; tab: string }[] = [
  { id: 'own', label: 'Own for years', sub: 'Long-term investor', tab: 'Should I own it?' },
  { id: 'trade', label: 'Trade now', sub: 'Days to weeks', tab: 'Is it a trade now?' },
  { id: 'hold', label: 'Keep holding?', sub: 'I already own it', tab: 'Keep holding it?' },
  { id: 'learn', label: 'Just learning', sub: 'Guess, then check', tab: 'Guess, then check' },
];
export const AMOUNT_MIN = 1, AMOUNT_MAX = 10_000_000;
export const validAmount = (n: number) => Number.isFinite(n) && n >= AMOUNT_MIN && n <= AMOUNT_MAX;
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
    { id: 'buy', label: 'Buy', meaning: 'Within my limits' },
    { id: 'watch', label: 'Watch', meaning: 'Check again later' },
    { id: 'pass', label: 'Pass', meaning: 'Not for me now' },
  ],
  learn: [
    { id: 'buy', label: 'Buy', meaning: 'Within my limits' },
    { id: 'watch', label: 'Watch', meaning: 'Check again later' },
    { id: 'pass', label: 'Pass', meaning: 'Not for me now' },
  ],
  trade: [
    { id: 'take', label: 'Take it', meaning: 'With my sell price set' },
    { id: 'watch', label: 'Watch', meaning: 'Check again later' },
    { id: 'pass', label: 'Pass', meaning: 'Skip it' },
  ],
  hold: [
    { id: 'keep', label: 'Keep', meaning: 'Reasons hold' },
    { id: 'trim', label: 'Trim', meaning: 'Reduce it' },
    { id: 'sell', label: 'Sell', meaning: 'Reasons gone' },
  ],
};

export const STEP_TITLE: Record<Goal, (t: string) => string> = {
  own: t => `Should I own ${t}?`,
  learn: t => `Should I own ${t}?`,
  trade: t => `Is ${t} a trade now?`,
  hold: t => `Keep holding ${t}?`,
};
export const FINAL_LABEL: Record<Goal, string> = { own: 'Decide', learn: 'Decide', trade: 'Trade plan', hold: 'Review' };
export const STEP_HELPER: Record<Goal, string> = { own: 'Answer 5 questions, then decide.', learn: 'Answer 5 questions, then decide.', trade: 'Answer 5 questions, then decide.', hold: 'Check your reasons, then review.' };
export const setupSummary = (goal: Goal, amount: number, limit: number) =>
  `${GOALS.find(g => g.id === goal)!.label} · $${amount.toLocaleString('en-US')} · ${limit}% limit`;

/** Next check-in: the day after the next earnings report, otherwise 90 days out. */
export function recheckDate(nextEarnings: string | null | undefined, now = new Date()): string {
  if (nextEarnings) { const d = new Date(nextEarnings + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); if (d > now) return d.toISOString(); }
  const d = new Date(now); d.setUTCDate(d.getUTCDate() + 90); return d.toISOString();
}

/** Presentation only: the persisted trade choice remains `take` in every mode. */
export function decisionOptions(goal: Goal, pro = false) {
  return DECISIONS[goal].map(o => goal === 'trade' && o.id === 'take' && !pro ? { ...o, label: 'Buy', meaning: 'With my sell-if price set' } : o);
}

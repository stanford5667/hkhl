import type { Goal } from './goals';

/** Which answers each main stock tab supports, per goal. First id is the tab's main answer. */
export const TAB_QUESTIONS: Record<'long' | 'trade' | 'hold', Record<string, string[]>> = {
  long: { overview: ['swings'], business: ['business', 'price'], themes: ['growth'], impact: ['fit'], news: ['growth'], sec: ['business'], backtest: ['price'] },
  trade: { overview: ['trend'], business: ['setup'], themes: ['catalyst'], impact: ['loss'], news: ['catalyst'], sec: ['setup'], backtest: ['habit'] },
  // Keep: the review questions for a stock you already hold.
  hold: { overview: ['sell'], business: ['reason'], themes: ['changed'], impact: ['size'], news: ['changed'], sec: ['reason'], backtest: ['sell'] },
};

const family = (goal: Goal) => (goal === 'trade' ? 'trade' : goal === 'hold' ? 'hold' : 'long');
const norm = (tab: string) => (tab === 'financials' ? 'business' : tab);

/** Answers shown in the side panel for a tab; falls back to the first available answer. */
export function questionsForTab(goal: Goal, tab: string, available: string[]): string[] {
  const ids = (TAB_QUESTIONS[family(goal)][norm(tab)] ?? []).filter(id => available.includes(id));
  return ids.length ? ids : available.slice(0, 1);
}

/** Main tab that shows an answer (first match in tab order). */
export function tabForQuestion(goal: Goal, id: string): string | null {
  const hit = Object.entries(TAB_QUESTIONS[family(goal)]).find(([, ids]) => ids.includes(id));
  return hit ? hit[0] : null;
}

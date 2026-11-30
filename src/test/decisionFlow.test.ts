import { describe, expect, it } from 'vitest';
import { swingsVerdict } from '@/lib/decision/swingsVerdict';
import { chooseDefaultGoal, dropLimitFromQuestionnaire, recheckDate } from '@/lib/decision/goals';
import { bhAdjust, edgeCheck } from '@/lib/decision/edgeCheck';
import { flowReducer, initialFlow, nextStep, prevStep, reviewedCount, stepOrder } from '@/lib/decision/flow';

describe('swingsVerdict: ratio = worst drop ÷ limit', () => {
  it('≤ 1 is within the limit', () => { expect(swingsVerdict(-0.20, 20).verdict).toBe('yes'); });
  it('just over 1 needs a smaller size', () => { expect(swingsVerdict(-0.201, 20).verdict).toBe('smaller'); });
  it('2.5 exactly is still a smaller size', () => { expect(swingsVerdict(-0.50, 20).verdict).toBe('smaller'); });
  it('over 2.5 is likely not at this size', () => { expect(swingsVerdict(-0.501, 20).verdict).toBe('likely_not'); });
  it('INTC −63.6% vs a 20% limit is 3.2×', () => {
    const s = swingsVerdict(-0.636, 20);
    expect(s.ratio).toBeCloseTo(3.18, 2);
    expect(s.label).toBe('Likely not at this size');
  });
});

describe('goal defaults', () => {
  it('uses the saved goal first', () => { expect(chooseDefaultGoal({ saved: 'trade', holdsTicker: true })).toBe('trade'); });
  it('ignores a saved "Keep holding" when not owned', () => { expect(chooseDefaultGoal({ saved: 'hold', holdsTicker: false })).toBe('own'); });
  it('defaults to Keep holding when owned', () => { expect(chooseDefaultGoal({ holdsTicker: true })).toBe('hold'); });
  it('short horizon means Trade now', () => { expect(chooseDefaultGoal({ holdsTicker: false, horizon: 'under_1' })).toBe('trade'); });
  it('otherwise Own for years', () => { expect(chooseDefaultGoal({ holdsTicker: false, horizon: 'over_10' })).toBe('own'); });
  it('prefills the drop limit to the nearest chip', () => {
    expect(dropLimitFromQuestionnaire(29)).toBe(30);
    expect(dropLimitFromQuestionnaire(null)).toBe(20);
  });
  it('re-checks after next earnings, else in 90 days', () => {
    const now = new Date('2026-11-30T00:00:00Z');
    expect(recheckDate('2027-01-20', now).slice(0, 10)).toBe('2027-01-21');
    expect(recheckDate(null, now).slice(0, 10)).toBe('2027-02-28');
  });
});

describe('Edge check', () => {
  const base = { baseN: 1000, baseWins: 520 };
  it('real pattern passes all four checks', () => {
    const r = edgeCheck({ n: 200, wins: 140, recentN: 30, recentWins: 20, ...base }, 0.001);
    expect(r.verdict).toBe('real');
  });
  it('too few cases is not a real pattern', () => {
    const r = edgeCheck({ n: 12, wins: 9, recentN: 4, recentWins: 3, ...base }, 0.2);
    expect(r.checks.enoughCases).toBe(false);
    expect(r.verdict).not.toBe('real');
  });
  it('no lift over the baseline is noise', () => {
    expect(edgeCheck({ n: 200, wins: 105, recentN: 30, recentWins: 16, ...base }, 0.5).verdict).toBe('noise');
  });
  it('Benjamini–Hochberg raises p-values when several patterns are tested', () => {
    const adj = bhAdjust([0.01, 0.04, 0.03, null]);
    expect(adj[0]).toBeCloseTo(0.03, 5); // 0.01 × 3 tests ÷ rank 1
    expect(adj[2]).toBeCloseTo(0.04, 5);
    expect(adj[1]).toBeCloseTo(0.04, 5);
    expect(adj[3]).toBeNull();
  });
});

describe('decision flow state', () => {
  const order = stepOrder(['a', 'b', 'c'], true);
  it('orders setup, questions, summary', () => { expect(order).toEqual(['setup', 'a', 'b', 'c', 'summary']); });
  it('keep holding has no setup step', () => { expect(stepOrder(['a'], false)).toEqual(['a', 'summary']); });
  it('opening a question marks it reviewed', () => {
    let s = initialFlow(order);
    s = flowReducer(s, { type: 'go', step: 'b' });
    s = flowReducer(s, { type: 'go', step: 'summary' });
    expect(reviewedCount(s, ['a', 'b', 'c'])).toBe(1);
  });
  it('Next and Back follow the linear order', () => {
    expect(nextStep(order, 'c')).toBe('summary');
    expect(prevStep(order, 'a')).toBe('setup');
    expect(prevStep(order, 'saved')).toBe('c');
  });
});

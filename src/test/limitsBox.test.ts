import { describe, expect, it } from 'vitest';
import { limitsBox, positionBox } from '@/lib/decision/limitsBox';

describe('limitsBox', () => {
  const base = { amount: 1000, limit: 20, drawdownPct: -64, sectorName: 'Tech', fit: { totalValue: 61500, sectorWeightBefore: 0.92, sectorWeightAfter: 0.93 } };
  it('sector already above 25% fails', () => {
    const r = limitsBox(base).rules[1];
    expect(r.status).toBe('fails');
    expect(r.text).toContain('already 92%');
  });
  it('drop 3.2× the limit fails; 2× is capped; within passes', () => {
    expect(limitsBox(base).rules[2]).toMatchObject({ status: 'fails' });
    expect(limitsBox(base).rules[2].text).toContain('3.2×');
    expect(limitsBox({ ...base, drawdownPct: -40 }).rules[2].status).toBe('capped');
    expect(limitsBox({ ...base, drawdownPct: -15 }).rules[2].status).toBe('pass');
  });
  it('suggested amount uses amount × limit ÷ worst drop', () => {
    expect(limitsBox({ ...base, drawdownPct: -55 }).rules[3].text).toContain('$364');
  });
  it('one-stock limit: $1,000 of $62,500 passes', () => {
    expect(limitsBox(base).rules[0].status).toBe('pass');
  });
});

describe('positionBox', () => {
  it('loss beyond the drop limit fails and weight above 10% fails', () => {
    const r = positionBox({ shares: 100, costPerShare: 80, price: 59, heldWeight: 0.14, limit: 20, sellCondition: null }).rules;
    expect(r[1].status).toBe('fails');
    expect(r[2].status).toBe('fails');
  });
});

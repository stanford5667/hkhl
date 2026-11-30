import { describe, it, expect } from 'vitest';
import { calculatePerformanceReturns, signedRiskAdjustedReturn } from '@/lib/performanceReturns';

describe('signed performance returns', () => {
  it('preserves negative investment-plan risk-adjusted returns', () => {
    expect(signedRiskAdjustedReturn(2, 4.5, 5)).toBe(-0.5);
    expect(signedRiskAdjustedReturn(4.5, 4.5, 5)).toBe(0);
    expect(signedRiskAdjustedReturn(2, 4.5, 0)).toBeNull();
  });
  it('preserves negative returns instead of defaulting to zero', () => {
    const result = calculatePerformanceReturns([{ date: '2025-11-27', close: 100 }, { date: '2026-11-26', close: 80 }, { date: '2026-11-27', close: 60 }]);
    expect(result.day1).toBe(-25);
    expect(result.year1).toBe(-40);
  });
  it('preserves gains and actual unchanged prices', () => {
    expect(calculatePerformanceReturns([{ date: '2026-11-26', close: 100 }, { date: '2026-11-27', close: 125 }]).day1).toBe(25);
    expect(calculatePerformanceReturns([{ date: '2026-11-26', close: 100 }, { date: '2026-11-27', close: 100 }]).day1).toBe(0);
  });
  it('does not reuse the latest stale quote for every short period', () => {
    const result = calculatePerformanceReturns([{ date: '2026-01-09', close: 100 }, { date: '2026-01-12', close: 80 }]);
    expect(result.day1).toBe(-20);
    expect(result.week1).toBeNull();
    expect(result.year1).toBeNull();
  });
  it('uses the previous session after weekends and the prior month end', () => {
    const result = calculatePerformanceReturns([{ date: '2026-02-27', close: 100 }, { date: '2026-03-27', close: 90 }, { date: '2026-03-30', close: 80 }]);
    expect(result.day1).toBeCloseTo(-11.11);
    expect(result.month1).toBe(-20);
  });
  it('returns null for unavailable history rather than fabricated zeros', () => {
    expect(calculatePerformanceReturns([]).year1).toBeNull();
    expect(calculatePerformanceReturns([{ date: '2026-11-27', close: 0 }]).day1).toBeNull();
  });
});
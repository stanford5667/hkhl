import { describe, it, expect } from 'vitest';
import { historyDateRange, filterHistoryRange } from '../../supabase/functions/_shared/historyPeriod';

describe('overview calendar periods', () => {
  const now = new Date('2026-11-30T05:32:00Z');
  it('uses one calendar year, not 365 trading sessions', () => {
    expect(historyDateRange('1Y', now)).toEqual({ startDate: '2025-11-30', endDate: '2026-11-30' });
    const bars = [{ date: '2025-11-28' }, { date: '2025-12-01' }, { date: '2026-11-27' }];
    const range = historyDateRange('1Y', now);
    expect(filterHistoryRange(bars, range.startDate, range.endDate)).toEqual(bars.slice(1));
  });
  it('changes the coverage from three to five calendar years', () => {
    expect(historyDateRange('3Y', now).startDate).toBe('2023-11-30');
    expect(historyDateRange('5Y', now).startDate).toBe('2021-11-30');
  });
  it('does not cap All Data at three years', () => {
    const range = historyDateRange('MAX', now);
    expect(filterHistoryRange([{ date: '1980-12-12' }, { date: '2026-11-27' }], range.startDate, range.endDate)).toHaveLength(2);
  });
  it('uses calendar days for short ranges and excludes future bars', () => {
    const range = historyDateRange('90D', now);
    expect(range.startDate).toBe('2026-09-01');
    expect(filterHistoryRange([{ date: '2026-08-31' }, { date: '2026-09-01' }, { date: '2026-12-01' }], range.startDate, range.endDate)).toEqual([{ date: '2026-09-01' }]);
  });
});
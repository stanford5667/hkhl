import { describe, expect, it } from 'vitest';
import { filterBadBars } from '@/lib/decision/priceStats';

describe('filterBadBars', () => {
  const day = (i: number, close: number, high = close + 0.5, low = close - 0.5) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, open: close, high, low, close });
  it('ignores a bar whose high is more than 3× the median range from its close (Intel ~$145 wick)', () => {
    const bars = [...Array.from({ length: 20 }, (_, i) => day(i, 40 + i * 0.1)), day(20, 41, 145, 40.5)];
    const r = filterBadBars(bars);
    expect(r.ignored).toHaveLength(1);
    expect(r.ignored[0].high).toBe(145);
    expect(r.bars).toHaveLength(20);
  });
  it('keeps normal bars, including a bar exactly at 3× the median range', () => {
    const bars = [...Array.from({ length: 20 }, (_, i) => day(i, 40)), day(20, 40, 43, 39.5)];
    expect(filterBadBars(bars).ignored).toHaveLength(0);
  });
});

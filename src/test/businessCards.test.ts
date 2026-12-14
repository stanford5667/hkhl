import { describe, it, expect } from 'vitest';
import { MEASURES } from '@/lib/decision/fundamentalNotes';
import { barPositions, businessVerdict } from '@/lib/decision/businessCards';

const M = (id: string) => MEASURES.find(m => m.id === id)!;

describe('businessVerdict', () => {
  it('counts worse measures, respecting better=lower', () => {
    const v = businessVerdict([
      { m: M('gross_margin'), vs: 'below', hasMedian: true },
      { m: M('debt_equity'), vs: 'above', hasMedian: true },
      { m: M('operating_margin'), vs: 'above', hasMedian: true },
    ]);
    expect(v).toEqual({ text: '2 of 3 worse than peers', tone: 'bad' });
  });
  it('lower debt/equity than peers is better', () => {
    expect(businessVerdict([{ m: M('debt_equity'), vs: 'below', hasMedian: true }])).toEqual({ text: '0 of 1 worse than peers', tone: 'good' });
  });
  it('excludes measures without a peer median', () => {
    expect(businessVerdict([{ m: M('gross_margin'), vs: null, hasMedian: false }]).text).toBe('Peer comparison unavailable');
  });
});

describe('barPositions', () => {
  it('returns null when the peer median is missing', () => { expect(barPositions(0.2, null)).toBeNull(); });
  it('scales positive values to a shared range', () => { expect(barPositions(0.5, 0.25)).toEqual({ fillStart: 0, fillEnd: 100, tick: 50 }); });
  it('handles negative values from the zero line', () => {
    const b = barPositions(-0.1, 0.3)!;
    expect(b.fillStart).toBe(0); expect(b.fillEnd).toBeCloseTo(25); expect(b.tick).toBe(100);
  });
  it('stays within 0–100', () => {
    const b = barPositions(-5, -1)!;
    for (const x of [b.fillStart, b.fillEnd, b.tick]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(100); }
  });
});

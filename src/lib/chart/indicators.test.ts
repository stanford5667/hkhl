import { describe, expect, it } from 'vitest';
import { computeIndicator, heikinAshi, indicatorAudit, measure, pctFromStart, vwap, MAX_INDICATORS, type ChartBar, type IndicatorSpec } from './indicators';
import { dailyBars, groupDaily, intradayBars, rangeStart } from './bars';
import { sanitizeSettings } from './settings';
import { alertTrigger } from '../../../supabase/functions/_shared/priceAlertMath';

const bars = (closes: number[]): ChartBar[] => closes.map((close, i) => ({ time: i * 86400, label: `bar-${i}`, open: close, high: close, low: close, close, volume: 100, session: 'session' }));
const spec = (kind: IndicatorSpec['kind'], length?: number): IndicatorSpec => ({ id: kind, kind, length });
const rising = bars(Array.from({ length: 210 }, (_, i) => i + 1));

describe('shared stock chart indicators, known fixtures', () => {
  it.each([20, 50, 200])('MA %i is the arithmetic mean of that many closes', n => {
    const out = computeIndicator(spec('sma', n), rising).lines.value;
    expect(out[n - 2]).toBeNull();
    expect(out[n - 1]).toBe((n + 1) / 2);
    expect(out[209]).toBe(210 - (n - 1) / 2);
  });
  it('EMA seeds at the SMA and applies 2/(n+1)', () => {
    expect(computeIndicator(spec('ema', 3), bars([1, 2, 3, 4, 10])).lines.value).toEqual([null, null, 2, 3, 6.5]);
  });
  it('Bollinger 20,2 uses population standard deviation', () => {
    const o = computeIndicator(spec('bb'), rising).lines;
    expect(o.middle[19]).toBe(10.5);
    expect(o.upper[19]).toBeCloseTo(10.5 + 2 * Math.sqrt(33.25));
    expect(o.lower[19]).toBeCloseTo(10.5 - 2 * Math.sqrt(33.25));
  });
  it('RSI 14 matches Wilder published fixture and smoothing', () => {
    const closes = [44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28,46,46.03,46.41,46.22,45.64,46.21];
    const r = computeIndicator(spec('rsi', 14), bars(closes)).lines.value;
    expect(r[13]).toBeNull();
    expect(r[14]).toBeCloseTo(70.464135, 5);
    expect(r[15]).toBeCloseTo(66.249619, 5);
    expect(r[20]).toBeCloseTo(62.880718, 5);
  });
  it('MACD 12,26,9 returns 7 on a linear ramp and a zero histogram', () => {
    const o = computeIndicator(spec('macd'), rising).lines;
    expect(o.macd[24]).toBeNull();
    expect(o.macd[25]).toBe(7);
    expect(o.signal[32]).toBeNull();
    expect(o.signal[33]).toBe(7);
    expect(o.histogram[33]).toBe(0);
  });
  it('Volume preserves missing values and genuine zeros', () => {
    const b = bars([1,2,3]); b[0].volume = 0; b[1].volume = null;
    expect(computeIndicator(spec('volume'), b).lines.value).toEqual([0,null,100]);
  });
  it('VWAP weights price by volume and resets per session', () => {
    const b = bars([10,20,30]); b[0].volume = 100; b[1].volume = 300; b[2].session = 'next';
    expect(vwap(b)).toEqual([10,17.5,30]);
  });
  it('VWAP cannot fill in missing volume', () => {
    const b = bars([10,20,30]); b[1].volume = null;
    expect(vwap(b)).toEqual([10,null,null]);
  });
  it('smoothed candles use previous smoothed open and close', () => {
    const b = bars([12,20]); b[0] = { ...b[0], open: 10, high: 14, low: 8 };
    const ha = heikinAshi(b);
    expect(ha[0].open).toBe(11); expect(ha[0].close).toBe(11);
    expect(ha[1].open).toBe(11); expect(ha[1].close).toBe(20); expect(ha[1].low).toBe(11);
    expect(b[1].open).toBe(20);
  });
  it.each(['ema','rsi','macd'] as const)('%s audit includes the full smoothing history used on the chart', kind => {
    const s = spec(kind, kind === 'rsi' ? 14 : kind === 'ema' ? 20 : undefined);
    const out = computeIndicator(s,rising), a = indicatorAudit(s,rising,100,out,false);
    expect(a.rows).toHaveLength(101);
    expect(a.steps.find(s => s.label === 'Result')?.value).toContain(out.lines[Object.keys(out.lines)[0]][100]?.toFixed(2));
  });
  it('ruler gives signed dollars, percentage, bars and calendar days', () => {
    expect(measure({ price: 100,index: 1,time: 0 }, {price: 90,index: 6,time: 7*86400})).toEqual({change:-10,pct:-0.1,bars:5,days:7});
  });
  it('% compare preserves negative returns and zero', () => { expect(pctFromStart([100,90,100,120])).toEqual([0,-0.1,0,0.2].map((n,i) => i === 1 ? 90/100-1 : i === 3 ? 120/100-1 : n)); });
});

describe('bar windows, settings and alert rules', () => {
  const daily = dailyBars(['2026-12-01','2026-12-02','2026-12-07'].map((date,i) => ({date,open:10+i,high:12+i,low:9+i,close:11+i,volume:100})));
  it('weekly aggregation preserves OHLC and volume', () => { const b = groupDaily(daily,'W'); expect(b).toHaveLength(2); expect(b[0]).toMatchObject({open:10,high:13,low:9,close:12,volume:200}); });
  it('YTD and Max use calendar boundaries', () => { expect(rangeStart('YTD',daily)).toBe(Date.UTC(2026,0,1)/1000); expect(rangeStart('MAX',daily)).toBe(daily[0].time); });
  it('intraday excludes premarket and groups minutes starting at 9:30 ET', () => {
    const rs = ['14:25','14:30','14:31','14:35'].map((hh,i) => ({t:Date.parse(`2026-12-10T${hh}:00Z`),o:10+i,h:12+i,l:9+i,c:11+i,v:100}));
    const b = intradayBars(rs,'5m'); expect(b).toHaveLength(2); expect(b[0].label).toBe('2026-12-10 09:30 ET'); expect(b[0].volume).toBe(200);
  });
  it('settings allow no more than six active indicators', () => { expect(MAX_INDICATORS).toBe(6); expect(sanitizeSettings({indicators:Array.from({length:9},(_,i) => ({id:String(i),kind:'sma',length:20+i}))}).indicators).toHaveLength(6); });
  it('settings allow no more than three distinct comparisons', () => { expect(sanitizeSettings({compare:['SPY','SPY','AMD','NVDA','QQQ']}).compare).toEqual(['SPY','AMD','NVDA']); });
  it('invalid stored lengths do not produce NaN indicators', () => { expect(sanitizeSettings({indicators:[{id:'x',kind:'sma',length:'oops'}]}).indicators[0].length).toBeUndefined(); });
  it('a one-off chart alert uses the daily low when below the prior close', () => {
    const b = [{date:'2026-12-09',close:100,high:105,low:95},{date:'2026-12-10',close:95,high:102,low:90}];
    expect(alertTrigger('price_level',92,b).triggered).toBe(true);
    expect(alertTrigger('price_level',85,b).triggered).toBe(false);
  });
  it('a one-off chart alert uses the daily high when above the prior close', () => {
    const b = [{date:'2026-12-09',close:100,high:105,low:95},{date:'2026-12-10',close:110,high:115,low:99}];
    expect(alertTrigger('price_level',112,b).triggered).toBe(true);
    expect(alertTrigger('price_level',120,b).triggered).toBe(false);
  });
});

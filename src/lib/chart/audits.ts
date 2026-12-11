import type { Audit } from '@/lib/decision/provenance';
import type { ChartBar } from './indicators';

export function barAudit(raw: ChartBar[], shown: ChartBar[], i: number, smoothed: boolean): Audit {
  const b = raw[i], s = shown[i], prev = shown[i-1];
  const pct = s && prev ? (s.close/prev.close-1)*100 : null;
  const formula = smoothed ? 'Smoothed close = (O+H+L+C)/4; first open = (O+C)/2; later open = (previous smoothed open+close)/2; high/low include smoothed open/close. These are not tradeable prices.' : 'O/H/L/C and volume come from Polygon bars; aggregated candles use first open, highest high, lowest low, last close and sum volume.';
  return { result: s ? `O ${s.open.toFixed(2)} · H ${s.high.toFixed(2)} · L ${s.low.toFixed(2)} · C ${s.close.toFixed(2)} · change ${pct?.toFixed(2) ?? '—'}%` : '— · Not available yet',
    rule: 'Change = (current close ÷ previous bar close − 1) × 100%.', method: formula, verify:'Use the exported input bars and the formula.',methodVersion:'chart-bars-v1',computedAt:new Date().toISOString(),
    steps:[{label:'Bar',value:b?.label ?? '—',kind:'provider',source:'Polygon.io',asOf:b?.label},{label:'OHLC formula',value:formula,kind:'calculated',source:'Chart display',asOf:b?.label},{label:'Previous close',value:prev ? String(prev.close) : '—',kind:smoothed ? 'calculated' : 'provider',source:smoothed ? 'Smoothed candles' : 'Polygon.io',asOf:prev?.label},{label:'Percent change',value:pct == null ? '—' : `${pct.toFixed(2)}%`,kind:'calculated',source:'Current / previous − 1',asOf:b?.label}],
    rows:raw.slice(smoothed ? 0 : Math.max(0,i-1),i+1).map(b => ({bar:b.label,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume ?? '—'})) };
}

/** Comparison normalized to each symbol's first close at/after the first visible bar. */
export function comparisonAudit(symbol: string, bars: ChartBar[], from: number, at: number) {
  const first = bars.find(b => b.time >= from);
  const latest = [...bars].reverse().find(b => b.time <= at);
  const pct = first && latest && latest.time >= first.time ? latest.close/first.close-1 : null;
  const result = pct == null ? '— · Not available yet' : `${pct >= 0 ? '+' : ''}${(pct*100).toFixed(2)}%`;
  const audit: Audit = {result:`${symbol} ${result}`,rule:'Percent change from the start of the visible chart range.',method:'(Close at hovered bar ÷ first visible close − 1) × 100%',verify:'Divide the two dated closes shown below.',methodVersion:'chart-compare-v1',computedAt:new Date().toISOString(),steps:[
    {label:'First visible close',value:first ? String(first.close) : '—',kind:'provider',source:`Polygon.io · ${symbol}`,asOf:first?.label},
    {label:'Close at selected bar',value:latest ? String(latest.close) : '—',kind:'provider',source:`Polygon.io · ${symbol}`,asOf:latest?.label},
    {label:'Formula',value:'(selected close / first visible close − 1) × 100%',kind:'calculated',source:'Chart percent scale'},
    {label:'Result',value:result,kind:'calculated',source:'Chart percent scale',asOf:latest?.label}],};
  return {pct,result,audit};
}

import { useMemo, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useStockBusiness, type BusinessData } from '@/hooks/useStockResearchTabs';
import { MEASURES, compareToPeers, howToUse, trendOf, trendTone, type Measure } from '@/lib/decision/fundamentalNotes';
import type { Audit } from '@/lib/decision/provenance';
import { MathDialog } from './MathDialog';
import { FOCUS } from './ui';

export const fmtMeasure = (kind: Measure['kind'], v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return '—';
  if (kind === 'pct') return `${v >= 0 ? '' : '−'}${Math.abs(v * 100).toFixed(1)}%`;
  if (kind === 'x') return `${v.toFixed(2)}×`;
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  return a >= 1e9 ? `${s}$${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(0)}M` : `${s}$${a.toFixed(0)}`;
};
const VS_TEXT = { above: 'Above peers', near: 'Near peers', below: 'Below peers' } as const;

function Sparkline({ values, tone }: { values: (number | null)[]; tone: 'good' | 'bad' | 'unknown' }) {
  const v = values.map(x => (x == null || !Number.isFinite(x) ? null : x));
  const nums = v.filter((x): x is number => x != null);
  if (nums.length < 2) return <span className="text-xs text-muted-foreground">—</span>;
  const min = Math.min(...nums), max = Math.max(...nums), span = max - min || 1;
  const pts = v.map((x, i) => (x == null ? null : `${(i / (v.length - 1)) * 76 + 2},${22 - ((x - min) / span) * 18}`)).filter(Boolean).join(' ');
  const cls = tone === 'good' ? 'stroke-success' : tone === 'bad' ? 'stroke-destructive' : 'stroke-muted-foreground';
  return <svg width="80" height="24" aria-hidden="true"><polyline points={pts} fill="none" strokeWidth="1.75" className={cls} /></svg>;
}

function rowAudit(d: BusinessData, m: Measure, company: string): Audit {
  const last = d.years[d.years.length - 1];
  const peer = d.peer[m.peerKey];
  const inputKeys: Record<string, string[]> = { revenue: ['revenue'], revenue_growth: ['revenue', 'revenuePrev'], gross_margin: ['grossProfit', 'revenue'], operating_margin: ['operatingIncome', 'revenue'],
    fcf: ['operatingCashFlow', 'capex'], capex_pct: ['capex', 'revenue'], debt_equity: ['longTermDebt', 'equity'], share_change: ['dilutedShares', 'dilutedSharesPrev'], rnd_pct: ['rnd', 'revenue'] };
  return {
    result: `${fmtMeasure(m.kind, last?.values[m.id])} in FY${last?.fy ?? '—'} · peer median ${fmtMeasure(m.id === 'fcf' ? 'pct' : m.kind, peer?.median)}${m.id === 'fcf' ? ' of sales' : ''}`,
    rule: m.formula, method: `${m.plain}: ${m.formula}. Peer median of ${peer?.count ?? 0} companies in ${d.industry ?? 'the same SEC industry'} for calendar ${d.peerYear ?? '—'} (SEC annual frames; needs ≥5 values).`,
    verify: 'Open each 10-K on SEC EDGAR and redo the formula with the inputs below.', methodVersion: d.methodVersion, computedAt: d.fetchedAt,
    steps: d.years.flatMap(y => [
      ...(inputKeys[m.id] ?? []).map(k => ({ label: `FY${y.fy} ${k}`, value: y.inputs[k] == null ? '—' : String(y.inputs[k]), kind: 'provider' as const, source: `SEC 10-K · accession ${y.accn ?? '—'} · period ending ${y.end}`, asOf: y.filed ?? undefined })),
      { label: `FY${y.fy} ${m.plain}`, value: fmtMeasure(m.kind, y.values[m.id]), kind: 'calculated' as const, source: 'Calculated', formula: m.formula },
    ]).concat([{ label: 'Peer median', value: fmtMeasure(m.id === 'fcf' ? 'pct' : m.kind, peer?.median), kind: 'calculated' as const, source: `SEC XBRL frames CY${d.peerYear} · ${peer?.count ?? 0} peers`, formula: 'Median of peer values' }]),
    rows: d.years.map(y => ({ company, fiscal_year: y.fy, period_end: y.end, accession: y.accn ?? '', ...Object.fromEntries((inputKeys[m.id] ?? []).map(k => [k, y.inputs[k] ?? ''])), value: y.values[m.id] ?? '' })),
  };
}

export function BusinessTab({ ticker, pro, companion = false }: { ticker: string; pro: boolean; companion?: boolean }) {
  const q = useStockBusiness(ticker);
  const [audit, setAudit] = useState<{ title: string; audit: Audit } | null>(null);
  const d = q.data;
  const rows = useMemo(() => (d?.available ? MEASURES.map(m => {
    const series = d.years.map(y => y.values[m.id] ?? null);
    const latest = series[series.length - 1] ?? null;
    const cmp = m.id === 'fcf' ? d.years[d.years.length - 1]?.values.fcf_margin ?? null : latest;
    const vs = compareToPeers(cmp, d.peer[m.peerKey]?.median ?? null, m.id === 'fcf' ? 'pct' : m.kind);
    const t = trendOf(series);
    return { m, series, latest, vs, t, tone: trendTone(m, t), note: howToUse(m.id, vs, t, latest) };
  }) : []), [d]);

  if (q.isLoading) return <div className="space-y-2 p-1" aria-busy="true"><p className="text-sm text-muted-foreground">Reading SEC filings…</p>{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10" />)}</div>;
  if (q.error || !d?.available) return <p className="p-2 text-sm text-muted-foreground">— · Not available yet. {d?.reason ?? 'SEC data could not be loaded.'}</p>;
  const company = d.name ?? ticker;
  const valueTone = (m: Measure, vs: string | null) => !vs || vs === 'near' || m.better === 'neutral' ? 'text-foreground' : (vs === 'above') === (m.better === 'higher') ? 'text-success' : 'text-destructive';
  if (companion) return <div className="space-y-3">
    <p className="text-xs text-muted-foreground">SEC annual filings · {company}</p>
    {rows.map(({ m, latest, note }) => <div key={m.id} className="space-y-1 border-b border-border pb-3">
      <div className="flex items-start justify-between gap-3"><h3 className="text-sm font-semibold">{pro ? m.pro : m.plain}</h3><span className="text-sm tabular-nums">{fmtMeasure(m.kind, latest)}</span></div>
      <p className="text-sm text-muted-foreground">{latest == null ? 'Not available yet' : note}</p>
      <button type="button" className={cn('text-xs text-cta hover:underline', FOCUS)} onClick={() => setAudit({ title: `${m.plain} · ${ticker}`, audit: rowAudit(d, m, company) })}>Check the math ▸</button>
    </div>)}
    <MathDialog ticker={ticker} title={audit?.title ?? ''} audit={audit?.audit ?? null} onClose={() => setAudit(null)} />
  </div>;
  return (
    <div className="space-y-3 p-1">
      <div>
        <h2 className="text-base font-semibold">Is it a healthy business?</h2>
        <p className="text-xs text-muted-foreground">Compared with {d.peerCount} similar companies (same SEC industry) · each row: how to use it</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th className="py-2 pr-2 font-medium">Measure</th><th className="py-2 pr-2 font-medium">{ticker}</th><th className="py-2 pr-2 font-medium">Peer median</th><th className="py-2 pr-2 font-medium">5 years</th><th className="py-2 font-medium">How to use it</th>
          </tr></thead>
          <tbody>{rows.map(({ m, series, latest, vs, tone, note }) => (
            <tr key={m.id} className="border-b border-border/60 align-top">
              <td className="py-2 pr-2"><div className="font-medium">{pro ? m.pro : m.plain}</div><div className="text-xs text-muted-foreground">{m.sub}</div></td>
              <td className="py-2 pr-2">
                <button type="button" className={cn('rounded text-left font-semibold tabular-nums underline-offset-2 hover:underline', FOCUS, valueTone(m, vs))} onClick={() => setAudit({ title: `${m.plain} · ${ticker}`, audit: rowAudit(d, m, company) })}
                  aria-label={`${m.plain} ${fmtMeasure(m.kind, latest)}, ${vs ? VS_TEXT[vs] : 'no peer comparison'}. Check the math`}>{fmtMeasure(m.kind, latest)}</button>
                {m.id === 'fcf' && <div className="text-xs text-muted-foreground">{fmtMeasure('pct', d.years[d.years.length - 1]?.values.fcf_margin)} of sales</div>}
                <div className="text-xs text-muted-foreground">{vs ? VS_TEXT[vs] : '—'}</div>
              </td>
              <td className="py-2 pr-2 tabular-nums">{fmtMeasure(m.id === 'fcf' ? 'pct' : m.kind, d.peer[m.peerKey]?.median)}{m.id === 'fcf' && d.peer[m.peerKey]?.median != null && <div className="text-xs text-muted-foreground">of sales</div>}</td>
              <td className="py-2 pr-2"><Sparkline values={series} tone={tone} /><div className="text-xs text-muted-foreground">{tone === 'good' ? 'Improving' : tone === 'bad' ? 'Worsening' : ''}</div></td>
              <td className="py-2 text-xs leading-snug">{note} <button type="button" className={cn('ml-1 whitespace-nowrap text-cta hover:underline', FOCUS)} onClick={() => setAudit({ title: `${m.plain} · ${ticker}`, audit: rowAudit(d, m, company) })}>Check the math ▸</button></td>
            </tr>))}</tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Sources: {company} {d.filings.tenK ? <a className="underline" href={d.filings.tenK.url} target="_blank" rel="noreferrer">10-K FY{d.years[d.years.length - 1]?.fy}</a> : '10-K'}
        {d.filings.tenQ && <> and latest <a className="underline" href={d.filings.tenQ.url} target="_blank" rel="noreferrer">10-Q ({d.filings.tenQ.period})</a></>} (SEC) · peers: {d.peerCount} companies in the same SEC industry · values are fiscal years from 10-K filings.
      </p>
      <MathDialog ticker={ticker} title={audit?.title ?? ''} audit={audit?.audit ?? null} onClose={() => setAudit(null)} />
    </div>
  );
}

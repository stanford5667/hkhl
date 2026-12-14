import { useMemo, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useStockBusiness, type BusinessData } from '@/hooks/useStockResearchTabs';
import { MEASURES, compareToPeers, howToUse, trendOf, trendTone, type Measure } from '@/lib/decision/fundamentalNotes';
import type { Audit } from '@/lib/decision/provenance';
import { MathDialog } from './MathDialog';
import { FOCUS } from './ui';
import { useTabEvidence } from './TabTakeaways';
import { barPositions, businessVerdict, groupMeasures } from '@/lib/decision/businessCards';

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

export function BusinessTab({ ticker, pro }: { ticker: string; pro: boolean }) {
  const q = useStockBusiness(ticker);
  const [audit, setAudit] = useState<{ title: string; audit: Audit } | null>(null);
  const d = q.data;
  const rows = useMemo(() => (d?.available ? MEASURES.map(m => {
    const series = d.years.map(y => y.values[m.id] ?? null);
    const latest = series[series.length - 1] ?? null;
    const cmp = m.id === 'fcf' ? d.years[d.years.length - 1]?.values.fcf_margin ?? null : latest;
    const vs = compareToPeers(cmp, d.peer[m.peerKey]?.median ?? null, m.id === 'fcf' ? 'pct' : m.kind);
    const t = trendOf(series);
    const median = d.peer[m.peerKey]?.median ?? null;
    return { m, series, latest, cmp, median, hasMedian: median != null, vs, t, tone: trendTone(m, t), note: howToUse(m.id, vs, t, latest) };
  }) : []), [d]);
  useTabEvidence('business', rows.flatMap(({ m, latest, t }) => {
    if (latest == null) return [];
    if (m.id === 'revenue' && t.dir && t.dir !== 'flat' && t.streak > 0) return [{ text: `Sales have ${t.dir === 'down' ? 'shrunk' : 'grown'} ${t.streak} year${t.streak === 1 ? '' : 's'} in a row`, answers: ['growth', 'reason', 'setup'] }];
    if (m.id === 'gross_margin' && d?.peer.gross_margin?.median != null) return [{ text: `Keeps ${fmtMeasure('pct', latest)} of each sale vs peers’ ${fmtMeasure('pct', d.peer.gross_margin.median)}`, answers: ['business', 'reason', 'setup'] }];
    return [];
  }));

  if (q.isLoading) return (
    <div className="space-y-3 p-1" aria-busy="true">
      <p className="text-sm text-muted-foreground">Reading SEC filings…</p>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' }}>
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-48 rounded-2xl" />)}
      </div>
    </div>);
  if (q.error || !d?.available) return <p className="p-2 text-sm text-muted-foreground">— · Not available yet. {d?.reason ?? 'SEC data could not be loaded.'}</p>;
  const company = d.name ?? ticker;
  const valueTone = (m: Measure, vs: string | null) => !vs || vs === 'near' || m.better === 'neutral' ? 'text-foreground' : (vs === 'above') === (m.better === 'higher') ? 'text-success' : 'text-destructive';
  const pillTone = (m: Measure, vs: string | null) => { const t = valueTone(m, vs); return t === 'text-success' ? 'bg-success/15 text-success' : t === 'text-destructive' ? 'bg-destructive/15 text-destructive' : 'bg-muted text-muted-foreground'; };
  const verdict = businessVerdict(rows);
  const open = (m: Measure) => setAudit({ title: `${m.plain} · ${ticker}`, audit: rowAudit(d, m, company) });
  return (
    <div className="space-y-6 p-1">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Is it a healthy business?</h2>
          <p className="text-xs text-muted-foreground">Compared with {d.peerCount} similar companies in the same SEC industry · latest fiscal year</p>
        </div>
        <span className={cn('shrink-0 rounded-full px-3 py-1 text-xs font-semibold', verdict.tone === 'bad' ? 'bg-destructive/15 text-destructive' : verdict.tone === 'good' ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground')}>{verdict.text}</span>
      </div>
      {groupMeasures(rows).map(g => (
        <section key={g.title} aria-label={g.title} className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{g.title}</h3>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' }}>
            {g.rows.map(({ m, series, latest, cmp, median, vs, tone, note }) => {
              const bar = barPositions(cmp, median);
              const fillCls = valueTone(m, vs) === 'text-success' ? 'bg-success' : valueTone(m, vs) === 'text-destructive' ? 'bg-destructive' : 'bg-cta';
              const label = pro ? m.pro : m.plain;
              return (
                <article key={m.id} className="flex flex-col gap-3 rounded-2xl bg-muted/40 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm text-muted-foreground">{label}</span>
                    <span className="shrink-0" title={tone === 'good' ? 'Improving over 5 years' : tone === 'bad' ? 'Worsening over 5 years' : '5-year trend'}><Sparkline values={series} tone={tone} /></span>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => open(m)} className={cn('rounded font-mono text-[28px] font-semibold leading-none tabular-nums underline-offset-4 hover:underline', FOCUS, valueTone(m, vs))}
                        aria-label={`${m.plain} ${fmtMeasure(m.kind, latest)}, ${vs ? VS_TEXT[vs].toLowerCase() : 'no peer comparison'}. Check the math`}>{fmtMeasure(m.kind, latest)}</button>
                      {vs && <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', pillTone(m, vs))}>{VS_TEXT[vs]}</span>}
                    </div>
                    {m.id === 'fcf' && <div className="mt-1 text-xs text-muted-foreground">{fmtMeasure('pct', cmp)} of sales</div>}
                  </div>
                  {bar && (
                    <div aria-hidden="true">
                      <div className="relative h-1.5 rounded-full bg-background/70">
                        <div className={cn('absolute inset-y-0 rounded-full', fillCls)} style={{ left: `${bar.fillStart}%`, width: `${Math.max(bar.fillEnd - bar.fillStart, 1)}%` }} />
                        <div className="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded bg-white" style={{ left: `${bar.tick}%` }} />
                      </div>
                      <div className="mt-1.5 flex justify-between text-xs text-muted-foreground tabular-nums">
                        <span>{ticker}</span><span>Peers {fmtMeasure(m.id === 'fcf' ? 'pct' : m.kind, median)}</span>
                      </div>
                    </div>
                  )}
                  <p className="text-sm leading-relaxed">{note}</p>
                  <button type="button" onClick={() => open(m)} className={cn('mt-auto self-start rounded text-xs text-cta hover:underline', FOCUS)}>Check the math ▸</button>
                </article>);
            })}
          </div>
        </section>
      ))}
      <p className="text-xs text-muted-foreground">
        Sources: {company} {d.filings.tenK ? <a className="underline" href={d.filings.tenK.url} target="_blank" rel="noreferrer">10-K FY{d.years[d.years.length - 1]?.fy}</a> : '10-K'}
        {d.filings.tenQ && <> and latest <a className="underline" href={d.filings.tenQ.url} target="_blank" rel="noreferrer">10-Q ({d.filings.tenQ.period})</a></>} (SEC) · peers: {d.peerCount} companies in the same SEC industry · values are fiscal years from 10-K filings.
      </p>
      <MathDialog ticker={ticker} title={audit?.title ?? ''} audit={audit?.audit ?? null} onClose={() => setAudit(null)} />
    </div>
  );
}

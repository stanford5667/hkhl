import { useMemo, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useImpactData } from '@/hooks/useStockResearchTabs';
import { DEFAULT_LIMITS } from '@/lib/evaluation/types';
import { SplitBar } from './RulesBox';
import { groupShare, portfolioValues, reportCard, riskStats } from '@/lib/decision/portfolioImpact';
import type { FitResult } from '@/lib/evaluation/portfolioFit';
import type { Audit, AuditStep } from '@/lib/decision/provenance';
import { usd } from '@/lib/decision/format';
import { MathDialog } from './MathDialog';
import { FOCUS, TILE } from './ui';
import { useTabEvidence } from './TabTakeaways';

const pct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '—' : `${v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(d)}%`);
const num = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(2));
type Result = 'Pass' | 'Fails' | 'Info' | '—';

export function PortfolioImpactTab({ ticker, sector, addValue, addLabel, fit, onAuth, limits = DEFAULT_LIMITS, split }: { limits?: { sector: number; industry: number; single: number }; split?: { account: number | null; tradingPct: number }; ticker: string; sector: string | null; addValue: number | null; addLabel: string; fit: FitResult | null; onAuth: () => void }) {
  const { user } = useAuth();
  const q = useImpactData(ticker, !!user);
  const [audit, setAudit] = useState<{ title: string; audit: Audit } | null>(null);

  const view = useMemo(() => {
    if (!q.data || addValue == null) return null;
    const { series, meta, riskFree } = q.data;
    const holdings = q.holdings.filter(h => h.ticker !== ticker).map(h => ({ ...h, sector: meta.get(h.ticker)?.sector ?? h.sector, industry: meta.get(h.ticker)?.industry ?? null }));
    const cand = { ticker, shares: 0, sector: meta.get(ticker)?.sector ?? sector, industry: meta.get(ticker)?.industry ?? null };
    const candPrice = (series[ticker]?.[series[ticker].length - 1])?.close ?? null;
    const addShares = candPrice ? addValue / candPrice : 0;
    const spy = series.SPY ?? [];
    const before = portfolioValues(holdings, series), after = portfolioValues([...holdings, { ticker, shares: addShares }], series);
    const rb = riskStats(before, spy), ra = riskStats(after, spy);
    const sec = groupShare(holdings, series, 'sector', cand, addValue), ind = groupShare(holdings, series, 'industry', cand, addValue);
    const closest = fit?.topCorrelations?.[0] ?? null;
    const asOf = q.data.fetchedAt;
    const step = (label: string, value: string, formula?: string, kind: AuditStep['kind'] = 'calculated'): AuditStep => ({ label, value, kind, source: kind === 'provider' ? 'Polygon.io daily closes' : kind === 'user' ? 'Your holdings / setup' : 'Calculated', formula, asOf });
    const base = [step('Holdings used', holdings.map(h => `${h.ticker} ${h.shares}`).join(', ') || '—', undefined, 'user'), step(`Amount added (${addLabel})`, usd(addValue), undefined, 'user'),
      step(`${ticker} last close`, candPrice ? usd(candPrice, 2) : '—', undefined, 'provider'), step('Shares added', addShares.toFixed(3), 'amount ÷ last close')];
    const mk = (title: string, result: string, rule: string, steps: AuditStep[]): Audit => ({ result, rule, method: rule, verify: 'Multiply each holding’s shares by its close, add them up, and redo the formula.', methodVersion: 'impact-v1', computedAt: asOf, steps: [...base, ...steps] });
    const res = (after: number | null, limit: number): Result => (after == null ? '—' : after <= limit ? 'Pass' : 'Fails');
    const rows = [
      { label: `Sector share (${cand.sector ?? '—'})`, now: pct(sec.now), after: pct(sec.after), limit: pct(limits.sector, 0), result: res(sec.after, limits.sector),
        audit: mk('Sector share', pct(sec.after), 'Value in the same sector ÷ total value, after adding', [step('Portfolio value now', usd(sec.total)), step('Sector share after', pct(sec.after), '(sector value + amount) ÷ (total + amount)')]) },
      { label: 'Industry share (SEC industry)', now: pct(ind.now), after: pct(ind.after), limit: pct(limits.industry, 0), result: res(ind.after, limits.industry),
        audit: mk('Industry share', pct(ind.after), 'Value in the same SEC industry ÷ total value, after adding', [step('Industry', cand.industry ?? '—', undefined, 'provider'), step('Industry share after', pct(ind.after), '(industry value + amount) ÷ (total + amount)')]) },
      { label: 'Closest match', now: closest ? `${closest.ticker} ${num(closest.correlation)}` : '—', after: '—', limit: '—', result: (closest ? 'Info' : '—') as Result,
        audit: mk('Closest match', closest ? `${closest.ticker} ${num(closest.correlation)}` : '—', 'Highest 1-year daily-return correlation between this stock and a holding', (fit?.topCorrelations ?? []).map(c => step(`Correlation with ${c.ticker}`, num(c.correlation), 'Pearson correlation of daily returns, 1 year'))) },
      { label: 'Cash share', now: '—', after: '—', limit: '—', result: '—' as Result, note: 'Cash is not tracked', audit: null },
      { label: 'Portfolio beta vs S&P 500', now: rb.enough ? num(rb.beta) : 'Not enough history', after: ra.enough ? num(ra.beta) : 'Not enough history', limit: '—', result: 'Info' as Result,
        audit: mk('Portfolio beta', num(ra.beta), 'Regression slope of portfolio daily returns on SPY daily returns, up to 3 years', [step('Shared trading days', String(ra.days)), step('Beta before', num(rb.beta)), step('Beta after', num(ra.beta))]) },
      { label: 'Worst drop (up to 3 years)', now: rb.enough ? pct(rb.worstDrop) : 'Not enough history', after: ra.enough ? pct(ra.worstDrop) : 'Not enough history', limit: '—', result: 'Info' as Result,
        audit: mk('Worst drop', pct(ra.worstDrop), 'Largest peak-to-trough fall of the portfolio value series (current share counts held throughout)', [step('Shared trading days', String(ra.days)), step('Before', pct(rb.worstDrop)), step('After', pct(ra.worstDrop))]) },
    ];
    // Sector bars after adding.
    const last = (t: string) => (series[t]?.[series[t].length - 1])?.close ?? 0;
    const bySector = new Map<string, number>();
    for (const h of holdings) bySector.set(h.sector ?? 'Unknown', (bySector.get(h.sector ?? 'Unknown') ?? 0) + h.shares * last(h.ticker));
    bySector.set(cand.sector ?? 'Unknown', (bySector.get(cand.sector ?? 'Unknown') ?? 0) + addValue);
    const total = [...bySector.values()].reduce((s, v) => s + v, 0);
    const bars = [...bySector.entries()].map(([s, v]) => ({ s, w: total ? v / total : 0 })).sort((a, b) => b.w - a.w);
    const card = reportCard(before, spy, riskFree ?? []);
    return { rows, bars, card, rfMissing: !riskFree?.length, days: rb.days };
  }, [q.data, q.holdings, addValue, ticker, sector, fit, addLabel, limits]);
  useTabEvidence('impact', view?.rows[0] && view.rows[0].now !== '—' && view.rows[0].after !== '—' ? [{ text: `${view.rows[0].label} would go from ${view.rows[0].now} to ${view.rows[0].after} (limit ${view.rows[0].limit})`, answers: ['fit', 'size', 'loss'] }] : []);

  if (!user) return <div className="space-y-2 p-2"><p className="text-sm">Sign in and add your holdings to see what adding {ticker} does to your portfolio.</p><Button size="sm" variant="outline" onClick={onAuth}>Sign in</Button></div>;
  if (q.holdingsLoading || q.isLoading) return <div className="space-y-2 p-1" aria-busy="true"><Skeleton className="h-8" /><Skeleton className="h-40" /></div>;
  if (!q.holdings.filter(h => h.ticker !== ticker).length) return <p className="p-2 text-sm text-muted-foreground">— · Not available yet. Add holdings with share counts to your portfolio to see the before/after.</p>;
  if (q.error || !view) return <p className="p-2 text-sm text-muted-foreground">— · Not available yet. {addValue == null ? 'Set an amount or trade plan first.' : 'Price history could not be loaded.'}</p>;
  return (
    <div className="space-y-4 p-1">
      <div><h2 className="text-base font-semibold">What adding {ticker} does to your portfolio</h2><p className="text-xs text-muted-foreground">Adding {usd(addValue)} ({addLabel}) · your limits: {Math.round(limits.single * 100)}% one stock, {Math.round(limits.sector * 100)}% sector, {Math.round(limits.industry * 100)}% industry</p>{split && <SplitBar className="mt-2" account={split.account} tradingPct={split.tradingPct} />}</div>
      <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
        <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="py-2 pr-2 font-medium">Measure</th><th className="py-2 pr-2 font-medium">Now</th><th className="py-2 pr-2 font-medium">After</th><th className="py-2 pr-2 font-medium">Your limit</th><th className="py-2 font-medium">Result</th></tr></thead>
        <tbody>{view.rows.map(r => (
          <tr key={r.label} className="border-b border-border/60">
            <td className="py-2 pr-2">{r.label}{'note' in r && r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}</td>
            <td className="py-2 pr-2 tabular-nums">{r.now}</td><td className="py-2 pr-2 tabular-nums">{r.after}</td><td className="py-2 pr-2 tabular-nums">{r.limit}</td>
            <td className="py-2"><span className="inline-block w-12 text-xs font-medium">{r.result === 'Pass' ? '✓ Pass' : r.result === 'Fails' ? '✕ Fails' : r.result === 'Info' ? 'ⓘ Info' : '—'}</span>
              {r.audit && <button type="button" className={cn('ml-2 text-xs text-cta hover:underline', FOCUS)} onClick={() => setAudit({ title: r.label, audit: r.audit! })}>Math ▸</button>}</td>
          </tr>))}</tbody>
      </table></div>
      <section aria-label="Sector shares after adding" className="space-y-1">
        <h3 className="text-sm font-semibold">Sectors after adding</h3>
        {view.bars.map(b => (
          <div key={b.s} className="flex items-center gap-2 text-xs">
            <span className="w-36 truncate" title={b.s}>{b.s}</span>
            <div className="relative h-3 flex-1 rounded bg-secondary/50"><div className={cn('h-3 rounded', b.w > limits.sector ? 'bg-destructive/70' : 'bg-cta/70')} style={{ width: `${b.w * 100}%` }} />
              <div className="absolute inset-y-[-2px] w-px bg-foreground" style={{ left: `${limits.sector * 100}%` }} aria-hidden="true" /></div>
            <span className="w-32 shrink-0 whitespace-nowrap text-right tabular-nums">{pct(b.w)}{b.w > limits.sector ? ` · over ${Math.round(limits.sector * 100)}%` : ''}</span>
          </div>))}
        <p className="text-xs text-muted-foreground">Black line = your {Math.round(limits.sector * 100)}% sector limit.</p>
      </section>
      <section className={cn(TILE, 'space-y-2')}>
        <h3 className="text-sm font-semibold">Portfolio report card · last 3 years <span className="font-normal text-muted-foreground">· A report, not a rule</span></h3>
        <table className="w-full text-xs"><thead><tr className="text-left text-muted-foreground"><th className="py-1 font-medium">Year</th><th className="font-medium">Return</th><th className="font-medium">Worst drop</th><th className="font-medium">Beta</th><th className="font-medium">Sharpe</th></tr></thead>
          <tbody>{view.card.map(y => <tr key={y.year}><td className="py-1">{y.year}{y.days < 240 ? ' (partial)' : ''}</td><td className="tabular-nums">{pct(y.ret)}</td><td className="tabular-nums">{pct(y.worstDrop)}</td><td className="tabular-nums">{num(y.beta)}</td><td className="tabular-nums">{num(y.sharpe)}</td></tr>)}</tbody></table>
        <p className="text-xs text-muted-foreground">Your current holdings and share counts, priced with Polygon.io daily closes; Sharpe uses the average 3-month Treasury yield (FRED DGS3MO){view.rfMissing ? ' — not available, so Sharpe shows —' : ''}.</p>
      </section>
      <MathDialog ticker={ticker} title={audit?.title ?? ''} audit={audit?.audit ?? null} onClose={() => setAudit(null)} />
    </div>
  );
}

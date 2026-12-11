import { useEffect, useMemo, useState } from 'react';
import * as SheetPrimitive from '@radix-ui/react-dialog';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw, Wallet, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetPortal, SheetOverlay, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AuthGateDialog } from '@/components/auth/AuthGateDialog';
import { AddToPortfolioDialog } from '@/components/research/evaluation/AddToPortfolioDialog';
import { CSVImportPanel } from '@/components/portfolio/CSVImportPanel';
import { useAuth } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { useInvestorRules } from '@/hooks/useInvestorRules';
import { useMyPortfolio } from '@/hooks/useMyPortfolio';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import type { PositionFormData } from '@/types/positions';
import type { Audit, AuditStep } from '@/lib/decision/provenance';
import { correlationLabel, money, percent, portfolioAudit, portfolioMeaning, rowAudit, weight, wholePortfolioChecks } from '@/lib/decision/myPortfolio';
import { MathDialog } from './MathDialog';
import { EditRulesDialog } from './RulesBox';

export function MyPortfolioPanel({ ticker, showTrigger = true, fullPage = false }: { ticker: string; showTrigger?: boolean; fullPage?: boolean }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const mobile = useIsMobile();
  const qc = useQueryClient();
  const rules = useInvestorRules();
  const [open, setOpen] = useState(false), [auth, setAuth] = useState(false), [edit, setEdit] = useState(false);
  const [add, setAdd] = useState(false), [symbol, setSymbol] = useState(ticker), [entry, setEntry] = useState(false), [csv, setCsv] = useState(false), [importing, setImporting] = useState(false);
  const [math, setMath] = useState<{ title: string; audit: Audit } | null>(null);
  const [filter, setFilter] = useState('all'), [sort, setSort] = useState('value');
  const p = useMyPortfolio(ticker, (open || fullPage) && !!user, rules.rules);
  const show = () => {
    const destination = `/portfolio?stock=${encodeURIComponent(ticker)}`;
    if (!user) { sessionStorage.setItem('pending-navigation', destination); setAuth(true); }
    else navigate(destination);
  };
  useEffect(() => {
    const command = (e: Event) => { if ((e as CustomEvent).detail === 'portfolio') show(); };
    window.addEventListener('stock-command', command);
    return () => window.removeEventListener('stock-command', command);
  }, [user, ticker, navigate]); // eslint-disable-line react-hooks/exhaustive-deps
  const checks = useMemo(() => rules.rules ? wholePortfolioChecks(p, rules.rules.settings) : [], [p.rows, p.invested, p.risk, p.drawdown, rules.rules]);
  const rows = p.rows.filter(r => filter === 'all' || (filter === 'long' ? r.longShares > 0 : r.tradeShares > 0)).sort((a, b) => {
    const val = (r: typeof a) => sort === 'moves' ? r.correlation.value : sort === 'gain' ? r.gain : r.value;
    return (val(b) ?? -Infinity) - (val(a) ?? -Infinity) || a.ticker.localeCompare(b.ticker);
  });
  const settings = rules.rules?.settings;
  const limit = settings?.one_stock?.value == null ? null : settings.one_stock.value / 100;
  const sectorValue = p.rows.filter(r => r.sector === p.candidateSector).reduce((n, r) => n + (r.value ?? 0), 0);
  const sectorShare = p.rows.every(r => r.sector) && p.candidateSector ? weight(sectorValue, p.invested) : null;
  const closely = p.rows.filter(r => r.ticker !== ticker && r.correlation.value != null && r.correlation.value >= 0.6).map(r => r.ticker);
  const meaning = portfolioMeaning(ticker, closely, p.candidateSector, sectorShare, settings?.sector_limit?.value == null ? null : settings.sector_limit.value / 100, p.rows.every(r => r.ticker === ticker || r.correlation.value != null));
  const availableInvested = p.unsizedTickers.length ? null : p.invested;
  const availableAccount = p.unsizedTickers.length ? null : p.account;
  const audit = (title: string, value: string, steps: AuditStep[], inputs?: Audit['rows']) => setMath({ title, audit: portfolioAudit(title, value, steps, inputs) });
  const s = (label: string, value: unknown, formula?: string, kind: AuditStep['kind'] = 'calculated', asOf: string | undefined = p.date ?? undefined): AuditStep => ({ label, value: String(value ?? '—'), formula, kind, source: kind === 'user' ? 'Your holdings / Edit rules' : kind === 'provider' ? 'Polygon.io daily closes' : 'Portfolio arithmetic', asOf });
  const base = p.rows.flatMap(r => rowAudit(r, availableInvested, ticker).steps.slice(0, r.lots.length + 2));
  base.push(s('Invested money', availableInvested, 'Σ shares × close'), s('Cash', rules.rules?.cash, undefined, 'user', rules.rules?.updatedAt ?? undefined), s('Account', availableAccount, 'invested money + cash'));
  base.push(s('Distinct stocks', p.count, 'count unique tickers across holdings and open trades', 'user'), s('Stocks with open trades', p.tradesCount, 'count unique open-journal tickers', 'user'));
  const summaries = [
    { title: 'Account', value: money(availableAccount), note: availableAccount == null ? '— · Enter cash in Edit rules; all holdings need shares and closes.' : `Today's change ${money(p.daily)}${p.daily == null ? ' · Matching closes are missing.' : ` · ${percent(weight(p.daily, availableAccount - p.daily))} of prior-close account`}`, steps: [...base, s("Today's change", p.daily, 'Σ shares × (last close − prior session close)'), s("Today's % of prior-close account", p.daily == null || availableAccount == null ? null : weight(p.daily, availableAccount - p.daily), 'daily change ÷ (account − daily change); cash held constant')], inputs: p.rows.flatMap(r => (p.series[r.ticker] ?? []).slice(-2).map(b => ({ ticker: r.ticker, shares: r.shares, date: b.date, close: b.close }))) },
    { title: 'Invested', value: money(availableInvested), note: availableInvested == null ? '— · A holding is missing shares or its close.' : `${percent(weight(availableInvested, availableAccount))} of account${availableAccount == null ? ' · Cash not entered.' : ''}`, steps: [...base, s('Invested % of account', weight(availableInvested, availableAccount), 'invested ÷ account')] },
    { title: 'Cash', value: money(rules.rules?.cash ?? null), note: `${percent(weight(rules.rules?.cash ?? null, availableAccount))} of account · cash floor ${settings?.cash_floor?.enabled ? `${settings.cash_floor.value ?? '—'}% of account` : 'off'}${rules.rules?.cash == null ? ' · Cash not entered.' : ''}`, steps: [...base, s('Cash % of account', weight(rules.rules?.cash ?? null, availableAccount), 'cash ÷ account'), s('Cash floor % of account', settings?.cash_floor?.value, undefined, 'user', rules.rules?.updatedAt ?? undefined)] },
    { title: 'Since you started', value: '—', note: '— · Portfolio start date and complete cash-flow history are not recorded. S&P 500 comparison needs the same period.', steps: [s('Portfolio start date', null, undefined, 'user'), s('Return vs S&P 500', null, 'requires portfolio start value and dated cash flows')] },
  ];
  const splitItems = [{ label: 'Long-term invested', value: p.longInvested, cls: 'bg-cta' }, { label: 'Long-term cash', value: p.longCash, cls: 'bg-cta/30' }, { label: 'Open trades', value: p.trades, cls: 'bg-primary' }, { label: 'Trading cash', value: p.tradingCash, cls: 'bg-primary/30' }];
  const importRows = async (positions: PositionFormData[]) => {
    if (!user) return;
    setImporting(true);
    try {
      const { error } = await supabase.from('synced_positions').insert(positions.map(v => ({ user_id: user.id, symbol: v.symbol.toUpperCase(), name: v.name ?? null, quantity: v.quantity,
        cost_basis: v.cost_basis ?? (v.cost_per_share == null ? null : v.quantity * v.cost_per_share), cost_per_share: v.cost_per_share ?? null, purchase_date: v.purchase_date ?? null, source: 'csv', asset_type: v.asset_type ?? 'stock' })));
      if (error) throw error;
      await Promise.all([qc.invalidateQueries({ queryKey: ['sized-holdings'] }), qc.invalidateQueries({ queryKey: ['positions'] })]);
      setCsv(false); toast.success('Holdings imported.');
    } catch { toast.error('Holdings could not be imported.'); }
    finally { setImporting(false); }
  };
  const addHolding = () => { setSymbol(fullPage ? '' : ticker); setEntry(true); };
  const actions = <><Button variant="outline" size="sm" onClick={addHolding}>Add a holding</Button><Button variant="outline" size="sm" onClick={() => setCsv(true)}>Import CSV</Button></>;
  const content = <>
          <header className="relative shrink-0 border-b border-border p-4 sm:p-6">
            {fullPage ? <><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><Button variant="outline" size="sm" asChild><Link to={`/stock/${ticker}`}><ArrowLeft className="mr-2 h-4 w-4" />Back to {ticker}</Link></Button><Button variant="outline" size="icon" aria-label="Refresh portfolio" onClick={p.retry} disabled={p.loading}><RefreshCw className="h-4 w-4" /></Button></div><h1 className="flex items-center gap-3 text-2xl font-semibold"><Wallet className="h-6 w-6 text-cta" />Investments</h1><p className="mt-2 text-sm text-muted-foreground">{p.loading ? 'Loading your investments…' : `${p.count} stocks · ${p.tradesCount} with open trades`} · prices as of {p.date ?? '— · matching last closes not available'} · comparing with {ticker}</p></> : <><SheetTitle>My portfolio</SheetTitle><SheetDescription id="my-portfolio-description" className="mt-2 text-xs">{p.count} stocks ({p.tradesCount} with open trades) · prices as of {p.date ?? '— · matching last closes not available'} · highlighted: how each moves with {ticker}</SheetDescription><SheetPrimitive.Close asChild><Button variant="ghost" size="icon" aria-label="Close My portfolio" className="absolute right-3 top-3"><X className="h-4 w-4" /></Button></SheetPrimitive.Close></>}
          </header>
          <div className="min-h-0 flex-1 space-y-6 p-4 sm:p-6">
            {!user ? <section className="space-y-4 py-8"><h2 className="text-lg font-semibold">Your portfolio, together</h2><p className="text-sm text-muted-foreground">Sign in to see your holdings, cash and rules.</p><Button variant="outline" onClick={show}>Sign in</Button></section> : p.loading || rules.isLoading ? <p role="status" className="text-sm">Loading your holdings and verified closes…</p> : p.error ? <div className="space-y-2 text-sm"><p>— · Your portfolio could not be loaded.</p><Button variant="outline" onClick={p.retry}>Try again</Button></div> : <>
              <section aria-label="Portfolio summary" className={cn("grid grid-cols-2 gap-3", fullPage && "lg:grid-cols-4")}>{summaries.map(t => <div key={t.title} className="min-w-0 rounded-lg border border-border p-3"><h3 className="text-xs text-muted-foreground">{t.title}</h3><p className="mt-1 break-words text-lg font-semibold tabular-nums">{t.value}</p><p className="mt-1 text-xs text-muted-foreground">{t.note}</p><Button variant="link" className="mt-2 h-auto p-0 text-xs" aria-label={`Check the math: ${t.title}`} onClick={() => audit(t.title, t.value, t.steps, t.inputs)}>Check the math ▸</Button>{t.title === 'Cash' && <Button variant="link" className="ml-3 mt-2 h-auto p-0 text-xs" onClick={() => setEdit(true)}>Edit cash</Button>}</div>)}</section>
              <section aria-label="Money split" className="space-y-2"><h3 className="text-sm font-semibold">Money split</h3>
                {availableAccount != null && splitItems.every(i => i.value != null && i.value >= 0) ? <div className="flex h-3 overflow-hidden rounded bg-secondary" aria-hidden="true">{splitItems.map(i => <div key={i.label} className={i.cls} style={{ width: `${(i.value ?? 0) / (availableAccount || 1) * 100}%` }} />)}</div> : <p className="text-xs text-muted-foreground">— · {availableAccount == null ? 'Cash or holding values are missing.' : 'An allocation is over-invested; its cash balance is negative.'}</p>}
                <div className="grid grid-cols-2 gap-2 text-xs">{splitItems.map(i => <div key={i.label} className="flex items-center gap-2"><span className={cn('h-2 w-2 shrink-0 rounded-full', i.cls)} aria-hidden="true" /><span>{i.label} · {money(p.unsizedTickers.length ? null : i.value)}</span></div>)}</div>
                <Button variant="link" className="h-auto p-0 text-xs" onClick={() => audit('Money split', `${rules.rules?.tradingPct ?? '—'}% trading part`, [...base, s('Trading part %', rules.rules?.tradingPct, undefined, 'user', rules.rules?.updatedAt ?? undefined), s('Long-term invested', p.longInvested, 'Σ long-term shares × close'), s('Open trades', p.trades, 'Σ open-trade shares × close'), s('Long-term cash', p.longCash, 'account × (1 − trading part %) − long-term invested'), s('Trading cash', p.tradingCash, 'account × trading part % − open trades')])}>Check the math ▸</Button>
              </section>
              {rules.error && <p role="alert" className="text-sm text-destructive">— · Your saved cash and rules could not be loaded.<Button variant="link" onClick={() => void rules.refetch()}>Try again</Button></p>}
              <section aria-label="Rules check · whole portfolio" className="space-y-3 border-t border-border pt-4"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Rules check · whole portfolio</h3><Button variant="link" className="h-auto p-0 text-xs" onClick={() => setEdit(true)}>Edit rules ▸</Button></div>
                {p.unsizedTickers.length ? <p className="text-xs text-muted-foreground">— · All holdings need share counts to check the whole portfolio.</p> : checks.map(r => <div key={r.key} className="space-y-1 text-xs"><p><span className={cn('mr-2 font-semibold', r.status === '✕ Fails' ? 'text-destructive' : r.status === '✓ Pass' ? 'text-success' : 'text-muted-foreground')}>{r.status}</span>{r.text}</p><Button variant="link" className="h-auto p-0 text-xs" aria-label={`Check the math: ${r.key}`} onClick={() => setMath({ title: r.key.split('_').join(' '), audit: r.audit })}>Check the math ▸</Button></div>)}
                {!checks.length && <p className="text-xs text-muted-foreground">No whole-portfolio rules enabled.</p>}
              </section>
              <section aria-label="Holdings" className="space-y-3 border-t border-border pt-4"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold">Holdings</h3><div className="flex flex-wrap gap-2">{actions}</div></div>{!p.count && <p className="py-4 text-sm text-muted-foreground">No holdings yet. Add a holding or import your CSV to see what you own.</p>}<div className="flex flex-wrap items-center gap-2"><div className="flex gap-1" role="group" aria-label="Filter holdings">{[['all', 'All'], ['long', 'Long-term'], ['trade', 'Open trades']].map(([id, label]) => <Button key={id} variant="outline" size="sm" aria-pressed={filter === id} className={cn('text-xs', filter === id && 'border-cta bg-cta/10')} onClick={() => setFilter(id)}>{label}</Button>)}</div><div className="flex items-center gap-2 text-xs"><span>Sort</span><Select value={sort} onValueChange={setSort}><SelectTrigger aria-label="Sort holdings" className="h-9 w-[185px] text-xs"><SelectValue /></SelectTrigger><SelectContent className="z-[10003]"><SelectItem value="value">Value</SelectItem><SelectItem value="moves">Moves with {ticker}</SelectItem><SelectItem value="gain">Gain</SelectItem></SelectContent></Select></div></div>
                <div className="max-w-full"><table className="block w-full text-xs lg:table"><thead className="hidden lg:table-header-group"><tr className="border-b border-border text-left text-muted-foreground"><th className="py-3 pr-3">Holding</th><th className="pr-3">Value</th><th className="w-44 pr-3">% of invested money</th><th className="pr-3">Since buying</th><th>Moves with {ticker}</th></tr></thead><tbody className="block lg:table-row-group">{rows.map(r => <tr key={r.ticker} className={cn('grid grid-cols-2 gap-3 border-b border-border py-4 lg:table-row lg:py-0', r.correlation.value != null && r.correlation.value >= 0.6 && r.ticker !== ticker && 'bg-cta/5')}>
                  <td className="col-span-2 min-w-0 break-words lg:min-w-44 lg:py-3 lg:pr-3"><Link className="font-semibold text-cta hover:underline" to={`/stock/${r.ticker}`} onClick={() => setOpen(false)}>{r.ticker}</Link><span className="ml-2 rounded border border-border px-1.5 py-0.5">{r.tag}</span><p className="mt-1 text-muted-foreground">{r.name ?? '— · Name not recorded'} · {r.sector ?? '— · Sector not recorded'}</p>{r.tag === 'Both' && <p className="mt-1">long-term {money(r.longValue)} + trade {money(r.tradeValue)}</p>}<Button variant="link" className="mt-1 h-auto p-0 text-xs" aria-label={`Check the math: ${r.ticker} holding`} onClick={() => setMath({ title: `${r.ticker} holding`, audit: rowAudit(r, availableInvested, ticker) })}>Check the math ▸</Button></td>
                  <td className="min-w-0 break-words lg:pr-3 tabular-nums"><p className="mb-1 text-muted-foreground lg:hidden">Value</p>{money(r.value)}{r.value == null && <p className="text-muted-foreground">{p.unsizedTickers.includes(r.ticker) ? 'Share count missing' : 'Close not available'}</p>}</td><td className="min-w-0 lg:pr-3"><p className="mb-1 text-muted-foreground lg:hidden">% of invested money</p><p className="tabular-nums">{percent(p.unsizedTickers.length ? null : r.weight)}{r.weight != null && limit != null && r.weight > limit && !p.unsizedTickers.length && <span className="ml-1 text-destructive">Over limit</span>}</p><div className="relative mt-2 h-2 w-full max-w-36 rounded bg-secondary"><div className="h-2 rounded bg-cta/60" style={{ width: `${Math.min((p.unsizedTickers.length ? 0 : r.weight ?? 0) / .3 * 100, 100)}%` }} />{limit != null && limit <= .3 && <span className="absolute -top-1 h-4 w-0.5 bg-foreground" style={{ left: `${limit / .3 * 100}%` }} />}</div>{r.weight == null && <p className="mt-1 text-muted-foreground">Invested total missing</p>}</td>
                  <td className="min-w-0 break-words lg:pr-3 tabular-nums"><p className="mb-1 text-muted-foreground lg:hidden">Since buying</p>{percent(r.gain)}{r.gain == null && <p className="text-muted-foreground">{p.unsizedTickers.includes(r.ticker) ? 'Share count missing' : r.cost == null || r.cost <= 0 ? 'Cost basis missing' : 'Close missing'}</p>}</td><td className="min-w-0 break-words"><p className="mb-1 text-muted-foreground lg:hidden">Moves with {ticker}</p><p>{correlationLabel(r.correlation.value)}</p>{r.correlation.value != null ? <p className="mt-1 tabular-nums text-muted-foreground">{r.correlation.value.toFixed(2)}</p> : <p className="mt-1 text-muted-foreground">{r.correlation.days < 120 ? 'Not enough shared history' : 'No variation in daily returns'}</p>}</td>
                </tr>)}{filter !== 'trade' && p.unsizedTickers.filter(t => !p.rows.some(r => r.ticker === t)).map(t => <tr key={t} className="grid grid-cols-1 gap-2 border-b border-border py-3 lg:table-row"><td className="py-3"><Link className="text-cta" to={`/stock/${t}`}>{t}</Link> · Long-term</td><td colSpan={4}>— · Share count not recorded</td></tr>)}</tbody></table>{p.count > 0 && !rows.length && !p.unsizedTickers.length && <p className="py-4 text-sm text-muted-foreground">No holdings match this filter.</p>}</div>
                <p className="text-xs text-muted-foreground">Bars run from 0% to 30%; the mark is your {limit == null ? '— (not set)' : `${percent(limit)}`} limit{limit != null && limit > .3 ? ' (outside the bar scale)' : ''}. “Moves with {ticker}”: how closely daily price changes matched over the last 12 months, from 0 (unrelated) to 1 (move exactly together); negative means opposite directions.</p>
              </section>
              <section aria-label={`What this means for ${ticker}`} className="border-l-2 border-cta bg-cta/5 p-3"><h3 className="text-sm font-semibold">What this means for {ticker}</h3><p className="mt-2 text-sm">{p.unsizedTickers.length ? '— · Share counts are missing for some holdings.' : meaning}</p><Button variant="link" className="mt-2 h-auto p-0 text-xs" onClick={() => audit(`What this means for ${ticker}`, meaning, [...base, s('Viewed stock sector', p.candidateSector, undefined, 'provider'), s('Sector value', sectorValue, 'Σ matching-sector holding values'), s('Sector share of invested money', sectorShare, 'sector value ÷ invested money'), s('Sector limit %', settings?.sector_limit?.value, undefined, 'user', rules.rules?.updatedAt ?? undefined), ...p.rows.map(r => s(`${r.ticker} correlation`, r.correlation.value, 'Pearson daily returns; close ≥ 0.6', 'calculated', r.correlation.to ?? undefined))], p.rows.flatMap(r => r.correlation.inputs.map(i => ({ ticker: r.ticker, ...i }))))}>Check the math ▸</Button></section>
            </>}
          </div>
          <footer className="shrink-0 space-y-3 border-t border-border bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6"><div className="flex flex-wrap items-center gap-2">{!fullPage && <Button variant="link" asChild className="h-auto p-0 text-xs"><Link to={`/portfolio?stock=${encodeURIComponent(ticker)}`} onClick={() => setOpen(false)}>Open full portfolio ▸</Link></Button>}{user && <Button variant="outline" size="sm" onClick={() => setEdit(true)}>Edit cash and rules</Button>}</div><p className="text-xs text-muted-foreground">Sources: your holdings · open trade journal · your rules · Polygon.io closes</p></footer>
  </>;
  return <>
    {showTrigger && <Button variant="outline" size="sm" className="shrink-0 whitespace-nowrap" onClick={show}><Wallet className="mr-1.5 h-4 w-4" />My portfolio · {user && (p.loading || p.error) ? '—' : p.count}</Button>}
    {fullPage ? <div className="mx-auto w-full max-w-[1200px] text-foreground">{content}</div> : <Sheet open={open} onOpenChange={setOpen}><SheetPortal><SheetOverlay className="z-[10000]" /><SheetPrimitive.Content aria-describedby="my-portfolio-description" className={cn('my-portfolio-sheet fixed z-[10001] flex flex-col overflow-y-auto border-border bg-background shadow-lg outline-none', mobile ? 'inset-x-0 bottom-0 h-[100dvh] w-full border-t' : 'inset-y-0 right-0 w-[640px] max-w-full border-l')}>{content}</SheetPrimitive.Content></SheetPortal></Sheet>}
    <AuthGateDialog open={auth} onOpenChange={setAuth} title="Sign in to see your portfolio" description="Your holdings, cash and open trades stay together while you research this stock." />
    {rules.rules && <EditRulesDialog open={edit} onOpenChange={setEdit} rules={rules.rules} account={availableAccount} onSave={rules.save} />}
    <MathDialog ticker={ticker} title={math?.title ?? ''} audit={math?.audit ?? null} onClose={() => setMath(null)} />
    <Dialog open={entry} onOpenChange={setEntry}><DialogContent><DialogTitle>Add a holding</DialogTitle><DialogDescription>Choose the stock you already own.</DialogDescription><label className="space-y-2 text-sm">Ticker<Input aria-label="Holding ticker" value={symbol} onChange={e => setSymbol(e.target.value.toUpperCase())} /></label><Button variant="outline" disabled={!/^[A-Z0-9.\-]{1,15}$/.test(symbol)} onClick={() => { setEntry(false); setAdd(true); }}>Continue ▸</Button></DialogContent></Dialog>
    <AddToPortfolioDialog open={add} onOpenChange={setAdd} ticker={symbol} price={p.series[symbol]?.slice(-1)[0]?.close} stayOnStock />
    <Dialog open={csv} onOpenChange={setCsv}><DialogContent className="max-w-[760px]"><DialogTitle>Import CSV</DialogTitle><DialogDescription>Import share counts and the cost you paid.</DialogDescription><CSVImportPanel onImport={importRows} isImporting={importing} /></DialogContent></Dialog>
  </>;
}
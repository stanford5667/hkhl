import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { L, type QuestionView } from '@/lib/decision/questionSets';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { tradePercent, validPrices, validRules, type TradePlanResult, type TradePrices, type TradeRules } from '@/lib/decision/tradePlan';
import { tradeRuleResults } from '@/lib/decision/tradeAnswers';
import { pct, usd } from '@/lib/decision/format';
import { toast } from 'sonner';
import type { ReactNode } from 'react';
const NA = '— · Not available yet';
export function TradePlanBox({ plan: p, rules, account, level, trend, earnings, onChange, onReset, onRules, onAccount, onAudit, saving, error, children }: {
  plan: TradePlanResult; rules: TradeRules; account: number | null; level: ExperienceLevel; trend: QuestionView; earnings: string | null;
  onChange: (p: TradePrices) => void; onReset: () => void; onRules: (r: TradeRules) => Promise<void>; onAccount: () => void; onAudit: () => void; saving: boolean; error: boolean; children?: ReactNode;
}) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState(rules), [busy, setBusy] = useState(false);
  useEffect(() => { const handler = (e: Event) => { if ((e as CustomEvent).detail === 'rules') { setDraft(rules); setOpen(true); } }; window.addEventListener('stock-command', handler); return () => window.removeEventListener('stock-command', handler); }, [rules]);
  const [prices, setPrices] = useState({ entry: '', stop: '', target: '' });
  useEffect(() => { if (p.prices) setPrices({ entry: p.prices.entry.toFixed(2), stop: p.prices.stop.toFixed(2), target: p.prices.target.toFixed(2) }); }, [p.prices?.entry, p.prices?.stop, p.prices?.target]);
  const words = (plain: string, pro: string) => L({ level }, plain, pro);
  const check = tradeRuleResults(p, rules, account, trend, earnings);
  const changed = (key: keyof TradePrices, text: string) => {
    const next = { ...prices, [key]: text }; setPrices(next);
    const parsed = { entry: Number(next.entry), stop: Number(next.stop), target: Number(next.target) };
    if (Object.values(next).every(v => v !== '') && validPrices(parsed)) onChange(parsed);
  };
  const invalid = !validPrices({ entry: Number(prices.entry), stop: Number(prices.stop), target: Number(prices.target) });
  const saveRules = async () => { if (!validRules(draft)) return; setBusy(true); try { await onRules(draft); setOpen(false); toast.success('Rules saved.'); } catch { toast.error('Rules could not be saved.'); } finally { setBusy(false); } };
  return <section aria-label="Your plan" className="space-y-3 border-t border-border py-4 text-xs">
    <div className="flex items-center justify-between gap-2"><h3 className="text-base font-semibold">{words('Your plan', 'Trade plan')}</h3><Button variant="link" className="h-auto p-0 text-xs" onClick={() => { setDraft(rules); setOpen(true); }}>Edit rules</Button></div>
    <p className="text-muted-foreground">From your settings: account {account ? usd(account) : '—'} · {rules.riskPct}% loss limit{!rules.updatedAt ? ' (default)' : ''}</p>
    {error && <p role="alert" className="text-destructive">Your saved plan couldn't load. Reload to try again.</p>}
    {!p.prices ? <p>{NA}</p> : <>
      <div className="grid grid-cols-3 gap-2">
        {(['entry', 'stop', 'target'] as const).map(key => <div key={key} className="min-w-0 space-y-1">
          <label htmlFor={`plan-${key}`} className="block min-h-8 font-medium">{key === 'entry' ? words('Buy at', 'Entry') : key === 'stop' ? words('Sell if it falls to', 'Stop') : words('Take profit at', 'Target')}</label>
          {key !== 'entry' && <p className="font-mono text-sm">{tradePercent(key === 'stop' ? p.stopPct : p.targetPct)} <span className="text-xs text-muted-foreground">of price</span></p>}
          <Input id={`plan-${key}`} aria-label={key === 'entry' ? 'Buy at' : key === 'stop' ? 'Sell if it falls to' : 'Take profit at'} type="number" min="0.01" step="0.05" value={prices[key]} onChange={e => changed(key, e.target.value)} className="h-8 min-w-0 px-2 font-mono text-xs" />
          <p className="text-muted-foreground">{usd(p.prices[key], 2)}</p>
        </div>)}
      </div>
      {invalid && <p role="alert" className="text-destructive">Sell-if must be below Buy at, and Take profit above it.</p>}
      <div className="grid grid-cols-3 gap-2 border-y border-border py-3">
        <Stat label={words('Could gain vs could lose', 'Reward : risk')} value={level === 'pro' ? p.rewardRisk == null ? NA : `${p.rewardRisk.toFixed(1)} : 1` : p.gainPct == null || p.lossPct == null ? NA : `${tradePercent(p.gainPct)} vs ${tradePercent(-p.lossPct)}`} secondary={level === 'pro' ? 'Price gain / price loss' : 'of account'} />
        <Stat label={words('Shares you can buy', 'Shares (max)')} value={p.shares == null ? NA : String(p.shares)} secondary={p.cost == null ? 'Account size needed' : usd(p.cost)} />
        <Stat label={words('Loss if it hits your sell-if', 'Risk if stopped')} value={p.lossPct == null ? NA : `${tradePercent(-p.lossPct)} of account`} secondary={p.loss == null ? undefined : usd(p.loss)} />
      </div>
    </>}
    {!account && <Button variant="link" className="h-auto whitespace-normal p-0 text-left text-xs" onClick={onAccount}>Add your account size to see this as % of your account</Button>}
    <div className="space-y-2"><h4 className="font-semibold">Your rules</h4>{check.rows.map(r => <p key={r.label}><strong>{r.status === 'Pass' ? '✓ Pass' : r.status === 'Capped' ? '! Capped' : r.status === 'Fails' ? '✕ Fails' : '—'}</strong> · {r.text}</p>)}</div>
    {children}
    <p className="text-muted-foreground">Sell date skips weekends; a US market holiday calendar is not available yet. Sell-if prices do not guarantee a fill.</p>
    <div className="flex flex-wrap items-center justify-between gap-2"><Button variant="link" className="h-auto p-0 text-xs" disabled={!p.suggested} onClick={onReset}>Reset to suggested plan</Button><Button variant="outline" size="sm" className="text-xs" onClick={onAudit}>Check the math ▸</Button></div>
    <p className="text-muted-foreground">Calculated · Polygon.io daily bars + Your settings · through {p.audit.steps.find(s => s.label === 'Latest close')?.asOf ?? '—'} · {saving ? 'Saving…' : 'Changes save when signed in'}</p>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogTitle>Your trade rules</DialogTitle><DialogDescription>Limits for this account. Holding days skip weekends.</DialogDescription>
      {([['riskPct', 'Loss limit (%)'], ['maxPositionPct', 'Maximum position (%)'], ['holdDays', 'Hold days (trading days)']] as const).map(([key, label]) => <label key={key} className="space-y-2 text-sm">{label}<Input aria-label={label} type="number" min="1" max={key === 'holdDays' ? 252 : 100} step={key === 'holdDays' ? 1 : 0.1} value={draft[key]} onChange={e => setDraft(d => ({ ...d, [key]: Number(e.target.value) }))} /></label>)}
      <label className="flex items-center justify-between gap-3 text-sm">Buy only when the price is rising<Switch checked={draft.withTrend} onCheckedChange={v => setDraft(d => ({ ...d, withTrend: v }))} /></label>
      <label className="flex items-center justify-between gap-3 text-sm">No earnings report while holding<Switch checked={draft.noEarnings} onCheckedChange={v => setDraft(d => ({ ...d, noEarnings: v }))} /></label>
      {!validRules(draft) && <p role="alert" className="text-sm text-destructive">Percentages must be above 0 and at most 100; hold days must be 1–252 whole days.</p>}
      <Button variant="outline" disabled={busy || !validRules(draft)} onClick={saveRules}>{busy ? 'Saving…' : 'Save rules'}</Button>
    </DialogContent></Dialog>
  </section>;
}
function Stat({ label, value, secondary }: { label: string; value: string; secondary?: string }) { return <div className="min-w-0 space-y-1"><p className="font-medium">{label}</p><p className="break-words font-mono text-sm">{value}</p>{secondary && <p className="text-muted-foreground">{secondary}</p>}</div>; }

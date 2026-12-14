import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { KIND_LABEL, PRESET_LABEL, PRESET_TRADING_PCT, RESULT_LABEL, RULES, RULES_VERSION, presetSettings, split, type Preset, type Result, type RuleDef, type RuleOutcome, type Settings, type SolverResult, type Scope } from '@/lib/rules/catalog';
import type { Audit } from '@/lib/decision/provenance';
import type { RulesState } from '@/hooks/useInvestorRules';
import { MathDialog } from './MathDialog';
import { FOCUS, SELECTED, UNSELECTED } from './ui';

const TONE: Record<Result, string> = { pass: 'text-success', capped: 'text-warning', fails: 'text-destructive', warn: 'text-warning', unknown: 'text-muted-foreground' };
const usd = (v: number | null) => v == null ? '—' : `$${Math.round(v).toLocaleString('en-US')}`;
type Row = RuleOutcome & { def: RuleDef; enabled: boolean };

export function SplitBar({ account, tradingPct, className }: { account: number | null; tradingPct: number; className?: string }) {
  const s = split(account, tradingPct);
  return <div className={cn('space-y-1 text-xs', className)} aria-label="Money split">
    <div className="flex h-2.5 overflow-hidden rounded bg-secondary/50" aria-hidden="true"><div className="bg-cta/70" style={{ width: `${100 - tradingPct}%` }} /><div className="bg-warning/70" style={{ width: `${tradingPct}%` }} /></div>
    <div className="flex justify-between gap-2 text-muted-foreground"><span>Long-term part {100 - tradingPct}% · {usd(s.longTerm)}</span><span>Trading part {tradingPct}% · {usd(s.trading)}</span></div>
  </div>;
}

const audit = (title: string, result: string, steps: Audit['steps'], rule: string): Audit => ({ result, rule, method: rule, verify: 'Repeat each step with a calculator using the listed inputs.', methodVersion: RULES_VERSION, computedAt: new Date().toISOString(), steps });

/** "Your rules" for the right card: solver box, then Shared and the goal's part. */
export function RulesBox({ ticker, mode, rows, solved, rules, account, onEdit, showSolver = true }: {
  ticker: string; mode: 'own' | 'trade'; rows: Row[]; solved: SolverResult | null; rules: RulesState; account: number | null; onEdit: () => void; showSolver?: boolean;
}) {
  const [math, setMath] = useState<{ title: string; audit: Audit } | null>(null);
  const s = split(account, rules.tradingPct);
  const part: Scope = mode === 'trade' ? 'trading' : 'core';
  const groups: { scope: Scope; title: string }[] = [{ scope: 'shared', title: 'Shared · whole account' }, { scope: part, title: mode === 'trade' ? `Trading part · ${usd(s.trading)}` : `Long-term part · ${usd(s.longTerm)}` }];
  return <section aria-label="Your rules" className="space-y-3 border-t border-border pt-3 text-xs">
    <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Your rules · <button type="button" className={cn('text-cta hover:underline', FOCUS)} onClick={onEdit}>{PRESET_LABEL[rules.preset]} ▸</button></h3>
      <Button variant="link" className="h-auto p-0 text-xs" onClick={onEdit}>Edit rules</Button></div>
    <SplitBar account={account} tradingPct={rules.tradingPct} />
    {showSolver && solved && <div className={cn('rounded-xl border p-3', solved.max > 0 ? 'border-cta/40 bg-cta/10' : 'border-destructive/40 bg-destructive/10')}>
      <p className="text-muted-foreground">{mode === 'trade' ? 'Most you can buy while keeping every rule' : 'Most you can add while keeping every rule'}</p>
      <p className="text-sm font-semibold text-foreground">{solved.text}</p>
      {solved.withoutText && <p className="text-muted-foreground">{solved.withoutText}</p>}
      <Button variant="link" className="h-auto p-0 text-xs" onClick={() => setMath({ title: 'Most you can add', audit: audit('Most you can add', solved.text, solved.auditSteps, 'Largest amount where every enabled gate and size rule passes.') })}>Check the math ▸</Button>
    </div>}
    {groups.map(g => {
      const list = rows.filter(r => r.def.scope === g.scope && r.enabled);
      return <div key={g.scope}><h4 className="mb-1 font-semibold">{g.title}</h4>
        <ul className="space-y-1.5">{list.map(r => <li key={r.key} className="flex items-start gap-2">
          <span className={cn('w-[92px] shrink-0 font-semibold', TONE[r.result])}>{RESULT_LABEL[r.result]}</span>
          <span className="min-w-0 flex-1"><span className="font-medium">{r.def.name}</span>{r.result !== 'unknown' && <span className="tabular-nums text-muted-foreground"> · {r.before} → {r.after} ({r.limit})</span>}<br /><span className="text-foreground">{r.text}</span></span>
          <Button variant="link" className="h-auto shrink-0 p-0 text-xs" aria-label={`Check the math: ${r.def.name}`} onClick={() => setMath({ title: r.def.name, audit: audit(r.def.name, `${RESULT_LABEL[r.result]} · ${r.text}`, r.auditSteps, r.def.description) })}>Math ▸</Button>
        </li>)}{!list.length && <li className="text-muted-foreground">No rules on.</li>}</ul></div>;
    })}
    <MathDialog ticker={ticker} title={math?.title ?? ''} audit={math?.audit ?? null} onClose={() => setMath(null)} />
  </section>;
}

/** Edit rules: starting sets, trading-part slider, three tabs of rules. */
export function EditRulesDialog({ open, onOpenChange, rules, account, onSave }: { open: boolean; onOpenChange: (v: boolean) => void; rules: RulesState; account: number | null; onSave: (r: Omit<RulesState, 'updatedAt' | 'seeded'>) => Promise<void> }) {
  const [draft, setDraft] = useState(rules);
  const [busy, setBusy] = useState(false);
  const [cashText, setCashText] = useState(rules.cash == null ? '' : String(rules.cash));
  useEffect(() => { if (open) { setDraft(rules); setCashText(rules.cash == null ? '' : String(rules.cash)); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const setRule = (key: string, patch: Partial<Settings[string]>) => setDraft(d => ({ ...d, preset: 'custom', settings: { ...d.settings, [key]: { ...d.settings[key], ...patch } } }));
  const choose = (p: Preset) => setDraft(d => ({ ...d, preset: p, settings: presetSettings(p), tradingPct: PRESET_TRADING_PCT[p] }));
  const live = (d: RulesState) => onSave(d).catch(() => toast.error('Rules could not be saved.'));
  const save = async () => { setBusy(true); try { await onSave(draft); toast.success('Rules saved.'); onOpenChange(false); } catch { toast.error('Rules could not be saved.'); } finally { setBusy(false); } };
  const num = (v: string) => (v === '' ? null : Number(v));
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90dvh] max-w-[760px] overflow-y-auto">
    <DialogTitle>Edit your rules</DialogTitle>
    <DialogDescription>Common starting points, not recommendations. Changing any value switches to Custom.</DialogDescription>
    <div role="radiogroup" aria-label="Starting set" className="grid grid-cols-4 gap-2">
      {(['conservative', 'balanced', 'growth', 'custom'] as const).map(p => <button key={p} type="button" role="radio" aria-checked={draft.preset === p} disabled={p === 'custom'}
        onClick={() => { if (p !== 'custom') { choose(p); void live({ ...draft, preset: p, settings: presetSettings(p), tradingPct: PRESET_TRADING_PCT[p] }); } }}
        className={cn('h-10 rounded-lg text-sm', FOCUS, draft.preset === p ? SELECTED : UNSELECTED)}>{PRESET_LABEL[p]}</button>)}
    </div>
    <div className="space-y-2 rounded-xl border border-border p-3">
      <label className="flex items-center justify-between text-sm" htmlFor="trading-part">Trading part <span className="tabular-nums">{draft.tradingPct}%</span></label>
      <Slider id="trading-part" aria-label="Trading part percent" min={0} max={30} step={1} value={[draft.tradingPct]} onValueChange={v => setDraft(d => ({ ...d, preset: 'custom', tradingPct: v[0] }))} />
      <SplitBar account={account} tradingPct={draft.tradingPct} />
      <label className="flex items-center justify-between gap-3 text-sm">Cash balance (for the cash floor)
        <Input aria-label="Cash balance" type="number" min="0" step="100" className="h-8 w-36" placeholder="Not entered" value={cashText} onChange={e => { setCashText(e.target.value); setDraft(d => ({ ...d, cash: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })); }} /></label>
    </div>
    <Tabs defaultValue="shared">
      <TabsList className="grid w-full grid-cols-3"><TabsTrigger value="shared">Shared</TabsTrigger><TabsTrigger value="core">Long-term part</TabsTrigger><TabsTrigger value="trading">Trading part</TabsTrigger></TabsList>
      {(['shared', 'core', 'trading'] as const).map(scope => <TabsContent key={scope} value={scope} className="space-y-2">
        {RULES.filter(r => r.scope === scope).map(r => { const st = draft.settings[r.key]; return <div key={r.key} className="flex items-start gap-3 rounded-lg border border-border p-2 text-sm">
          <Switch aria-label={`${r.name} on`} checked={st.enabled} onCheckedChange={v => setRule(r.key, { enabled: v })} />
          <div className="min-w-0 flex-1"><p className="font-medium">{r.name} <span className="ml-1 rounded border border-border px-1 text-xs text-muted-foreground">{KIND_LABEL[r.kind]}</span></p>
            <p className="text-xs text-muted-foreground">{r.description}</p><p className="text-xs text-muted-foreground">Why investors use it: {r.why}</p></div>
          {r.unit === 'range' ? <div className="flex items-center gap-1"><Input aria-label={`${r.name} minimum`} type="number" step="0.1" className="h-8 w-16" value={st.min ?? ''} onChange={e => setRule(r.key, { min: num(e.target.value) ?? undefined })} />–<Input aria-label={`${r.name} maximum`} type="number" step="0.1" className="h-8 w-16" value={st.max ?? ''} onChange={e => setRule(r.key, { max: num(e.target.value) ?? undefined })} /></div>
            : r.unit !== 'none' || st.value != null ? <div className="flex items-center gap-1"><Input aria-label={`${r.name} limit`} type="number" min="0" step={r.unit === 'ratio' ? 0.05 : r.unit === 'days' ? 1 : 0.5} className="h-8 w-20" value={st.value ?? ''} onChange={e => setRule(r.key, { value: num(e.target.value) })} /><span className="w-8 text-xs text-muted-foreground">{r.unit === 'pct' ? '%' : r.unit === 'days' ? 'days' : r.unit === 'ratio' ? '×' : ''}</span></div> : null}
        </div>; })}
      </TabsContent>)}
    </Tabs>
    <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="outline" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save rules'}</Button></div>
  </DialogContent></Dialog>;
}

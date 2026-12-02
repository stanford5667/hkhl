import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { AMOUNT_CHIPS, AMOUNT_MAX, DROP_CHIPS, GOALS, validAmount, type Goal } from '@/lib/decision/goals';
import { usd } from '@/lib/decision/format';
import { FOCUS, PRIMARY, SELECTED, TILE, UNSELECTED, radioKeys, rove } from './ui';
import { StepHeading } from './StepHeading';

/** "Your setup": goal, amount and drop limit. Opened from the step list's Edit; not a gate. */
export function SetupPanel({ ticker, goal, holds, amount, limit, accountSize, onGoal, onChange, onDone }: {
  ticker: string; goal: Goal; holds: boolean; amount: number; limit: number; accountSize?: number | null;
  onGoal: (g: Goal) => void; onChange: (p: { amount?: number; limit?: number; accountSize?: number | null }) => void; onDone: () => void;
}) {
  const [accountText, setAccountText] = useState(accountSize == null ? '' : String(accountSize));
  const account = Number(accountText);
  const accountOk = accountText === '' || (Number.isFinite(account) && account > 0 && account <= 1_000_000_000_000);
  const [text, setText] = useState(amount.toLocaleString('en-US'));
  const typed = Number(text.replace(/[^0-9.]/g, ''));
  const ok = text.trim() !== '' && validAmount(typed);
  const chip = (on: boolean) => cn('h-10 rounded-lg text-sm font-medium', FOCUS, on ? SELECTED : UNSELECTED);
  const setAmount = (n: number) => { setText(n.toLocaleString('en-US')); onChange({ amount: n }); };
  return (
    <div className="flex h-full flex-col">
      <StepHeading id="setup-heading" crumb={['Decide', 'Your setup']} title="Your setup" autoFocus />
      <div className="mt-5 space-y-5">
        <div>
          <span id="goal-label" className="text-sm font-medium text-foreground">I'm deciding</span>
          <div role="radiogroup" aria-labelledby="goal-label" onKeyDown={radioKeys} className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
            {GOALS.map((g, i) => {
              const off = g.id === 'hold' && !holds;
              return (
                <button key={g.id} type="button" role="radio" aria-checked={goal === g.id} tabIndex={rove(goal === g.id, i, true)} disabled={off}
                  title={off ? `Add ${ticker} to your portfolio to review it` : undefined} onClick={() => onGoal(g.id)}
                  className={cn('flex min-h-[64px] flex-col items-start justify-center rounded-xl px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-50', FOCUS, goal === g.id ? SELECTED : UNSELECTED)}>
                  <span className="text-sm font-semibold text-foreground">{g.label}</span>
                  <span className="text-xs text-muted-foreground">{g.sub}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className={cn(TILE, 'p-4')}>
            <label htmlFor="setup-amount" className="text-sm font-medium text-foreground">Amount</label>
            <div className={cn('mt-2 flex items-center rounded-lg border bg-background px-3 focus-within:ring-2 focus-within:ring-ring', ok ? 'border-border' : 'border-destructive')}>
              <span className="text-sm text-muted-foreground">$</span>
              <input id="setup-amount" inputMode="numeric" value={text} aria-invalid={!ok} aria-describedby="amount-help"
                onChange={e => { setText(e.target.value); const n = Number(e.target.value.replace(/[^0-9.]/g, '')); if (validAmount(n)) onChange({ amount: n }); }}
                className="h-10 w-full bg-transparent px-1 text-sm text-foreground outline-none" />
            </div>
            <p id="amount-help" className={cn('mt-1 text-xs', ok ? 'text-muted-foreground' : 'text-destructive')}>{ok ? 'Shows results in dollars' : `Enter $1 to ${usd(AMOUNT_MAX)}`}</p>
            <div role="radiogroup" aria-label="Amount presets" onKeyDown={radioKeys} className="mt-2 grid grid-cols-3 gap-2">
              {AMOUNT_CHIPS.map((a, i) => <button key={a} type="button" role="radio" aria-checked={amount === a} tabIndex={rove(amount === a, i, AMOUNT_CHIPS.includes(amount as never))} onClick={() => setAmount(a)} className={chip(amount === a)}>{usd(a)}</button>)}
            </div>
          </div>
          <div className={cn(TILE, 'p-4')}>
            <span id="setup-drop" className="text-sm font-medium text-foreground">Biggest drop you'd hold through</span>
            <div role="radiogroup" aria-labelledby="setup-drop" onKeyDown={radioKeys} className="mt-2 grid grid-cols-4 gap-2">
              {DROP_CHIPS.map((d, i) => <button key={d} type="button" role="radio" aria-checked={limit === d} tabIndex={rove(limit === d, i, DROP_CHIPS.includes(limit as never))} onClick={() => onChange({ limit: d })} className={chip(limit === d)}>{d}%</button>)}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-5"><label htmlFor="setup-account" className="text-sm font-medium">Account size (optional)</label>
        <input id="setup-account" inputMode="decimal" value={accountText} aria-invalid={!accountOk} className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onChange={e => { setAccountText(e.target.value); const n = Number(e.target.value); if (e.target.value === '') onChange({ accountSize: null }); else if (Number.isFinite(n) && n > 0 && n <= 1_000_000_000_000) onChange({ accountSize: n }); }} />
        {!accountOk && <p className="text-xs text-destructive">Enter a positive account size</p>}
      </div>
      <p className="mt-6 text-center text-xl font-semibold text-foreground" aria-live="polite">
        {ok ? `${usd(amount)} could fall to ${usd(amount * (1 - limit / 100))} and you'd hold` : 'Enter an amount'}
      </p>
      <div className="mt-auto flex justify-end pt-6">
        <Button onClick={onDone} disabled={!ok || !accountOk} className={PRIMARY}>Done →</Button>
      </div>
    </div>
  );
}

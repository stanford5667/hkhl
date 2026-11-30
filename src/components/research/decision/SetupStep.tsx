import { cn } from '@/lib/utils';
import { AMOUNT_CHIPS, DROP_CHIPS } from '@/lib/decision/goals';
import { usd } from '@/lib/decision/format';
import { FOCUS, PRIMARY, TILE } from './ui';

export function SetupStep({ amount, limit, onChange, onStart }: {
  amount: number; limit: number; onChange: (p: { amount?: number; limit?: number }) => void; onStart: () => void;
}) {
  const chip = (on: boolean) => cn('h-9 rounded-lg border text-sm font-medium', FOCUS, on ? 'border-cta bg-cta/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground');
  return (
    <div className="flex h-full flex-col">
      <h3 className="text-lg font-semibold text-foreground">Quick setup</h3>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className={cn(TILE, 'p-4')}>
          <label htmlFor="setup-amount" className="text-sm font-medium text-foreground">Amount</label>
          <div className="mt-2 flex items-center rounded-lg border border-border bg-background px-3 focus-within:ring-2 focus-within:ring-ring">
            <span className="text-sm text-muted-foreground">$</span>
            <input id="setup-amount" inputMode="numeric" value={amount ? amount.toLocaleString('en-US') : ''}
              onChange={e => { const n = Number(e.target.value.replace(/[^0-9]/g, '')); onChange({ amount: Math.min(10_000_000, n) }); }}
              className="h-10 w-full bg-transparent px-1 text-sm text-foreground outline-none" />
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {AMOUNT_CHIPS.map(a => <button key={a} type="button" aria-pressed={amount === a} onClick={() => onChange({ amount: a })} className={chip(amount === a)}>{usd(a)}</button>)}
          </div>
        </div>
        <div className={cn(TILE, 'p-4')}>
          <span id="setup-drop" className="text-sm font-medium text-foreground">Biggest drop you'd hold through</span>
          <div role="radiogroup" aria-labelledby="setup-drop" className="mt-2 grid grid-cols-4 gap-2">
            {DROP_CHIPS.map(d => <button key={d} type="button" role="radio" aria-checked={limit === d} onClick={() => onChange({ limit: d })} className={chip(limit === d)}>{d}%</button>)}
          </div>
        </div>
      </div>
      <p className="mt-8 text-center text-xl font-semibold text-foreground" aria-live="polite">
        {amount > 0 ? `${usd(amount)} could fall to ${usd(amount * (1 - limit / 100))} and you'd hold` : 'Enter an amount'}
      </p>
      <div className="mt-auto flex items-center justify-between gap-3 pt-8">
        <span className="text-xs text-muted-foreground">Shows results in dollars · change anytime</span>
        <button type="button" onClick={onStart} disabled={!amount} className={PRIMARY}>Start →</button>
      </div>
    </div>
  );
}

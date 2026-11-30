import { cn } from '@/lib/utils';
import { GOALS, type Goal } from '@/lib/decision/goals';
import { useStockGoal } from '@/hooks/useStockDecision';
import { FOCUS } from './ui';

/** "What are you deciding?" — compact radio segments. Keep holding appears only for owned tickers. */
export function GoalSwitch({ ticker }: { ticker: string }) {
  const { goal, setGoal, holds } = useStockGoal(ticker);
  const options = GOALS.filter(g => g.id !== 'hold' || holds);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = options[(i + (e.key === 'ArrowRight' ? 1 : options.length - 1)) % options.length];
    setGoal(next.id as Goal);
    (e.currentTarget.parentElement?.children[options.indexOf(next)] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span id="goal-label" className="text-xs font-medium text-muted-foreground">What are you deciding?</span>
      <div role="radiogroup" aria-labelledby="goal-label" className="grid rounded-xl border border-border bg-secondary/40 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((g, i) => (
          <button key={g.id} type="button" role="radio" aria-checked={goal === g.id} tabIndex={goal === g.id ? 0 : -1}
            onClick={() => setGoal(g.id)} onKeyDown={e => onKey(e, i)}
            className={cn('truncate rounded-lg px-2 py-1.5 text-xs font-medium transition-colors', FOCUS,
              goal === g.id ? 'bg-background text-foreground shadow-sm ring-1 ring-cta' : 'text-muted-foreground hover:text-foreground')}>
            {g.label}
          </button>
        ))}
      </div>
    </div>
  );
}

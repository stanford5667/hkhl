import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DECISIONS, type Goal } from '@/lib/decision/goals';
import { shortDate, usd } from '@/lib/decision/format';
import { OUTLINE, TILE } from './ui';

export function SavedStep({ goal, ticker, choice, recheckAt, price, amount, limit, reasonCount, onEdit }: {
  goal: Goal; ticker: string; choice: string; recheckAt: string | null; price: number | null; amount: number; limit: number; reasonCount: number; onEdit: () => void;
}) {
  const label = DECISIONS[goal].find(d => d.id === choice)?.label ?? choice;
  const tiles = [
    { label: 'Next check-in', value: recheckAt ? shortDate(recheckAt) : '—', hint: 'After next earnings, or 90 days' },
    { label: 'What we\'ll check', value: `${reasonCount} answers`, hint: 'Each one against fresh data' },
    { label: 'Your setup', value: `${usd(amount)} · ${limit}%`, hint: 'Amount · drop limit' },
  ];
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="h-6 w-6 text-success" aria-hidden />
        <h3 className="text-xl font-semibold text-foreground">You chose {label} on {ticker}</h3>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Saved with your answers as reasons{price ? ` and the price at decision, ${usd(price, 2)}` : ''}.</p>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {tiles.map(t => (
          <div key={t.label} className={TILE}>
            <div className="text-xs text-muted-foreground">{t.label}</div>
            <div className="mt-0.5 text-base font-semibold text-foreground">{t.value}</div>
            <div className="text-xs text-muted-foreground">{t.hint}</div>
          </div>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Link to="/screener" className={OUTLINE}>Compare with a peer</Link>
        <Link to="/research" className={OUTLINE}>Evaluate another stock</Link>
        <Link to="/my-research" className={OUTLINE}>See My decisions</Link>
      </div>
      <button type="button" onClick={onEdit} className={cn('mt-auto self-start pt-6 text-sm text-cta hover:underline')}>Edit this decision</button>
    </div>
  );
}

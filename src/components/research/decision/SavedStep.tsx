import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { DECISIONS, type Goal } from '@/lib/decision/goals';
import { shortDate, usd } from '@/lib/decision/format';
import { OUTLINE, PRIMARY } from './ui';
import { StepHeading } from './StepHeading';

export function SavedStep({ goal, ticker, crumb, choice, recheckAt, price, reasonCount, onEdit, autoFocus }: {
  goal: Goal; ticker: string; crumb: string[]; choice: string; recheckAt: string | null; price: number | null; reasonCount: number; onEdit: () => void; autoFocus: boolean;
}) {
  const label = DECISIONS[goal].find(d => d.id === choice)?.label ?? choice;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2">
        <CheckCircle2 className="mt-7 h-6 w-6 shrink-0 text-success" aria-hidden />
        <div className="min-w-0 flex-1"><StepHeading id="saved-heading" crumb={crumb} title={`Saved: ${label}`} autoFocus={autoFocus} /></div>
      </div>
      <p className="mt-3 text-sm text-foreground">
        Your {label} on {ticker} is saved with {reasonCount} answers{price ? ` and the price, ${usd(price, 2)}` : ''}; we'll re-check it on {recheckAt ? shortDate(recheckAt) : 'your next visit'}.
      </p>
      <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Link to="/screener" className={OUTLINE}>Compare with a peer</Link>
        <Link to="/research" className={OUTLINE}>Check another stock</Link>
        <Link to="/my-research" className={OUTLINE}>My decisions</Link>
      </div>
      <div className="mt-auto flex justify-end pt-6">
        <button type="button" onClick={onEdit} className={PRIMARY}>Edit decision</button>
      </div>
    </div>
  );
}

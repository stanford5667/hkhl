import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { DECISIONS, type Goal } from '@/lib/decision/goals';
import type { QuestionView } from '@/lib/decision/questionSets';
import { ThesisFields } from '@/components/research/evaluation/ThesisFields';
import { CHIP, FOCUS, OUTLINE, PRIMARY, SELECTED, UNSELECTED, radioKeys, rove } from './ui';
import { StepHeading } from './StepHeading';

export interface Notes { bull_case: string; bear_case: string; sell_condition: string }

export function SummaryStep({ goal, ticker, crumb, title, questions, reviewed, disagree, choice, onChoose, onGo, onSave, saving, onBack, backLabel, autoFocus }: {
  goal: Goal; ticker: string; crumb: string[]; title: string; questions: QuestionView[]; reviewed: string[]; disagree: string | null; choice: string | null;
  onChoose: (c: string) => void; onGo: (id: string) => void; onSave: (notes: Notes) => void; saving: boolean; onBack: () => void; backLabel: string | null; autoFocus: boolean;
}) {
  const [notes, setNotes] = useState<Notes>({ bull_case: '', bear_case: '', sell_condition: '' });
  const [showNotes, setShowNotes] = useState(false);
  const options = DECISIONS[goal];
  const chosen = options.find(o => o.id === choice);
  return (
    <div className="flex h-full flex-col">
      <StepHeading id="summary-heading" crumb={crumb} title={title} autoFocus={autoFocus} />
      <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
        {questions.map(q => {
          const seen = reviewed.includes(q.id);
          return (
            <li key={q.id}>
              <button type="button" onClick={() => onGo(q.id)} className={cn('flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-secondary/50', FOCUS)}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{q.title}</span>
                  <span className="block text-xs text-muted-foreground">{seen ? q.answer : 'Not seen yet: tap to see it'}</span>
                </span>
                {seen && <span className={cn('mt-0.5 w-[72px] shrink-0 truncate rounded-full border px-1 py-0.5 text-center text-xs font-medium', CHIP[q.status])}>{q.chip}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {disagree && <p className="mt-3 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground"><strong>Where the evidence disagrees:</strong> {disagree}</p>}
      <p className="mt-4 text-sm text-muted-foreground">Your call. Asset Labs shows the evidence; it doesn't recommend.</p>
      <div role="radiogroup" aria-label={`Your call on ${ticker}`} onKeyDown={radioKeys} className="mt-3 grid grid-cols-3 gap-2">
        {options.map((o, i) => (
          <button key={o.id} type="button" role="radio" aria-checked={choice === o.id} tabIndex={rove(choice === o.id, i, !!choice)} onClick={() => onChoose(o.id)}
            className={cn('flex min-h-[72px] flex-col items-center justify-center rounded-xl px-2 py-3 text-center', FOCUS, choice === o.id ? SELECTED : UNSELECTED)}>
            <span className="text-base font-semibold text-foreground">{o.label}</span>
            <span className="mt-0.5 text-xs text-muted-foreground">{o.meaning}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setShowNotes(s => !s)} className={cn('mt-3 self-start text-sm text-cta hover:underline', FOCUS)} aria-expanded={showNotes}>
        {showNotes ? 'Hide notes' : 'Add your own notes (optional)'}
      </button>
      {showNotes && <div className="mt-2"><ThesisFields value={notes} onChange={setNotes} /></div>}
      <p className="mt-3 text-xs text-muted-foreground">Limits are defaults (10% per stock, 25% per sector). <Link to="/investment-plan" className="text-cta hover:underline">Set your own</Link></p>
      <div className="sticky bottom-0 z-10 mt-auto flex items-center justify-between gap-3 border-t border-border bg-card pt-6 pb-1 md:border-t-0">
        {backLabel ? <button type="button" onClick={onBack} className={cn(OUTLINE, 'max-w-[40%] truncate')}>← {backLabel}</button> : <span />}
        <button type="button" disabled={!chosen || saving} onClick={() => onSave(notes)} className={PRIMARY}>
          {saving ? 'Saving…' : chosen ? `Save: ${chosen.label}` : 'Choose one above'}
        </button>
      </div>
    </div>
  );
}

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { decisionOptions, type Goal } from '@/lib/decision/goals';
import type { QuestionView } from '@/lib/decision/questionSets';
import { ThesisFields } from '@/components/research/evaluation/ThesisFields';
import { CHIP, FOCUS, OUTLINE, PRIMARY, SELECTED, UNSELECTED, radioKeys, rove } from './ui';
import { StepHeading } from './StepHeading';

export interface Notes { bull_case: string; bear_case: string; sell_condition: string }

export function SummaryStep({ goal, ticker, crumb, title, questions, reviewed, disagree, choice, onChoose, onGo, onSave, saving, onBack, backLabel, autoFocus, inline = false, pro = false, onSetup, saveLabel, alertLine, saveBlocked }: {
  inline?: boolean; pro?: boolean; onSetup?: () => void; saveLabel?: string; alertLine?: string; saveBlocked?: boolean;
  goal: Goal; ticker: string; crumb: string[]; title: string; questions: QuestionView[]; reviewed: string[]; disagree: string | null; choice: string | null;
  onChoose: (c: string) => void; onGo: (id: string) => void; onSave: (notes: Notes) => void; saving: boolean; onBack: () => void; backLabel: string | null; autoFocus: boolean;
}) {
  const [notes, setNotes] = useState<Notes>({ bull_case: '', bear_case: '', sell_condition: '' });
  const [showNotes, setShowNotes] = useState(false);
  const options = decisionOptions(goal, pro);
  const chosen = options.find(o => o.id === choice);
  return (
    <div className={cn("flex flex-col", !inline && "h-full")}>
      {!inline && <><StepHeading id="summary-heading" crumb={crumb} title={title} autoFocus={autoFocus} />
      <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
        {questions.map(q => {
          const seen = reviewed.includes(q.id);
          return (
            <li key={q.id}>
              <Button variant="outline" type="button" onClick={() => onGo(q.id)} className={cn('flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-secondary/50', FOCUS)}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-foreground">{q.title}</span>
                  <span className="block text-xs text-muted-foreground">{seen ? q.answer : 'Not seen yet: tap to see it'}</span>
                </span>
                {seen && <span className={cn('mt-0.5 w-[72px] shrink-0 truncate rounded-full border px-1 py-0.5 text-center text-xs font-medium', CHIP[q.status])}>{q.chip}</span>}
              </Button>
            </li>
          );
        })}
      </ul></>}
      {disagree && <p className="mb-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs text-foreground"><strong>Where the evidence disagrees:</strong> {disagree}</p>}
      <p className="text-xs text-muted-foreground">Your call. We show the evidence and your rules; we don't recommend.</p>
      <div role="radiogroup" aria-label={`Your call on ${ticker}`} onKeyDown={radioKeys} className="mt-2 grid grid-cols-3 gap-2">
        {options.map((o, i) => (
          <Button variant="outline" key={o.id} type="button" role="radio" aria-checked={choice === o.id} tabIndex={rove(choice === o.id, i, !!choice)} onClick={() => onChoose(o.id)}
            className={cn('flex h-auto min-h-[48px] flex-col items-center justify-center rounded-xl whitespace-normal px-2 py-2 text-center', FOCUS, choice === o.id ? SELECTED : UNSELECTED)}>
            <span className="text-sm font-semibold text-foreground">{o.label}</span>
            <span className="mt-0.5 text-xs text-muted-foreground">{o.meaning}</span>
          </Button>
        ))}
      </div>
      <div className={cn("pt-2 pb-1", !inline && "sticky bottom-0 z-10 mt-auto border-t border-border bg-card md:border-t-0", inline && "max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:bg-card")}>
        {!inline && backLabel && <Button variant="outline" type="button" onClick={onBack} className={cn(OUTLINE, 'mb-2 max-w-[40%] truncate')}>← {backLabel}</Button>}
        <Button type="button" disabled={!chosen || saving || saveBlocked} onClick={() => onSave(notes)} className={cn(PRIMARY, "h-auto min-h-10 w-full whitespace-normal text-center")} variant="default">
          {saving ? 'Saving…' : chosen ? saveLabel ?? `Save: ${chosen.label}` : 'Choose one above'}
        </Button>
        {alertLine && <p className="mt-1 text-xs text-muted-foreground">{alertLine}</p>}
      </div>
      <Button variant="link" type="button" onClick={() => setShowNotes(s => !s)} className={cn('mt-1 h-auto p-0 self-start text-xs text-cta hover:underline', FOCUS)} aria-expanded={showNotes}>
        Notes &amp; setup {showNotes ? '▴' : '▾'}
      </Button>
      {showNotes && <div className="mt-2 space-y-2">
        <ThesisFields value={notes} onChange={setNotes} />
        {goal !== 'trade' && <p className="text-xs text-muted-foreground">Limits are defaults (10% per stock, 25% per sector). <Link to="/investment-plan" className="text-cta hover:underline">Set your own</Link></p>}
        {onSetup && <Button variant="link" className="h-auto p-0 text-xs" onClick={onSetup}>Edit setup</Button>}
      </div>}
    </div>
  );
}

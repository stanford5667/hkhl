import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { DECISIONS, type Goal } from '@/lib/decision/goals';
import type { QuestionView } from '@/lib/decision/questionSets';
import { ThesisFields } from '@/components/research/evaluation/ThesisFields';
import { DOT, FOCUS, OUTLINE, PRIMARY } from './ui';

export interface Notes { bull_case: string; bear_case: string; sell_condition: string }

export function SummaryStep({ goal, questions, reviewed, disagree, choice, onChoose, onGo, onSave, saving, onBack, backLabel }: {
  goal: Goal; questions: QuestionView[]; reviewed: string[]; disagree: string | null; choice: string | null;
  onChoose: (c: string) => void; onGo: (id: string) => void; onSave: (notes: Notes) => void; saving: boolean; onBack: () => void; backLabel: string | null;
}) {
  const [notes, setNotes] = useState<Notes>({ bull_case: '', bear_case: '', sell_condition: '' });
  const [showNotes, setShowNotes] = useState(false);
  const options = DECISIONS[goal];
  const saveLabel = goal === 'trade' ? 'Save trade plan' : goal === 'hold' ? 'Save review' : 'Save my decision';
  return (
    <div className="flex h-full flex-col">
      <h3 className="text-lg font-semibold text-foreground">Summary</h3>
      <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
        {questions.map(q => {
          const seen = reviewed.includes(q.id);
          return (
            <li key={q.id}>
              <button type="button" onClick={() => onGo(q.id)} className={cn('flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-secondary/50', FOCUS)}>
                <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', seen ? DOT[q.status] : 'border border-border')} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">{q.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{seen ? q.short : 'Not reviewed yet: tap to review'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {disagree && <p className="mt-3 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground"><strong>Where the evidence disagrees:</strong> {disagree}</p>}
      <p className="mt-4 text-sm text-muted-foreground">Your call. Asset Labs organizes the evidence; it doesn't recommend.</p>
      <div role="radiogroup" aria-label="Your decision" className="mt-3 grid grid-cols-3 gap-2">
        {options.map(o => (
          <button key={o.id} type="button" role="radio" aria-checked={choice === o.id} onClick={() => onChoose(o.id)}
            className={cn('flex min-h-[72px] flex-col items-center justify-center rounded-xl border px-2 py-3 text-center', FOCUS,
              choice === o.id ? 'border-cta bg-cta/10' : 'border-border hover:bg-secondary/50')}>
            <span className="text-base font-semibold text-foreground">{o.label}</span>
            <span className="mt-0.5 text-xs text-muted-foreground">{o.meaning}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setShowNotes(s => !s)} className="mt-3 self-start text-sm text-cta hover:underline" aria-expanded={showNotes}>
        {showNotes ? 'Hide notes' : 'Add your own notes (optional)'}
      </button>
      {showNotes && <div className="mt-2"><ThesisFields value={notes} onChange={setNotes} /></div>}
      <p className="mt-3 text-xs text-muted-foreground">Limits are defaults (10% per stock, 25% per sector). <Link to="/investment-plan" className="text-cta hover:underline">Set your own</Link></p>
      <div className="mt-auto flex items-center justify-between gap-3 pt-6">
        {backLabel ? <button type="button" onClick={onBack} className={OUTLINE}>← {backLabel}</button> : <span />}
        <button type="button" disabled={!choice || saving} onClick={() => onSave(notes)} className={PRIMARY}>{saving ? 'Saving…' : saveLabel}</button>
      </div>
    </div>
  );
}

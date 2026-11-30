import { useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import type { QuestionView } from '@/lib/decision/questionSets';
import { SETUP, SUMMARY, SAVED, type FlowState } from '@/lib/decision/flow';
import { usd } from '@/lib/decision/format';
import { DOT, FOCUS } from './ui';

interface Props {
  title: string; questions: QuestionView[]; state: FlowState; hasSetup: boolean; amount: number; limit: number;
  finalLabel: string; savedLabel: string | null; onGo: (step: string) => void;
}

function Rows({ title, questions, state, hasSetup, amount, limit, finalLabel, savedLabel, onGo }: Props) {
  const reviewed = questions.filter(q => state.reviewed.includes(q.id)).length;
  const row = (active: boolean) => cn('flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', FOCUS, active ? 'bg-secondary ring-1 ring-cta' : 'hover:bg-secondary/50');
  return (
    <nav aria-label="Decision steps" className="flex h-full flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{reviewed} of {questions.length} reviewed</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
          <div className="h-full rounded-full bg-cta transition-all" style={{ width: `${(reviewed / Math.max(1, questions.length)) * 100}%` }} />
        </div>
      </div>
      <ol className="flex flex-col gap-1">
        {hasSetup && (
          <li><button type="button" onClick={() => onGo(SETUP)} className={row(state.step === SETUP)} aria-current={state.step === SETUP ? 'step' : undefined}>
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-border text-xs text-muted-foreground"><Check className="h-3.5 w-3.5" /></span>
            <span className="min-w-0"><span className="block text-sm font-medium text-foreground">Your setup</span><span className="block text-xs text-muted-foreground">{usd(amount)} · {limit}% drop limit</span></span>
          </button></li>
        )}
        {questions.map((q, i) => {
          const seen = state.reviewed.includes(q.id);
          return (
            <li key={q.id}><button type="button" onClick={() => onGo(q.id)} className={row(state.step === q.id)} aria-current={state.step === q.id ? 'step' : undefined}>
              <span className={cn('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold', seen ? 'bg-cta text-cta-foreground' : 'border border-border text-muted-foreground')}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">{q.title}</span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {seen && <span className={cn('h-2 w-2 shrink-0 rounded-full', DOT[q.status])} aria-hidden />}
                  <span className="truncate">{seen ? q.short : 'Not reviewed yet'}</span>
                </span>
              </span>
            </button></li>
          );
        })}
        <li><button type="button" onClick={() => onGo(state.savedId ? SAVED : SUMMARY)} className={row(state.step === SUMMARY || state.step === SAVED)}>
          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-border text-xs text-muted-foreground">✓</span>
          <span className="min-w-0"><span className="block text-sm font-medium text-foreground">{finalLabel}</span><span className="block text-xs text-muted-foreground">{savedLabel ? `Saved: ${savedLabel}` : 'Not decided yet'}</span></span>
        </button></li>
      </ol>
    </nav>
  );
}

export function StepList(p: Props) { return <Rows {...p} />; }

/** Phone: progress bar + "Step n of N", the full list in a drawer. */
export function MobileStepBar(p: Props & { order: string[] }) {
  const [open, setOpen] = useState(false);
  const n = Math.max(1, p.order.indexOf(p.state.step === SAVED ? SUMMARY : p.state.step) + 1);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" className={cn('w-full rounded-xl border border-border bg-card px-3 py-2 text-left', FOCUS)}>
          <span className="flex items-center justify-between text-xs text-muted-foreground"><span>Step {n} of {p.order.length}</span><span className="text-foreground underline">All steps</span></span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full bg-cta" style={{ width: `${(n / p.order.length) * 100}%` }} /></span>
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto rounded-t-2xl">
        <SheetHeader><SheetTitle className="sr-only">Decision steps</SheetTitle></SheetHeader>
        <Rows {...p} onGo={s => { p.onGo(s); setOpen(false); }} />
      </SheetContent>
    </Sheet>
  );
}

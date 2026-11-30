import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import type { QuestionView } from '@/lib/decision/questionSets';
import { SUMMARY, SAVED, type FlowState } from '@/lib/decision/flow';
import { CHIP, FOCUS } from './ui';

interface Props {
  title: string; helper: string; questions: QuestionView[]; state: FlowState; setupLine: string; editing: boolean;
  finalLabel: string; savedLabel: string | null; onGo: (step: string) => void; onEdit: () => void;
}

/** Number circle: current solid blue; seen ring #94A3B8; unseen ring #64748B. */
function Circle({ n, current, seen }: { n: number | string; current: boolean; seen: boolean }) {
  return (
    <span className={cn('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
      current ? 'bg-cta text-cta-foreground' : seen ? 'border-2 border-[#94A3B8] text-foreground' : 'border-2 border-[#64748B] text-muted-foreground')}>{n}</span>
  );
}

function Rows({ title, helper, questions, state, setupLine, editing, finalLabel, savedLabel, onGo, onEdit }: Props) {
  const seenCount = questions.filter(q => state.reviewed.includes(q.id)).length;
  const row = (active: boolean) => cn('flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors', FOCUS, active ? 'bg-secondary' : 'hover:bg-secondary/50');
  const finalActive = !editing && (state.step === SUMMARY || state.step === SAVED);
  return (
    <nav aria-label="Decision steps" className="flex h-full flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{helper}</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={seenCount} aria-label="Questions seen">
          <div className="h-full rounded-full bg-cta transition-all" style={{ width: `${(seenCount / Math.max(1, questions.length)) * 100}%` }} />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{seenCount} of {questions.length} seen</p>
      </div>
      <div className={cn('flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2', editing && 'bg-secondary')}>
        <span className="min-w-0"><span className="block text-xs text-muted-foreground">Your setup</span><span className="block text-sm font-medium text-foreground">{setupLine}</span></span>
        <button type="button" onClick={onEdit} aria-expanded={editing} className={cn('shrink-0 rounded-md px-2 py-1 text-sm font-medium text-cta hover:underline', FOCUS)}>Edit</button>
      </div>
      <ol className="flex flex-col gap-1">
        {questions.map((q, i) => {
          const seen = state.reviewed.includes(q.id);
          const current = !editing && state.step === q.id;
          return (
            <li key={q.id}><button type="button" onClick={() => onGo(q.id)} className={row(current)} aria-current={current ? 'step' : undefined}>
              <Circle n={i + 1} current={current} seen={seen} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">{q.title}</span>
                <span className="block text-xs text-muted-foreground">{seen ? q.short : 'Not seen yet'}</span>
              </span>
              {seen && <span className={cn('mt-0.5 w-[72px] shrink-0 truncate rounded-full border px-1 py-0.5 text-center text-xs font-medium', CHIP[q.status])}>{q.chip}</span>}
            </button></li>
          );
        })}
        <li><button type="button" onClick={() => onGo(state.savedId ? SAVED : SUMMARY)} className={row(finalActive)} aria-current={finalActive ? 'step' : undefined}>
          <Circle n="✓" current={finalActive} seen={!!savedLabel} />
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
        <Rows {...p} onGo={s => { p.onGo(s); setOpen(false); }} onEdit={() => { p.onEdit(); setOpen(false); }} />
      </SheetContent>
    </Sheet>
  );
}

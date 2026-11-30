import { useState } from 'react';
import { GraduationCap, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { CoachStep as Step, CoachStepId } from '@/lib/evaluation/coachQuestions';
import { useCoachSession } from '@/hooks/useCoachSession';
import { CoachStep } from './CoachStep';

export function CoachMode({ ticker, steps, onFocus, onClose }: { ticker: string; steps: Step[]; onFocus: (id: CoachStepId | null) => void; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const persist = useCoachSession(ticker);
  const step = steps[index];
  const last = index === steps.length - 1;
  const canAdvance = !step.question || answers[step.id] != null;

  const go = (i: number) => { setIndex(i); onFocus(steps[i].id); };
  const answer = (id: string) => { const next = { ...answers, [step.id]: id }; setAnswers(next); void persist(index, next, false); };
  const finish = () => {
    void persist(index, answers, true);
    onFocus('thesis');
    document.querySelector('[data-testid="eval-panel-thesis"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    onClose();
  };

  return (
    <Card className="border-primary/40 bg-primary/5" data-testid="coach-mode">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-primary" />
          <p className="text-sm font-semibold">Evaluate {ticker} with a coach</p>
          <Button size="icon" variant="ghost" className="ml-auto h-7 w-7" aria-label="Close coach" onClick={() => { onFocus(null); onClose(); }}><X className="h-4 w-4" /></Button>
        </div>
        <ol className="flex gap-1">
          {steps.map((s, i) => (
            <li key={s.id} className="flex-1">
              <div className={cn('h-1 rounded-full', i <= index ? 'bg-primary' : 'bg-secondary')} />
              <p className={cn('mt-1 text-[10px]', i === index ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{i + 1}. {s.title}</p>
            </li>
          ))}
        </ol>
        <CoachStep step={step} answer={answers[step.id]} onAnswer={answer} />
        <div className="flex justify-between">
          <Button size="sm" variant="ghost" disabled={index === 0} onClick={() => go(index - 1)}>Back</Button>
          {last ? <Button size="sm" onClick={finish}>Write my thesis</Button>
            : <Button size="sm" disabled={!canAdvance} onClick={() => go(index + 1)}>{step.skipReason ? 'Skip' : 'Next'}</Button>}
        </div>
        <p className="text-[10px] text-muted-foreground">Educational walkthrough of how a portfolio manager reasons. Not investment advice.</p>
      </CardContent>
    </Card>
  );
}

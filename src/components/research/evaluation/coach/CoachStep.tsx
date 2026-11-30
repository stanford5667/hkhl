import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { CoachStep as Step } from '@/lib/evaluation/coachQuestions';

export function CoachStep({ step, answer, onAnswer }: { step: Step; answer?: string; onAnswer: (id: string) => void }) {
  if (step.skipReason) return <p className="flex gap-2 text-sm text-muted-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0" />{step.skipReason}</p>;
  if (!step.question) return <p className="text-sm text-muted-foreground">{step.reasoning}</p>;
  const revealed = answer != null;
  const right = answer === step.correct;
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{step.question}</p>
      <div className="flex flex-wrap gap-2">
        {step.options.map(o => (
          <Button key={o.id} size="sm" variant="outline" disabled={revealed} onClick={() => onAnswer(o.id)}
            className={cn(revealed && o.id === step.correct && 'border-success text-success', revealed && o.id === answer && !right && 'border-destructive text-destructive')}>
            {o.label}
          </Button>
        ))}
      </div>
      {revealed && (
        <div className={cn('flex gap-2 rounded-md border p-3 text-xs', right ? 'border-success/40 bg-success/10' : 'border-primary/40 bg-primary/5')}>
          {right ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <XCircle className="h-4 w-4 shrink-0 text-primary" />}
          <p><span className="font-semibold">{right ? 'Same call a PM would make. ' : "Here's how a PM would read it. "}</span>{step.reasoning}</p>
        </div>
      )}
    </div>
  );
}

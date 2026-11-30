import { AlertTriangle } from 'lucide-react';
import { getGlossary, type GlossaryId } from '@/data/metricGlossary';
import type { Band } from '@/lib/evaluation/types';
import { LessonLink } from './LessonLink';

export function ExplainerBody({ id, context, band }: { id: GlossaryId; context?: string | null; band?: Band | null }) {
  const g = getGlossary(id);
  return (
    <div className="space-y-2 text-xs leading-relaxed">
      <p><span className="font-semibold text-foreground">What is it? </span><span className="text-muted-foreground">{g.definition}</span></p>
      <p><span className="font-semibold text-foreground">Is this good here? </span><span className="text-muted-foreground">{context ?? "Can't judge without comparison data for this stock."}</span></p>
      {band && <p><span className="font-semibold text-foreground">How a PM would think about it: </span><span className="text-muted-foreground">{g.pmUsage[band]}</span></p>}
      {g.commonMistake && (
        <p className="flex gap-1.5 rounded-md border border-warning/30 bg-warning/10 p-2 text-foreground">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-warning" /><span><span className="font-semibold">Common mistake: </span>{g.commonMistake}</span>
        </p>
      )}
      <LessonLink lesson={g.lesson} />
    </div>
  );
}


import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GlossaryId } from '@/data/metricGlossary';
import type { Band } from '@/lib/evaluation/types';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { ExplainerBody } from './ExplainerBody';
import { MetricTooltip } from './MetricTooltip';

interface Props { id: GlossaryId; context?: string | null; band?: Band | null; level: ExperienceLevel }

/** Three-layer explanation adapted to the reader's level: expanded for beginners, collapsed for intermediate, hover-only for pros. */
export function MetricExplainer({ id, context, band, level }: Props) {
  const [open, setOpen] = useState(level === 'beginner');
  if (level === 'pro') return <MetricTooltip id={id} context={context} band={band} />;
  return (
    <div className="w-full">
      <button type="button" onClick={() => setOpen(o => !o)} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
        {open ? 'Hide explanation' : 'What does this mean?'}
        <ChevronDown className={cn('h-3 w-3 transition-transform', open && 'rotate-180')} />
      </button>
      {level === 'intermediate' && !open && context && <p className="mt-1 text-[11px] text-muted-foreground">{context}</p>}
      {open && <div className="mt-2 rounded-md border border-border bg-secondary/30 p-3"><ExplainerBody id={id} context={context} band={band} /></div>}
    </div>
  );
}

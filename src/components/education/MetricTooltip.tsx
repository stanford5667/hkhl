import { HelpCircle } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { getGlossary, type GlossaryId } from '@/data/metricGlossary';
import type { Band } from '@/lib/evaluation/types';
import { ExplainerBody } from './ExplainerBody';

export function MetricTooltip({ id, context, band }: { id: GlossaryId; context?: string | null; band?: Band | null }) {
  const g = getGlossary(id);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`What is ${g.label}?`} className="inline-flex text-muted-foreground hover:text-primary">
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 text-xs" side="top">
        <p className="mb-2 text-sm font-semibold">{g.label}</p>
        <ExplainerBody id={id} context={context} band={band} />
      </PopoverContent>
    </Popover>
  );
}

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';

export function PanelShell({ step, title, icon, summary, highlighted, children }: { step: number; title: string; icon: ReactNode; summary?: string; highlighted?: boolean; children: ReactNode }) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(true);
  const expanded = !isMobile || open || highlighted;
  return (
    <Card data-testid={`eval-panel-${title.toLowerCase().replace(/\s+/g, '-')}`} className={cn('border-border bg-card transition-shadow', highlighted && 'ring-2 ring-primary shadow-lg shadow-primary/20')}>
      <CardContent className="p-4">
        <button type="button" className="flex w-full items-center gap-2 text-left" onClick={() => isMobile && setOpen(o => !o)} aria-expanded={expanded}>
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-[11px] font-bold text-primary">{step}</span>
          <span className="text-primary">{icon}</span>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground">{title}</h3>
          {isMobile && <ChevronDown className={cn('ml-auto h-4 w-4 text-muted-foreground transition-transform', expanded && 'rotate-180')} />}
        </button>
        {!expanded && summary && <p className="mt-2 text-xs text-muted-foreground">{summary}</p>}
        {expanded && <div className="mt-3">{children}</div>}
      </CardContent>
    </Card>
  );
}

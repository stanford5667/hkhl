import { cn } from '@/lib/utils';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { Button } from '@/components/ui/button';
import { radioKeys, rove } from '@/components/research/decision/ui';

const OPTIONS: { id: ExperienceLevel; label: string }[] = [
  { id: 'beginner', label: 'Beginner' }, { id: 'intermediate', label: 'Intermediate' }, { id: 'pro', label: 'Pro' },
];

export function ExperienceLevelToggle({ value, onChange, stock = false }: { value: ExperienceLevel; onChange: (v: ExperienceLevel) => void; stock?: boolean }) {
  if (!stock) return (
    <div role="radiogroup" aria-label="Explanation level" className="inline-flex rounded-md border border-border bg-secondary/40 p-0.5">
      {OPTIONS.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={cn('rounded px-2.5 py-1 text-[11px] font-medium transition-colors', value === o.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
          {o.label}
        </button>
      ))}
    </div>
  );
  return (
    <div role="radiogroup" aria-label="Explanation level" onKeyDown={radioKeys} className="inline-flex rounded-md border border-border bg-secondary/40 p-0.5">
      {OPTIONS.map((o, i) => (
        <Button variant="ghost" key={o.id} type="button" role="radio" aria-checked={value === o.id} tabIndex={rove(value === o.id, i, true)} onClick={() => onChange(o.id)}
          className={cn('h-auto rounded border-2 px-2.5 py-1 text-xs font-medium transition-colors', value === o.id ? 'border-cta bg-cta/10 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
          {o.id === 'beginner' ? 'Learn' : o.id === 'intermediate' ? 'Standard' : 'Pro'}
        </Button>
      ))}
    </div>
  );
}

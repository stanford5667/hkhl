import { cn } from '@/lib/utils';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';

const OPTIONS: { id: ExperienceLevel; label: string }[] = [
  { id: 'beginner', label: 'Beginner' }, { id: 'intermediate', label: 'Intermediate' }, { id: 'pro', label: 'Pro' },
];

export function ExperienceLevelToggle({ value, onChange }: { value: ExperienceLevel; onChange: (v: ExperienceLevel) => void }) {
  return (
    <div role="radiogroup" aria-label="Explanation level" className="inline-flex rounded-md border border-border bg-secondary/40 p-0.5">
      {OPTIONS.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={cn('rounded px-2.5 py-1 text-[11px] font-medium transition-colors', value === o.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

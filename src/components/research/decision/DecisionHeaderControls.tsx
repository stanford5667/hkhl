import { Button } from '@/components/ui/button';
import { ExperienceLevelToggle } from '@/components/education/ExperienceLevelToggle';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { GOALS, type Goal } from '@/lib/decision/goals';
import { cn } from '@/lib/utils';
import { radioKeys, rove, SELECTED, UNSELECTED } from './ui';

export function DecisionHeaderControls({ goal, onGoal, holds, level, onLevel }: {
  goal: Goal; onGoal: (g: Goal) => void; holds: boolean;
  level: ExperienceLevel; onLevel: (v: ExperienceLevel) => void;
}) {
  return <div className="flex shrink-0 items-center gap-1">
    <div role="radiogroup" aria-label="Your goal" onKeyDown={radioKeys} className="flex gap-1">
      {GOALS.map((g, i) => <Button variant="outline" key={g.id} role="radio" aria-checked={goal === g.id}
        disabled={g.id === 'hold' && !holds} title={g.id === 'hold' && !holds ? 'Available once you own this stock' : undefined} tabIndex={rove(goal === g.id, i, true)} onClick={() => onGoal(g.id)}
        className={cn('h-8 shrink-0 whitespace-nowrap px-2 py-0 text-xs disabled:pointer-events-auto disabled:cursor-not-allowed', goal === g.id ? SELECTED : UNSELECTED)}>
        {g.id === 'hold' ? 'Keep holding' : g.label}
      </Button>)}
    </div>
    <ExperienceLevelToggle stock value={level} onChange={onLevel} />
  </div>;
}
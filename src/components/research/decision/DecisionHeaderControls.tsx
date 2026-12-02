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
  return <div className="flex flex-wrap items-center justify-end gap-1">
    <div role="radiogroup" aria-label="Your goal" onKeyDown={radioKeys} className="grid grid-cols-4 gap-1">
      {GOALS.map((g, i) => <Button variant="outline" key={g.id} role="radio" aria-checked={goal === g.id}
        disabled={g.id === 'hold' && !holds} tabIndex={rove(goal === g.id, i, true)} onClick={() => onGoal(g.id)}
        className={cn('h-auto min-h-9 whitespace-normal px-1 py-1 text-xs', goal === g.id ? SELECTED : UNSELECTED)}>
        {g.id === 'hold' ? 'Keep holding' : g.label}
      </Button>)}
    </div>
    <ExperienceLevelToggle stock value={level} onChange={onLevel} />
  </div>;
}
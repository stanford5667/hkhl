import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { RULE_MARK, type BoxRule, type BoxTile } from '@/lib/decision/limitsBox';
import { TILE } from './ui';

const TONE: Record<BoxRule['status'], string> = { pass: 'text-success', capped: 'text-warning', fails: 'text-destructive', info: 'text-muted-foreground', unknown: 'text-muted-foreground' };

/** Count of the user's saved long-term decisions, for "How this has gone for you before". */
function useDecisionCount(goals: string[]) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['decision-count', user?.id, goals.join(',')], enabled: !!user?.id,
    queryFn: async () => {
      const { count } = await supabase.from('ticker_theses').select('id', { count: 'exact', head: true }).eq('user_id', user!.id).in('goal', goals).not('decision', 'is', null);
      return count ?? 0;
    },
  });
}

/** Non-trade counterpart of TradePlanBox: tiles + "Your rules", each with a Check the math link to the answer it comes from. */
export function LimitsBox({ title, subtitle, tiles, rules, onAudit, onEdit, historyGoals }: {
  title: string; subtitle: string; tiles: BoxTile[]; rules: BoxRule[]; onAudit: (answerId: string) => void; onEdit: () => void; historyGoals?: string[];
}) {
  const count = useDecisionCount(historyGoals ?? []);
  return <section aria-label={title} className="space-y-3 border-t border-border pt-3 text-xs">
    <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-foreground">{title}</h3><Button variant="link" className="h-auto p-0 text-xs" onClick={onEdit}>Edit rules</Button></div>
    <p className="text-muted-foreground">{subtitle}</p>
    <div className="grid grid-cols-3 gap-2">
      {tiles.map(t => <button key={t.label} type="button" onClick={() => onAudit(t.audit)} aria-label={`${t.label}: ${t.value}. Check the math`}
        className={cn(TILE, 'flex min-w-0 flex-col items-start p-2 text-left hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}>
        <span className="min-h-8 text-xs leading-tight text-muted-foreground">{t.label}</span>
        <span className={cn("font-semibold tabular-nums text-foreground", t.value.startsWith("—") ? "text-xs" : "text-sm")}>{t.value}</span>
        {t.secondary && <span className="text-xs text-muted-foreground">{t.secondary}</span>}
      </button>)}
    </div>
    <div>
      <h4 className="mb-1 text-xs font-semibold text-foreground">Your rules</h4>
      <ul className="space-y-1.5">
        {rules.map(r => <li key={r.text} className="flex items-start gap-2">
          <span className={cn('w-[76px] shrink-0 font-semibold', TONE[r.status])}>{RULE_MARK[r.status]}</span>
          <span className="min-w-0 flex-1 text-foreground">{r.text}</span>
          <Button variant="link" className="h-auto shrink-0 p-0 text-xs" onClick={() => onAudit(r.audit)} aria-label={`Check the math: ${r.text}`}>Math ▸</Button>
        </li>)}
      </ul>
    </div>
    {historyGoals && <div className="flex items-center justify-between gap-2">
      <p className="text-muted-foreground"><span className="font-medium text-foreground">How this has gone for you before: </span>
        {count.isLoading ? 'Loading…' : (count.data ?? 0) < 3 ? `Not enough decisions yet (${count.data ?? 0})` : `${count.data} saved long-term decisions; results are tracked in your journal.`}</p>
      <Link to="/journal" className="shrink-0 text-cta hover:underline">Journal ▸</Link>
    </div>}
  </section>;
}

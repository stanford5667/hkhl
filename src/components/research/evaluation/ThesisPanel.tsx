import { useState } from 'react';
import { Link } from 'react-router-dom';
import { NotebookPen } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useTickerThesis } from '@/hooks/useTickerThesis';
import { useWatchlist } from '@/hooks/useWatchlist';
import { EMPTY_THESIS, ThesisFields, isThesisEmpty, type ThesisDraft } from './ThesisFields';
import { PanelShell } from './PanelShell';

export function ThesisPanel({ ticker, highlighted }: { ticker: string; highlighted?: boolean }) {
  const { user } = useAuth();
  const { thesis, save } = useTickerThesis(ticker);
  const { getWatchlistItem } = useWatchlist('stock');
  const [draft, setDraft] = useState<ThesisDraft>(EMPTY_THESIS);
  const [editing, setEditing] = useState(false);

  const submit = async () => {
    const item = getWatchlistItem('stock', ticker);
    try {
      await save.mutateAsync({ ...draft, target_type: 'watchlist', watchlist_id: item && !item.id.startsWith('temp-') ? item.id : null });
      toast.success('Thesis saved');
      setEditing(false);
    } catch { toast.error('Failed to save thesis'); }
  };

  const showForm = editing || (!thesis && user);
  return (
    <PanelShell step={4} title="Thesis" icon={<NotebookPen className="h-4 w-4" />} summary={thesis ? 'Thesis saved' : 'No thesis yet'} highlighted={highlighted}>
      <p className="mb-3 text-xs text-muted-foreground">Before adding a stock, a PM writes why it could work, what could go wrong, and the condition that would make them sell. It turns a hunch into something you can check later.</p>
      {!user ? (
        <Button asChild size="sm"><Link to="/auth" state={{ returnTo: `/stock/${ticker}` }}>Sign in to save a thesis</Link></Button>
      ) : showForm ? (
        <div className="space-y-3">
          <ThesisFields value={draft} onChange={setDraft} />
          <div className="flex gap-2">
            <Button size="sm" disabled={save.isPending || isThesisEmpty(draft)} onClick={submit}>Save thesis</Button>
            {thesis && <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
          </div>
        </div>
      ) : thesis && (
        <div className="space-y-2 text-xs">
          {([['Bull case', thesis.bull_case], ['Bear case', thesis.bear_case], ['What would prove me wrong', thesis.sell_condition]] as const).map(([l, v]) => (
            <p key={l}><span className="font-semibold">{l}: </span><span className="text-muted-foreground">{v || '—'}</span></p>
          ))}
          <p className="text-[10px] text-muted-foreground">Written {new Date(thesis.created_at).toLocaleDateString()}</p>
          <Button size="sm" variant="outline" onClick={() => { setDraft({ bull_case: thesis.bull_case ?? '', bear_case: thesis.bear_case ?? '', sell_condition: thesis.sell_condition ?? '' }); setEditing(true); }}>Write an updated thesis</Button>
        </div>
      )}
    </PanelShell>
  );
}

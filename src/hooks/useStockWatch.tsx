import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useWatchlist } from '@/hooks/useWatchlist';
import { ThesisDialog } from '@/components/research/evaluation/ThesisDialog';

/** Watch = persist a watchlist item, then offer an optional thesis. Returns the dialog to render. */
export function useStockWatch(ticker: string, name?: string) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isInWatchlist, getWatchlistItem, toggleWatchlist } = useWatchlist('stock');
  const [thesisOpen, setThesisOpen] = useState(false);
  const watching = isInWatchlist('stock', ticker);

  const toggle = async () => {
    if (!user) { navigate('/auth', { state: { returnTo: `/stock/${ticker}` } }); return; }
    const res = await toggleWatchlist.mutateAsync({ itemType: 'stock', itemId: ticker, itemName: name || ticker }).catch(() => null);
    if (res?.action === 'added') setThesisOpen(true);
  };

  const saveThesis = async (t: { bull_case: string; bear_case: string; sell_condition: string }) => {
    if (!user) return;
    const item = getWatchlistItem('stock', ticker);
    const { error } = await supabase.from('ticker_theses').insert({
      user_id: user.id, ticker, bull_case: t.bull_case.trim() || null, bear_case: t.bear_case.trim() || null,
      sell_condition: t.sell_condition.trim() || null, target_type: 'watchlist', watchlist_id: item && !item.id.startsWith('temp-') ? item.id : null,
    });
    if (error) { toast.error('Failed to save thesis'); throw error; }
    qc.invalidateQueries({ queryKey: ['ticker-thesis'] });
    toast.success('Thesis saved');
  };

  const dialog = <ThesisDialog open={thesisOpen} onOpenChange={setThesisOpen} ticker={ticker} onSave={saveThesis} />;
  return { watching, toggle, pending: toggleWatchlist.isPending, dialog };
}

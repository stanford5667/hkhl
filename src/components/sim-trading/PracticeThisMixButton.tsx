import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlayCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { getCachedQuotes } from '@/services/quoteCacheService';

interface Props {
  allocations: { symbol: string; weight: number }[]; // weight in percent
  capital: number;
  onNeedAuth: () => void;
}

/** Turns the built mix into a practice (sim) portfolio: buys whole shares at live prices by weight. */
export function PracticeThisMixButton({ allocations, capital, onNeedAuth }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (!user) return onNeedAuth();
    const mix = allocations.filter(a => a.weight > 0);
    if (!mix.length) return;
    setBusy(true);
    try {
      const startCash = Math.max(1000, Math.round(capital || 100000));
      const quotes = await getCachedQuotes(mix.map(a => a.symbol));
      const orders = mix
        .map(a => {
          const price = quotes.get(a.symbol.toUpperCase())?.price ?? 0;
          const qty = price > 0 ? Math.floor((startCash * a.weight) / 100 / price) : 0;
          return { ticker: a.symbol.toUpperCase(), price, qty };
        });
      const missing = orders.filter(o => o.price <= 0).map(o => o.ticker);
      const buys = orders.filter(o => o.qty > 0);
      if (!buys.length) {
        toast.error('No live prices available right now, so nothing could be bought.');
        return;
      }
      const { data: pf, error } = await supabase.from('sim_portfolios').insert({
        user_id: user.id,
        name: `My mix — ${buys.map(b => b.ticker).join(', ')}`.slice(0, 80),
        initial_capital: startCash,
        cash_balance: startCash,
        strategy_name: 'Investments Builder mix',
        strategy_config: { source: 'investments_builder', allocations: mix } as any,
      }).select('id').single();
      if (error || !pf) throw error;
      const spent = buys.reduce((s, b) => s + b.qty * b.price, 0);
      const { error: tErr } = await supabase.from('sim_trades').insert(
        buys.map(b => ({
          portfolio_id: pf.id, ticker: b.ticker, instrument_type: 'stock', action: 'buy',
          quantity: b.qty, price_at_execution: b.price, total_cost: b.qty * b.price,
        })),
      );
      if (tErr) throw tErr;
      await supabase.from('sim_portfolios').update({ cash_balance: startCash - spent }).eq('id', pf.id);
      toast.success(missing.length
        ? `Practice account ready. Skipped ${missing.join(', ')} (no live price).`
        : 'Practice account ready with your mix.');
      navigate(`/portfolio-visualizer?tab=practice&sim=${pf.id}`);
    } catch (e: any) {
      toast.error('Could not start practice: ' + (e?.message ?? 'unknown error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="outline" size="sm" onClick={start} disabled={busy || !allocations.length}>
      {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <PlayCircle className="h-4 w-4 mr-2" />}
      Practice trade this mix
    </Button>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { EMPTY_THESIS, ThesisFields, isThesisEmpty, type ThesisDraft } from './ThesisFields';

export interface PortfolioDetails { name?: string; industry?: string; primaryExchange?: string; homepageUrl?: string; description?: string }

export function AddToPortfolioDialog({ open, onOpenChange, ticker, price, details, stayOnStock = false }: {
  open: boolean; onOpenChange: (o: boolean) => void; ticker: string; price: number | null | undefined; details?: PortfolioDetails | null; stayOnStock?: boolean;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [shares, setShares] = useState('');
  const [cost, setCost] = useState('');
  const [thesis, setThesis] = useState<ThesisDraft>(EMPTY_THESIS);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!user) return;
    const n = shares.trim() ? Number(shares) : null;
    const c = cost.trim() ? Number(cost) : null;
    if ((n != null && !(n > 0)) || (c != null && !(c >= 0))) { toast.error('Shares and cost must be positive numbers'); return; }
    setSaving(true);
    try {
      const { data: company, error } = await supabase.from('companies').insert({
        user_id: user.id, name: details?.name || ticker, ticker_symbol: ticker, industry: details?.industry || null,
        company_type: 'portfolio', asset_class: 'public_equity', exchange: details?.primaryExchange || null,
        website: details?.homepageUrl || null, description: details?.description || null,
        shares_owned: n, cost_basis: n != null && c != null ? n * c : null,
        current_price: price ?? null, market_value: n != null && price ? n * price : null, price_updated_at: price ? new Date().toISOString() : null,
      }).select('id').single();
      if (error) throw error;
      if (!isThesisEmpty(thesis)) {
        await supabase.from('ticker_theses').insert({
          user_id: user.id, ticker, bull_case: thesis.bull_case.trim() || null, bear_case: thesis.bear_case.trim() || null,
          sell_condition: thesis.sell_condition.trim() || null, target_type: 'portfolio', company_id: company.id,
        });
      }
      qc.invalidateQueries({ queryKey: ['sized-holdings'] });
      qc.invalidateQueries({ queryKey: ['ticker-thesis'] });
      toast.success(`${ticker} added to portfolio`);
      onOpenChange(false);
      if (!stayOnStock) navigate(`/portfolio/${company.id}`);
    } catch (e) {
      console.error(e);
      toast.error('Failed to add to portfolio');
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add {ticker} to portfolio</DialogTitle>
          <DialogDescription>Share counts let us measure portfolio fit and concentration. Both are optional.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><Label htmlFor="add-shares" className="text-xs">Shares</Label><Input id="add-shares" inputMode="decimal" value={shares} onChange={e => setShares(e.target.value)} placeholder="e.g. 10" /></div>
          <div className="space-y-1"><Label htmlFor="add-cost" className="text-xs">Cost per share ($)</Label><Input id="add-cost" inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} placeholder={price ? price.toFixed(2) : ''} /></div>
        </div>
        <div className="space-y-1 pt-2">
          <p className="text-sm font-semibold">Your thesis</p>
          <p className="text-[11px] text-muted-foreground">You can add this later, but pros write it before they buy.</p>
        </div>
        <ThesisFields value={thesis} onChange={setThesis} />
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={saving} onClick={submit}>{isThesisEmpty(thesis) ? 'Add without thesis' : 'Add with thesis'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

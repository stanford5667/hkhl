import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { getCachedQuotes } from '@/services/quoteCacheService';
import { accountValue, openLots, paperPositions, portfolioStatus, type Allocation } from '@/lib/investments/portfolio';
import type { SimTrade } from '@/components/sim-trading/SimPortfolioDetail';
async function fetchInvestments(userId:string,id?:string) {
    let request=supabase.from('sim_portfolios').select('*').eq('user_id',userId).order('created_at',{ascending:false});
    if(id) request=request.eq('id',id);
    const { data, error } = await request;
    if (error) throw error;
    const ids=data.map(p=>p.id);
    const tradeResult=ids.length ? await supabase.from('sim_trades').select('*').in('portfolio_id',ids).order('executed_at') : { data: [], error:null };
    if(tradeResult.error) throw tradeResult.error;
    const trades=(tradeResult.data ?? []) as SimTrade[];
    const portfolios=data.map(p=>({...p, positions:openLots(trades.filter(t=>t.portfolio_id===p.id)), trades:trades.filter(t=>t.portfolio_id===p.id)}));
    const tickers=[...new Set(portfolios.flatMap(p=>p.positions.filter(x=>x.instrument_type==='stock').map(x=>x.ticker)))];
    const quotes=tickers.length ? await getCachedQuotes(tickers) : new Map();
    await Promise.all(portfolios.map(async p=>{
      for(const pos of p.positions) { if(pos.instrument_type==='stock') { const price=quotes.get(pos.ticker)?.price; pos.current_price=Number.isFinite(price)&&price>0 ? price : null; } }
      const keys=[...new Set(p.positions.filter(x=>x.instrument_type==='option').map(x=>`${x.ticker}|${x.expiration_date}`))];
      await Promise.all(keys.map(async key=>{
        const [ticker,expirationDate]=key.split('|'); const { data }=await supabase.functions.invoke('yahoo-options-chain',{ body:{ticker,expirationDate} });
        if(!data?.ok) return;
        for(const pos of p.positions.filter(x=>x.instrument_type==='option'&&x.ticker===ticker&&x.expiration_date===expirationDate)) {
          const c=data.contracts?.find((c:any)=>c.contract_type===pos.option_type&&Number(c.strike_price)===Number(pos.strike_price)&&c.expiration_date===pos.expiration_date);
          pos.current_price=c?.bid>0&&c?.ask>0 ? (c.bid+c.ask)/2 : c?.last_price>0 ? c.last_price : null;
        }
      }));
      for(const pos of p.positions) { if(pos.current_price!=null){ pos.current_value=pos.current_price*pos.quantity*pos.contract_multiplier;pos.pnl=(pos.current_price-pos.avg_cost)*pos.quantity*pos.contract_multiplier;pos.pnl_pct=pos.total_cost>0 ? pos.pnl/pos.total_cost*100 : null; } }
    }));
    return portfolios.map(p=>({...p,value:portfolioStatus(p.status)==='draft'?null:accountValue(Number(p.cash_balance),p.positions)}));
}
export function useInvestmentPortfolio(id:string|null) {
  const {user}=useAuth();
  return useQuery({queryKey:['investment-detail',user?.id,id],enabled:!!user&&!!id,queryFn:async()=> (await fetchInvestments(user!.id,id!))[0]??null,staleTime:30000});
}
export function useInvestments() {
  const { user } = useAuth(); const qc = useQueryClient();
  const query = useQuery({ queryKey: ['investments',user?.id], enabled: !!user, queryFn:()=>fetchInvestments(user!.id),staleTime:30000 });
  const refresh=()=>Promise.all([qc.invalidateQueries({queryKey:['investments']}),qc.invalidateQueries({queryKey:['investment-detail']}),qc.invalidateQueries({queryKey:['sim-portfolios']}),qc.invalidateQueries({queryKey:['portfolio-calculations']})]);
  const save=useMutation({ mutationFn: async (input:{ id?:string; name:string; mix:Allocation[]; capital:number; horizon:number; origin:string; track:boolean })=>{
    if(!user) throw new Error('Sign in to save your portfolio.');
    let prices:Record<string,number>={}; let unbought:string[]=[];
    if(input.track) { const quotes=await getCachedQuotes(input.mix.map(a=>a.ticker));prices=Object.fromEntries(input.mix.map(a=>[a.ticker,quotes.get(a.ticker)?.price]));const plan=paperPositions(input.mix,input.capital,prices);unbought=plan.unbought; }
    const {data,error}=await supabase.rpc('save_investment_portfolio',{p_id:input.id??null,p_name:input.name,p_allocations:input.mix,p_capital:input.capital,p_horizon:input.horizon,p_origin:input.origin,p_track:input.track,p_prices:prices});
    if(error) throw error;return {id:data,unbought};
  },onSuccess:refresh });
  return {...query, portfolios:query.data??[], save, refresh};
}
export type Investment = ReturnType<typeof useInvestments>['portfolios'][number];

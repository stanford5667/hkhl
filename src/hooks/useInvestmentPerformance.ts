import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { PortfolioMetrics, CalculationTrace } from '@/hooks/usePortfolioCalculations';
import { validMix, type Allocation } from '@/lib/investments/portfolio';
export function useInvestmentPerformance(mix:Allocation[],capital:number,horizon:number,enabled=true) {
  const dates=useMemo(()=>{const end=new Date();const start=new Date(end);start.setFullYear(start.getFullYear()-horizon);return {startDate:start.toISOString().slice(0,10),endDate:end.toISOString().slice(0,10)};},[horizon]);
  return useQuery({queryKey:['investment-performance',mix,capital,dates],enabled:enabled&&validMix(mix)&&capital>0,staleTime:300000,retry:1,queryFn:async()=>{
    const tickers=mix.map(a=>a.ticker),weights=mix.map(a=>a.weight/100);
    const {data,error}=await supabase.functions.invoke('ai-calculate-metrics',{body:{tickers,weights,investableCapital:capital,...dates,includeAIAnalysis:false,generateTraces:true,includeSeries:true}});
    if(error) throw error;if(!data?.success||!data.metrics) throw new Error(data?.error??'Historical prices are not available for this mix.');
    const chart = (data.portfolioSeries ?? []).map((p:{date:string;value:number})=>({...p,cash:capital})).filter((p:{value:number})=>Number.isFinite(p.value));
    return {metrics:data.metrics as PortfolioMetrics,traces:(data.traces??[]) as CalculationTrace[],info:data.dataInfo,chart};
  }});
}

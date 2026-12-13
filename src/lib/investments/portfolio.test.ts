import { describe, it, expect } from 'vitest';
import { portfolioStatus, paperPositions, expectedByNow, TEMPLATES, readAllocations, validMix, allocationStatus, openLots, accountValue, optionPayoff } from './portfolio';
import type { SimTrade } from '@/components/sim-trading/SimPortfolioDetail';
describe('portfolio stages',()=>{
 it('maps old active accounts to tracking',()=>{expect(portfolioStatus('active')).toBe('tracking');});
 it('keeps drafts and closed accounts distinct',()=>{expect(portfolioStatus('draft')).toBe('draft');expect(portfolioStatus('closed')).toBe('closed');});
 it('reads legacy symbol allocations',()=>{expect(readAllocations([{symbol:'VOO',weight:60}])).toEqual([{ticker:'VOO',weight:60}]);});
});
describe('allocations to paper positions',()=>{
 it('buys whole shares at chosen weights and keeps remainder cash',()=>{expect(paperPositions(TEMPLATES[0].mix,10000,{VOO:450,BND:75})).toEqual({positions:[{ticker:'VOO',price:450,quantity:13,cost:5850},{ticker:'BND',price:75,quantity:53,cost:3975}],cash:175,unbought:[]});});
 it('refuses any missing quote rather than silently skipping a holding',()=>{expect(()=>paperPositions(TEMPLATES[0].mix,10000,{VOO:450})).toThrow('BND');});
 it('rejects invalid totals and duplicates',()=>{expect(validMix([{ticker:'VOO',weight:110}])).toBe(false);expect(validMix([{ticker:'VOO',weight:50},{ticker:'VOO',weight:50}])).toBe(false);});
 it('states when a tiny allocation cannot fit one share',()=>{expect(paperPositions([{ticker:'VOO',weight:99},{ticker:'BND',weight:1}],1000,{VOO:500,BND:75}).unbought).toEqual(['BND']);});
 it('rejects an amount that buys no shares',()=>{expect(()=>paperPositions([{ticker:'VOO',weight:100}],10,{VOO:500})).toThrow('one share');});
 it('shows plain allocation statuses',()=>{expect(allocationStatus(60)).toBe('40% of your money is still unassigned');expect(allocationStatus(110)).toBe('Over by 10% — lower a slider or tap Split evenly');expect(allocationStatus(100)).toBe('All 100% allocated — ready to go');});
});
describe('expected by now',()=>{
 it('uses calendar time with historical CAGR',()=>{const r=expectedByNow(100000,10,'2024-01-01T00:00:00Z',new Date('2025-01-01T06:00:00Z'));expect(r!.value).toBeCloseTo(100000*Math.pow(1.1,366.25/365.25),6);});
 it('preserves negative historical growth',()=>{expect(expectedByNow(100000,-10,'2024-01-01',new Date('2024-12-31T06:00:00Z'))!.value).toBeCloseTo(90000,6);});
 it('preserves genuine zero growth',()=>{expect(expectedByNow(100000,0,'2024-01-01',new Date('2025-01-01'))!.value).toBe(100000);});
 it('does not invent missing or invalid inputs',()=>{expect(expectedByNow(100000,null,'2024-01-01')).toBeNull();expect(expectedByNow(100000,10,null)).toBeNull();expect(expectedByNow(100000,-100,'2024-01-01')).toBeNull();expect(expectedByNow(100000,10,'bad')).toBeNull();});
});
describe('portfolio value',()=>{
 const trade=(action:string,quantity:number,price:number,day:string)=>({id:day,portfolio_id:'p',ticker:'VOO',instrument_type:'stock',action,quantity,price_at_execution:price,total_cost:price*quantity,option_type:null,strike_price:null,expiration_date:null,contract_multiplier:1,executed_at:day} as SimTrade);
 it('preserves weighted costs through a partial sale',()=>{const p=openLots([trade('buy',10,100,'1'),trade('buy',10,200,'2'),trade('sell',5,250,'3')])[0];expect(p.quantity).toBe(15);expect(p.avg_cost).toBe(150);expect(p.total_cost).toBe(2250);});
 it('does not count an unpriced position as zero',()=>{expect(accountValue(100,openLots([trade('buy',10,100,'1')]))).toBeNull();});
});
describe('portfolio option payoff',()=>{
 it('includes shares and put protection at expiry',()=>{expect(optionPayoff(100,50,100,90,2,1,'hedge')).toEqual({holding:-5000,combined:-1200});});
 it('caps covered-call upside and includes income',()=>{expect(optionPayoff(100,150,100,110,2,1,'income')).toEqual({holding:5000,combined:1200});});
 it('limits a bought call loss to the premium',()=>{expect(optionPayoff(100,50,100,110,2,1,'growth').combined).toBe(-200);});
});

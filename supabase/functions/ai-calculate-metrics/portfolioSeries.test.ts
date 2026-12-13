import { it, expect } from 'vitest';
import { buildPortfolioSeries } from './portfolioSeries';
it('chart uses the chosen starting amount and exact signed compound returns',()=>{
 expect(buildPortfolioSeries('2024-01-01',[{bar_date:'2024-01-02',portfolio_return:.1},{bar_date:'2024-01-03',portfolio_return:-.2},{bar_date:'2024-01-04',portfolio_return:0}],50000)).toEqual([{date:'2024-01-01',value:50000},{date:'2024-01-02',value:55000.00000000001},{date:'2024-01-03',value:44000.00000000001},{date:'2024-01-04',value:44000.00000000001}]);
});

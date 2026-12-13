import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TickerInputWithAutocomplete } from './TickerInputWithAutocomplete';
vi.mock('@/hooks/useMarketData',()=>({useTickerSearchHook:(value:string)=>({results:value?[{symbol:'VOO',name:'Vanguard S&P 500 ETF',exchange:'NYSE'}]:[],hasResults:!!value,isSearching:false})}));
function Editor(){const [value,setValue]=useState('');return <TickerInputWithAutocomplete value={value} onChange={setValue} placeholder="Search ticker"/>;}
describe('ticker selection',()=>{
 it('closes the dropdown after selecting, including after the controlled value changes',async()=>{
  render(<Editor/>);fireEvent.change(screen.getByRole('textbox',{name:'Search ticker'}),{target:{value:'VO'}});
  const choice=await screen.findByText('Vanguard S&P 500 ETF');fireEvent.mouseDown(choice);
  expect(screen.getByRole('textbox',{name:'Search ticker'})).toHaveValue('VOO');
  await waitFor(()=>expect(screen.queryByText('Vanguard S&P 500 ETF')).not.toBeInTheDocument());
  fireEvent.change(screen.getByRole('textbox',{name:'Search ticker'}),{target:{value:'VO'}});
  expect(await screen.findByText('Vanguard S&P 500 ETF')).toBeInTheDocument();
 });
});

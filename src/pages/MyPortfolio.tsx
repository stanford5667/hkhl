import { useSearchParams } from 'react-router-dom';
import { MyPortfolioPanel } from '@/components/research/decision/MyPortfolioPanel';

export default function MyPortfolio() {
  const [params] = useSearchParams();
  const stock = params.get('stock')?.toUpperCase();
  const ticker = stock && /^[A-Z0-9.\-]{1,15}$/.test(stock) ? stock : 'SPY';
  return <MyPortfolioPanel ticker={ticker} showTrigger={false} fullPage />;
}
import { ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Star, Plus } from 'lucide-react';
import {
  Search, 
  LayoutDashboard, 
  FlaskConical, 
  BarChart3, 
  Newspaper, 
  FileText, 
  MessageCircle, 
  Beaker,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';

export interface StockDetailTab {
  id: string;
  label: string;
  icon: React.ElementType;
  shortLabel?: string;
  color?: string; // Tailwind color class (e.g., 'blue', 'emerald', 'violet')
  /** The question this tab answers, shown under its label. */
  question?: string;
}

interface StockDetailLayoutProps {
  ticker: string;
  companyName?: string;
  exchange?: string;
  activeTab: string;
  onTabChange: (tab: string) => void;
  tabs: StockDetailTab[];
  children: ReactNode;
  onBack?: () => void;
  price?: number;
  change?: number;
  changePercent?: number;
  onWatch?: () => void;
  isWatching?: boolean;
  onAddToPortfolio?: () => void;
  sector?: string;
  /** Optional middle slot of the header row (e.g. the goal switch on the stock Overview). */
  headerCenter?: ReactNode;
}

// Color classes for each tab category
const tabColorClasses: Record<string, { active: string; indicator: string }> = {
  blue: { active: 'bg-blue-600 text-white', indicator: 'bg-blue-500' },
  emerald: { active: 'bg-emerald-600 text-white', indicator: 'bg-emerald-500' },
  violet: { active: 'bg-violet-600 text-white', indicator: 'bg-violet-500' },
  amber: { active: 'bg-amber-600 text-white', indicator: 'bg-amber-500' },
  cyan: { active: 'bg-cyan-600 text-white', indicator: 'bg-cyan-500' },
  rose: { active: 'bg-rose-600 text-white', indicator: 'bg-rose-500' },
  primary: { active: 'bg-primary text-primary-foreground', indicator: 'bg-primary' },
};

export function StockDetailLayout({
  ticker,
  companyName,
  activeTab,
  onTabChange,
  tabs,
  children,
  onBack,
  price,
  change,
  changePercent,
  onWatch,
  isWatching,
  onAddToPortfolio,
  sector,
  headerCenter,
}: StockDetailLayoutProps) {
  const isPositive = (change || 0) >= 0;
  const btn = 'inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

  return (
    <div className="flex h-[calc(100vh-56px-64px)] flex-col md:h-[calc(100vh-64px)]">
      <div className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-3 px-3 py-3 md:grid-cols-12 md:gap-6 md:px-4">
          <div className="flex min-w-0 items-center gap-2 md:col-span-3">
            {onBack && (
              <Button variant="ghost" size="icon" onClick={onBack} className="h-8 w-8 shrink-0" aria-label="Go back">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <h1 className="text-lg font-bold text-foreground">{ticker}</h1>
                {price != null && <span className="text-base font-semibold tabular-nums text-foreground">${price.toFixed(2)}</span>}
                {changePercent != null && (
                  <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium tabular-nums', isPositive ? 'text-success' : 'text-destructive')}>
                    {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                    {isPositive ? '+' : ''}{changePercent.toFixed(2)}%
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground">{[companyName, sector].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <div className="min-w-0 md:col-span-6">{headerCenter}</div>
          <div className="grid grid-cols-2 gap-2 md:col-span-3">
            {onWatch && (
              <button type="button" onClick={onWatch} className={btn} aria-pressed={!!isWatching}>
                <Star className={cn('h-4 w-4', isWatching && 'fill-primary text-primary')} />{isWatching ? 'Watching' : 'Watch'}
              </button>
            )}
            {onAddToPortfolio && (
              <button type="button" onClick={onAddToPortfolio} className={btn}>
                <Plus className="h-4 w-4" />Add to portfolio
              </button>
            )}
          </div>
        </div>
        <nav aria-label="Stock sections" className="overflow-x-auto scrollbar-hide border-t border-border">
          <div role="tablist" className="mx-auto grid min-w-max max-w-[1200px] md:min-w-0" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(112px, 1fr))` }}>
            {tabs.map(tab => {
              const isActive = activeTab === tab.id;
              return (
                <button key={tab.id} type="button" role="tab" aria-selected={isActive} onClick={() => onTabChange(tab.id)}
                  className={cn('flex flex-col items-center gap-0.5 border-b-2 px-2 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    isActive ? 'border-cta text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
                  <span className="text-sm font-semibold">{tab.label}</span>
                  {tab.question && <span className="text-xs text-muted-foreground">{tab.question}</span>}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Scrollable content (pad for mobile bottom nav + iOS safe area) */}
      <div className="flex-1 overflow-y-auto pb-[calc(5rem+env(safe-area-inset-bottom))]">
        {children}
      </div>
    </div>
  );
}

// Default tabs for public stock view (stocks with full financials)
export const DEFAULT_STOCK_TABS: StockDetailTab[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, question: 'Your decision' },
  { id: 'financials', label: 'Financials', icon: BarChart3, question: 'Is it healthy?' },
  { id: 'news', label: 'News', icon: Newspaper, question: 'What changed?' },
  { id: 'sec', label: 'Filings', icon: FileText, question: 'What is reported?' },
  { id: 'backtest', label: 'Backtest', icon: Beaker, question: 'Would a rule work?' },
  { id: 'quant-lab', label: 'Trading Lab', icon: FlaskConical, question: 'Repeatable habits?' },
  { id: 'analyst-social', label: 'Analyst & Social', icon: MessageCircle, question: 'What do others say?' },
];

// Re-export the tab type
export type { StockDetailTab as AssetTab };

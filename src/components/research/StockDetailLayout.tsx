import { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Star, Plus } from 'lucide-react';
import {
  LayoutDashboard, 
  FlaskConical, 
  BarChart3, 
  Newspaper, 
  FileText, 
  MessageCircle, 
  Beaker,
  ArrowLeft,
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
  quoteSource?: string;
  /** Stocks show their section tabs inside the Decide card instead. */
  hideTabs?: boolean;
  /** Market context chips shown right after the price. */
  headerMarket?: ReactNode;
  headerActions?: ReactNode;
}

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
  headerCenter, quoteSource, hideTabs, headerMarket, headerActions,
}: StockDetailLayoutProps) {
  const isPositive = (changePercent ?? change ?? 0) >= 0;
  const btn = 'inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border px-2 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

  return (
    <div className="flex h-[calc(100vh-56px-64px)] flex-col md:h-[calc(100vh-64px)]">
      <div className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className={cn("mx-auto max-w-[1200px] gap-3 px-3 py-3 md:px-4", hideTabs ? "grid grid-cols-[minmax(0,1fr)_auto] items-start md:flex md:flex-wrap md:items-center md:justify-between" : "flex flex-wrap items-center justify-between", headerCenter ? "md:gap-3 lg:py-2 xl:flex-nowrap" : "md:gap-6")}>
          <div className="flex min-w-0 items-center gap-2">
            {onBack && (
              <Button variant="ghost" size="icon" onClick={onBack} className="h-8 w-8 shrink-0" aria-label="Go back">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            <div className="min-w-0">
              <h1 className={cn("font-bold text-foreground", hideTabs ? "!leading-none" : "leading-none", headerCenter ? "text-2xl" : "text-[28px]")}>{ticker}</h1>
              <p className={cn("mt-1 text-sm text-muted-foreground", headerCenter ? "line-clamp-2 max-w-[96px] text-xs leading-4" : hideTabs ? "line-clamp-2 break-words leading-5 md:truncate" : "truncate")}>{[companyName, sector].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <div className={cn("flex min-w-0 items-center", headerCenter ? "gap-2" : "gap-4", headerCenter ? "ml-auto lg:ml-0" : "ml-auto")}>
            {price != null && (
              <div className={cn("text-right", hideTabs && "max-w-[180px] md:max-w-none")}>
                <div className={cn("font-semibold tabular-nums text-foreground", hideTabs ? "text-[28px] leading-none" : "text-xl")}>${price.toFixed(2)}</div>
                {changePercent != null && (
                  <div className={cn('inline-flex items-center gap-0.5 text-sm font-medium tabular-nums', hideTabs && 'mt-1', isPositive ? 'text-success' : 'text-destructive')}>
                    {isPositive ? <TrendingUp className="h-3.5 w-3.5" aria-hidden /> : <TrendingDown className="h-3.5 w-3.5" aria-hidden />}
                    {quoteSource ? <span className="whitespace-nowrap">{isPositive ? '+' : ''}{changePercent.toFixed(2)}%{!headerCenter && change != null && <span className="ml-1 text-xs text-muted-foreground">{`${isPositive ? '+' : '−'}$${Math.abs(change).toFixed(2)}`}</span>}</span> : <>{change != null && `${isPositive ? '+' : '−'}$${Math.abs(change).toFixed(2)} `}({isPositive ? '+' : ''}{changePercent.toFixed(2)}%)</>}
                  </div>
                )}
                {quoteSource && <p className={cn("text-xs text-muted-foreground", headerCenter ? "max-w-[112px] leading-4" : hideTabs ? "mt-1 leading-4 md:whitespace-nowrap" : "whitespace-nowrap")}>{quoteSource}</p>}
              </div>
            )}
          {headerMarket && <div className="hidden min-w-0 overflow-x-auto scrollbar-hide md:block">{headerMarket}</div>}
          {(onWatch || onAddToPortfolio) && <div className="grid w-[260px] grid-cols-2 gap-2">
            {onWatch && (
              <button type="button" onClick={onWatch} className={btn} aria-pressed={!!isWatching}>
                <Star className={cn('hidden h-4 w-4 shrink-0 2xl:inline', isWatching && 'fill-primary text-primary')} />{isWatching ? 'Watching' : 'Watch'}
              </button>
            )}
            {onAddToPortfolio && (
              <button type="button" onClick={onAddToPortfolio} className={btn}>
                <Plus className="hidden h-4 w-4 shrink-0 2xl:inline" />Add to portfolio
              </button>
            )}
          </div>}
          </div>
          {headerActions && <div className="col-span-2 flex justify-end md:ml-auto">{headerActions}</div>}
          {headerCenter && <div className="min-w-0 basis-full overflow-x-auto scrollbar-hide xl:ml-auto xl:basis-auto xl:overflow-visible">{headerCenter}</div>}
        </div>
        {!hideTabs && <nav aria-label="Stock sections" className="overflow-x-auto scrollbar-hide px-3 pb-3 md:px-4">
          <div className="mx-auto grid min-w-max max-w-[1200px] gap-2 md:min-w-0" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(136px, 1fr))` }}>
            {tabs.map(tab => {
              const isActive = activeTab === tab.id;
              return (
                <button key={tab.id} type="button" aria-current={isActive ? 'page' : undefined} onClick={() => onTabChange(tab.id)}
                  className={cn('flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-2 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                    isActive ? 'border-cta bg-cta/10 text-foreground' : 'border-border text-muted-foreground hover:bg-secondary/50 hover:text-foreground')}>
                  <span className="text-sm font-bold text-foreground">{tab.label}</span>
                  {tab.question && <span className="text-xs text-muted-foreground">{tab.question}</span>}
                </button>
              );
            })}
          </div>
        </nav>}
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
  { id: 'quant-lab', label: 'Trading Lab', icon: FlaskConical, question: 'Any reliable patterns?' },
  { id: 'analyst-social', label: 'Analyst & Social', icon: MessageCircle, question: 'What do others say?' },
];

// Re-export the tab type
export type { StockDetailTab as AssetTab };

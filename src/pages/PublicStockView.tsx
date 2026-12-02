import { useState, useEffect, useCallback, lazy, Suspense, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useStockWatch } from '@/hooks/useStockWatch';
import { AddToPortfolioDialog } from '@/components/research/evaluation/AddToPortfolioDialog';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { LineChart, TrendingUp, TrendingDown, Plus, Building2, Globe, BarChart3, Newspaper, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { StockDetailLayout, DEFAULT_STOCK_TABS } from '@/components/research/StockDetailLayout';
import { useCompanyNews } from '@/hooks/useCompanyResearch';
import { useETFData } from '@/hooks/useETFData';
import { getCachedFullQuote } from '@/services/quoteCacheService';
import { getAssetCategory, getAssetTypeInfo, getTabsForAssetType, type AssetCategory, type AssetTypeInfo } from '@/config/assetTypeConfig';

// Lazy load heavy components to improve initial page load
const EmbeddedQuantLab = lazy(() => import('@/components/equity/EmbeddedQuantLab').then(m => ({ default: m.EmbeddedQuantLab })));
const StrategyBacktester = lazy(() => import('@/components/backtester/StrategyBacktester').then(m => ({ default: m.StrategyBacktester })));
const SECFilingsPanel = lazy(() => import('@/components/research/SECFilingsPanel').then(m => ({ default: m.SECFilingsPanel })));
const AnalystSocialPanel = lazy(() => import('@/components/research/AnalystSocialPanel').then(m => ({ default: m.AnalystSocialPanel })));
const KeyCatalystsSection = lazy(() => import('@/components/research/KeyCatalystsSection').then(m => ({ default: m.KeyCatalystsSection })));
const FinancialsSection = lazy(() => import('@/components/financials/FinancialsSection').then(m => ({ default: m.FinancialsSection })));
const IntegratedResearchView = lazy(() => import('@/components/research').then(m => ({ default: m.IntegratedResearchView })));
// ALAOverviewTab is the default tab — eagerly import for faster initial render
import { ALAOverviewTab } from '@/components/research';
import { DecisionOverview } from '@/components/research/decision/DecisionOverview';
import { StockCommandBar, stockCommand } from '@/components/research/decision/StockCommandBar';
import { MarketStrip } from '@/components/research/decision/MarketStrip';
import { DecisionHeaderControls } from '@/components/research/decision/DecisionHeaderControls';
import { quoteAsOf } from '@/lib/decision/format';
import { NotificationBell } from '@/components/community/NotificationBell';
import { useExperienceLevel } from '@/hooks/useExperienceLevel';
import { useStockGoal } from '@/hooks/useStockDecision';
import { GOALS } from '@/lib/decision/goals';
const ETFOverviewTab = lazy(() => import('@/components/research/ETFOverviewTab').then(m => ({ default: m.ETFOverviewTab })));
const ETFHoldingsTab = lazy(() => import('@/components/research/ETFHoldingsTab').then(m => ({ default: m.ETFHoldingsTab })));

// Lightweight loading fallback for lazy components
const TabLoader = () => (
  <div className="flex items-center justify-center py-12">
    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
  </div>
);

/** "SEMICONDUCTORS & RELATED DEVICES" → "Semiconductors" for the compact stock header. */
function shortSector(sector?: string) {
  if (!sector) return sector;
  const first = sector.split(/\s+&\s+|,/)[0].trim();
  return first === first.toUpperCase() ? first.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : first;
}

interface TickerDetails {
  ticker: string;
  name: string;
  description?: string;
  sector?: string;
  industry?: string;
  primaryExchange?: string;
  homepageUrl?: string;
  marketCap?: number;
  type?: string; // Polygon asset type
  assetCategory?: AssetCategory;
  assetTypeInfo?: AssetTypeInfo;
}

interface StockQuote {
  timestamp?: number;
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  previousClose?: number;
  marketCap?: number;
  companyName?: string;
}

// Simple news section that uses useCompanyNews hook
function StockNewsSection({ ticker, companyName }: { ticker: string; companyName: string }) {
  const { data: newsData, isLoading, error } = useCompanyNews(ticker, companyName, 10, true);

  if (isLoading) {
    return (
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Newspaper className="h-5 w-5" />
            Latest News
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error || !newsData?.success) {
    return (
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Newspaper className="h-5 w-5" />
            Latest News
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Unable to load news at this time.</p>
        </CardContent>
      </Card>
    );
  }

  const articles = newsData.data?.articles || [];

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Newspaper className="h-5 w-5" />
          Latest News for {companyName}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {articles.length === 0 ? (
          <p className="text-muted-foreground">No recent news available.</p>
        ) : (
          <div className="space-y-4">
            {articles.map((article, idx) => (
              <div key={idx} className="border-b border-border pb-4 last:border-0 last:pb-0">
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium hover:text-primary transition-colors line-clamp-2"
                >
                  {article.title}
                </a>
                <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                  <span>{article.source}</span>
                  <span>•</span>
                  <span>{article.date}</span>
                </div>
                {article.summary && (
                  <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{article.summary}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * PublicStockView - View stock details without signing in
 * Shows quote, chart, and company info. Sign-in required only for portfolio features.
 */
export default function PublicStockView() {
  const { ticker: paramTicker } = useParams<{ ticker: string }>();
  const ticker = (paramTicker || '').toUpperCase();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  
  const [details, setDetails] = useState<TickerDetails | null>(null);
  const [quote, setQuote] = useState<StockQuote | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(true);
  const [isLoadingQuote, setIsLoadingQuote] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [apiError, setApiError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [activeTab, setActiveTab] = useState(
    (location.state as { tab?: string })?.tab ||
      new URLSearchParams(location.search).get('tab') ||
      'overview'
  );


  // Section tab mirrors ?tab= so deep links and back/forward keep the same section.
  const changeTab = useCallback((tab: string) => {
    setActiveTab(tab);
    const params = new URLSearchParams(window.location.search);
    if (tab === 'overview') params.delete('tab'); else params.set('tab', tab);
    const qs = params.toString();
    navigate({ search: qs ? `?${qs}` : '' }, { replace: true, state: location.state });
  }, [navigate, location.state]);

  // Get asset-specific tabs - Must be before any early returns
  const assetTabs = useMemo(() => {
    if (details?.assetTypeInfo) {
      return getTabsForAssetType(details.assetTypeInfo);
    }
    // Default to stock tabs if asset type not yet loaded
    return DEFAULT_STOCK_TABS;
  }, [details?.assetTypeInfo]);
  
  const { goal: stockGoal, setGoal: setStockGoal, holds: holdsStock } = useStockGoal(ticker || '');
  const { level: stockLevel, setLevel: setStockLevel } = useExperienceLevel();
  // Stocks: six section tabs; Decide holds the guided flow and its subtitle follows the goal.
  const stockTabs = useMemo(() => {
    const sub: Record<string, string> = { sec: 'What was reported?', 'quant-lab': 'Any reliable patterns?' };
    return assetTabs.filter(t => ['overview', 'financials', 'news', 'sec', 'backtest', 'quant-lab'].includes(t.id))
      .map(t => t.id === 'overview' ? { ...t, label: 'Decide', question: GOALS.find(g => g.id === stockGoal)?.tab ?? 'Should I own it?' } : { ...t, question: sub[t.id] ?? t.question });
  }, [assetTabs, stockGoal]);
  const isETF = details?.assetCategory === 'etf';
  const isCrypto = details?.assetCategory === 'crypto';
  // The guided decision flow is for stocks only; ETF and crypto keep their existing views.
  const isStock = !!details && (!details.assetCategory || details.assetCategory === 'stock');

  // Fetch ETF-specific data when viewing an ETF
  const { data: etfData, isLoading: isLoadingETFData } = useETFData(ticker, isETF);

  // Fetch ticker details from Polygon with retry logic
  const fetchDetails = useCallback(async (isRetry = false) => {
    if (!ticker) return;
    
    setIsLoadingDetails(true);
    setNotFound(false);
    setApiError(false);
    
    try {
      const { data, error } = await supabase.functions.invoke('polygon-ticker-details', {
        body: { ticker }
      });

      // Network/timeout errors - treat as temporary API error, NOT invalid ticker
      // NEVER set notFound based on network errors - only based on explicit API responses
      if (error) {
        console.error('Polygon details error (treating as temporary):', error);
        // All network errors should show fallback, not "not found"
        setApiError(true);
        // Use fallback details with just ticker so page still renders
        setDetails({
          ticker,
          name: ticker,
          description: undefined,
          sector: undefined,
          industry: undefined,
          primaryExchange: undefined,
          homepageUrl: undefined,
          marketCap: undefined,
        });
        return;
      }

      // API returned but ticker not found (actual 404 from Polygon)
      if (data?.ok === false && (data?.notFound || data?.error === "No data found for ticker")) {
        // Use fallback details with just ticker name so page still renders
        setDetails({
          ticker,
          name: ticker,
          description: undefined,
          sector: undefined,
          industry: undefined,
          primaryExchange: undefined,
          homepageUrl: undefined,
          marketCap: undefined,
        });
        return;
      }

      // API success but no details - might be network issue, use fallback
      if (!data?.ok || !data?.details) {
        setApiError(true);
        setDetails({
          ticker,
          name: ticker,
          description: undefined,
          sector: undefined,
          industry: undefined,
          primaryExchange: undefined,
          homepageUrl: undefined,
          marketCap: undefined,
        });
        return;
      }

      // Determine asset category from Polygon type field
      const polygonType = data.details.type;
      const assetCategory = getAssetCategory(polygonType, ticker);
      const assetTypeInfo = getAssetTypeInfo(assetCategory);
      
      setDetails({
        ticker,
        name: data.details.name,
        description: data.details.description,
        sector: data.details.sector,
        industry: data.details.industry,
        primaryExchange: data.details.primaryExchange,
        homepageUrl: data.details.homepageUrl,
        marketCap: data.details.marketCap,
        type: polygonType,
        assetCategory,
        assetTypeInfo,
      });
    } catch (e) {
      console.error('Details error:', e);
      // Network errors should NOT show "not found"
      setApiError(true);
      setDetails({
        ticker,
        name: ticker,
        description: undefined,
        sector: undefined,
        industry: undefined,
        primaryExchange: undefined,
        homepageUrl: undefined,
        marketCap: undefined,
      });
    } finally {
      setIsLoadingDetails(false);
    }
  }, [ticker]);

  // Fetch stock quote - independent of details
  const fetchQuote = useCallback(async () => {
    if (!ticker) return;
    
    setIsLoadingQuote(true);
    try {
      const data = await getCachedFullQuote(ticker);
      
      if (data) {
        setQuote({
          price: data.price,
          timestamp: data.timestamp,
          change: data.change,
          changePercent: data.changePercent,
          open: data.open,
          high: data.high,
          low: data.low,
          previousClose: data.previousClose,
          companyName: data.companyName || ticker,
        });
      }
    } catch (e) {
      console.error('Quote error:', e);
    } finally {
      setIsLoadingQuote(false);
    }
  }, [ticker]);

  // Fetch details and quote in parallel on mount
  useEffect(() => {
    fetchDetails();
    fetchQuote();
  }, [fetchDetails, fetchQuote]);

  // Enrich quote with details data when details arrive
  useEffect(() => {
    if (details?.marketCap) {
      setQuote(prev => prev ? { ...prev, marketCap: details.marketCap } : prev);
    }
  }, [details?.marketCap]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchQuote();
    setIsRefreshing(false);
    toast.success('Quote refreshed');
  };

  const [addOpen, setAddOpen] = useState(false);
  const watch = useStockWatch(ticker || '', details?.name);

  // "Add to portfolio" opens a dialog (shares, cost, thesis). Existing holdings open their page.
  const handleAddToPortfolio = async () => {
    if (!user) {
      toast.error('Please sign in to add stocks to your portfolio');
      navigate('/auth', { state: { returnTo: `/stock/${ticker}` } });
      return;
    }
    const { data: existingCompany } = await supabase
      .from('companies')
      .select('id')
      .eq('ticker_symbol', ticker)
      .eq('user_id', user.id)
      .maybeSingle();
    if (existingCompany) {
      navigate(`/portfolio/${existingCompany.id}`);
      return;
    }
    setAddOpen(true);
  };

  if (!ticker) {
    return (
      <div className="p-6 text-center">
        <p className="text-muted-foreground">No ticker specified</p>
        <Button variant="link" onClick={() => navigate('/asset-research')}>
          Go to Asset Research
        </Button>
      </div>
    );
  }

  // Only show "not found" for actual 404s from Polygon, not network errors
  if (!isLoadingDetails && notFound && !apiError) {
    return (
      <div className="p-6 space-y-4">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="gap-2">
          <LineChart className="h-4 w-4" />
          Back
        </Button>
        <Card className="max-w-md mx-auto">
          <CardContent className="p-8 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-muted flex items-center justify-center">
              <LineChart className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <h2 className="text-xl font-semibold">Ticker Not Found</h2>
              <p className="text-muted-foreground mt-1">
                "{ticker}" is not a valid ticker symbol
              </p>
            </div>
            <div className="flex gap-2 justify-center">
              <Button variant="outline" onClick={() => navigate('/asset-research')}>
                Go to Asset Research
              </Button>
              <Button onClick={() => navigate(-1)}>
                Go Back
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Render tab content based on active tab and asset type
  const renderTabContent = (tab: string = activeTab) => {
    switch (tab) {
      case 'overview':
        return (
          <div className="p-3 md:p-4 space-y-4">
            {isETF ? (
              <Suspense fallback={<TabLoader />}>
                <ETFOverviewTab
                  ticker={ticker}
                  companyName={details?.name}
                  description={details?.description}
                  quote={quote}
                  etfData={etfData || undefined}
                  isLoading={isLoadingQuote || isLoadingETFData}
                  onRefresh={handleRefresh}
                  isRefreshing={isRefreshing}
                  onNavigateToBacktest={() => setActiveTab('backtest')}
                />
              </Suspense>
            ) : isLoadingDetails && !details ? (
              <TabLoader />
            ) : isStock ? (
              <DecisionOverview level={stockLevel} ticker={ticker} sector={details?.sector} price={quote?.price ?? null}
                quoteInputs={quote ? [{ label: 'Day high / low', value: `${quote.high} / ${quote.low}`, kind: 'provider', source: 'Polygon.io', asOf: quote.timestamp && Number.isFinite(quote.timestamp) ? new Date(quote.timestamp).toISOString() : undefined }, { label: 'Current quote', value: String(quote.price), kind: 'provider', source: 'Polygon.io', asOf: quote.timestamp && Number.isFinite(quote.timestamp) ? new Date(quote.timestamp).toISOString() : undefined }, { label: 'Day price change (%)', value: String(quote.changePercent), kind: 'provider', source: 'Polygon.io', asOf: quote.timestamp && Number.isFinite(quote.timestamp) ? new Date(quote.timestamp).toISOString() : undefined }] : []}
                dayLow={quote?.low ?? null} dayHigh={quote?.high ?? null} section={activeTab} onSection={changeTab} renderSection={t => renderTabContent(t)} />
            ) : (
              <ALAOverviewTab
                ticker={ticker}
                companyName={details?.name}
                exchange={details?.primaryExchange}
                sector={details?.sector}
                industry={details?.industry}
                description={details?.description}
                homepageUrl={details?.homepageUrl}
                quote={quote}
                isLoadingQuote={isLoadingQuote}
                onRefresh={handleRefresh}
                isRefreshing={isRefreshing}
                onNavigateToBacktest={() => setActiveTab('backtest')}
                onAddToPortfolio={handleAddToPortfolio}
              />
            )}

            {/* Sign In CTA (stocks gate at save instead) */}
            {!user && !isStock && (
              <Card className="bg-gradient-to-r from-primary/10 to-secondary/30 border-primary/20">
                <CardContent className="py-4">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-sm">Track this {isETF ? 'ETF' : 'stock'} in your portfolio</h3>
                      <p className="text-xs text-muted-foreground">
                        Sign in to add {isETF ? 'ETFs' : 'stocks'}, track performance, and access educational insights
                      </p>
                    </div>
                    <Button size="sm" onClick={() => navigate('/auth', { state: { returnTo: `/stock/${ticker}` } })}>
                      Sign In
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        );
      
      case 'financials':
        return (
          <div className="p-3 md:p-4">
            <Suspense fallback={<TabLoader />}>
              <FinancialsSection ticker={ticker} companyName={details?.name || ticker} />
            </Suspense>
          </div>
        );
      
      case 'quant-lab':
        return (
          <div className="relative h-full min-h-[600px]">
            <Suspense fallback={<TabLoader />}>
              <EmbeddedQuantLab ticker={ticker} companyName={details?.name || ticker} />
            </Suspense>
          </div>
        );
      
      case 'backtest':
        return (
          <div className="p-3 md:p-4">
            <Suspense fallback={<TabLoader />}>
              <StrategyBacktester 
                ticker={ticker} 
                companyName={details?.name || ticker} 
                autoRunStrategy={(location.state as any)?.autoRunStrategy}
              />
            </Suspense>
          </div>
        );
      
      case 'news':
        return (
          <div className="p-3 md:p-4 space-y-4">
            <Suspense fallback={<TabLoader />}>
              <KeyCatalystsSection ticker={ticker} />
            </Suspense>
            <StockNewsSection ticker={ticker} companyName={details?.name || ticker} />
          </div>
        );
      
      case 'sec':
        return (
          <div className="p-3 md:p-4">
            <Suspense fallback={<TabLoader />}>
              <SECFilingsPanel ticker={ticker} />
            </Suspense>
          </div>
        );
      
      case 'holdings':
        return (
          <div className="p-3 md:p-4">
            <Suspense fallback={<TabLoader />}>
              <ETFHoldingsTab
                ticker={ticker}
                companyName={details?.name}
                etfData={etfData || undefined}
                isLoading={isLoadingETFData}
              />
            </Suspense>
          </div>
        );
      
      case 'analyst-social':
        return (
          <div className="p-3 md:p-4">
            <Suspense fallback={<TabLoader />}>
              <AnalystSocialPanel ticker={ticker} />
            </Suspense>
          </div>
        );
      
      case 'research-v2':
        return (
          <div className="p-3 md:p-4 min-h-[600px]">
            <Suspense fallback={<TabLoader />}>
              <IntegratedResearchView ticker={ticker} currentPrice={quote?.price || 0} />
            </Suspense>
          </div>
        );
      
      default:
        return null;
    }
  };

  return (
    <StockDetailLayout
      ticker={ticker}
      companyName={details?.name}
      exchange={details?.primaryExchange}
      activeTab={activeTab}
      onTabChange={changeTab}
      hideTabs={isStock}
      headerMarket={isStock ? <MarketStrip sector={details?.sector} pro={stockLevel === 'pro'} /> : undefined}
      tabs={isStock ? stockTabs : assetTabs}
      headerCenter={isStock ? <div className="flex w-max min-w-full items-center justify-end gap-1"><DecisionHeaderControls goal={stockGoal} onGoal={setStockGoal} holds={holdsStock} level={stockLevel} onLevel={setStockLevel} /><StockCommandBar onGoal={setStockGoal} onLevel={setStockLevel} holds={holdsStock} onDecide={() => changeTab('overview')} /><NotificationBell /><div className="md:hidden"><MarketStrip sector={details?.sector} pro={stockLevel === 'pro'} /></div></div> : undefined}
      onBack={isStock ? undefined : () => navigate(-1)}
      quoteSource={isStock ? `Polygon.io · ${quoteAsOf(quote?.timestamp)}` : undefined}
      price={quote?.price}
      change={quote?.change}
      changePercent={quote?.changePercent}
      onWatch={isStock ? undefined : () => { void watch.toggle(); }}
      isWatching={watch.watching}
      onAddToPortfolio={isStock ? undefined : handleAddToPortfolio}
      sector={isStock ? shortSector(details?.sector) : details?.sector}
    >
      {isStock ? renderTabContent('overview') : renderTabContent()}
      {watch.dialog}
      <AddToPortfolioDialog open={addOpen} onOpenChange={setAddOpen} ticker={ticker} price={quote?.price} details={details} />
    </StockDetailLayout>
  );
}

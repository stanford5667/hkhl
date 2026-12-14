import type { AuditInput } from '@/lib/decision/provenance';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useStockViewMode } from '@/hooks/useStockViewMode';
import { ShortVersion } from './ShortVersion';
import { peerHealth, shortBusinessNotes } from '@/lib/decision/fundamentalNotes';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ExperienceLevel } from '@/hooks/useExperienceLevel';
import { usePortfolioFit } from '@/hooks/usePortfolioFit';
import { useResolvedMetrics } from '@/hooks/useResolvedMetrics';
import { useDecisionFlow } from '@/hooks/useDecisionFlow';
import { useHolding, useLatestDecision, useNextEarnings, usePagePreferences, useSaveDecision, useSaveGuesses, useStockGoal } from '@/hooks/useStockDecision';
import { AuthGateDialog } from '@/components/auth/AuthGateDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { scoreFactor, ownHistoryAveragePe } from '@/lib/evaluation/scoreFactors';
import { buildQuestions, evidenceDisagrees, type QuestionContext } from '@/lib/decision/questionSets';
import { drawdownPath, lastMonths } from '@/lib/decision/priceStats';
import { STEP_TITLE, recheckDate, type Goal } from '@/lib/decision/goals';
import { questionsForTab, tabForQuestion } from '@/lib/decision/tabQuestions';
import { shortDate, usd } from '@/lib/decision/format';
import { toast } from 'sonner';
import { PriceStrip } from './PriceStrip';
import { SetupPanel } from './SetupPanel';
import { CompactAnswer } from './CompactAnswer';
import { filterBadBars } from '@/lib/decision/priceStats';
import { SummaryStep } from './SummaryStep';
import { SavedStep } from './SavedStep';
import { AuditView, SourcesTable } from './AuditView';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CARD, CHIP, FOCUS, SELECTED, UNSELECTED } from './ui';

export const SECTION_TABS = [
  { id: 'overview', label: 'Chart', icon: ChartCandlestick }, { id: 'business', label: 'Business', icon: BriefcaseBusiness },
  { id: 'themes', label: 'Themes', icon: Lightbulb }, { id: 'impact', label: 'Portfolio', short: 'Impact', icon: PieChart },
] as const;
export const MORE_TABS = [{ id: 'news', label: 'News' }, { id: 'sec', label: 'Filings' }, { id: 'backtest', label: 'Backtest' }] as const;
/** Left-card tab a goal opens on when the URL names none. */
export const defaultSection = (goal: Goal) => (goal === 'own' || goal === 'learn' ? 'business' : 'overview');
import { BusinessTab } from './BusinessTab';
import { ThemesTab } from './ThemesTab';
import { PortfolioImpactTab } from './PortfolioImpactTab';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useTradePlan } from '@/hooks/useTradePlan';
import { buildTradePlan, type TradeRules } from '@/lib/decision/tradePlan';
import { pastDropsQuestion } from '@/lib/decision/tradeAnswers';
import { TradePlanBox } from './TradePlanBox';
import { LimitsBox } from './LimitsBox';
import { limitsBox, positionBox } from '@/lib/decision/limitsBox';
import { sectorEtf } from '@/lib/decision/tradeRecord';
import { PastDropsPanel } from './PastDropsPanel';
import { TradeRecordBox } from './TradeRecordBox';
import { TradeComparison } from './TradeComparison';
import { tradeStudies } from '@/lib/decision/tradeContext';
import { useMarketStrip } from '@/hooks/useMarketStrip';
import { useInvestorRules, type RulesState } from '@/hooks/useInvestorRules';
import { useImpactData, useStockBusiness } from '@/hooks/useStockResearchTabs';
import { useTradeJournal } from '@/hooks/useTradeJournal';
import { evaluateAll, saveBlockers, solve, split, type RuleCtx } from '@/lib/rules/catalog';
import { journalTotals, ruleBase } from '@/lib/rules/context';
import { RulesBox, EditRulesDialog } from './RulesBox';
import { STOCK_TAB_CLASS, TabEvidenceContext, TabTakeaways, type TabTakeaway } from './TabTakeaways';
import { useCompanyNews, useSecFilings } from '@/hooks/useCompanyResearch';
import { BriefcaseBusiness, ChartCandlestick, Lightbulb, MoreHorizontal, PieChart } from 'lucide-react';

interface Props {
  level: ExperienceLevel;
  quoteInputs?: AuditInput[];
  ticker: string; sector?: string | null; price: number | null; dayLow?: number | null; dayHigh?: number | null;
  /** Section shown inside the left card ('overview' = chart). */
  section: string; onSection: (tab: string) => void; renderSection?: (tab: string) => ReactNode;
}

/** Shared evidence and inline decisions; only presentation changes between desktop and mobile. */
export function DecisionOverview(props: Props) {
  const { goal, setGoal, holds, ready } = useStockGoal(props.ticker);
  const r = useResolvedMetrics(props.ticker);
  const prefs = usePagePreferences();
  const investor = useInvestorRules();
  const [amount, setAmount] = useState<number | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  if (!ready || prefs.isLoading || investor.isLoading || !investor.rules) {
    return <div className="mx-auto max-w-[1200px] space-y-4"><Skeleton className="h-[340px] rounded-2xl" /><Skeleton className="h-[560px] rounded-2xl" /></div>;
  }
  const rs = investor.rules.settings;
  const setup = {
    rules: investor.rules, saveRules: investor.save,
    tradeRules: { ...prefs.tradeRules, riskPct: rs.risk_per_trade?.value ?? prefs.tradeRules.riskPct, holdDays: rs.time_limit?.value ?? prefs.tradeRules.holdDays, withTrend: rs.with_trend?.enabled ?? prefs.tradeRules.withTrend, noEarnings: rs.no_earnings?.enabled ?? prefs.tradeRules.noEarnings, updatedAt: investor.rules.updatedAt ?? prefs.tradeRules.updatedAt },
    onRules: async (r: TradeRules) => { await prefs.save({ risk_per_trade_pct: r.riskPct, max_position_pct: r.maxPositionPct, hold_days: r.holdDays, rule_with_trend: r.withTrend, rule_no_earnings_in_hold: r.noEarnings, trade_rules_updated_at: new Date().toISOString() }); },
    accountSize: prefs.accountSize, settingsUpdatedAt: prefs.updatedAt, amountDefault: amount == null && prefs.amountDefault, limitDefault: limit == null && prefs.limitDefault,
    amount: amount ?? prefs.amount, limit: limit ?? prefs.limit, editing, setEditing, setGoal, holds,
    onSetup: (p: { amount?: number; limit?: number; accountSize?: number | null }) => {
      if (p.amount != null) setAmount(p.amount);
      if (p.limit != null) setLimit(p.limit);
      void prefs.save({ setup_amount_usd: p.amount ?? amount ?? prefs.amount, drop_limit_pct: p.limit ?? limit ?? prefs.limit, ...(p.accountSize !== undefined ? { account_size_usd: p.accountSize } : {}) });
    },
  };
  return <Flow key={`${props.ticker}:${goal}`} {...props} goal={goal} resolved={r} setup={setup} />;
}

interface Setup {
  rules: RulesState; saveRules: (r: Omit<RulesState, 'updatedAt' | 'seeded'>) => Promise<void>;
  tradeRules: TradeRules; onRules: (r: TradeRules) => Promise<void>;
  accountSize: number | null; settingsUpdatedAt: string | null; amountDefault: boolean; limitDefault: boolean;
  amount: number; limit: number; editing: boolean; setEditing: (v: boolean) => void; setGoal: (g: Goal) => void; holds: boolean;
  onSetup: (p: { amount?: number; limit?: number; accountSize?: number | null }) => void;
}

function Flow({ level, quoteInputs, ticker, sector, price, dayLow, dayHigh, section, onSection, renderSection, goal, resolved, setup }: Props & { goal: Goal; resolved: ReturnType<typeof useResolvedMetrics>; setup: Setup }) {
  const { user } = useAuth();
  const { mode } = useStockViewMode();
  const simple = mode === 'simple';
  const business = useStockBusiness(ticker);
  const [inlineRules, setInlineRules] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const { limit, editing, setEditing } = setup;
  const [rulesOpen, setRulesOpen] = useState(false);
  const { metrics, peer, bars, peersLoading } = resolved;
  const peerSector = peer?.sector ?? sector ?? null;
  const fitQ = usePortfolioFit(ticker, peerSector);
  const { holding } = useHolding(ticker);
  const decision = useLatestDecision(ticker);
  const earnings = useNextEarnings(ticker);
  const save = useSaveDecision(ticker);
  const saveGuesses = useSaveGuesses(ticker);
  const storedPlan = useTradePlan(ticker, goal === 'trade');
  const market = useMarketStrip(sector);
  const [compareOpen, setCompareOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  // Open the goal's default left-card tab unless the URL names one (deep links win).
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).get('tab')) onSection(defaultSection(goal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal]);
  const [auditOpen, setAuditOpen] = useState(false);
  const [pastAudit, setPastAudit] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tabEvidence, setTabEvidence] = useState<Record<string, TabTakeaway[]>>({});
  const publishEvidence = useCallback((tab: string, items: TabTakeaway[]) => setTabEvidence(prev => JSON.stringify(prev[tab]) === JSON.stringify(items) ? prev : { ...prev, [tab]: items }), []);
  // Disabled observers read the tab's query cache without initiating another request.
  const newsEvidence = useCompanyNews(ticker, undefined, 10, false);
  const filingEvidence = useSecFilings(ticker, 10, false);
  const [decisionEditing, setDecisionEditing] = useState(false);
  const overviewRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const livePrice = bars[bars.length - 1]?.close ?? null;
  // Rules engine: same holdings/price series as Portfolio impact.
  const rulesState = setup.rules;
  const impact = useImpactData(ticker, !!user);
  const journal = useTradeJournal(undefined, !!user && goal === 'trade');
  const base = useMemo(() => {
    const meta = impact.data?.meta;
    return ruleBase({
      ticker, price: livePrice, series: impact.data?.series ?? null, cash: rulesState.cash, accountSize: setup.accountSize, tradingPct: rulesState.tradingPct,
      holdings: impact.holdings.map(h => ({ ...h, sector: meta?.get(h.ticker)?.sector ?? h.sector, industry: meta?.get(h.ticker)?.industry ?? null, costPerShare: h.ticker === ticker ? holding?.costPerShare ?? null : null })),
      candSector: meta?.get(ticker)?.sector ?? peerSector, candIndustry: meta?.get(ticker)?.industry ?? null, closest: fitQ.fit?.topCorrelations?.[0] ?? null,
      stockWorstDrop1y: metrics.max_drawdown_1y?.value == null ? null : metrics.max_drawdown_1y.value / 100, betaStock: metrics.beta?.value ?? null,
      netMargin: metrics.net_margin?.value ?? null, pe: metrics.pe?.value ?? null, peAvg5y: ownHistoryAveragePe(peer?.peHistory)?.avg ?? null, hasExit: !!decision.data?.sell_condition,
    });
  }, [impact.data, impact.holdings, ticker, livePrice, rulesState.cash, rulesState.tradingPct, setup.accountSize, holding, peerSector, fitQ.fit, metrics, peer, decision.data]);
  const longGoal = goal === 'own' || goal === 'learn';
  const ownSolved = useMemo(() => !longGoal || !base.account ? null
    : solve({ ...base, mode: 'own', amount: 0 }, rulesState.settings, (base.cash ?? 0) > 0 ? base.cash! : split(base.account, rulesState.tradingPct).longTerm!), [longGoal, base, rulesState]);
  const amount = longGoal && setup.amountDefault && ownSolved && ownSolved.max > 0 ? ownSolved.max : setup.amount;
  const computedAt = useMemo(() => new Date().toISOString(), [bars, metrics, amount, limit, setup.accountSize, decision.data, earnings.data, fitQ.fit, setup.tradeRules, storedPlan.edited]);
  const tradeAccount = base.account ?? setup.accountSize;
  const plan0 = useMemo(() => buildTradePlan(bars, tradeAccount, setup.tradeRules, storedPlan.edited, computedAt, setup.settingsUpdatedAt, storedPlan.edited?.updated_at), [bars, tradeAccount, setup.tradeRules, storedPlan.edited, computedAt, setup.settingsUpdatedAt]);

  const studies = useMemo(() => tradeStudies(bars), [bars]);

  const heldWeight = useMemo(() => {
    if (!holding?.shares || !livePrice) return null;
    const tv = holding.shares * livePrice;
    const others = fitQ.fit?.totalValue ?? (fitQ.holdings.filter(h => h.ticker !== ticker).length ? null : 0);
    return others == null ? null : tv / (others + tv);
  }, [holding, livePrice, fitQ.fit, fitQ.holdings, ticker]);

  const ctx0: QuestionContext = {
    ...(goal === 'trade' ? { tradePlan: plan0, tradeRules: setup.tradeRules } : {}),
    ticker, level, amount, limit, metrics, peer, computedAt, accountSize: setup.accountSize, settingsUpdatedAt: setup.settingsUpdatedAt, amountDefault: setup.amountDefault, limitDefault: setup.limitDefault,
    factors: { quality: scoreFactor('quality', peer), valuation: scoreFactor('valuation', peer), growth: scoreFactor('growth', peer) },
    ownPeAvg: ownHistoryAveragePe(peer?.peHistory), bars, drawdown: drawdownPath(lastMonths(bars, 12)), price: livePrice,
    fitState: !user ? 'guest' : fitQ.isLoading ? 'loading' : fitQ.fit ? 'ready' : 'empty', fit: fitQ.fit,
    holding, heldWeight,
    thesis: decision.data ? { bull_case: decision.data.bull_case, sell_condition: decision.data.sell_condition, created_at: decision.data.created_at, price_at_decision: decision.data.price_at_decision } : null,
    nextEarnings: earnings.data?.report_date ?? null, earningsAudit: { source: earnings.data?.data_source ?? null, fetchedAt: earnings.data?.source_fetched_at ?? null, confirmed: earnings.data?.date_confirmed ?? null }, habit: studies.habit, setup: studies.setup,
  };
  const trendStatus0 = goal === 'trade' ? buildQuestions('trade', ctx0).find(x => x.id === 'trend')?.status ?? null : null;
  const tradeBase: RuleCtx | null = goal === 'trade' && plan0.prices ? { ...base, mode: 'trade', amount: 0, shares: 0, hasExit: true, trade: {
    ...plan0.prices, withTrend: trendStatus0 === 'good' ? true : trendStatus0 === 'bad' ? false : null, edgeN: studies.setup?.n ?? null, edgeReal: studies.setup ? studies.setup.edge.verdict === 'real' : null,
    earningsInHold: ctx0.nextEarnings ? ctx0.nextEarnings <= plan0.exitDate : null, ...journalTotals(journal.rows.map(r => ({ entry: Number(r.entry), stop: Number(r.stop), shares: Number(r.shares), opened_at: r.opened_at, exit_price: r.exit_price == null ? null : Number(r.exit_price), exited_at: r.exited_at }))) } } : null;
  const tradeSolved = useMemo(() => tradeBase && tradeBase.account ? solve(tradeBase, rulesState.settings, Math.floor((split(tradeBase.account, rulesState.tradingPct).trading ?? 0) / tradeBase.trade!.entry)) : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(tradeBase?.trade), base, rulesState]);
  const tradePlan = useMemo(() => tradeSolved ? buildTradePlan(bars, tradeAccount, setup.tradeRules, storedPlan.edited, computedAt, setup.settingsUpdatedAt, storedPlan.edited?.updated_at, { shares: tradeSolved.max, by: tradeSolved.text.replace(/^.*? · /, ''), steps: tradeSolved.auditSteps }) : plan0,
    [tradeSolved, plan0, bars, tradeAccount, setup.tradeRules, storedPlan.edited, computedAt, setup.settingsUpdatedAt]);
  const ctx: QuestionContext = goal === 'trade' ? { ...ctx0, tradePlan } : ctx0;
  const ruleRows = goal === 'trade'
    ? tradeBase ? evaluateAll({ ...tradeBase, shares: tradePlan.shares ?? 0, amount: (tradePlan.shares ?? 0) * tradeBase.trade!.entry }, rulesState.settings) : []
    : evaluateAll({ ...base, mode: 'own', amount: goal === 'hold' ? 0 : amount }, rulesState.settings);
  const solved = goal === 'trade' ? tradeSolved : ownSolved;
  const buying = (c: string | null) => c === 'buy' || c === 'take';
  const blockers = goal === 'hold' ? [] : saveBlockers(ruleRows, solved);
  const questions = buildQuestions(goal, ctx);
  const sec = section === 'financials' ? 'business' : section;
  const latestStory = newsEvidence.data?.success && newsEvidence.data.source !== 'mock' ? newsEvidence.data.data.articles[0] : null;
  const latestFiling = filingEvidence.data?.success && filingEvidence.data.source !== 'mock' ? filingEvidence.data.data.filings[0] : null;
  const takeaways = sec === 'news' ? latestStory ? [{ text: latestStory.title, answers: ['catalyst', 'changed', 'growth', 'business'] }] : []
    : sec === 'sec' ? latestFiling?.filedAt ? [{ text: `${latestFiling.type} filed ${shortDate(latestFiling.filedAt.slice(0, 10))}`, answers: ['reason', 'business', 'setup'] }] : []
    : tabEvidence[sec] ?? [];
  const withTrend = questions[0]?.status === 'good' ? true : questions[0]?.status === 'bad' ? false : null;
  const { state, dispatch } = useDecisionFlow(ticker, goal, questions.map(q => q.id));
  // One tab set: the side panel shows the answers the active main tab supports.
  const tabIds = questionsForTab(goal, sec, questions.map(x => x.id));
  const tabQuestions = tabIds.map(id => questions.find(x => x.id === id)!).filter(Boolean);
  const activeId = selectedId && tabIds.includes(selectedId) ? selectedId : tabIds[0];
  const qIndex = Math.max(0, questions.findIndex(q => q.id === activeId));
  const q = questions[qIndex];
  useEffect(() => { setSelectedId(null); dispatch({ type: 'openTab', ids: tabIds }); }, [sec, tabIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const handler = (e: Event) => { const action = (e as CustomEvent).detail; if (action === 'audit') { setPastAudit(false); setAuditOpen(true); } if (action === 'compare' && goal === 'trade') setCompareOpen(true); if (action === 'reset' && goal === 'trade' && tradePlan.suggested) storedPlan.change(tradePlan.suggested); if (action === 'rules') setRulesOpen(true); }; window.addEventListener('stock-command', handler); return () => window.removeEventListener('stock-command', handler); }, [goal, tradePlan.suggested, storedPlan.change]);
  const pastQuestion = pastDropsQuestion(ctx);
  const auditQuestion = pastAudit && pastQuestion ? pastQuestion : q;
  const auditQuestions = pastQuestion ? [...questions, pastQuestion] : questions;
  useEffect(() => { panelRef.current?.scrollTo({ top: 0 }); }, [q.id]);
  const trendStatus = goal === 'trade' ? questions.find(q => q.id === 'trend')?.status ?? null : null;
  const disagree = goal === 'trade' || goal === 'own' ? evidenceDisagrees(questions, trendStatus ?? longVsTrend(ctx)) : null;
  const go = (id: string | null) => {
    if (!id) return;
    if (id === 'past-drops') { setPastAudit(true); setAuditOpen(true); return; }
    setPastAudit(false);
    const tab = tabIds.includes(id) ? null : tabForQuestion(goal, id);
    if (tab) onSection(tab);
    setSelectedId(id);
    dispatch({ type: 'go', step: id });
  };
  const title = level === 'pro' ? STEP_TITLE[goal](ticker) : goal === 'trade' ? `Is ${ticker} a good buy for the next few weeks?` : STEP_TITLE[goal](ticker);
  const crumb = ['Decide', title];
  const peerDependent = goal !== 'trade' && peersLoading;

  const onSave = async (notes: { bull_case: string; bear_case: string; sell_condition: string }) => {
    if (!user) { setAuthOpen(true); return; }
    if (!state.choice) return;
    if (buying(state.choice) && goal !== 'hold') {
      const on = (k: string) => rulesState.settings[k]?.enabled;
      if (on('exit_first') && goal !== 'trade' && !notes.sell_condition.trim() && !decision.data?.sell_condition) { toast.error('Your rule: write a sell condition in "Notes & setup" before saving Buy.'); return; }
      if (on('no_add_loser') && base.heldBelowCost && !notes.bull_case.trim() && !notes.bear_case.trim()) { toast.error(`Your rule: you hold ${ticker} below cost. Add a note before saving Buy.`); return; }
      if (blockers.length) { toast.error(`Buy blocked by: ${blockers.join(', ')}`); return; }
    }
    try {
      const row = await save.mutateAsync({
        goal, decision: state.choice ?? 'watch', amount: amount || 1000, limit, price: livePrice, nextEarnings: earnings.data?.report_date ?? null, notes,
        reasons: questions.map(q => ({ id: q.id, question: q.title, short: q.short, status: q.status, reviewed: state.reviewed.includes(q.id) })),
        ...(goal === 'trade' && tradePlan.prices ? { tradePlan: { ...tradePlan.prices, shares: tradePlan.shares }, withTrend } : {}),
      });
      dispatch({ type: 'saved', id: row.id });
      setDecisionEditing(false);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); }
  };

  const answerNode = (a: typeof q) => resolved.barsLoading || (peerDependent && ['business', 'price', 'growth', 'reason'].includes(a.id))
    ? <div key={a.id} className="space-y-3" aria-busy="true"><p className="text-sm text-muted-foreground">{resolved.barsLoading ? 'Loading price history…' : 'Gathering sector peers…'}</p><Skeleton className="h-8" /><Skeleton className="h-24" /></div>
    : <CompactAnswer key={a.id} eyebrow q={a} ticker={ticker} pro={level === 'pro'}
      onAudit={() => { setPastAudit(false); setSelectedId(a.id); setAuditOpen(true); }} onAccount={() => { setEditing(true); setAuditOpen(false); }} accountMissing={!setup.accountSize && a.id === 'loss'}
      onTab={tab => { setAuditOpen(false); onSection(tab); }}
      learn={goal === 'learn'} guess={state.guesses[a.id]}
      onGuess={i => { dispatch({ type: 'guess', id: a.id, option: i }); void saveGuesses({ ...state.guesses, [a.id]: i }, Math.max(0, questions.findIndex(x => x.id === a.id))); }}
      drawdown={ctx.drawdown} bars={bars} amount={amount} />;
  const panel = <div className="space-y-3">{tabQuestions.map(answerNode)}</div>;
  const decisionArea = <div className="pt-3">
    {state.savedId && state.choice && !decisionEditing
      ? <><SavedStep inline pro={level === 'pro'} goal={goal} ticker={ticker} crumb={crumb} choice={state.choice} recheckAt={recheckDate(earnings.data?.report_date)} price={livePrice} reasonCount={questions.length}
          onEdit={() => setDecisionEditing(true)} autoFocus={false} /><Button variant="link" className="h-auto p-0 text-xs" onClick={() => setEditing(true)}>Edit setup</Button></>
      : <SummaryStep inline pro={level === 'pro'} goal={goal} ticker={ticker} crumb={crumb} title={`Your call on ${ticker}`} questions={questions} reviewed={state.reviewed} disagree={disagree} choice={state.choice}
          onChoose={c => { setDecisionEditing(true); dispatch({ type: 'choose', choice: c }); }} onGo={go} onSave={onSave} saving={save.isPending}
          saveLabel={buying(state.choice) && blockers.length ? `Buy blocked by ${blockers.length} rule${blockers.length > 1 ? 's' : ''} · review rules` : goal !== 'trade' ? undefined : state.choice === 'take' || state.choice === 'buy' ? 'Save plan & set 4 alerts' : state.choice === 'watch' ? tradePlan.prices ? `Watch & alert me at ${usd(tradePlan.prices.entry, 2)}` : 'Watch & set alerts' : 'Save decision'}
          saveBlocked={(buying(state.choice) && blockers.length > 0) || goal === 'trade' && state.choice !== 'pass' && (!tradePlan.prices || !!storedPlan.error || storedPlan.loading || ((state.choice === 'take' || state.choice === 'buy') && (!tradePlan.shares || tradePlan.shares < 1)))}
          alertLine={buying(state.choice) && blockers.length ? `Blocked by your ${blockers.join(', ').toLowerCase()}. Watch and Pass still save.` : goal !== 'trade' ? undefined : state.choice === 'pass' ? 'Saving replaces your active alerts for this ticker.' : !tradePlan.prices ? '— · Not available yet' : `${state.choice === 'take' || state.choice === 'buy' ? `Alerts when it reaches ${usd(tradePlan.prices.entry,2)} (buy), ${usd(tradePlan.prices.stop,2)} (sell-if), ${usd(tradePlan.prices.target,2)} (take profit), and when the price starts rising` : `Alerts at ${usd(tradePlan.prices.entry,2)} (buy) and when the price starts rising`}${(state.choice === 'take' || state.choice === 'buy') && !tradePlan.shares ? '. Add account size to save Buy.' : ''}`}
          onBack={() => {}} backLabel={null} autoFocus={false} onSetup={() => setEditing(true)} />}
  </div>;

  const since = holding?.since ?? decision.data?.created_at?.slice(0, 10) ?? null;
  const auditAnswer = (id: string) => { go(id); setPastAudit(false); setAuditOpen(true); };
  const sectorLabel = sectorEtf(peerSector)?.label ?? peerSector ?? 'Sector';
  const rulesBox = (mode: 'own' | 'trade', showSolver = true) => <RulesBox ticker={ticker} mode={mode} rows={ruleRows} solved={solved} rules={rulesState} account={mode === 'trade' ? tradeAccount : base.account} onEdit={() => setRulesOpen(true)} showSolver={showSolver} />;
  const limitsNode = goal === 'own' || goal === 'learn'
    ? <div className="space-y-2"><p className="text-xs text-muted-foreground">{usd(amount)} to invest{setup.amountDefault && ownSolved?.max ? ' (most your rules allow)' : ''} · {limit}% drop limit · <button type="button" className="text-cta hover:underline" onClick={() => setEditing(true)}>Edit amount</button></p>
        {ownSolved || base.account ? rulesBox('own') : <><p className="text-xs text-muted-foreground">— · Can't check yet: add holdings with share counts or your account size.</p>{rulesBox('own', false)}</>}</div>
    : goal === 'hold' && holding
      ? (() => { const b = positionBox({ shares: holding.shares, costPerShare: holding.costPerShare, price: livePrice, heldWeight, limit, sellCondition: decision.data?.sell_condition ?? null });
          return <><LimitsBox title="Your position" subtitle={`From your holdings${holding.since ? ` · since ${shortDate(holding.since)}` : ''} · ${limit}% drop limit`} tiles={b.tiles} rules={b.rules.slice(0, 2)} onAudit={auditAnswer} onEdit={() => setRulesOpen(true)} />{rulesBox('own', false)}</>; })()
      : null;
  const planBox = goal === 'trade' ? storedPlan.loading ? <Skeleton className="h-48" /> : <TradePlanBox plan={tradePlan} rules={setup.tradeRules} account={tradeAccount} level={level} trend={questions[0]} earnings={ctx.nextEarnings}
    onChange={storedPlan.change} onReset={() => { if (tradePlan.suggested) storedPlan.change(tradePlan.suggested); }} onEditRules={() => setRulesOpen(true)}
    onAccount={() => setEditing(true)} onAudit={() => { go('loss'); setAuditOpen(true); }} saving={storedPlan.saving} error={storedPlan.error}>{rulesBox('trade')}<TradeRecordBox ticker={ticker} withTrend={withTrend} pro={level === 'pro'} /></TradePlanBox> : null;
  const rulesKnown = !!user && ruleRows.filter(r => r.enabled).every(r => r.result !== 'unknown');
  const rulesSummary = blockers.length ? `Buying is blocked by ${blockers.length} of your rules` : rulesKnown ? 'This amount fits within your checked limits' : 'Some of your limits cannot be checked yet';
  const businessAnswer = buildQuestions('own', ctx).find(a => a.id === 'business');
  const health = peerHealth(business.data?.years[business.data.years.length - 1]?.values ?? {}, business.data?.peer ?? {});
  const businessNotes = business.data?.available ? shortBusinessNotes(business.data.years) : [];
  const pastSummary = `${pastQuestion.tiles[0]?.value ?? '0'} similar days · typical 20-day move ${pastQuestion.tiles[1]?.value ?? 'unavailable'}`;
  const deeperRow = (title: string, summary: string, content: ReactNode) => <details key={`${mode}:${title}`} open={simple ? undefined : true} className="rounded-2xl bg-secondary/25 p-4">
    <summary className={cn('cursor-pointer rounded-md', FOCUS)}><span className="text-sm font-semibold">{title}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{summary}</span></summary>
    <div className="mt-4 space-y-4">{content}</div>
  </details>;
  return (
    <div ref={overviewRef} className="mx-auto max-w-[1200px] space-y-4">
      <ShortVersion input={{ return3m: metrics.return_3m.value, return1y: metrics.return_1y.value, businessAnswer: businessAnswer?.quality === 'none' ? null : businessAnswer?.answer ?? null, businessStatus: businessAnswer?.status ?? 'unknown', businessNotes, signedIn: !!user, blockers: blockers.length, rulesKnown, worstDropPct: metrics.max_drawdown_1y.value }} />
      <div className="grid grid-cols-1 gap-4 lg:h-[720px] lg:grid-cols-12 lg:gap-6">
        <TabEvidenceContext.Provider value={publishEvidence}>
        <div className={cn(CARD, 'order-1 flex min-w-0 flex-col !p-3 md:!p-4 lg:col-span-7 lg:min-h-0')}>
          <div role="tablist" aria-label="Stock sections" className="stock-section-tabs mb-2 grid shrink-0 grid-cols-5 gap-1 border-b border-border pb-2">
            {SECTION_TABS.map(t => <Button key={t.id} variant="ghost" type="button" role="tab" aria-label={t.label} aria-selected={sec === t.id} onClick={() => { setAuditOpen(false); onSection(t.id); }}
              className={cn('stock-section-tab h-12 min-w-0 flex-row flex-nowrap items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-md border px-1.5 py-1 text-xs font-semibold leading-4 sm:text-sm', STOCK_TAB_CLASS[t.id], FOCUS)}><t.icon className="stock-tab-icon" aria-hidden="true" /><span className="stock-tab-dot" aria-hidden="true" />{'short' in t ? <><span className="stock-tab-label-full">{t.label}</span><span className="stock-tab-label-short" aria-hidden="true">{t.short}</span></> : <span>{t.label}</span>}</Button>)}
            <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" type="button" role="tab" aria-selected={MORE_TABS.some(t => t.id === sec)}
              className={cn('stock-section-tab stock-section-more h-12 min-w-0 flex-row flex-nowrap items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-md border px-1.5 py-1 text-xs font-semibold leading-4 sm:text-sm', FOCUS)}>
              <MoreHorizontal className="stock-tab-icon" aria-hidden="true" /><span className="stock-tab-dot" aria-hidden="true" /><span>{MORE_TABS.find(t => t.id === sec)?.label ?? 'More'} ▾</span></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start">{MORE_TABS.map(t => <DropdownMenuItem key={t.id} onSelect={() => { setAuditOpen(false); onSection(t.id); }}>{t.label}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {auditOpen && !isMobile && auditQuestion
            ? <AuditView ticker={ticker} q={auditQuestion} questions={auditQuestions} onAnswer={go} onClose={() => setAuditOpen(false)} onAuth={() => setAuthOpen(true)} />
            : sec === 'business' ? <BusinessTab ticker={ticker} pro={level === 'pro'} />
            : sec === 'themes' ? <ThemesTab ticker={ticker} />
            : sec === 'impact' ? <PortfolioImpactTab limits={{ sector: (rulesState.settings.sector_limit?.value ?? 25) / 100, industry: (rulesState.settings.industry_limit?.value ?? 15) / 100, single: (rulesState.settings.one_stock?.value ?? 10) / 100 }} split={{ account: base.account, tradingPct: rulesState.tradingPct }} ticker={ticker} sector={peerSector} fit={fitQ.fit ?? null} onAuth={() => setAuthOpen(true)}
                addValue={goal === 'trade' ? (tradePlan.shares != null && tradePlan.prices ? tradePlan.shares * tradePlan.prices.entry : null) : amount} addLabel={goal === 'trade' ? 'your trade plan' : 'amount to invest'} />
            : sec !== 'overview' && renderSection ? <div className="min-h-[480px]">{renderSection(sec)}</div>
            : <><div className={cn("flex flex-col", goal === "trade" ? "min-h-[460px] flex-[1_0_auto]" : "min-h-[420px] flex-1")}><PriceStrip bare ticker={ticker} sector={peerSector} bars={bars} goal={goal} since={goal === 'hold' ? since : null} metrics={metrics} dayLow={dayLow} dayHigh={dayHigh} price={livePrice} loading={resolved.barsLoading} error={resolved.barsError}
                simple={simple} healthText={health.text}
                level={level} tradePrices={goal === 'trade' && !storedPlan.loading && !storedPlan.error ? tradePlan.prices : null} floor={tradePlan.floor} onPlanChange={storedPlan.change} /></div>
              </>}
          </div>
        </div>
        </TabEvidenceContext.Provider>
        <section className="order-2 flex min-w-0 flex-col rounded-2xl border border-border bg-card p-3 md:p-4 lg:col-span-5 lg:min-h-0 lg:overflow-y-auto" aria-label="Stock answers and decision">
          <div className="order-1 shrink-0">
            {goal === 'hold' && since && <p className="mb-3 rounded-xl border border-cta/40 bg-cta/10 px-3 py-2 text-sm text-foreground">You bought {ticker} on {shortDate(since)}{holding?.costPerShare ? ` at ${usd(holding.costPerShare, 2)}` : ''}. Here's what to review.</p>}
            <h2 className="sr-only">{title}</h2>
          </div>
          <div ref={panelRef} id="selected-answer" aria-label="Answer for this tab" className="order-2 pb-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1" aria-live="polite">
            {panel}
            <TabTakeaways section={sec} items={takeaways} questions={tabQuestions} onSelect={go} />
            {!simple && <div className="mt-3">{goal === 'trade' ? planBox : limitsNode}</div>}
          </div>
          {simple && <div className="order-3 mt-3 rounded-xl bg-warning/10 p-3">
            <p className="text-xs leading-5">{rulesSummary} · <button type="button" aria-expanded={inlineRules} className={cn('text-cta hover:underline', FOCUS)} onClick={() => setInlineRules(v => !v)}>Review rules</button></p>
            {inlineRules && <div className="mt-3">{goal === 'trade' ? planBox : limitsNode ?? rulesBox('own', false)}</div>}
          </div>}
          <div className="order-4 shrink-0">{decisionArea}</div>
        </section>
      </div>
      <section aria-label="Dig deeper" className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Dig deeper</h2>
        {deeperRow('What happened after past drops like this?', resolved.barsLoading ? 'Loading price history…' : pastSummary,
          <><PastDropsPanel q={pastQuestion} pro={level === 'pro'} onAudit={() => { setPastAudit(true); setAuditOpen(true); }} /><p className="text-xs text-muted-foreground">Pattern check: {studies.setup?.edge.verdict ?? 'not enough data'}. Historical results are not a forecast.</p></>)}
        {deeperRow('Your rules', rulesSummary, goal === 'trade' ? planBox : limitsNode ?? rulesBox('own', false))}
        {deeperRow('Compared with alternatives', 'Same questions, side by side with similar stocks', goal === 'trade'
          ? <TradeComparison ctx={ctx} sector={peerSector} open={compareOpen} onOpenChange={setCompareOpen} />
          : <p className="text-sm text-muted-foreground">Side-by-side comparisons are available for the Trade goal. For this goal, open another stock and review the same questions.</p>)}
      </section>
      <Dialog open={editing} onOpenChange={setEditing}><DialogContent className="max-h-[90dvh] max-w-[720px] overflow-y-auto">
        <DialogTitle className="sr-only">Edit setup</DialogTitle><DialogDescription className="sr-only">Goal, amount, drop limit and account size</DialogDescription>
        <SetupPanel ticker={ticker} goal={goal} holds={setup.holds} amount={amount} limit={limit} accountSize={setup.accountSize} onChange={setup.onSetup} onGoal={g => { if (g !== goal) setup.setGoal(g); }} onDone={() => setEditing(false)} />
      </DialogContent></Dialog>
      {isMobile && <Sheet open={auditOpen} onOpenChange={setAuditOpen}><SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto p-4 pb-8">
        <SheetTitle className="sr-only">Check the math</SheetTitle><SheetDescription className="sr-only">Inputs, calculations, sources and timestamps for this answer</SheetDescription>
        {auditQuestion && <AuditView ticker={ticker} q={auditQuestion} questions={auditQuestions} onAnswer={go} onClose={() => setAuditOpen(false)} onAuth={() => { setAuditOpen(false); setAuthOpen(true); }} />}
      </SheetContent></Sheet>}
      <SourcesTable questions={auditQuestions} extra={[...market.sources, ...(quoteInputs ?? []), ...(['return_3m', 'return_1y', 'sma50'] as const).flatMap(id => metrics[id].auditSteps ?? []), { label: 'Chart candles and volume', value: `${bars.length} daily bars`, kind: 'provider', source: 'Polygon.io', asOf: bars[bars.length - 1]?.date }, ...(() => { const n = filterBadBars(bars).ignored.length; return n ? [{ label: 'Chart bad-bar filter', value: `${n} bad price bar${n > 1 ? 's' : ''} ignored (high or low more than 3× the median daily range from the close)`, kind: 'calculated' as const, source: 'Chart display only', asOf: bars[bars.length - 1]?.date }] : []; })()]} />
      <p className="text-right text-xs text-muted-foreground">Your call. We show the evidence and your rules; we don't recommend.</p>
      <EditRulesDialog open={rulesOpen} onOpenChange={setRulesOpen} rules={rulesState} account={base.account ?? setup.accountSize} onSave={setup.saveRules} />
      <AuthGateDialog open={authOpen} onOpenChange={setAuthOpen} title="Sign in to save your decision" />
    </div>
  );
}

/** For "Own for years", compare business answers with the 6-month price trend. */
function longVsTrend(c: QuestionContext) {
  const m = c.metrics.momentum_6m.value;
  return m == null ? null : m > 10 ? 'good' as const : m < -10 ? 'bad' as const : 'mixed' as const;
}

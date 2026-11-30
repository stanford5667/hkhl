import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { useExperienceLevel } from '@/hooks/useExperienceLevel';
import { usePortfolioFit } from '@/hooks/usePortfolioFit';
import { useResolvedMetrics } from '@/hooks/useResolvedMetrics';
import { useDecisionFlow } from '@/hooks/useDecisionFlow';
import { useHolding, useLatestDecision, useNextEarnings, usePagePreferences, useSaveDecision, useSaveGuesses, useStockGoal } from '@/hooks/useStockDecision';
import { ExperienceLevelToggle } from '@/components/education/ExperienceLevelToggle';
import { AuthGateDialog } from '@/components/auth/AuthGateDialog';
import { Skeleton } from '@/components/ui/skeleton';
import { scoreFactor, ownHistoryAveragePe } from '@/lib/evaluation/scoreFactors';
import { buildQuestions, evidenceDisagrees, type QuestionContext } from '@/lib/decision/questionSets';
import { dropStudy, drawdownPath, lastMonths, similarSetupStudy } from '@/lib/decision/priceStats';
import { edgeCheckAll } from '@/lib/decision/edgeCheck';
import { FINAL_LABEL, LAST_NEXT, STEP_TITLE, DECISIONS, recheckDate, type Goal } from '@/lib/decision/goals';
import { nextStep, prevStep, SAVED, SETUP, SUMMARY } from '@/lib/decision/flow';
import { shortDate, usd } from '@/lib/decision/format';
import { toast } from 'sonner';
import { PriceStrip } from './PriceStrip';
import { StepList, MobileStepBar } from './StepList';
import { SetupStep } from './SetupStep';
import { QuestionStep } from './QuestionStep';
import { SummaryStep } from './SummaryStep';
import { SavedStep } from './SavedStep';
import { CARD } from './ui';

interface Props {
  ticker: string; sector?: string | null; price: number | null; dayLow?: number | null; dayHigh?: number | null; onTab: (tab: string) => void;
}

const FOOTER_TABS = [
  { id: 'financials', label: 'Financials' }, { id: 'news', label: 'News' }, { id: 'sec', label: 'Filings' },
  { id: 'backtest', label: 'Backtest' }, { id: 'quant-lab', label: 'Trading Lab' },
];

/** One-screen guided decision flow for stocks: price strip, step list, one step at a time. */
export function DecisionOverview(props: Props) {
  const { goal, ready } = useStockGoal(props.ticker);
  const r = useResolvedMetrics(props.ticker);
  if (!ready || r.barsLoading) {
    return <div className="mx-auto max-w-[1200px] space-y-4"><Skeleton className="h-[180px] rounded-2xl" /><Skeleton className="h-[560px] rounded-2xl" /></div>;
  }
  return <Flow key={`${props.ticker}:${goal}`} {...props} goal={goal} resolved={r} />;
}

function Flow({ ticker, sector, price, dayLow, dayHigh, onTab, goal, resolved }: Props & { goal: Goal; resolved: ReturnType<typeof useResolvedMetrics> }) {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const { level, setLevel } = useExperienceLevel();
  const prefs = usePagePreferences();
  const [amount, setAmount] = useState(prefs.amount);
  const [limit, setLimit] = useState(prefs.limit);
  useEffect(() => { setLimit(prefs.limit); }, [prefs.limit]);
  const { metrics, peer, bars, peersLoading } = resolved;
  const peerSector = peer?.sector ?? sector ?? null;
  const fitQ = usePortfolioFit(ticker, peerSector);
  const { holding } = useHolding(ticker);
  const decision = useLatestDecision(ticker);
  const earnings = useNextEarnings(ticker);
  const save = useSaveDecision(ticker);
  const saveGuesses = useSaveGuesses(ticker);
  const [authOpen, setAuthOpen] = useState(false);
  const livePrice = price ?? bars[bars.length - 1]?.close ?? null;

  const studies = useMemo(() => {
    if (bars.length < 260) return { habit: null, setup: null };
    const drop = dropStudy(bars), setup = similarSetupStudy(bars);
    const [eh, es] = edgeCheckAll([drop, setup]);
    return { habit: { edge: eh, n: drop.n }, setup: { edge: es, n: setup.n, todayGap: setup.todayGap } };
  }, [bars]);

  const heldWeight = useMemo(() => {
    if (!holding?.shares || !livePrice) return null;
    const tv = holding.shares * livePrice;
    const others = fitQ.fit?.totalValue ?? (fitQ.holdings.filter(h => h.ticker !== ticker).length ? null : 0);
    return others == null ? null : tv / (others + tv);
  }, [holding, livePrice, fitQ.fit, fitQ.holdings, ticker]);

  const ctx: QuestionContext = {
    ticker, level, amount: amount || 1000, limit, metrics, peer,
    factors: { quality: scoreFactor('quality', peer), valuation: scoreFactor('valuation', peer), growth: scoreFactor('growth', peer) },
    ownPeAvg: ownHistoryAveragePe(peer?.peHistory), bars, drawdown: drawdownPath(lastMonths(bars, 12)), price: livePrice,
    fitState: !user ? 'guest' : fitQ.isLoading ? 'loading' : fitQ.fit ? 'ready' : 'empty', fit: fitQ.fit,
    holding, heldWeight,
    thesis: decision.data ? { bull_case: decision.data.bull_case, sell_condition: decision.data.sell_condition, created_at: decision.data.created_at, price_at_decision: decision.data.price_at_decision } : null,
    nextEarnings: earnings.data ?? null, habit: studies.habit, setup: studies.setup,
  };
  const questions = buildQuestions(goal, ctx);
  const hasSetup = goal !== 'hold';
  const { state, dispatch, order } = useDecisionFlow(ticker, goal, questions.map(q => q.id), hasSetup);
  const qIndex = questions.findIndex(q => q.id === state.step);
  const trendStatus = goal === 'trade' ? questions.find(q => q.id === 'trend')?.status ?? null : null;
  const disagree = goal === 'trade' || goal === 'own' ? evidenceDisagrees(questions, trendStatus ?? longVsTrend(ctx)) : null;
  const labelOf = (step: string | null) => (!step ? null : step === SETUP ? 'Setup' : step === SUMMARY ? FINAL_LABEL[goal] : questions.find(q => q.id === step)?.title ?? null);
  const go = (s: string | null) => s && dispatch({ type: 'go', step: s });
  const savedChoice = state.savedId ? state.choice : null;
  const peerDependent = goal !== 'trade' && peersLoading;

  const setup = (p: { amount?: number; limit?: number }) => {
    if (p.amount != null) setAmount(p.amount);
    if (p.limit != null) setLimit(p.limit);
    void prefs.save({ setup_amount_usd: p.amount ?? amount, drop_limit_pct: p.limit ?? limit });
  };

  const onSave = async (notes: { bull_case: string; bear_case: string; sell_condition: string }) => {
    if (!user) { setAuthOpen(true); return; }
    try {
      const row = await save.mutateAsync({
        goal, decision: state.choice!, amount: amount || 1000, limit, price: livePrice, nextEarnings: earnings.data ?? null, notes,
        reasons: questions.map(q => ({ id: q.id, question: q.title, short: q.short, status: q.status, reviewed: state.reviewed.includes(q.id) })),
      });
      dispatch({ type: 'saved', id: row.id });
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); }
  };

  const stepProps = {
    title: STEP_TITLE[goal](ticker), questions, state, hasSetup, amount: amount || 1000, limit, finalLabel: FINAL_LABEL[goal],
    savedLabel: savedChoice ? DECISIONS[goal].find(d => d.id === savedChoice)?.label ?? null : null, onGo: (s: string) => go(s),
  };

  const content = (() => {
    if (state.step === SETUP) return <SetupStep amount={amount} limit={limit} onChange={setup} onStart={() => go(nextStep(order, SETUP))} />;
    if (state.step === SAVED && state.choice) {
      return <SavedStep goal={goal} ticker={ticker} choice={state.choice} recheckAt={recheckDate(earnings.data ?? null)} price={livePrice}
        amount={amount || 1000} limit={limit} reasonCount={questions.length} onEdit={() => dispatch({ type: 'edit' })} />;
    }
    if (state.step === SUMMARY || state.step === SAVED) {
      return <SummaryStep goal={goal} questions={questions} reviewed={state.reviewed} disagree={disagree} choice={state.choice}
        onChoose={c => dispatch({ type: 'choose', choice: c })} onGo={go} onSave={onSave} saving={save.isPending}
        onBack={() => go(prevStep(order, SUMMARY))} backLabel={labelOf(prevStep(order, SUMMARY))} />;
    }
    if (qIndex < 0) return null;
    if (peerDependent && ['business', 'price', 'growth', 'reason'].includes(state.step)) {
      return <div className="space-y-3" aria-busy="true"><p className="text-sm text-muted-foreground">Gathering sector peers… the first visit to a sector can take up to a minute.</p><Skeleton className="h-8 w-3/4" /><Skeleton className="h-20" /><Skeleton className="h-24" /></div>;
    }
    const q = questions[qIndex];
    const next = nextStep(order, q.id);
    return <QuestionStep key={q.id} q={q} index={qIndex} total={questions.length}
      prevLabel={labelOf(prevStep(order, q.id))} nextLabel={next === SUMMARY ? LAST_NEXT[goal] : `Next: ${labelOf(next)}`}
      onPrev={() => go(prevStep(order, q.id))} onNext={() => go(next)} onTab={onTab}
      learn={goal === 'learn'} guess={state.guesses[q.id]}
      onGuess={i => { dispatch({ type: 'guess', id: q.id, option: i }); void saveGuesses({ ...state.guesses, [q.id]: i }, qIndex); }}
      drawdown={ctx.drawdown} bars={bars} amount={amount || 1000} />;
  })();

  const since = holding?.since ?? decision.data?.created_at?.slice(0, 10) ?? null;
  return (
    <div className="mx-auto max-w-[1200px] space-y-4">
      {goal === 'hold' && since && (
        <p className="rounded-xl border border-cta/40 bg-cta/10 px-4 py-2 text-sm text-foreground">
          You bought {ticker} on {shortDate(since)}{holding?.costPerShare ? ` at ${usd(holding.costPerShare, 2)}` : ''}. Here's what to review.
        </p>
      )}
      <PriceStrip bars={bars} goal={goal} since={goal === 'hold' ? since : null} metrics={metrics} dayLow={dayLow} dayHigh={dayHigh} />
      {isMobile && <div className="space-y-2"><MobileStepBar {...stepProps} order={order} /><ExperienceLevelToggle value={level} onChange={setLevel} /></div>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-6">
        {!isMobile && (
          <aside className={`${CARD} md:col-span-4 flex flex-col`}>
            <StepList {...stepProps} />
            <div className="mt-auto pt-4"><ExperienceLevelToggle value={level} onChange={setLevel} /></div>
          </aside>
        )}
        <section className={`${CARD} md:col-span-8 flex min-h-[560px] flex-col`} aria-live="polite">{content}</section>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <nav aria-label="More data" className="flex flex-wrap gap-3">
          {FOOTER_TABS.map(t => <button key={t.id} type="button" onClick={() => onTab(t.id)} className="hover:text-foreground hover:underline">{t.label}</button>)}
        </nav>
        <span>Educational, not investment advice</span>
      </footer>
      <AuthGateDialog open={authOpen} onOpenChange={setAuthOpen} title="Sign in to save your decision" />
    </div>
  );
}

/** For "Own for years", compare business answers with the 6-month price trend. */
function longVsTrend(c: QuestionContext) {
  const m = c.metrics.momentum_6m.value;
  return m == null ? null : m > 10 ? 'good' as const : m < -10 ? 'bad' as const : 'mixed' as const;
}

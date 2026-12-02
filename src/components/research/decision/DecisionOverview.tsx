import type { AuditInput } from '@/lib/decision/provenance';
import { useEffect, useMemo, useRef, useState } from 'react';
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
import { FINAL_LABEL, STEP_HELPER, STEP_TITLE, DECISIONS, recheckDate, setupSummary, type Goal } from '@/lib/decision/goals';
import { nextStep, prevStep, SAVED, SUMMARY } from '@/lib/decision/flow';
import { shortDate, usd } from '@/lib/decision/format';
import { toast } from 'sonner';
import { PriceStrip } from './PriceStrip';
import { StepList, MobileStepBar } from './StepList';
import { SetupPanel } from './SetupPanel';
import { QuestionStep } from './QuestionStep';
import { SummaryStep } from './SummaryStep';
import { SavedStep } from './SavedStep';
import { AuditView, SourcesTable } from './AuditView';
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { CARD } from './ui';

interface Props {
  quoteInputs?: AuditInput[];
  ticker: string; sector?: string | null; price: number | null; dayLow?: number | null; dayHigh?: number | null; onTab: (tab: string) => void;
}

/** Decide tab: candlestick chart, then step list (4 cols) + current step (8 cols). Opens on Question 1 with default setup. */
export function DecisionOverview(props: Props) {
  const { goal, setGoal, holds, ready } = useStockGoal(props.ticker);
  const r = useResolvedMetrics(props.ticker);
  const prefs = usePagePreferences();
  const [amount, setAmount] = useState<number | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  if (!ready || prefs.isLoading) {
    return <div className="mx-auto max-w-[1200px] space-y-4"><Skeleton className="h-[340px] rounded-2xl" /><Skeleton className="h-[560px] rounded-2xl" /></div>;
  }
  const setup = {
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
  accountSize: number | null; settingsUpdatedAt: string | null; amountDefault: boolean; limitDefault: boolean;
  amount: number; limit: number; editing: boolean; setEditing: (v: boolean) => void; setGoal: (g: Goal) => void; holds: boolean;
  onSetup: (p: { amount?: number; limit?: number; accountSize?: number | null }) => void;
}

function Flow({ quoteInputs, ticker, sector, price, dayLow, dayHigh, onTab, goal, resolved, setup }: Props & { goal: Goal; resolved: ReturnType<typeof useResolvedMetrics>; setup: Setup }) {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const { level, setLevel } = useExperienceLevel();
  const { amount, limit, editing, setEditing } = setup;
  const navigated = useRef(false);
  const { metrics, peer, bars, peersLoading } = resolved;
  const peerSector = peer?.sector ?? sector ?? null;
  const fitQ = usePortfolioFit(ticker, peerSector);
  const { holding } = useHolding(ticker);
  const decision = useLatestDecision(ticker);
  const earnings = useNextEarnings(ticker);
  const save = useSaveDecision(ticker);
  const saveGuesses = useSaveGuesses(ticker);
  const [authOpen, setAuthOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditId, setAuditId] = useState<string | null>(null);
  const overviewRef = useRef<HTMLDivElement>(null);
  const livePrice = bars[bars.length - 1]?.close ?? null;
  const computedAt = useMemo(() => new Date().toISOString(), [bars, metrics, amount, limit, setup.accountSize, decision.data, earnings.data, fitQ.fit]);

  const studies = useMemo(() => {
    if (bars.length < 260) return { habit: null, setup: null };
    const drop = dropStudy(bars), setup = similarSetupStudy(bars);
    const [eh, es] = edgeCheckAll([drop, setup]);
    return { habit: { edge: eh, counts: drop, n: drop.n }, setup: { edge: es, counts: setup, n: setup.n, todayGap: setup.todayGap } };
  }, [bars]);

  const heldWeight = useMemo(() => {
    if (!holding?.shares || !livePrice) return null;
    const tv = holding.shares * livePrice;
    const others = fitQ.fit?.totalValue ?? (fitQ.holdings.filter(h => h.ticker !== ticker).length ? null : 0);
    return others == null ? null : tv / (others + tv);
  }, [holding, livePrice, fitQ.fit, fitQ.holdings, ticker]);

  const ctx: QuestionContext = {
    ticker, level, amount, limit, metrics, peer, computedAt, accountSize: setup.accountSize, settingsUpdatedAt: setup.settingsUpdatedAt, amountDefault: setup.amountDefault, limitDefault: setup.limitDefault,
    factors: { quality: scoreFactor('quality', peer), valuation: scoreFactor('valuation', peer), growth: scoreFactor('growth', peer) },
    ownPeAvg: ownHistoryAveragePe(peer?.peHistory), bars, drawdown: drawdownPath(lastMonths(bars, 12)), price: livePrice,
    fitState: !user ? 'guest' : fitQ.isLoading ? 'loading' : fitQ.fit ? 'ready' : 'empty', fit: fitQ.fit,
    holding, heldWeight,
    thesis: decision.data ? { bull_case: decision.data.bull_case, sell_condition: decision.data.sell_condition, created_at: decision.data.created_at, price_at_decision: decision.data.price_at_decision } : null,
    nextEarnings: earnings.data?.data_source ? earnings.data.report_date : null, earningsAudit: { source: earnings.data?.data_source ?? null, fetchedAt: earnings.data?.source_fetched_at ?? null, confirmed: earnings.data?.date_confirmed ?? null }, habit: studies.habit, setup: studies.setup,
  };
  const questions = buildQuestions(goal, ctx);
  const { state, dispatch, order } = useDecisionFlow(ticker, goal, questions.map(q => q.id));
  const auditQuestion = questions.find(q => q.id === state.step) ?? questions.find(q => q.id === auditId) ?? questions[0];
  useEffect(() => {
    if (auditOpen && !isMobile) overviewRef.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0 });
  }, [auditOpen, isMobile, state.step]);
  const qIndex = questions.findIndex(q => q.id === state.step);
  const trendStatus = goal === 'trade' ? questions.find(q => q.id === 'trend')?.status ?? null : null;
  const disagree = goal === 'trade' || goal === 'own' ? evidenceDisagrees(questions, trendStatus ?? longVsTrend(ctx)) : null;
  const labelOf = (step: string | null) => (!step ? null : step === SUMMARY ? FINAL_LABEL[goal] : questions.find(q => q.id === step)?.title ?? null);
  const go = (s: string | null) => { if (!s) return; navigated.current = true; setEditing(false); dispatch({ type: 'go', step: s }); };
  const title = STEP_TITLE[goal](ticker);
  const crumb = ['Decide', title];
  const savedChoice = state.savedId ? state.choice : null;
  const peerDependent = goal !== 'trade' && peersLoading;

  const onSave = async (notes: { bull_case: string; bear_case: string; sell_condition: string }) => {
    if (!user) { setAuthOpen(true); return; }
    if (!state.choice) return;
    try {
      const row = await save.mutateAsync({
        goal, decision: state.choice ?? 'watch', amount: amount || 1000, limit, price: livePrice, nextEarnings: earnings.data?.report_date ?? null, notes,
        reasons: questions.map(q => ({ id: q.id, question: q.title, short: q.short, status: q.status, reviewed: state.reviewed.includes(q.id) })),
      });
      dispatch({ type: 'saved', id: row.id });
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); }
  };

  const stepProps = {
    title, helper: STEP_HELPER[goal], questions, state, setupLine: setupSummary(goal, amount, limit), editing, finalLabel: FINAL_LABEL[goal],
    savedLabel: savedChoice ? DECISIONS[goal].find(d => d.id === savedChoice)?.label ?? null : null, onGo: (s: string) => go(s),
    onEdit: () => { navigated.current = true; setEditing(!editing); },
  };
  const af = navigated.current;

  const content = (() => {
    if (editing) {
      return <SetupPanel ticker={ticker} goal={goal} holds={setup.holds} amount={amount} limit={limit} accountSize={setup.accountSize} onChange={setup.onSetup}
        onGoal={g => { if (g !== goal) setup.setGoal(g); }} onDone={() => setEditing(false)} />;
    }
    if (state.step === SAVED && state.choice) {
      return <SavedStep key="saved" goal={goal} ticker={ticker} crumb={[...crumb, FINAL_LABEL[goal]]} choice={state.choice} recheckAt={recheckDate(earnings.data?.report_date ?? null)} price={livePrice}
        reasonCount={questions.length} onEdit={() => { navigated.current = true; dispatch({ type: 'edit' }); }} autoFocus={af} />;
    }
    if (state.step === SUMMARY || state.step === SAVED) {
      return <SummaryStep key="summary" goal={goal} ticker={ticker} crumb={[...crumb, FINAL_LABEL[goal]]} title={`Your call on ${ticker}`} questions={questions} reviewed={state.reviewed} disagree={disagree} choice={state.choice}
        onChoose={c => dispatch({ type: 'choose', choice: c })} onGo={go} onSave={onSave} saving={save.isPending}
        onBack={() => go(prevStep(order, SUMMARY))} backLabel={labelOf(prevStep(order, SUMMARY))} autoFocus={af} />;
    }
    if (qIndex < 0) return null;
    if (resolved.barsLoading || (peerDependent && ['business', 'price', 'growth', 'reason'].includes(state.step))) {
      return <div className="space-y-3" aria-busy="true"><p className="text-sm text-muted-foreground">{resolved.barsLoading ? 'Loading price history…' : 'Gathering sector peers… the first visit to a sector can take up to a minute.'}</p><Skeleton className="h-8 w-3/4" /><Skeleton className="h-20" /><Skeleton className="h-24" /></div>;
    }
    const q = questions[qIndex];
    const next = nextStep(order, q.id);
    return <QuestionStep key={q.id} q={q} index={qIndex} total={questions.length}
      prevLabel={labelOf(prevStep(order, q.id))} nextLabel={next === SUMMARY ? `Go to ${FINAL_LABEL[goal]} →` : `Next: ${labelOf(next)} →`}
      crumb={crumb} autoFocus={af}
      onAudit={() => { setAuditId(q.id); setAuditOpen(true); }} onAccount={() => { setEditing(true); setAuditOpen(false); }} accountMissing={!setup.accountSize && q.id === 'loss'}
      onPrev={() => go(prevStep(order, q.id))} onNext={() => go(next)} onTab={onTab}
      learn={goal === 'learn'} guess={state.guesses[q.id]}
      onGuess={i => { dispatch({ type: 'guess', id: q.id, option: i }); void saveGuesses({ ...state.guesses, [q.id]: i }, qIndex); }}
      drawdown={ctx.drawdown} bars={bars} amount={amount || 1000} />;
  })();

  const since = holding?.since ?? decision.data?.created_at?.slice(0, 10) ?? null;
  return (
    <div ref={overviewRef} className="mx-auto max-w-[1200px] space-y-4">
      {goal === 'hold' && since && (
        <p className="rounded-xl border border-cta/40 bg-cta/10 px-4 py-2 text-sm text-foreground">
          You bought {ticker} on {shortDate(since)}{holding?.costPerShare ? ` at ${usd(holding.costPerShare, 2)}` : ''}. Here's what to review.
        </p>
      )}
      {auditOpen && !isMobile && auditQuestion ? <div className={CARD}><AuditView ticker={ticker} q={auditQuestion} questions={questions} onAnswer={go} onClose={() => setAuditOpen(false)} onAuth={() => setAuthOpen(true)} /></div> : <PriceStrip bars={bars} goal={goal} since={goal === 'hold' ? since : null} metrics={metrics} dayLow={dayLow} dayHigh={dayHigh}
        price={livePrice} loading={resolved.barsLoading} error={resolved.barsError} />}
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
      {isMobile && <Sheet open={auditOpen} onOpenChange={setAuditOpen}><SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto p-4 pb-8">
        <SheetTitle className="sr-only">Check the math</SheetTitle><SheetDescription className="sr-only">Inputs, calculations, sources and timestamps for this answer</SheetDescription>
        {auditQuestion && <AuditView ticker={ticker} q={auditQuestion} questions={questions} onAnswer={go} onClose={() => setAuditOpen(false)} onAuth={() => { setAuditOpen(false); setAuthOpen(true); }} />}
      </SheetContent></Sheet>}
      <SourcesTable questions={questions} extra={[...(quoteInputs ?? []), ...(['return_3m', 'return_1y', 'sma50'] as const).flatMap(id => metrics[id].auditSteps ?? []), { label: 'Chart candles and volume', value: `${bars.length} daily bars`, kind: 'provider', source: 'Polygon.io', asOf: bars[bars.length - 1]?.date }]} />
      <p className="text-right text-xs text-muted-foreground">Your call. Asset Labs shows the evidence; it doesn't recommend.</p>
      <AuthGateDialog open={authOpen} onOpenChange={setAuthOpen} title="Sign in to save your decision" />
    </div>
  );
}

/** For "Own for years", compare business answers with the 6-month price trend. */
function longVsTrend(c: QuestionContext) {
  const m = c.metrics.momentum_6m.value;
  return m == null ? null : m > 10 ? 'good' as const : m < -10 ? 'bad' as const : 'mixed' as const;
}

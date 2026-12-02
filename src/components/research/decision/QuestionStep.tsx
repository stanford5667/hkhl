import { Button } from '@/components/ui/button';
import { SourceBadge, auditSourceLine } from './AuditView';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { ACADEMY_LESSONS } from '@/data/academyLinks';
import { QUALITY_LABEL, type QuestionView } from '@/lib/decision/questionSets';
import type { DrawdownPath, PriceBar } from '@/lib/decision/priceStats';
import { ComparisonBars } from './ComparisonBars';
import { ExplainerSwap, EXPLAINER_LINK } from './ExplainerSwap';
import { FOCUS, OUTLINE, PRIMARY, TILE } from './ui';
import { StepHeading } from './StepHeading';

interface Props {
  inline?: boolean;
  onAudit: () => void; onAccount: () => void; accountMissing: boolean;
  q: QuestionView; index: number; total: number; prevLabel: string | null; nextLabel: string; crumb: string[]; autoFocus: boolean;
  onPrev: () => void; onNext: () => void; onTab: (tab: string) => void;
  learn: boolean; guess: number | undefined; onGuess: (i: number) => void;
  drawdown: DrawdownPath | null; bars: PriceBar[]; amount: number;
}

export function QuestionStep(p: Props) {
  const { q } = p;
  const [explain, setExplain] = useState(false);
  const askFirst = p.learn && q.learn && p.guess == null;
  return (
    <article className={cn("flex flex-col", !p.inline && "h-full", p.inline && "[&_p]:leading-snug")} aria-labelledby={`q-${q.id}`}>
      {!p.inline && <StepHeading id={`q-${q.id}`} crumb={[...p.crumb, `Question ${p.index + 1} of ${p.total}`]} title={q.title} autoFocus={p.autoFocus}
        tag={<span className={cn('mt-1 w-[120px] shrink-0 rounded-full border px-2 py-0.5 text-center text-xs font-medium',
          q.quality === 'solid' ? 'border-success/50 text-success' : q.quality === 'thin' ? 'border-warning/60 text-warning' : 'border-border text-muted-foreground')}>
          {QUALITY_LABEL[q.quality]}
        </span>} />}
      {p.inline && <div className="flex flex-wrap items-center justify-between gap-2"><h3 id={`q-${q.id}`} className="text-lg font-semibold text-foreground">{q.title}</h3><span className={cn("text-xs font-medium", q.quality === "thin" ? "text-warning" : "text-muted-foreground")}>{QUALITY_LABEL[q.quality]}</span></div>}

      {askFirst ? (
        <div className="mt-6 space-y-3">
          <p className="text-xl font-semibold text-foreground">Your turn first: {q.title.replace(/\?$/, '')}?</p>
          <div role="radiogroup" aria-label="Your answer" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {q.learn?.options.map((o, i) => (
              <Button variant="outline" key={o} type="button" role="radio" aria-checked={false} onClick={() => p.onGuess(i)} className={cn(OUTLINE, 'h-auto min-h-12 whitespace-normal py-2')}>{o}</Button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {p.learn && q.learn && p.guess != null && (
            <p className="mt-3 rounded-xl bg-secondary/60 px-3 py-2 text-sm text-foreground">
              {q.quality === 'none' ? 'Not enough data to check your answer.' : p.guess === q.learn.correct
                ? `You said "${q.learn.options[p.guess]}". That matches the evidence.`
                : `You said "${q.learn.options[p.guess]}". The evidence points to "${q.learn.options[q.learn.correct]}".`}
            </p>
          )}
          <p className={cn("mt-3 font-semibold leading-snug text-foreground", p.inline ? "text-base" : "text-xl md:text-2xl")}>{q.short === '—' ? '— · Not available yet' : q.answer}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {q.tiles.map(t => (
              <div key={t.label} className={TILE}>
                <div className="text-xs text-muted-foreground">{t.label}</div>
                <div className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{t.value}</div>{t.value === '—' && <p className="text-xs text-muted-foreground">Not available yet</p>}{t.secondary && <p className="text-xs text-muted-foreground">{t.secondary}</p>}
              </div>
            ))}
          </div>
          <div className="mt-3">
            {explain && q.explainer
              ? <ExplainerSwap id={q.explainer} drawdown={p.drawdown} bars={p.bars} amount={p.amount} onBack={() => setExplain(false)} />
              : <>
                  <ComparisonBars bars={q.bars} caption={q.barsCaption} />
                  {q.explainer && <Button variant="outline" type="button" onClick={() => setExplain(true)} className={cn('mt-2 text-sm font-medium text-cta underline-offset-2 hover:underline', FOCUS)}>{EXPLAINER_LINK[q.explainer]} →</Button>}
                </>}
          </div>
          <p className="mt-3 text-sm text-foreground"><strong>What this means:</strong> {q.forDecision}</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Evidence: {q.evidence}</span>
            <span className="flex gap-3">
              {q.link && <Button variant="outline" type="button" onClick={() => q.link && p.onTab(q.link.tab)} className="text-cta hover:underline">{q.link.label} →</Button>}
              {q.lesson && <Link to={`/academy/lesson/${ACADEMY_LESSONS[q.lesson].id}`} className="text-cta hover:underline">Lesson: {ACADEMY_LESSONS[q.lesson].title}</Link>}
            </span>
          </div>
          <div className="mt-3 space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><SourceBadge kind={q.audit.steps.some(s => s.kind === 'calculated') ? 'calculated' : q.audit.steps.some(s => s.kind === 'provider') ? 'provider' : 'user'} /><span>{auditSourceLine(q.audit)}</span></div>
            <Button variant="outline" size="sm" onClick={p.onAudit}>Check the math ▸</Button>
            {p.accountMissing && <Button variant="link" className="h-auto whitespace-normal p-0 text-left text-xs" onClick={p.onAccount}>Add your account size to see this as % of your account</Button>}
          </div>
          {q.more && <Button variant="outline" type="button" onClick={() => q.more && p.onTab(q.more.tab)} className={cn('mt-3 self-start text-sm font-medium text-cta hover:underline', FOCUS)}>{q.more.label} →</Button>}
        </>
      )}

      {!p.inline && <footer className="sticky bottom-0 z-10 mt-auto flex border-t border-border md:border-t-0 items-center justify-between gap-3 bg-card pt-6 pb-1">
        {p.prevLabel ? <Button variant="outline" type="button" onClick={p.onPrev} className={cn(OUTLINE, 'max-w-[45%] truncate')}>← {p.prevLabel}</Button> : <span />}
        <Button variant="outline" type="button" onClick={p.onNext} disabled={!!askFirst} className={cn(PRIMARY, 'max-w-[60%] truncate')}>{p.nextLabel}</Button>
      </footer>}
    </article>
  );
}

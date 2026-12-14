import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ACADEMY_LESSONS } from '@/data/academyLinks';
import { QUALITY_LABEL, type QuestionView } from '@/lib/decision/questionSets';
import type { DrawdownPath, PriceBar } from '@/lib/decision/priceStats';
import { SourceBadge, auditSourceLine } from './AuditView';
import { ComparisonBars } from './ComparisonBars';
import { ExplainerSwap, EXPLAINER_LINK } from './ExplainerSwap';
import { FOCUS, OUTLINE, TILE } from './ui';

/** Plain-language source line for Standard/Learn; Pro keeps the provider names. */
export function plainSourceLine(q: QuestionView, ticker: string, pro: boolean): string {
  if (pro) return auditSourceLine(q.audit);
  const sec = q.evidence?.match(/SEC annual filings(?: FY(\d{4}))?(?: · (\d+) (.+?) peers)?/);
  if (sec) {
    const sector = sec[3] ? sec[3].toLowerCase().replace(/\b(sector)\b/, '').trim() : '';
    return `${ticker}'s ${sec[1] ? `${sec[1]} ` : ''}annual report (SEC filing)${sec[2] ? `, compared with ${sec[2]} ${sector ? `${sector} ` : 'similar '}companies` : ''}`;
  }
  const line = auditSourceLine(q.audit);
  return line
    .replace(/SEC EDGAR[^·]*/gi, 'Company annual reports (SEC filings) ')
    .replace(/Polygon\.io[^·]*/gi, 'Daily prices from Polygon.io ')
    .replace(/\s+·\s+/g, ' · ').replace(/\s{2,}/g, ' ').trim();
}

interface Props {
  /** Show the question as a small uppercase eyebrow above the answer. */
  eyebrow?: boolean;
  q: QuestionView; ticker: string; pro: boolean;
  onAudit: () => void; onAccount: () => void; accountMissing: boolean; onTab: (tab: string) => void;
  learn: boolean; guess: number | undefined; onGuess: (i: number) => void;
  drawdown: DrawdownPath | null; bars: PriceBar[]; amount: number;
}

/** Short answer box: question, one sentence, what it means, source + Check the math; the rest behind "Show details". */
export function CompactAnswer(p: Props) {
  const { q } = p;
  const [details, setDetails] = useState(false);
  const [explain, setExplain] = useState(false);
  const askFirst = p.learn && q.learn && p.guess == null;
  const kind = q.audit.steps.some(s => s.kind === 'calculated') ? 'calculated' : q.audit.steps.some(s => s.kind === 'provider') ? 'provider' : 'user';
  return (
    <article aria-labelledby={`q-${q.id}`} className="rounded-xl border border-border bg-secondary/20 p-3">
      <h3 id={`q-${q.id}`} className={p.eyebrow ? 'text-xs font-semibold uppercase tracking-wide text-muted-foreground' : 'text-[15px] font-semibold leading-snug text-foreground'}>{q.title}</h3>
      {askFirst ? (
        <div className="mt-2 space-y-2">
          <p className="text-sm text-foreground">Your turn first: what do you think?</p>
          <div role="radiogroup" aria-label="Your answer" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {q.learn?.options.map((o, i) => (
              <Button variant="outline" key={o} type="button" role="radio" aria-checked={false} onClick={() => p.onGuess(i)} className={cn(OUTLINE, 'h-auto min-h-10 whitespace-normal py-1.5 text-xs')}>{o}</Button>
            ))}
          </div>
        </div>
      ) : <>
        {p.learn && q.learn && p.guess != null && (
          <p className="mt-1 text-xs text-muted-foreground">
            {q.quality === 'none' ? 'Not enough data to check your answer.' : p.guess === q.learn.correct
              ? `You said "${q.learn.options[p.guess]}". That matches the evidence.`
              : `You said "${q.learn.options[p.guess]}". The evidence points to "${q.learn.options[q.learn.correct]}".`}
          </p>
        )}
        <p className="mt-1 text-sm leading-snug text-foreground">{q.short === '—' ? `— · ${q.answer && q.answer !== 'Not available yet' ? q.answer : 'Not available yet'}` : q.answer}</p>
        <p className="mt-1 text-[13px] leading-snug text-muted-foreground"><span className="font-medium">What this means:</span> {q.forDecision}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 basis-full items-start gap-2 text-xs text-muted-foreground"><SourceBadge kind={kind} /><span className="min-w-0 break-words" title={plainSourceLine(q, p.ticker, p.pro)}>{plainSourceLine(q, p.ticker, p.pro)}</span></span>
          <Button variant="outline" size="sm" className="h-7 shrink-0 px-2 text-xs" onClick={p.onAudit}>Check the math ▸</Button>
        </div>
        {p.accountMissing && <Button variant="link" className="h-auto whitespace-normal p-0 text-left text-xs" onClick={p.onAccount}>Add your account size to see this as % of your account</Button>}
      </>}
      <Button variant="link" type="button" aria-expanded={details} onClick={() => setDetails(d => !d)} className={cn('mt-1 h-auto p-0 text-xs text-cta', FOCUS)}>{details ? 'Hide details ▴' : 'Show details ▾'}</Button>
      {details && !askFirst && <div className="mt-2 space-y-3 border-t border-border pt-3">
        <span className={cn('text-xs font-medium', q.quality === 'thin' ? 'text-warning' : 'text-muted-foreground')}>{QUALITY_LABEL[q.quality]}</span>
        {q.tiles.length > 0 && <div className="grid grid-cols-2 gap-2">
          {q.tiles.map(t => (
            <div key={t.label} className={TILE}>
              <div className="text-xs text-muted-foreground">{t.label}</div>
              <div className="text-base font-semibold tabular-nums text-foreground">{t.value}</div>{t.value === '—' && <p className="text-xs text-muted-foreground">Not available yet</p>}{t.secondary && <p className="text-xs text-muted-foreground">{t.secondary}</p>}
            </div>
          ))}
        </div>}
        {explain && q.explainer
          ? <ExplainerSwap id={q.explainer} drawdown={p.drawdown} bars={p.bars} amount={p.amount} onBack={() => setExplain(false)} />
          : <>
              <ComparisonBars bars={q.bars} caption={q.barsCaption} />
              {q.explainer && <Button variant="link" type="button" onClick={() => setExplain(true)} className="h-auto p-0 text-xs text-cta">{EXPLAINER_LINK[q.explainer]} →</Button>}
            </>}
        <p className="text-xs text-muted-foreground">Evidence: {q.evidence}</p>
        <div className="flex flex-wrap gap-3 text-xs">
          {q.link && <Button variant="link" type="button" onClick={() => q.link && p.onTab(q.link.tab)} className="h-auto p-0 text-xs text-cta">{q.link.label} →</Button>}
          {q.more && <Button variant="link" type="button" onClick={() => q.more && p.onTab(q.more.tab)} className="h-auto p-0 text-xs text-cta">{q.more.label} →</Button>}
          {q.lesson && <Link to={`/academy/lesson/${ACADEMY_LESSONS[q.lesson].id}`} className="text-cta hover:underline">Lesson: {ACADEMY_LESSONS[q.lesson].title}</Link>}
        </div>
      </div>}
    </article>
  );
}

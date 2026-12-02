import { useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useStockThemes, type StockTheme, type ThemesData } from '@/hooks/useStockResearchTabs';
import { shortDate } from '@/lib/decision/format';
import { CHIP, FOCUS, TILE } from './ui';

const DIR = { tailwind: { label: 'Tailwind', tone: CHIP.good }, headwind: { label: 'Headwind', tone: CHIP.bad }, mixed: { label: 'Mixed', tone: CHIP.mixed } } as const;

function ThemeCard({ t }: { t: StockTheme }) {
  return (
    <article className={cn(TILE, 'space-y-1.5')}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-semibold">{t.title}</h4>
        <span className={cn('inline-flex w-[84px] shrink-0 justify-center rounded border px-2 py-0.5 text-xs font-medium', DIR[t.direction].tone)}>{DIR[t.direction].label}</span>
      </div>
      <p className="text-sm">{t.what}</p>
      <p className="text-sm"><span className="font-semibold">Watch for:</span> {t.watch_for}</p>
      <p className="text-xs text-muted-foreground">
        {t.keyword && t.mentions > 0 ? `“${t.keyword}” mentioned ${t.mentions} time${t.mentions === 1 ? '' : 's'} in the last ${t.mentionsIn} · ` : ''}{t.stories} news stor{t.stories === 1 ? 'y' : 'ies'} this month mention it
      </p>
      <ul className="space-y-1 text-xs">{t.evidence.map(e => (
        <li key={e.url}><a href={e.url} target="_blank" rel="noreferrer" className={cn('text-cta hover:underline', FOCUS)}>{e.source_type} · {shortDate(e.date)} · {e.title}</a>{e.quote && <span className="text-muted-foreground"> — “{e.quote}”</span>}</li>))}</ul>
    </article>
  );
}

function EvidenceList({ d }: { d: ThemesData }) {
  return <ul className="space-y-1 text-xs">{d.evidence.slice(0, 15).map(e => (
    <li key={e.url}><a href={e.url} target="_blank" rel="noreferrer" className={cn('text-cta hover:underline', FOCUS)}>{e.source_type} · {shortDate(e.date)} · {e.title}</a></li>))}</ul>;
}

export function ThemesTab({ ticker, companion = false }: { ticker: string; companion?: boolean }) {
  const q = useStockThemes(ticker);
  const [how, setHow] = useState(false);
  const d = q.data;
  if (q.isLoading) return <div className="space-y-2 p-1" aria-busy="true"><p className="text-sm text-muted-foreground">Reading the latest filings and news (this can take up to a minute the first time)…</p><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
  if (q.error || !d) return <p className="p-2 text-sm text-muted-foreground">— · Themes not available yet.</p>;
  const has = (d.themes?.length ?? 0) + (d.industryThemes?.length ?? 0) > 0;
  if (companion) return <div className="space-y-4">
    <p className="text-xs text-muted-foreground">AI-summarised · {d.generatedAt ? `Updated ${shortDate(d.generatedAt.slice(0, 10))}` : 'Update date not recorded'}</p>
    {has ? [...(d.themes ?? []), ...(d.industryThemes ?? [])].map(t => <div key={t.title} className="space-y-2 border-b border-border pb-3">
      <h3 className="text-sm font-semibold">{t.title}</h3>
      <p className="text-sm"><span className="font-medium">Watch for: </span>{t.watch_for}</p>
      <span className={cn('inline-flex rounded border px-2 py-0.5 text-xs', DIR[t.direction].tone)}>{DIR[t.direction].label}</span>
      <ul className="space-y-1 text-xs">{t.evidence.map(e => <li key={e.url}><a href={e.url} target="_blank" rel="noreferrer" className={cn('text-cta hover:underline', FOCUS)}>{e.source_type} · {shortDate(e.date)} · {e.title}</a></li>)}</ul>
    </div>) : <><p className="text-sm text-muted-foreground">— · Not available yet{d.reason ? ` · ${d.reason}` : ''}</p><EvidenceList d={d} /></>}
  </div>;
  return (
    <div className="space-y-3 p-1">
      <div>
        <h2 className="text-base font-semibold">What's driving it?</h2>
        <p className="text-xs text-muted-foreground">
          <span className="mr-1 rounded border border-border px-1.5 py-0.5 font-medium text-foreground">AI-summarised</span>
          {d.generatedAt ? `Updated ${shortDate(d.generatedAt.slice(0, 10))} · ` : ''}from {d.sourcesUsed.filings} filings and {d.sourcesUsed.news} news stories ·{' '}
          <button type="button" className={cn('text-cta hover:underline', FOCUS)} aria-expanded={how} onClick={() => setHow(v => !v)}>How themes are chosen</button>
        </p>
        {how && <p className={cn(TILE, 'mt-2 text-xs')}>We collect the latest 10-K (risk factors and management discussion), the latest 10-Q and the last 30 days of news for this company and the largest companies in its SEC industry. An AI model proposes up to 3 company and 3 industry themes using only those sources. A theme is shown only if it cites at least 2 different sources from that list; anything else is dropped. Mention counts are counted by us in the filing, not by the AI. This is the only place on the page where AI writes text. Themes refresh at most once a day.</p>}
      </div>
      {has ? <>
        <section className="space-y-2"><h3 className="text-sm font-semibold">Company-specific</h3>{d.themes?.length ? d.themes.map(t => <ThemeCard key={t.title} t={t} />) : <p className="text-xs text-muted-foreground">— · Not available yet (no company theme had 2 sources).</p>}</section>
        <section className="space-y-2"><h3 className="text-sm font-semibold">Industry-wide <span className="font-normal text-muted-foreground">· {d.industry?.toLowerCase()}</span></h3>{d.industryThemes?.length ? d.industryThemes.map(t => <ThemeCard key={t.title} t={t} />) : <p className="text-xs text-muted-foreground">— · Not available yet.</p>}</section>
      </> : <>
        <p className="text-sm text-muted-foreground">Themes not available yet{d.reason ? ` · ${d.reason}` : ''}. Latest sources:</p>
        <EvidenceList d={d} />
      </>}
    </div>
  );
}

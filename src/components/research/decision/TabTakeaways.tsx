import { createContext, useContext, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import type { QuestionView } from '@/lib/decision/questionSets';
import { cn } from '@/lib/utils';

export interface TabTakeaway { text: string; answers: string[] }
export const STOCK_TAB_CLASS: Record<string, string> = { overview: 'stock-section-chart', business: 'stock-section-business', themes: 'stock-section-themes', impact: 'stock-section-impact', more: 'stock-section-more' };
export const TabEvidenceContext = createContext<((tab: string, items: TabTakeaway[]) => void) | null>(null);

/** Publish only already-built tab evidence; no fetching or parallel metric math. */
export function useTabEvidence(tab: string, items: TabTakeaway[]) {
  const publish = useContext(TabEvidenceContext);
  const serialized = JSON.stringify(items);
  useEffect(() => { publish?.(tab, JSON.parse(serialized) as TabTakeaway[]); }, [publish, tab, serialized]);
}

export function TabTakeaways({ section, items, questions, onSelect }: { section: string; items: TabTakeaway[]; questions: QuestionView[]; onSelect: (id: string) => void }) {
  const linked = items.flatMap(item => {
    const answer = item.answers.map(id => questions.find(q => q.id === id)).find(q => q != null);
    return answer ? [{ ...item, answer }] : [];
  }).slice(0, 3);
  if (section === 'overview' || !linked.length) return null;
  const dot = ['business', 'themes', 'impact'].includes(section) ? section : 'more';
  return <aside aria-label="What this tab tells you" className="mt-4 rounded-xl bg-secondary/20 p-3">
    <h3 className={cn('flex items-center gap-2 text-xs font-semibold', STOCK_TAB_CLASS[dot])}><span className="stock-tab-dot" aria-hidden="true" />What this tab tells you</h3>
    <div className="mt-1 space-y-1">{linked.map(item => <Button key={item.text} variant="link" className="h-auto w-full justify-start whitespace-normal p-0 text-left text-xs leading-5" onClick={() => onSelect(item.answer.id)}>{item.text} → {item.answer.label}</Button>)}</div>
  </aside>;
}
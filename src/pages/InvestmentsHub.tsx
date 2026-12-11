import { lazy, Suspense } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PieChart, Activity, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const PortfolioVisualizer = lazy(() => import('./PortfolioVisualizer'));
const SimTrading = lazy(() => import('./SimTrading'));

type HubTab = 'build' | 'practice';

const TABS: { id: HubTab; label: string; sub: string; icon: typeof PieChart }[] = [
  { id: 'build', label: 'Build', sub: 'Pick assets and test the mix', icon: PieChart },
  { id: 'practice', label: 'Practice', sub: 'Trade it with pretend money', icon: Activity },
];

/** One page for the Investments Builder and Sim Trading; `?tab=` picks the view. */
export default function InvestmentsHub() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const fromParam = params.get('tab');
  const tab: HubTab =
    fromParam === 'practice' || fromParam === 'build'
      ? fromParam
      : location.pathname === '/sim-trading' ? 'practice' : 'build';

  const select = (next: HubTab) => {
    navigate(`/portfolio-visualizer?tab=${next}`);
  };

  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Investments" className="grid grid-cols-2 gap-3 max-w-xl">
        {TABS.map(t => {
          const active = t.id === tab;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => select(t.id)}
              className={cn(
                'flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                active ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-muted/50',
              )}
            >
              <Icon className={cn('h-5 w-5 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} />
              <span className="min-w-0">
                <span className="block font-semibold text-foreground">{t.label}</span>
                <span className="block text-xs text-muted-foreground truncate">{t.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
      <Suspense fallback={<div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
        {tab === 'build' ? <PortfolioVisualizer /> : <SimTrading />}
      </Suspense>
    </div>
  );
}

import { lazy, Suspense, useEffect, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

const PortfolioVisualizer = lazy(() => import('./PortfolioVisualizer'));
const SimTrading = lazy(() => import('./SimTrading'));

/** Both tools stay mounted; legacy practice links scroll to the practice section. */
function InvestmentsContent() {
  const [params] = useSearchParams();
  const location = useLocation();
  const practiceRef = useRef<HTMLElement>(null);
  const sim = params.get('sim');
  const openPractice = params.get('tab') === 'practice' || location.pathname === '/sim-trading' || Boolean(sim);

  useEffect(() => {
    if (openPractice) practiceRef.current?.scrollIntoView({ block: 'start' });
  }, [openPractice, sim]);

  return (
    <div className="min-w-0 space-y-10">
      <section aria-label="Investments builder" className="min-w-0">
        <PortfolioVisualizer />
      </section>
      <section ref={practiceRef} aria-label="Practice trading" className="min-w-0 scroll-mt-24 border-t border-border pt-8">
        <SimTrading key={sim ?? 'accounts'} />
      </section>
    </div>
  );
}

export default function InvestmentsHub() {
  return (
    <Suspense fallback={<div className="flex justify-center py-20"><Loader2 aria-label="Loading investments" className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
      <InvestmentsContent />
    </Suspense>
  );
}

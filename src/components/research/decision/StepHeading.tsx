import { useEffect, useRef, type ReactNode } from 'react';

/** Breadcrumb + 22px step heading. Focus moves here when the user navigates between steps. */
export function StepHeading({ crumb, title, tag, autoFocus, id }: { crumb: string[]; title: string; tag?: ReactNode; autoFocus: boolean; id: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <header>
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          {crumb.map((c, i) => <li key={i} className="flex items-center gap-1">{i > 0 && <span aria-hidden>›</span>}<span aria-current={i === crumb.length - 1 ? 'step' : undefined}>{c}</span></li>)}
        </ol>
      </nav>
      <div className="mt-2 flex items-start justify-between gap-3">
        <h2 id={id} ref={ref} tabIndex={-1} className="text-[22px] font-semibold leading-tight text-foreground outline-none">{title}</h2>
        {tag}
      </div>
    </header>
  );
}

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { MathDialog } from "./MathDialog";
import { useMarketStrip } from "@/hooks/useMarketStrip";
export function MarketStrip({
  sector,
  pro,
}: {
  sector?: string;
  pro: boolean;
}) {
  const q = useMarketStrip(sector),
    [selected, setSelected] = useState<number | null>(null);
  return (
    <div className="flex shrink-0 gap-1" aria-label="Market context">
      {q.isLoading ? (
        <Skeleton className="h-8 w-64" />
      ) : (
        q.items.map((item, i) => (
          <Tooltip key={item.label}>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                className="h-8 whitespace-nowrap px-1 py-0 text-xs" aria-label={item.text}
                onClick={() => setSelected(i)}
              >
                {pro ? item.proText : item.text.replace('Market fear (VIX)', 'Fear').replace(/ \((calm|normal|high|very high)\)$/, ' · $1')}
              </Button>
            </TooltipTrigger>
            <TooltipContent className="max-w-72 text-xs">
              {item.source} · {item.asOf ?? "Time not supplied"} · Check the
              math
            </TooltipContent>
          </Tooltip>
        ))
      )}
      <MathDialog
        ticker="MARKET"
        title={
          selected == null
            ? "Market context"
            : (q.items[selected]?.label ?? "Market context")
        }
        audit={selected == null ? null : (q.items[selected]?.audit ?? null)}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}

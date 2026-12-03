import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandItem,
  CommandEmpty,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { GOALS, type Goal } from "@/lib/decision/goals";
import type { ExperienceLevel } from "@/hooks/useExperienceLevel";
export const stockCommand = (action: string) =>
  window.dispatchEvent(new CustomEvent("stock-command", { detail: action }));
export function StockCommandBar({
  onGoal,
  onLevel,
  holds,
  onDecide,
  showTrigger = true,
}: {
  onGoal: (g: Goal) => void;
  onLevel: (l: ExperienceLevel) => void;
  holds: boolean;
  onDecide: () => void;
  showTrigger?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [results, setResults] = useState<{ ticker: string; name: string }[]>([]);
  const navigate = useNavigate();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);
  useEffect(() => {
    if (!open || search.trim().length < 1) {
      setResults([]);
      return;
    }
    let alive = true;
    const timeout = setTimeout(async () => {
      const { data } = await supabase.functions.invoke(
        "polygon-ticker-search",
        { body: { query: search, limit: 5 } },
      );
      if (alive) setResults(data?.ok ? (data.results ?? []) : []);
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timeout);
    };
  }, [search, open]);
  const run = (f: () => void) => {
    setOpen(false);
    setSearch("");
    f();
  };
  const action = (s: string) =>
    run(() => {
      onDecide();
      setTimeout(() => stockCommand(s), 150);
    });
  return (
    <>
      {showTrigger && <Button
        variant="outline"
        size="sm"
        aria-label="Open stock commands" className="px-2"
        onClick={() => setOpen(true)}
      >
        ⌘K
      </Button>}
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder="Search a ticker or command…"
          value={search}
          onValueChange={setSearch}
        />
        <CommandList>
          <CommandEmpty>No matching commands or tickers.</CommandEmpty>
          {results.length > 0 && (
            <CommandGroup heading="Go to a ticker">
              {results.map((r) => (
                <CommandItem
                  key={r.ticker}
                  value={`${r.ticker} ${r.name}`}
                  onSelect={() =>
                    run(() => navigate(`/stock/${r.ticker}?goal=trade`))
                  }
                >
                  {r.ticker} · {r.name}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Your goal">
            {GOALS.filter((g) => g.id !== "hold" || holds).map((g) => (
              <CommandItem
                key={g.id}
                onSelect={() =>
                  run(() => {
                    onDecide();
                    onGoal(g.id);
                  })
                }
              >
                Switch goal · {g.label}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Reading level">
            {(["beginner", "intermediate", "pro"] as const).map((l, i) => (
              <CommandItem key={l} onSelect={() => run(() => onLevel(l))}>
                Switch to {["Learn", "Standard", "Pro"][i]}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Decide">
            <CommandItem onSelect={() => run(() => stockCommand('portfolio'))}>
              Open my portfolio
            </CommandItem>
            <CommandItem onSelect={() => action("audit")}>
              Open Check the math
            </CommandItem>
            <CommandItem onSelect={() => action("rules")}>
              Edit rules
            </CommandItem>
            <CommandItem onSelect={() => action("compare")}>
              Compare with…
            </CommandItem>
            <CommandItem onSelect={() => action("reset")}>
              Reset plan
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}

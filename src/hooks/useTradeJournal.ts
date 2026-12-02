import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
export function useTradeJournal(ticker?: string, enabled = true) {
  const { user } = useAuth(),
    qc = useQueryClient();
  const q = useQuery({
    queryKey: ["trade-journal", user?.id],
    enabled: !!user && enabled,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("trade_journal")
        .select("*")
        .eq("user_id", user.id)
        .order("opened_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const close = useMutation({
    mutationFn: async (p: {
      id: string;
      price: number;
      date: string;
      note: string;
    }) => {
      if (!user) throw new Error("Sign in required");
      const { error } = await supabase
        .from("trade_journal")
        .update({
          exit_price: p.price,
          exited_at: p.date + "T12:00:00Z",
          note: p.note,
        })
        .eq("id", p.id)
        .eq("user_id", user.id)
        .is("exited_at", null);
      if (error) throw error;
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["trade-journal", user?.id] }),
  });
  return {
    ...q,
    rows: q.data ?? [],
    open: (q.data ?? []).filter(
      (r) => !r.exited_at && (!ticker || r.ticker === ticker),
    ),
    close,
  };
}
export function usePriceAlerts(ticker: string, enabled = true) {
  const { user } = useAuth(),
    qc = useQueryClient();
  const q = useQuery({
    queryKey: ["price-alerts", user?.id, ticker],
    enabled: !!user && enabled,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("price_alerts")
        .select("*")
        .eq("user_id", user.id)
        .eq("ticker", ticker)
        .eq("status", "active")
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const cancel = useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error("Sign in required");
      const { error } = await supabase
        .from("price_alerts")
        .update({ status: "cancelled" })
        .eq("id", id)
        .eq("user_id", user.id)
        .eq("status", "active");
      if (error) throw error;
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["price-alerts", user?.id, ticker] }),
  });
  return { ...q, rows: q.data ?? [], cancel };
}

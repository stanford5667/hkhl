import { useEffect, useMemo, useReducer } from 'react';
import { flowReducer, initialFlow, SAVED, stepOrder, type FlowState } from '@/lib/decision/flow';

/** Guided-flow state per ticker and goal, kept in sessionStorage so a reload or goal switch resumes it. */
export function useDecisionFlow(ticker: string, goal: string, questionIds: string[]) {
  const order = useMemo(() => stepOrder(questionIds), [questionIds.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = `decision-flow:${ticker}:${goal}`;
  const [state, dispatch] = useReducer(flowReducer, undefined, () => {
    const saved = load(key);
    // Older sessions may sit on the removed setup step; reopen on Question 1.
    return saved && (order.includes(saved.step) || saved.step === SAVED) ? saved : initialFlow(order);
  });
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(state)); }, [key, state]);
  return { state, dispatch, order };
}

function load(key: string): FlowState | null {
  try { const raw = sessionStorage.getItem(key); return raw ? (JSON.parse(raw) as FlowState) : null; } catch { return null; }
}

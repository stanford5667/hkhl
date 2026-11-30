import { useEffect, useMemo, useReducer } from 'react';
import { flowReducer, initialFlow, stepOrder, type FlowState } from '@/lib/decision/flow';

/** Guided-flow state per ticker and goal, kept in sessionStorage so a reload resumes it. */
export function useDecisionFlow(ticker: string, goal: string, questionIds: string[], hasSetup: boolean) {
  const order = useMemo(() => stepOrder(questionIds, hasSetup), [questionIds.join(','), hasSetup]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = `decision-flow:${ticker}:${goal}`;
  const [state, dispatch] = useReducer(flowReducer, undefined, () => load(key) ?? initialFlow(order));
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(state)); }, [key, state]);
  return { state, dispatch, order };
}

function load(key: string): FlowState | null {
  try { const raw = sessionStorage.getItem(key); return raw ? (JSON.parse(raw) as FlowState) : null; } catch { return null; }
}

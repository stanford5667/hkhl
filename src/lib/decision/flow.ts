export interface FlowState { step: string; reviewed: string[]; guesses: Record<string, number>; choice: string | null; savedId: string | null }
export type FlowAction =
  | { type: 'go'; step: string }
  | { type: 'guess'; id: string; option: number }
  | { type: 'choose'; choice: string }
  | { type: 'saved'; id: string }
  | { type: 'edit' };

export const SETUP = 'setup', SUMMARY = 'summary', SAVED = 'saved';

/** Linear order of steps for a goal. Keep holding has no setup step. */
export function stepOrder(questionIds: string[], hasSetup: boolean): string[] {
  return [...(hasSetup ? [SETUP] : []), ...questionIds, SUMMARY];
}

export function initialFlow(order: string[]): FlowState {
  return { step: order[0], reviewed: order[0] && order[0] !== SETUP && order[0] !== SUMMARY ? [order[0]] : [], guesses: {}, choice: null, savedId: null };
}

export function flowReducer(s: FlowState, a: FlowAction): FlowState {
  switch (a.type) {
    case 'go': {
      const isQuestion = a.step !== SETUP && a.step !== SUMMARY && a.step !== SAVED;
      return { ...s, step: a.step, reviewed: isQuestion && !s.reviewed.includes(a.step) ? [...s.reviewed, a.step] : s.reviewed };
    }
    case 'guess': return { ...s, guesses: { ...s.guesses, [a.id]: a.option } };
    case 'choose': return { ...s, choice: a.choice };
    case 'saved': return { ...s, savedId: a.id, step: SAVED };
    case 'edit': return { ...s, step: SUMMARY };
  }
}

export function nextStep(order: string[], current: string): string | null {
  const i = order.indexOf(current);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}
export function prevStep(order: string[], current: string): string | null {
  const i = order.indexOf(current === SAVED ? SUMMARY : current);
  return i > 0 ? order[i - 1] : null;
}
export function reviewedCount(state: FlowState, questionIds: string[]): number {
  return questionIds.filter(id => state.reviewed.includes(id)).length;
}

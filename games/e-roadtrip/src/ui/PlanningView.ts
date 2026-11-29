export const PLANNING_STEPS = [
  { id: 'route', label: 'Route' },
  { id: 'car', label: 'Auto & Abo' },
  { id: 'stops', label: 'Stopps' }
] as const;

export type PlanningStep = typeof PLANNING_STEPS[number]['id'];
export interface PlanningView {
  step: PlanningStep;
  all: boolean;
}

const VIEW_KEY = 'eroadtrip_planner_view_v1';
const DEFAULT_VIEW: PlanningView = { step: 'route', all: false };
export const STOPPS_PREVIEWS = ['plan-stopps', 'plan-stopps-mix', 'plan-stopps-short', 'plan-stopps-open', 'plan-stopps-planned'];

export function readPlanningView(storage?: Pick<Storage, 'getItem'>): PlanningView {
  try {
    const raw = JSON.parse((storage ?? globalThis.localStorage)?.getItem(VIEW_KEY) ?? 'null');
    return {
      step: PLANNING_STEPS.find(({ id }) => raw?.step === id)?.id ?? DEFAULT_VIEW.step,
      all: raw?.all === true
    };
  } catch {
    return { ...DEFAULT_VIEW };
  }
}

export function rememberPlanningView(view: PlanningView): void {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch { /* The in-memory choice still works in private browsing. */ }
}

export function planningPreviewView(preview: string): PlanningView {
  if (preview === 'plan-auto') return { step: 'car', all: false };
  if (STOPPS_PREVIEWS.includes(preview) || preview === 'level3stopps') return { step: 'stops', all: false };
  return { step: 'route', all: preview === 'plan-alles' };
}

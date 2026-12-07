import { HOLIDAY_DAYS, HOME_DEADLINE_MINUTES, SCOTLAND_WEIGHTS } from '../data/routes/scotlandTour';
import type { DistillerySpec } from '../data/distilleries';
import { DAY_MINUTES } from './CrossingRisk';
import { calculateOverallStress } from './ScoringEngine';

export const WHISKY_TARGET_VISITS = 11;
export const TOUR_HOME_DEADLINE = (HOLIDAY_DAYS - 1) * DAY_MINUTES + HOME_DEADLINE_MINUTES;

export interface TourLedger {
  travelEur: number;
  visitsEur: number;
  extrasEur: number;
}

export function tourBudgetLeft(initial: number, ledger: TourLedger): number {
  return initial - ledger.travelEur - ledger.visitsEur - ledger.extrasEur;
}

const clamp = (value: number, minimum = 0, maximum = 100) => Math.min(maximum, Math.max(minimum, value));

export function scoreScotlandTour({ visits, homeMinute, ledger, benchmarkEur, stress, peakStress, damagePoints,
  energyKwh, benchmarkKwh, decisionPoints }: {
  visits: readonly DistillerySpec[];
  homeMinute: number;
  ledger: TourLedger;
  benchmarkEur: number;
  stress: number;
  peakStress: number;
  damagePoints: number;
  energyKwh: number;
  benchmarkKwh: number;
  decisionPoints: number;
}) {
  const lateMinutes = Math.max(0, homeMinute - TOUR_HOME_DEADLINE);
  const regions = new Set(visits.map(visit => visit.region)).size;
  const values = {
    whisky: 100 * Math.min(1, visits.length / WHISKY_TARGET_VISITS),
    stress: clamp(108 - calculateOverallStress({ stress, peakStress }) * 1.05, 10),
    cost: clamp(115 - ledger.travelEur / Math.max(30, benchmarkEur) * 34, 15),
    efficiency: clamp(128 - energyKwh / Math.max(1, benchmarkKwh) * 34, 15),
    time: clamp(100 - lateMinutes / 6),
    decisions: clamp(56 + decisionPoints + regions * 8, 10)
  };
  const weights = SCOTLAND_WEIGHTS;
  const keys = Object.keys(weights) as (keyof typeof weights)[];
  const dalmoreBonus = visits.reduce((sum, visit) => sum + (visit.scoreBonus ?? 0), 0);
  const weighted = keys.reduce((sum, key) => sum + values[key] * weights[key], 0);
  const total = Math.round(clamp(weighted * 10 - damagePoints + dalmoreBonus, 100, 1000));
  return { values, weights, dalmoreBonus, total, lateMinutes, regions };
}

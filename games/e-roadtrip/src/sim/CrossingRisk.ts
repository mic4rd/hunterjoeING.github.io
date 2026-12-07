import { CROSSING_EXPIRED_WAIT, CROSSING_FERRY_NIGHT_EUR, CROSSING_FLEX_WAIT, GBP_TO_EUR, type CrossingSpec } from '../data/crossings';
import { randomBetween, tourRandom } from './TourRandom';

export const DAY_MINUTES = 24 * 60;
const DELAYS = [
  { chance: 0.35, low: 15, high: 60, shape: 1 }, { chance: 0.30, low: 10, high: 40, shape: 1 },
  { chance: 0.40, low: 5, high: 15, shape: 1 },
  // Clearance skews toward the low end to fit the plan's sub-1% shuttle expiry at 30 min.
  { chance: 0.05, low: 60, high: 150, shape: 1.7 }
];
const MAX_DELAY = DELAYS.reduce((sum, event) => sum + event.high, 0);

export function bufferMinutes(spec: CrossingSpec, arrivalLocal: number, departureLocal = spec.departureLocal): number {
  return departureLocal - spec.checkInCloseMin - arrivalLocal;
}

export function crossingSignal(buffer: number): 'red' | 'yellow' | 'green' {
  return buffer < 90 ? 'red' : buffer < 120 ? 'yellow' : 'green';
}

export function approachDelay(random: () => number): number {
  return DELAYS.reduce((delay, { chance, low, high, shape }) =>
    delay + (random() < chance ? low + random() ** shape * (high - low) : 0), 0);
}

/** Cumulative histogram of the seeded 200,000-run forecast. One simulation serves all slider positions. */
const riskCache = new Map<number, Float64Array>();
export function crossingProbability(spec: CrossingSpec, buffer: number, seed = 42) {
  let histogram = riskCache.get(seed);
  if (!histogram) {
    const samples = 200_000;
    const random = tourRandom(seed);
    histogram = new Float64Array(MAX_DELAY + 2);
    for (let i = 0; i < samples; i++) histogram[Math.ceil(approachDelay(random))]++;
    for (let i = MAX_DELAY; i >= 0; i--) histogram[i] += histogram[i + 1];
    histogram = histogram.map(count => count / samples);
    if (riskCache.size >= 8) riskCache.clear();
    riskCache.set(seed, histogram);
  }
  const after = (minute: number) => minute < 0 ? 1 : histogram[Math.min(MAX_DELAY + 1, Math.floor(minute) + 1)];
  const late = after(buffer);
  const expired = spec.kind === 'shuttle' ? after(buffer + spec.checkInCloseMin + (spec.flexAfterMin ?? 0)) : late;
  // The reference risk column counts all booked check-ins missed, including the small expiry subset.
  return { late, flex: spec.kind === 'shuttle' ? late - expired : 0, expired };
}

export type CrossingOutcome = ReturnType<typeof resolveArrival>;

export function resolveArrival(spec: CrossingSpec, arrivalLocal: number, random: () => number,
  departureLocal = spec.departureLocal) {
  const missedCheckIn = bufferMinutes(spec, arrivalLocal, departureLocal) < 0;
  const expires = spec.kind === 'shuttle' && arrivalLocal >= departureLocal + (spec.flexAfterMin ?? 0);
  const status = !missedCheckIn ? 'booked' : spec.kind === 'ferry' ? 'missed-ferry' : expires ? 'expired' : 'flex';
  const currencyFactor = spec.missCostCurrency === 'GBP' ? GBP_TO_EUR : 1;
  let actualDeparture = departureLocal;
  let addedCostEur = 0;
  let stress = 0;
  let lostDays = 0;
  if (status === 'missed-ferry') {
    lostDays = Math.max(1, Math.ceil(-bufferMinutes(spec, arrivalLocal, departureLocal) / DAY_MINUTES));
    actualDeparture += DAY_MINUTES * lostDays;
    addedCostEur = randomBetween(random, spec.missCost) * currencyFactor + CROSSING_FERRY_NIGHT_EUR * lostDays;
    stress = spec.missStress;
  } else if (status === 'expired' || status === 'flex') {
    actualDeparture = Math.max(departureLocal, arrivalLocal)
      + randomBetween(random, status === 'expired' ? CROSSING_EXPIRED_WAIT : CROSSING_FLEX_WAIT);
    addedCostEur = status === 'expired' ? randomBetween(random, spec.missCost) * currencyFactor : 0;
    stress = status === 'expired' ? spec.missStress : 3;
  }
  const weatherDelayMinutes = spec.weatherDelay && random() < spec.weatherDelay.chance
    ? randomBetween(random, spec.weatherDelay.minutes) : 0;
  return { status, actualDeparture, waitMinutes: actualDeparture - arrivalLocal, addedCostEur, stress, lostDays,
    weatherDelayMinutes, arrivalLocal: actualDeparture + spec.fixedMinutes + spec.arrivalOffsetMinutes + weatherDelayMinutes } as const;
}

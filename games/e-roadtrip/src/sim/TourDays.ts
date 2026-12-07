import { CARAVANS, PACK_ITEMS, type CaravanSpec } from '../data/caravans';
import { type CrossingChoice } from '../data/crossings';
import { getDistillery, type DistillerySpec } from '../data/distilleries';
import {
  FIRST_JUNE_DAY, HOLIDAY_DAYS, scotlandDays, type ScotlandPlan, type TourDayPlan
} from '../data/routes/scotlandTour';
import { type VehicleSpec } from '../types';
import { comboStatus, packComfort } from './Towing';

export const MORNING_DEPARTURE_MIN = 9 * 60;
export const TOW_DOG_BREAK_AFTER_MIN = 180;
export const TOW_DOG_BREAK_MIN = 15;
export const TOUR_START_SOC_PCT = 80;
export const CAMPSITE = { unpoweredEur: 28, poweredEur: 45, hookupGbp: 7, acMinKw: 2.3, acMaxKw: 3.6, hours: 8 };
export const TOUR_ETA_GBP_PER_PERSON = 20;
export const TOUR_ADULTS = 2;

export function tourWeekday(dayIndex: number): number {
  return (dayIndex + 6) % 7;
}

export function tourDateLabel(dayIndex: number): string {
  return `${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][tourWeekday(dayIndex)]}, ${FIRST_JUNE_DAY + dayIndex}. Juni`;
}

export function tourClock(minutes: number): string {
  const local = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(local / 60)).padStart(2, '0')}:${String(local % 60).padStart(2, '0')}`;
}

export function isDistilleryOpen(distillery: DistillerySpec, dayIndex: number): boolean {
  return distillery.visitorCentre && !distillery.closedWeekdays.includes(tourWeekday(dayIndex));
}

export function visitStatus(distillery: DistillerySpec, dayIndex: number, arrivalMinute: number, budgetGbp: number) {
  if (!isDistilleryOpen(distillery, dayIndex)) return 'closed';
  if (arrivalMinute + (distillery.footFerryMinutes ?? 0) > distillery.lastTourHour * 60) return 'late';
  if (budgetGbp < TOUR_ADULTS * distillery.feeGbp) return 'budget';
  return 'visited';
}

export function petTreatmentValid(treatmentMinute: number, arrivalMinute: number): boolean {
  const hours = (arrivalMinute - treatmentMinute) / 60;
  return hours >= 24 && hours <= 120;
}

export function earlyDepartureStress(departureMinute: number): number {
  return Math.max(0, MORNING_DEPARTURE_MIN - departureMinute) / 60 * 2;
}

export function defaultPacking(vehicle: VehicleSpec, caravan: CaravanSpec): ScotlandPlan['itemLocations'] {
  const combo = comboStatus(vehicle, caravan);
  const empty = combo.status === 'emptyOnly';
  const limit = empty ? combo.carLuggageMaxKg : Math.min(combo.payloadKg, caravan.wishPayloadKg);
  let packed = 0;
  return Object.fromEntries(PACK_ITEMS.map(item => {
    if (packed + item.kg > limit) return [item.id, 'home'];
    packed += item.kg;
    return [item.id, empty ? 'car' : 'trailer'];
  }));
}

export function packingTotals(vehicle: VehicleSpec, caravan: CaravanSpec, items: ScotlandPlan['itemLocations']) {
  let carKg = 0;
  let trailerKg = 0;
  for (const item of PACK_ITEMS) {
    if (items[item.id] === 'car') carKg += item.kg;
    if (items[item.id] === 'trailer') trailerKg += item.kg;
  }
  return { carKg, trailerKg, comfort: packComfort(vehicle, caravan, carKg + trailerKg) };
}

export function crossingMorning(choice: CrossingChoice, inbound: boolean): number {
  if (choice === 'dfds') return inbound ? 10 * 60 + 45 : 11 * 60;
  return inbound ? 8 * 60 + 30 : MORNING_DEPARTURE_MIN;
}

export function createScotlandPlan(vehicle: VehicleSpec, caravan = CARAVANS[1]): ScotlandPlan {
  if (comboStatus(vehicle, caravan).status === 'blocked') {
    caravan = CARAVANS.find(candidate => comboStatus(vehicle, candidate).status !== 'blocked') ?? CARAVANS[0];
  }
  const route = { outbound: 'dfds', inbound: 'leshuttle', speyside: false, longCoastDay: false } as const;
  const days: TourDayPlan[] = scotlandDays(route).map((day, index) => ({
    departureMinute: index === 0 ? crossingMorning(route.outbound, false)
      : index === HOLIDAY_DAYS - 1 ? crossingMorning(route.inbound, true) : MORNING_DEPARTURE_MIN,
    distilleryId: day.distilleryIds[0], powered: true
  }));
  return {
    ...route, vehicleId: vehicle.id, caravanId: caravan.id, itemLocations: defaultPacking(vehicle, caravan),
    tapewormHoursBeforeArrival: 48, days, driveModes: {}, buyBottle: false, shipExcess: false
  };
}

export function reconcileTourVisits(plan: ScotlandPlan): void {
  for (const [index, day] of scotlandDays(plan).entries()) {
    const current = plan.days[index].distilleryId;
    if (!current) continue;
    const distillery = getDistillery(current);
    if (day.distilleryIds.includes(current) && distillery && isDistilleryOpen(distillery, index)) continue;
    plan.days[index].distilleryId = day.distilleryIds.find(id => {
      const candidate = getDistillery(id);
      return candidate && isDistilleryOpen(candidate, index);
    });
  }
}

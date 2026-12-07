import { CARAVANS } from '../data/caravans';
import { CROSSINGS, GBP_TO_EUR, type CrossingSpec } from '../data/crossings';
import { getDistillery, type DistillerySpec } from '../data/distilleries';
import { CAMERA_STRESS, driveModeName, hasDriveModes, type DriveMode, type Fine } from '../data/driveModes';
import {
  HOLIDAY_DAYS, SCOTLAND_NODES, scotlandDays, type ScotlandPlan, type TourLeg
} from '../data/routes/scotlandTour';
import { getVehicleById } from '../data/vehicles';
import { EXCESS_SHIPPING_EUR } from '../data/weightFines';
import type { LevelConfig, WeatherKind } from '../types';
import { approachDelay, bufferMinutes, DAY_MINUTES, resolveArrival, type CrossingOutcome } from './CrossingRisk';
import { estimateAcWindow } from './EnergyModel';
import { BOTTLE_MASS_KG, comboStatus, EMPTY_ONLY_MORNING_STRESS, modeConsumption, nightRecovery, towingStressPerMinute } from './Towing';
import { forecastTourRoad, kmToNextTourCharger, TOUR_DC_EUR_PER_KWH, type TourRoadForecast } from './TourCharging';
import {
  CAMPSITE, earlyDepartureStress, packingTotals, petTreatmentValid, TOUR_ADULTS, TOUR_ETA_GBP_PER_PERSON,
  TOUR_START_SOC_PCT, visitStatus
} from './TourDays';
import { tourRandom } from './TourRandom';
import { scoreScotlandTour, tourBudgetLeft, type TourLedger } from './TourScoring';
import { checkWeight, overloadPct } from './WeightCheck';

export const SCOTLAND_PREVIEW_SEED = 1207;
const BOTTLE_PRICE_GBP = 48;
const VET_MIN = 60;
const VET_EUR = 80;

export interface TourCrossingResult extends CrossingOutcome {
  spec: CrossingSpec;
  plannedArrival: number;
  checkIn: number;
  buffer: number;
  actualArrival: number;
  delayMinutes: number;
  ticketCostEur: number;
}

export interface TourLegResult {
  leg: TourLeg;
  mode: DriveMode;
  modeName: string;
  departure: number;
  arrival: number;
  road?: TourRoadForecast;
  comparison?: Record<DriveMode, TourRoadForecast>;
  crossing?: TourCrossingResult;
  fine?: Fine;
  weather?: WeatherKind;
  headwindKmh?: number;
}

export interface TourDayResult {
  index: number;
  calendarIndex: number;
  title: string;
  departure: number;
  arrival: number;
  legs: TourLegResult[];
  events: string[];
  visit?: { distillery: DistillerySpec; status: ReturnType<typeof visitStatus> | 'lost' | 'already'; costEur: number };
  night?: { label: string; kwh: number; costEur: number };
  endSocPct: number;
  stress: number;
}

// June crossing ticket prices are game values within the plan's bands.
export function crossingTicketEur(spec: CrossingSpec, ferryClass: 'upTo5m' | 'upTo8m'): number {
  return spec.kind === 'ferry' ? (ferryClass === 'upTo5m' ? 850 : 975) : 290 * GBP_TO_EUR;
}

function fineEur(fine: Fine): number {
  return fine.amount * (fine.currency === 'GBP' ? GBP_TO_EUR : 1);
}

function roadConditions(leg: TourLeg, random: () => number) {
  const exposed = leg.roadName.includes('Skye Bridge') || leg.a9Section;
  const rain = leg.country === 'UK' && random() < 0.18;
  return { weather: rain ? 'rain' as const : 'clear' as const, headwindKmh: exposed && random() < 0.22 ? 12 : 0 };
}

export function simulateScotland(level: LevelConfig, plan: ScotlandPlan, seed?: number) {
  const vehicle = getVehicleById(plan.vehicleId);
  const caravan = CARAVANS.find(item => item.id === plan.caravanId);
  if (!caravan || comboStatus(vehicle, caravan).status === 'blocked') throw new Error('Ungültiges Gespann');
  const combo = comboStatus(vehicle, caravan);
  const packing = packingTotals(vehicle, caravan, plan.itemLocations);
  if (combo.status === 'emptyOnly' && packing.carKg > combo.carLuggageMaxKg) throw new Error('Zu viel Gepäck im Auto');

  const random = seed === undefined ? () => 0.5 : tourRandom(seed);
  const ledger: TourLedger = { travelEur: caravan.rentPerDayEur * HOLIDAY_DAYS, visitsEur: 0,
    extrasEur: TOUR_ADULTS * TOUR_ETA_GBP_PER_PERSON * GBP_TO_EUR };
  let benchmarkEur = HOLIDAY_DAYS * 90;
  let benchmarkKwh = 0;
  let energyKwh = 0;
  let distanceKm = 0;
  let decisionPoints = 0;
  let socPct = TOUR_START_SOC_PCT;
  let stress = level.passengers.initialStress;
  let peakStress = stress;
  let trailerKg = packing.trailerKg;
  let carKg = packing.carKg;
  let loadComfort = packing.comfort;
  let calendarOffset = 0;
  let readyMinute = 0;
  let lostVisit = false;
  let bottleBought = false;
  let harbourCheckPending = false;
  const visits: DistillerySpec[] = [];
  const days: TourDayResult[] = [];
  const addStress = (change: number) => {
    stress = Math.min(100, Math.max(0, stress + change));
    peakStress = Math.max(peakStress, stress);
  };

  for (const [index, day] of scotlandDays(plan).entries()) {
    const input = plan.days[index];
    const departure = Math.max(readyMinute, (index + calendarOffset) * DAY_MINUTES + input.departureMinute);
    const calendarIndex = Math.floor(departure / DAY_MINUTES);
    let time = departure;
    let dogMinutes = 0;
    let checkedUkRoad = false;
    const result: TourDayResult = {
      index, calendarIndex, departure, title: day.title, arrival: time, legs: [], events: [], endSocPct: socPct, stress
    };
    days.push(result);
    addStress(earlyDepartureStress(time % DAY_MINUTES));
    if (combo.status === 'emptyOnly' && calendarIndex < HOLIDAY_DAYS) addStress(EMPTY_ONLY_MORNING_STRESS);
    if (plan.longCoastDay && index === 7) {
      addStress(12);
      result.events.push('Langer Küstentag · +12 Stress');
    }

    const weigh = (checkpoint: Parameters<typeof checkWeight>[0]) => {
      const percent = overloadPct(vehicle, caravan, trailerKg);
      const check = checkWeight(checkpoint, percent, random);
      if (!check) return;
      const excess = trailerKg - combo.payloadKg;
      const moved = Math.min(excess, Math.max(0, combo.carLuggageMaxKg - carKg));
      trailerKg -= excess;
      carKg += moved;
      const left = excess - moved;
      const shipped = left > 0 && plan.shipExcess;
      ledger.travelEur += fineEur(check.fine) + (shipped ? EXCESS_SHIPPING_EUR : 0);
      if (left > 0 && combo.status !== 'emptyOnly') loadComfort = Math.max(0.4,
        Math.min(1, (carKg + trailerKg) / caravan.wishPayloadKg));
      time += check.delayMinutes;
      addStress(check.stress);
      const fine = check.fine.court ? 'Gericht' : `${check.fine.amount} ${check.fine.currency === 'GBP' ? '£' : '€'}`;
      const relief = left > 0 ? ` · ${left.toFixed(1)} kg ${shipped ? 'für 120 € nach Hause geschickt' : 'zurückgelassen'}` : '';
      result.events.push(`Gewichtskontrolle ${check.country} · ${fine} · Weiterfahrt erst nach Umladen · +${check.delayMinutes} Min.${relief}`);
    };
    if (index === 0) weigh('aachen');

    const selected = day.distilleryIds.includes(input.distilleryId ?? '') ? getDistillery(input.distilleryId) : undefined;
    const tourLegs = [...day.legs];
    const visitDayLost = lostVisit || calendarIndex >= HOLIDAY_DAYS;
    if (selected?.detourKm && !visitDayLost) {
      const previous = tourLegs[tourLegs.length - 1];
      const near = previous?.to ?? 'skye';
      tourLegs.push({
        id: `l4_detour_${selected.id}`, from: near, to: near, distanceKm: selected.detourKm, roadName: selected.name,
        country: 'UK', roadType: 'single_carriageway', sites: [], via: []
      });
    }

    for (const [legIndex, leg] of tourLegs.entries()) {
      if (leg.country === 'UK' && !leg.crossingId) {
        if (harbourCheckPending) {
          harbourCheckPending = false;
          weigh('northShields');
        }
        if (!checkedUkRoad) {
          checkedUkRoad = true;
          weigh('ukRoad');
        }
      }
      const mode = hasDriveModes(leg) && plan.driveModes[leg.id] === 'fast' ? 'fast' : 'calm';
      const entry: TourLegResult = { leg, mode, modeName: driveModeName(leg, mode), departure: time, arrival: time };
      if (leg.crossingId) {
        const spec = CROSSINGS[leg.crossingId] as CrossingSpec;
        const bookedDeparture = calendarIndex * DAY_MINUTES + spec.departureLocal;
        const ticketCostEur = crossingTicketEur(spec, caravan.ferryLengthClass);
        const enteringUk = spec.arrivalOffsetMinutes < 0;
        const expectedArrival = bookedDeparture + spec.fixedMinutes + spec.arrivalOffsetMinutes;
        const treatment = expectedArrival - plan.tapewormHoursBeforeArrival * 60;
        const delayMinutes = seed === undefined ? 0 : approachDelay(random);
        const plannedArrival = time;
        let actualArrival = time + delayMinutes;
        if (enteringUk && !petTreatmentValid(treatment, expectedArrival)) {
          actualArrival += VET_MIN;
          ledger.travelEur += VET_EUR;
          addStress(5);
          result.events.push(`Bandwurmbehandlung am Terminal · +${VET_MIN} Min. · ${VET_EUR} €`);
        }
        const crossing = resolveArrival(spec, actualArrival, random, bookedDeparture);
        if (enteringUk && petTreatmentValid(treatment, expectedArrival) && !petTreatmentValid(treatment, crossing.arrivalLocal)) {
          // A missed booking or weather can put the treatment outside the entry window.
          ledger.travelEur += VET_EUR;
          addStress(5);
          result.events.push('Neuer Bandwurmtermin nach Verspätung · 80 €');
        }
        entry.crossing = { ...crossing, spec, plannedArrival, checkIn: bookedDeparture - spec.checkInCloseMin,
          buffer: bufferMinutes(spec, plannedArrival, bookedDeparture), actualArrival, delayMinutes, ticketCostEur };
        ledger.travelEur += ticketCostEur + crossing.addedCostEur;
        benchmarkEur += 600;
        addStress(crossing.stress);
        time = crossing.arrivalLocal;
        calendarOffset += crossing.lostDays;
        if (enteringUk && spec.kind === 'ferry') {
          lostVisit = crossing.lostDays > 0;
          harbourCheckPending = true;
        }
      } else {
        const conditions = roadConditions(leg, random);
        const options = { vehicle, caravan, socPct, leg, dogMinutes, loadKg: trailerKg, ...conditions,
          kmToNextCharger: kmToNextTourCharger(tourLegs, legIndex + 1) };
        const calm = forecastTourRoad({ ...options, mode: 'calm' });
        const fast = hasDriveModes(leg) ? forecastTourRoad({ ...options, mode: 'fast' }) : calm;
        const road = mode === 'fast' ? fast : calm;
        if (hasDriveModes(leg)) entry.comparison = { calm, fast };
        entry.road = road;
        entry.weather = conditions.weather;
        entry.headwindKmh = conditions.headwindKmh;
        socPct = road.endSocPct;
        dogMinutes = road.dogMinutes;
        time += road.totalMinutes;
        addStress(road.driveMinutes * towingStressPerMinute(vehicle, caravan, loadComfort, leg, mode));
        for (const charge of road.charges) {
          ledger.travelEur += charge.costEur;
          if (charge.recovery) addStress(12);
        }
        if (road.fine && random() < road.cameraChance) {
          entry.fine = road.fine;
          ledger.travelEur += fineEur(road.fine);
          addStress(CAMERA_STRESS);
        }
        distanceKm += leg.distanceKm;
        energyKwh += leg.distanceKm * road.consumption / 100;
        // Calm, dry running at the initial, legal payload is the efficiency reference.
        const benchmarkLoad = Math.min(combo.payloadKg, packing.trailerKg);
        benchmarkKwh += leg.distanceKm * modeConsumption(vehicle, caravan, benchmarkLoad, leg, 'calm') / 100;
      }
      entry.arrival = time;
      result.legs.push(entry);
    }

    if (day.legs.some(leg => leg.to === 'wick')) {
      result.events.push('In Brora geht es an Clynelish vorbei. Das Besucherzentrum ist geschlossen.');
    }
    const lastRoad = result.legs[result.legs.length - 1];
    result.arrival = time;
    if (selected) {
      const status = visitDayLost ? 'lost' : visits.includes(selected) ? 'already'
        : visitStatus(selected, Math.floor(time / DAY_MINUTES), time - calendarIndex * DAY_MINUTES,
          tourBudgetLeft(level.startBudgetEur, ledger) / GBP_TO_EUR);
      let costEur = 0;
      if (status === 'visited') {
        costEur = selected.feeGbp * GBP_TO_EUR * TOUR_ADULTS;
        ledger.visitsEur += costEur;
        visits.push(selected);
        time += selected.tourMinutes + (selected.footFerryMinutes ?? 0);
        if (plan.buyBottle && !bottleBought && tourBudgetLeft(level.startBudgetEur, ledger) >= BOTTLE_PRICE_GBP * GBP_TO_EUR) {
          ledger.extrasEur += BOTTLE_PRICE_GBP * GBP_TO_EUR;
          // With an empty-only rig the bottle goes in the car if there is space.
          if (combo.status === 'emptyOnly' && carKg + BOTTLE_MASS_KG <= combo.carLuggageMaxKg) carKg += BOTTLE_MASS_KG;
          else trailerKg += BOTTLE_MASS_KG;
          bottleBought = true;
          result.events.push('Eine Flasche gekauft · +1,4 kg Gepäck');
        }
      }
      result.visit = { distillery: selected, status, costEur };
    }
    if (index === 1) lostVisit = false;
    result.endSocPct = socPct;
    result.stress = stress;

    if (index < HOLIDAY_DAYS - 1) {
      const onFerry = lastRoad?.crossing?.spec.kind === 'ferry';
      if (onFerry) {
        result.night = { label: 'Nacht an Bord · Hundekabine', kwh: 0, costEur: 0 };
        stress = nightRecovery(stress, caravan, loadComfort, false);
        readyMinute = time + 30;
      } else {
        const campingCost = CAMPSITE.poweredEur + CAMPSITE.hookupGbp * GBP_TO_EUR;
        const powered = input.powered && tourBudgetLeft(level.startBudgetEur, ledger) >= campingCost;
        const campsiteCost = powered ? campingCost : Math.min(CAMPSITE.unpoweredEur, Math.max(0, tourBudgetLeft(level.startBudgetEur, ledger)));
        const kw = index % 2 === 0 ? CAMPSITE.acMinKw : CAMPSITE.acMaxKw;
        const night = estimateAcWindow(vehicle, powered ? kw : 0, socPct, 60 * CAMPSITE.hours, TOUR_START_SOC_PCT);
        const label = powered ? 'Wohnwagen · Stellplatz mit Strom'
          : campsiteCost ? 'Wohnwagen · Stellplatz ohne Strom' : 'Wohnwagen · Rastplatz ohne Strom';
        result.night = { label, kwh: night.billedKwh, costEur: campsiteCost };
        socPct = night.departSoc;
        ledger.travelEur += campsiteCost;
        benchmarkEur += CAMPSITE.poweredEur;
        if (seed !== undefined && result.calendarIndex >= 1 && day.legs.some(leg => leg.country === 'UK')
          && random() < 0.20 && plan.itemLocations.midge === 'home') {
          addStress(4);
          result.events.push('Windstiller Abend mit Midges · +4 Stress');
        }
        stress = nightRecovery(stress, caravan, loadComfort, powered);
        const nextMorning = (calendarIndex + 1) * DAY_MINUTES + plan.days[index + 1].departureMinute;
        readyMinute = Math.max(nextMorning, time + CAMPSITE.hours * 60);
      }
    } else readyMinute = time;
  }

  benchmarkEur += benchmarkKwh * TOUR_DC_EUR_PER_KWH;
  if (plan.speyside && visits.some(visit => visit.region === 'speyside')) decisionPoints += 4;
  if (days.some(day => day.legs.some(leg => leg.road?.charges.some(charge => charge.legend)))) decisionPoints += 4;
  const score = scoreScotlandTour({ visits, homeMinute: readyMinute, ledger, benchmarkEur,
    stress, peakStress, damagePoints: 0, energyKwh, benchmarkKwh, decisionPoints });
  const prizeEur = Math.round(level.rewardBaseEur * (0.55 + score.total / 1000 * 0.95));
  return { days, visits, ledger, budgetLeftEur: tourBudgetLeft(level.startBudgetEur, ledger), distanceKm,
    energyKwh, homeMinute: readyMinute, socPct, peakStress, score, prizeEur,
    destinationName: SCOTLAND_NODES.aachen[0] };
}

export type ScotlandResult = ReturnType<typeof simulateScotland>;

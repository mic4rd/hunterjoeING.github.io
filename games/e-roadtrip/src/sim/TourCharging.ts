import type { CaravanSpec } from '../data/caravans';
import { driveModeProfile, type DriveMode } from '../data/driveModes';
import type { TourChargeSite, TourLeg } from '../data/routes/scotlandTour';
import type { ChargerStation, VehicleSpec, WeatherKind } from '../types';
import { CHARGE_SETUP_MINUTES, estimateChargeSession } from './EnergyModel';
import { TOW_DOG_BREAK_AFTER_MIN, TOW_DOG_BREAK_MIN } from './TourDays';
import { comboStatus, modeConsumption } from './Towing';

export const TOUR_DC_EUR_PER_KWH = 0.59;
export const TOUR_UNCOUPLE_MINUTES = 15;
const RESERVE_SOC_PCT = 10;
const CHARGE_TARGET_SOC_PCT = 80;

export interface TourCharge {
  km: number;
  target: number;
  name: string;
  minutes: number;
  kwh: number;
  costEur: number;
  legend?: string;
  uncouple?: boolean;
  recovery?: boolean;
}

export interface TourRoadForecast {
  speedKmh: number;
  consumption: number;
  driveMinutes: number;
  totalMinutes: number;
  endSocPct: number;
  dogMinutes: number;
  breaks: number;
  charges: TourCharge[];
  cameraChance: number;
  fine: ReturnType<typeof driveModeProfile>['fine'];
}

export interface RoadForecastOptions {
  vehicle: VehicleSpec;
  caravan: CaravanSpec;
  loadKg: number;
  socPct: number;
  dogMinutes: number;
  leg: TourLeg;
  mode: DriveMode;
  kmToNextCharger?: number;
  weather?: WeatherKind;
  headwindKmh?: number;
}

export function forecastTourRoad({ vehicle, caravan, loadKg, socPct, dogMinutes, leg, mode, kmToNextCharger = 0,
  weather, headwindKmh }: RoadForecastOptions): TourRoadForecast {
  const { speedKmh, cameraChance, fine } = driveModeProfile(leg, mode, comboStatus(vehicle, caravan).trainMassKg);
  const consumption = modeConsumption(vehicle, caravan, loadKg, leg, mode, weather, headwindKmh);
  const socPerKm = consumption / vehicle.batteryKwh;
  const driveMinutes = speedKmh > 0 ? leg.distanceKm / speedKmh * 60 : 0;
  const breaks = Math.floor((dogMinutes + driveMinutes) / TOW_DOG_BREAK_AFTER_MIN);
  const charges: TourCharge[] = [];

  const drive = (km: number) => {
    let required = km * socPerKm;
    while (required > socPct) {
      // Preview recovery keeps the timeline going when a remote leg runs out of energy.
      required -= socPct;
      socPct = 60;
      charges.push({ km: lastKm + km - required / socPerKm, target: 60, name: 'Ladehilfe', minutes: 90, kwh: vehicle.batteryKwh * 0.6, costEur: 100, recovery: true });
    }
    socPct -= required;
  };

  let lastKm = 0;
  for (const [index, site] of leg.sites.entries()) {
    drive(site.km - lastKm);
    lastKm = site.km;
    const nextKm = leg.sites[index + 1]?.km ?? leg.distanceKm + kmToNextCharger;
    const need = (nextKm - site.km) * socPerKm + RESERVE_SOC_PCT;
    if (site.fictional || socPct + 0.01 < need) {
      const target = Math.min(100, Math.max(CHARGE_TARGET_SOC_PCT, need));
      if (target > socPct) {
        charges.push(chargeAtSite(vehicle, site, socPct, target));
        socPct = target;
      }
    }
  }
  drive(leg.distanceKm - lastKm);
  return { speedKmh, consumption, driveMinutes, totalMinutes: driveMinutes + breaks * TOW_DOG_BREAK_MIN
    + charges.reduce((sum, charge) => sum + charge.minutes, 0), endSocPct: socPct,
    dogMinutes: (dogMinutes + driveMinutes) % TOW_DOG_BREAK_AFTER_MIN, breaks, charges, cameraChance, fine };
}

function chargeAtSite(vehicle: VehicleSpec, site: TourChargeSite, from: number, to: number): TourCharge {
  const station: ChargerStation = {
    id: 'tour-stop', edgeId: '', edgeProgress: 0, name: site.name, cityHint: site.name, mapX: 0, mapY: 0,
    network: 'enbw', maxKw: site.maxKw, baseAdhocEurPerKwh: site.fictional ? 0 : TOUR_DC_EUR_PER_KWH,
    stalls: 1, occupancyRisk: 0, defectRisk: 0
  };
  const charge = estimateChargeSession(vehicle, station, from, to, []);
  const uncouple = !site.pullThrough;
  // Replace the standard plug-in overhead with caravan arrival and uncoupling time.
  const setup = uncouple ? TOUR_UNCOUPLE_MINUTES : CHARGE_SETUP_MINUTES;
  return { name: site.name, km: site.km, target: to, minutes: charge.durationMinutes - Math.round(CHARGE_SETUP_MINUTES) + setup,
    kwh: charge.kwhAdded, costEur: charge.costEur, legend: site.legend, uncouple };
}

export function kmToNextTourCharger(legs: readonly TourLeg[], fromIndex: number): number {
  let distance = 0;
  for (const leg of legs.slice(fromIndex)) {
    if (leg.sites.length) return distance + leg.sites[0].km;
    distance += leg.distanceKm;
  }
  return distance;
}

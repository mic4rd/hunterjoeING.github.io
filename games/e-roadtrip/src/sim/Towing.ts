import { EMPTY_ONLY_COMBOS, TOW_CAR_MASS_KG, type CaravanSpec } from '../data/caravans';
import { driveModeProfile, hasDriveModes, isMotorway, type DriveMode, type RoadModeContext } from '../data/driveModes';
import type { VehicleSpec, WeatherKind } from '../types';
import { weatherConsumptionMultiplier } from './EnergyModel';

export const MIN_PAYLOAD_KG = 50;
export const EMPTY_ONLY_COMFORT = 0.4;
export const EMPTY_ONLY_MORNING_STRESS = 1;
export const BOTTLE_MASS_KG = 1.4;

export function payload(vehicle: VehicleSpec, caravan: CaravanSpec): number {
  return Math.min(vehicle.towingCapacityKg, caravan.maxMassKg) - caravan.massReadyKg;
}

export function comboStatus(vehicle: VehicleSpec, caravan: CaravanSpec) {
  const availableKg = payload(vehicle, caravan);
  const empty = EMPTY_ONLY_COMBOS.find(combo => combo.vehicleId === vehicle.id && combo.caravanId === caravan.id);
  const status = empty ? 'emptyOnly'
    : availableKg < MIN_PAYLOAD_KG ? 'blocked'
    : availableKg < caravan.wishPayloadKg || vehicle.towingCapacityKg < caravan.maxMassKg ? 'tight' : 'ok';
  return {
    status,
    payloadKg: Math.max(0, availableKg),
    realOverweightEmptyKg: empty?.realOverweightEmptyKg ?? 0,
    carLuggageMaxKg: empty?.carLuggageMaxKg ?? 0,
    trainMassKg: (TOW_CAR_MASS_KG[vehicle.id] ?? 0) + caravan.maxMassKg
  } as const;
}

export function packComfort(vehicle: VehicleSpec, caravan: CaravanSpec, packedKg: number): number {
  if (comboStatus(vehicle, caravan).status === 'emptyOnly') return EMPTY_ONLY_COMFORT;
  return Math.min(1, Math.max(0.4, packedKg / caravan.wishPayloadKg));
}

export function towingConsumption(vehicle: VehicleSpec, caravan: CaravanSpec, packedKg: number, speedKmh: number,
  { draft = false, accelerationFactor = 1, headwindKmh = 0, weather = 'clear' as WeatherKind } = {}): number {
  // Level 4 calibration: 45% of the car baseline is independent of speed. Wind affects aero only.
  const effectiveKmh = Math.max(0, speedKmh + headwindKmh);
  const aero = draft ? 0.85 : 1;
  const car = vehicle.baseConsumption100 * (0.45 + 0.55 * aero * (effectiveKmh / 100) ** 2);
  const drag = aero * caravan.deltaCdA * 0.5 * 1.225 * (effectiveKmh / 3.6) ** 2;
  const rolling = 0.011 * (caravan.massReadyKg + packedKg) * 9.81;
  return (car + (drag + rolling) / (0.88 * 36)) * accelerationFactor * weatherConsumptionMultiplier(vehicle, weather);
}

export function modeConsumption(vehicle: VehicleSpec, caravan: CaravanSpec, packedKg: number, road: RoadModeContext,
  mode: DriveMode, weather?: WeatherKind, headwindKmh = 0): number {
  const { speedKmh } = driveModeProfile(road, mode, comboStatus(vehicle, caravan).trainMassKg);
  if (!speedKmh) return 0;
  const motorway = isMotorway(road);
  return towingConsumption(vehicle, caravan, packedKg, speedKmh, {
    draft: mode === 'calm' && motorway,
    accelerationFactor: road.roadType === 'single_track' ? 1.10 : mode === 'fast' ? (motorway ? 1.05 : 1.04) : 1,
    weather, headwindKmh
  });
}

export function towingRangeKm(vehicle: VehicleSpec, consumption: number): number {
  return 100 * 0.7 * vehicle.batteryKwh / consumption;
}

export function towingStressPerMinute(vehicle: VehicleSpec, caravan: CaravanSpec, comfort: number,
  road: RoadModeContext, mode: DriveMode): number {
  const baseRate = 0.05;
  const packing = 0.35 * (1 - comfort) * baseRate;
  let rate = 0;
  if (road.roadType === 'single_track') rate = baseRate + 0.04 * caravan.lengthFactor + packing;
  else if (hasDriveModes(road)) {
    const motorway = isMotorway(road);
    const factor = mode === 'fast' ? (motorway ? 1.5 : 1.3) : (motorway ? 0.7 : 0.8);
    rate = baseRate * factor + (mode === 'fast' ? 0.02 * caravan.lengthFactor : 0) + packing;
  }
  // Match the existing comfort damping for passenger stress.
  return rate * (1 - (vehicle.comfortRating - 5) * 0.04);
}

export function nightRecovery(stress: number, caravan: CaravanSpec, comfort: number, powered: boolean): number {
  return stress * (1 - (0.25 + 0.05 * caravan.comfort * comfort + (powered ? 0.05 : 0)));
}

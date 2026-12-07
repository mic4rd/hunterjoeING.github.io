import {
  ChargerNetwork,
  ChargerStation,
  SubscriptionSpec,
  VehicleSpec,
  WeatherKind
} from '../types';
import { SUBSCRIPTIONS, getSubscriptionById, roamingPriceForProvider } from '../data/subscriptions';

const CHARGING_ENERGY_FACTOR = 1.04;
export const CHARGE_SETUP_MINUTES = 2.5;
export const CLIMB_ENERGY_KWH_PER_M = 0.0056;

export function weatherConsumptionMultiplier(vehicle: VehicleSpec, weather: WeatherKind): number {
  if (weather === 'rain') return 1.0 + 0.11 * vehicle.weatherSensitivity;
  if (weather === 'fog') return 1.0 + 0.04 * vehicle.weatherSensitivity;
  if (weather === 'storm') return 1.0 + 0.18 * vehicle.weatherSensitivity;
  if (weather === 'snow') return 1.0 + 0.28 * vehicle.weatherSensitivity;
  return 1.0;
}

export function computeConsumptionKwh100(
  vehicle: VehicleSpec,
  speedKmh: number,
  weather: WeatherKind,
  elevationGainM: number,
  elevationLossM: number,
  distanceKm: number,
  trailerWeightKg = 0,
  behindTruck = false
): number {
  const clampedSpeed = Math.max(40, Math.min(vehicle.maxSpeedKmh, speedKmh));
  // Aerodynamic drag rises sharply above 100 km/h; slower speeds save energy
  const speedRatio = clampedSpeed / 100;
  const speedFactor =
    speedRatio >= 1
      ? 1 + (Math.pow(speedRatio, 1.82) - 1) * vehicle.aeroFactor * 0.62
      : 0.84 + 0.16 * speedRatio;

  const weatherMult = weatherConsumptionMultiplier(vehicle, weather);

  // Potential energy delta per 100 km (~2000 kg EV -> ~0.55 kWh per 100m climb, 60% regen on descent)
  const netGainKwhPer100 =
    distanceKm > 0
      ? ((elevationGainM * CLIMB_ENERGY_KWH_PER_M - elevationLossM * 0.0033) / distanceKm) * 100
      : 0;

  let trailerMult = 1.0;
  if (trailerWeightKg > 0) {
    trailerMult = 1.42 + (trailerWeightKg / 1500) * 0.18;
    if (behindTruck) trailerMult -= 0.14;
  }

  const raw = vehicle.baseConsumption100 * speedFactor * weatherMult * trailerMult + netGainKwhPer100;
  return Math.max(9.5, Number(raw.toFixed(2)));
}

export function isAcCharger(station: ChargerStation): boolean {
  return !!station.isAcOnly || station.maxKw <= 43;
}

function vehicleDcPowerKw(vehicle: VehicleSpec, socPct: number): number {
  const curve = vehicle.chargingCurve;
  if (socPct <= curve[0].soc) return curve[0].kw;
  for (let i = 1; i < curve.length; i++) {
    const from = curve[i - 1];
    const to = curve[i];
    if (socPct <= to.soc) {
      const fraction = (socPct - from.soc) / (to.soc - from.soc);
      return from.kw + (to.kw - from.kw) * fraction;
    }
  }
  return curve[curve.length - 1].kw;
}

/** Active DC charge time at a station that can deliver the vehicle's full curve. */
export function dcChargeMinutes(vehicle: VehicleSpec, fromPct = 10, toPct = 80): number {
  const start = Math.max(0, Math.min(100, fromPct));
  const end = Math.min(100, toPct);
  if (end <= start) return 0;

  // Split at the curve points so each segment stays linear and bounded by the catalog peak.
  const boundaries = [start, ...vehicle.chargingCurve.map(point => point.soc).filter(soc => soc > start && soc < end), end];
  let minutes = 0;
  let fromKw = vehicleDcPowerKw(vehicle, start);
  for (let i = 1; i < boundaries.length; i++) {
    const toKw = vehicleDcPowerKw(vehicle, boundaries[i]);
    if (fromKw <= 0 || toKw <= 0) return Infinity;

    const energyKwh = vehicle.batteryKwh * (boundaries[i] - boundaries[i - 1]) / 100;
    const deltaKw = toKw - fromKw;
    // Integrating 1 / power over a linear segment gives this mean reciprocal power.
    const hoursPerKwh = deltaKw === 0 ? 1 / fromKw : Math.log1p(deltaKw / fromKw) / deltaKw;
    minutes += energyKwh * hoursPerKwh * 60;
    fromKw = toKw;
  }
  return minutes;
}

export function getChargingPowerKw(
  vehicle: VehicleSpec,
  station: ChargerStation,
  socPct: number
): number {
  if (isAcCharger(station)) return Math.min(station.maxKw, vehicle.acMaxKw);
  let kw = Math.min(station.maxKw, vehicleDcPowerKw(vehicle, socPct));
  if (station.network === 'tesla' && vehicle.packVoltage === 800) kw = Math.min(kw, 150);
  return kw;
}

export function measureChargeStep(vehicle: VehicleSpec, station: ChargerStation, fromSoc: number, toSoc: number) {
  const batteryKwh = vehicle.batteryKwh * (toSoc - fromSoc) / 100;
  const kw = getChargingPowerKw(vehicle, station, (fromSoc + toSoc) / 2);
  return { billedKwh: batteryKwh * CHARGING_ENERGY_FACTOR, minutes: batteryKwh / kw * 60 };
}

export interface TariffQuote {
  pricePerKwh: number;
  pricePerKwhWithoutSub: number;
  hasSubscriptionDiscount: boolean;
  usedSubscriptionName: string;
  usedSubId: string;
  hasMcDonaldsBonus: boolean;
}

/** Roaming €/kWh is fixed per provider and ignores the tariff tier (EnBW M = EnBW L). */
function roamingRate(sub: SubscriptionSpec): number {
  return roamingPriceForProvider(sub.provider) ?? sub.pricePerKwhRoaming;
}

/** Networks that sell no subscription in the game (local or legacy providers) always charge their own ad-hoc price. */
export function networkHasSubscription(network: ChargerNetwork): boolean {
  return SUBSCRIPTIONS.some(sub => sub.provider === network);
}

/**
 * A tariff applies to a station only when it is the station's own provider or a roaming partner.
 * The Tesla pass never roams to other networks, and networks without any subscription take ad-hoc only.
 */
export function subscriptionAppliesAtStation(sub: SubscriptionSpec, station: ChargerStation): boolean {
  if (sub.provider === station.network) return true;
  if (sub.provider === 'tesla') return false;
  return networkHasSubscription(station.network);
}

function computeBestWithout(
  station: ChargerStation,
  subscriptionIds: string[],
  vehicle: VehicleSpec,
  excludeSubId: string
): number {
  const activeSubs: SubscriptionSpec[] = subscriptionIds
    .filter(id => id !== excludeSubId && id !== 'adhoc')
    .map(getSubscriptionById)
    .filter(sub => subscriptionAppliesAtStation(sub, station));

  let best = station.baseAdhocEurPerKwh;
  if (station.network === 'tesla' && vehicle.isTesla && excludeSubId !== 'tesla_suc') {
    best = Math.min(best, 0.39);
  }
  for (const sub of activeSubs) {
    const isOwn = sub.provider === station.network;
    const candidate = isOwn ? sub.pricePerKwhOwn : roamingRate(sub);
    if (candidate < best) best = candidate;
  }
  return Number(best.toFixed(2));
}

export function getBestPriceForStation(
  station: ChargerStation,
  subscriptionIds: string[],
  vehicle: VehicleSpec
): TariffQuote {
  const activeIds = vehicle.isTesla && !subscriptionIds.includes('tesla_suc')
    ? [...subscriptionIds, 'tesla_suc']
    : subscriptionIds;
  const activeSubs = activeIds.map(getSubscriptionById);
  let bestPrice = station.baseAdhocEurPerKwh;
  let bestName = station.network === 'ac_dorfladen' ? 'AC-Dorfladen Ad-hoc' : 'Ad-hoc Kartenzahlung';
  let bestId = 'adhoc';

  if (station.network === 'tesla' && vehicle.superchargerFree) {
    return {
      pricePerKwh: 0,
      pricePerKwhWithoutSub: station.baseAdhocEurPerKwh,
      hasSubscriptionDiscount: station.baseAdhocEurPerKwh > 0.01,
      usedSubscriptionName: 'Supercharger gratis (Model S)',
      usedSubId: 'tesla_suc',
      hasMcDonaldsBonus: false
    };
  }

  // Tesla drivers automatically unlock native Tesla Supercharger pricing!
  if (station.network === 'tesla' && vehicle.isTesla) {
    const withoutSub = computeBestWithout(station, activeIds, vehicle, 'tesla_suc');
    return {
      pricePerKwh: 0.39,
      pricePerKwhWithoutSub: withoutSub,
      hasSubscriptionDiscount: withoutSub > 0.395,
      usedSubscriptionName: 'Tesla Fahrzeug-Tarif (inklusive)',
      usedSubId: 'tesla_suc',
      hasMcDonaldsBonus: !!station.hasMcDonalds
    };
  }

  for (const sub of activeSubs) {
    if (sub.id === 'adhoc' || !subscriptionAppliesAtStation(sub, station)) continue;
    const isOwn = sub.provider === station.network;
    const candidatePrice = isOwn ? sub.pricePerKwhOwn : roamingRate(sub);
    if (candidatePrice < bestPrice) {
      bestPrice = candidatePrice;
      bestName = sub.name;
      bestId = sub.id;
    }
  }

  const roundedBest = Number(bestPrice.toFixed(2));
  const priceWithoutSub =
    bestId === 'adhoc'
      ? Number(station.baseAdhocEurPerKwh.toFixed(2))
      : computeBestWithout(station, activeIds, vehicle, bestId);

  return {
    pricePerKwh: roundedBest,
    pricePerKwhWithoutSub: priceWithoutSub,
    hasSubscriptionDiscount: priceWithoutSub > roundedBest + 0.005,
    usedSubscriptionName: bestName,
    usedSubId: bestId,
    hasMcDonaldsBonus: !!station.hasMcDonalds && (bestId === 'ewe_go' || station.network === 'ewego')
  };
}

export interface ChargeEstimate {
  kwhAdded: number;
  durationMinutes: number;
  avgKw: number;
  costEur: number;
  tariff: TariffQuote;
}

export function estimateChargeSession(
  vehicle: VehicleSpec,
  station: ChargerStation,
  fromSocPct: number,
  toSocPct: number,
  subscriptionIds: string[]
): ChargeEstimate {
  const start = Math.max(0, Math.min(100, fromSocPct));
  const end = Math.max(start, Math.min(100, toSocPct));
  if (end <= start) {
    const tariff = getBestPriceForStation(station, subscriptionIds, vehicle);
    return { kwhAdded: 0, durationMinutes: 0, avgKw: 0, costEur: 0, tariff };
  }
  let totalMinutes = 0;
  let totalKwh = 0;

  // Integrate piecewise 1% SoC chunks
  for (let s = start; s < end; s += 1) {
    const step = measureChargeStep(vehicle, station, s, Math.min(end, s + 1));
    totalKwh += step.billedKwh;
    totalMinutes += step.minutes;
  }

  // Add ~2.5 min plug-in / ramp-up overhead
  const tariff = getBestPriceForStation(station, subscriptionIds, vehicle);
  const costEur = totalKwh * tariff.pricePerKwh;
  const avgKw = totalKwh / Math.max(0.05, totalMinutes / 60);

  return {
    kwhAdded: Number(totalKwh.toFixed(1)),
    durationMinutes: Math.round(totalMinutes + CHARGE_SETUP_MINUTES),
    avgKw: Math.round(avgKw),
    costEur: Number(costEur.toFixed(2)),
    tariff
  };
}

/** AC-Ladung mit fester Ladezeit während eines Aufenthalts. */
export function estimateAcWindow(vehicle: VehicleSpec, maxKw: number, fromSocPct: number, minutes: number, capSocPct: number) {
  const kw = Math.min(maxKw, vehicle.acMaxKw);
  const kwhPerPct = vehicle.batteryKwh / 100;
  const wantedKwh = Math.max(0, Math.min(100, capSocPct) - fromSocPct) * kwhPerPct;
  const batteryKwh = Math.min(wantedKwh, kw * minutes / 60);
  return {
    departSoc: fromSocPct + batteryKwh / kwhPerPct,
    durationMinutes: kw > 0 ? Math.round(batteryKwh / kw * 60) : 0,
    billedKwh: batteryKwh * CHARGING_ENERGY_FACTOR
  };
}

export function estimateTimedAcCharge(
  vehicle: VehicleSpec,
  station: ChargerStation,
  fromSocPct: number,
  minutes: number,
  capSocPct: number,
  subscriptionIds: string[]
) {
  const session = estimateAcWindow(vehicle, station.maxKw, fromSocPct, fromSocPct > 0 ? minutes : 0, capSocPct);
  const tariff = getBestPriceForStation(station, subscriptionIds, vehicle);
  return {
    departSoc: session.departSoc,
    durationMinutes: session.durationMinutes,
    kwhAdded: Number(session.billedKwh.toFixed(1)),
    costEur: Number((session.billedKwh * tariff.pricePerKwh).toFixed(2))
  };
}

export function computeSubscriptionTripCost(
  subscriptionIds: string[],
  vehicle: VehicleSpec
): number {
  let sum = 0;
  for (const id of subscriptionIds) {
    const sub = getSubscriptionById(id);
    if (sub.id === 'tesla_suc' && vehicle.isTesla) continue;
    sum += sub.tripShareFeeEur;
  }
  return Number(sum.toFixed(2));
}

import { passingKind, trackEncounters, type Encounter } from './SingleTrack';
import type { DistillerySpec } from '../data/distilleries';
import type { CrossingSpec } from '../data/crossings';
import { hasDriveModes, type DriveMode } from '../data/driveModes';
import type { TourLeg } from '../data/routes/scotlandTour';
import type { Manoeuvre, ManoeuvreLog } from './Manoeuvres';
import type { TourCrossingResult, TourDayResult } from './ScotlandTour';
import { forecastTourRoad, kmToNextTourCharger, type RoadForecastOptions, type TourCharge, type TourRoadForecast } from './TourCharging';
import { TOW_DOG_BREAK_AFTER_MIN, TOW_DOG_BREAK_MIN } from './TourDays';
import { towingStressPerMinute } from './Towing';

export interface TourSnapshot {
  day: number; title: string; time: number; soc: number; stress: number; budget: number;
}
export interface CheckIn { spec: CrossingSpec; deadline: number; eta: number }
export interface YardContext {
  encounter?: Encounter; leg?: TourLeg; distillery?: DistillerySpec; rain?: boolean; legend?: boolean;
}
export type TourStep = TourSnapshot & (
  | { type: 'drive'; leg: TourLeg; mode: DriveMode; km: number; length: number; forecast: TourRoadForecast;
      comparison?: Record<DriveMode, TourRoadForecast>; checkIn?: CheckIn; stressRate: number; rain: boolean; wind: number; upcoming?: Encounter }
  | ({ type: 'yard'; kind: Manoeuvre; paid: number; deadline?: number } & YardContext)
  | { type: 'notice'; title: string; text: string }
  | { type: 'charge'; charge: TourCharge }
  | { type: 'crossing'; crossing: TourCrossingResult; reroute: boolean }
  | { type: 'visit'; visit: NonNullable<TourDayResult['visit']> }
  | { type: 'night'; night: NonNullable<TourDayResult['night']>; clean: number; total: number; morningSoc: number; morningStress: number; events: string[] }
);
export interface TourAction { mode?: DriveMode; km?: number; log?: ManoeuvreLog; reroute?: boolean }
export type Steps<T = void> = Generator<TourStep, T, TourAction | undefined>;
interface RoadHooks {
  snapshot: () => TourSnapshot;
  drive: (minutes: number, soc: number, stress: number, chargeCost?: number) => void;
  seed: number;
  park: (kind: Manoeuvre, deadline?: number, context?: YardContext) => Steps;
}

export function approachEta(road: TourRoadForecast, options: RoadForecastOptions, rest: TourLeg[], modes: Record<string, DriveMode>) {
  let total = road.totalMinutes;
  let previous = road;
  for (const [i, leg] of rest.entries()) {
    if (leg.crossingId) break;
    previous = forecastTourRoad({ ...options, leg, weather: 'clear', headwindKmh: 0, mode: modes[leg.id] ?? 'calm',
      dogMinutes: previous.dogMinutes, socPct: previous.endSocPct, kmToNextCharger: kmToNextTourCharger(rest, i + 1) });
    total += previous.totalMinutes;
  }
  return total;
}

// Yield only at a stop, an event or a player mode change. Frames interpolate up to this boundary.
export function* driveTourRoad(options: RoadForecastOptions, comfort: number, rest: TourLeg[], modes: Record<string, DriveMode>,
  approach: { spec: CrossingSpec; deadline: number; delay: number } | undefined, hooks: RoadHooks): Steps<{
    road: TourRoadForecast; mode: DriveMode; mixed: boolean; fastShare: number;
  }> {
  const { leg, vehicle, caravan } = options;
  const { snapshot, drive, park } = hooks;
  let { mode, dogMinutes, socPct } = options;
  let km = 0, totalMinutes = 0, driveMinutes = 0, breaks = 0, fastKm = 0, energy = 0;
  const encounters = trackEncounters(leg, hooks.seed, snapshot().time);
  let delayed = false;
  const charges: TourCharge[] = [];
  let forecast = forecastTourRoad(options);
  const remaining = () => ({ ...leg, distanceKm: leg.distanceKm - km,
    sites: leg.sites.filter(site => site.km > km + 1e-7).map(site => ({ ...site, km: site.km - km })) });
  while (km < leg.distanceKm - 1e-7) {
    const current = { ...options, leg: remaining(), mode, socPct, dogMinutes };
    forecast = forecastTourRoad(current);
    const other = mode === 'fast' ? 'calm' : 'fast';
    const comparison = hasDriveModes(leg) ? { [mode]: forecast, [other]: forecastTourRoad({ ...current, mode: other }) } as Record<DriveMode, TourRoadForecast> : undefined;
    const stressRate = towingStressPerMinute(vehicle, caravan, comfort, leg, mode);
    const charge = forecast.charges[0];
    const toBreak = Math.max(0, TOW_DOG_BREAK_AFTER_MIN - dogMinutes) * forecast.speedKmh / 60;
    const toPassing = encounters.length ? Math.max(0, encounters[0].km - km) : Infinity;
    const toDelay = approach?.delay && !delayed && rest[0]?.crossingId ? leg.distanceKm * 0.42 - km : Infinity;
    const length = Math.min(current.leg.distanceKm, charge?.km ?? Infinity, toBreak, toPassing, toDelay);
    const checkIn = approach && { ...approach, eta: snapshot().time + approachEta(forecast, current, rest, modes) };
    const action = length > 1e-7 ? yield { ...snapshot(), type: 'drive', leg, mode, km, length, forecast, comparison,
      stressRate, checkIn, upcoming: length === toPassing ? encounters[0] : undefined, rain: options.weather === 'rain', wind: options.headwindKmh ?? 0 } : undefined;
    const distance = Math.max(0, Math.min(length, action?.km ?? length));
    const minutes = distance / forecast.speedKmh * 60;
    const used = distance * forecast.consumption / 100;
    energy += used;
    socPct = Math.max(0, socPct - used * 100 / vehicle.batteryKwh);
    km += distance;
    if (mode === 'fast') fastKm += distance;
    driveMinutes += minutes;
    dogMinutes += minutes;
    totalMinutes += minutes;
    drive(minutes, socPct, minutes * stressRate);
    if (comparison && action?.mode) mode = action.mode;
    if (distance + 1e-7 < length) continue;
    if (length === toDelay && approach) {
      delayed = true;
      drive(approach.delay, socPct, 0);
      totalMinutes += approach.delay;
      yield { ...snapshot(), type: 'notice', title: 'Verzögerung auf der Anfahrt',
        text: 'Verkehr und Pausen kosten ' + Math.round(approach.delay) + ' Minuten. Prüfe deinen Check-in.' };
    }
    if (length === toPassing) {
      const encounter = encounters.shift()!;
      yield* park(passingKind(encounter), undefined, { encounter, leg, rain: options.weather === 'rain' });
    }
    if (length === toBreak) {
      dogMinutes = 0;
      breaks++;
      drive(TOW_DOG_BREAK_MIN, socPct, 0);
      totalMinutes += TOW_DOG_BREAK_MIN;
      yield { ...snapshot(), type: 'notice', title: 'Gassipause', text: 'Der Hund läuft eine Runde. +15 Minuten.' };
    }
    if (charge && charge.km === length) {
      const stop = { ...charge, km };
      yield { ...snapshot(), type: 'charge', charge: stop };
      if (!stop.recovery && !stop.uncouple) yield* park('charger', undefined, { legend: !!stop.legend });
      socPct = stop.target;
      totalMinutes += stop.minutes;
      charges.push(stop);
      drive(stop.minutes, socPct, stop.recovery ? 12 : 0, stop.costEur);
      if (stop.uncouple) yield* park('couple');
    }
  }
  const fastShare = fastKm / leg.distanceKm;
  const camera = fastKm ? forecastTourRoad({ ...options, mode: 'fast' }) : forecast;
  return { mode, mixed: fastShare > 0 && fastShare < 1 - 1e-7, fastShare,
    road: { ...forecast, driveMinutes, totalMinutes, breaks, dogMinutes, charges, endSocPct: socPct,
      cameraChance: camera.cameraChance * fastShare, fine: camera.fine, consumption: energy * 100 / leg.distanceKm } };
}

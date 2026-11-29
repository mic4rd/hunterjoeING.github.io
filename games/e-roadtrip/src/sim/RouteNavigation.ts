import { getCityById, getEdgeById } from '../data/europeMap';
import { getVehicleById } from '../data/vehicles';
import type { LevelConfig, LevelRouteLegSpec, RunState } from '../types';
import { INNSBRUCK_HOTEL_LABEL } from '../data/cityLayouts/innsbruck';
import { MONTPELLIER_HOTEL_LABEL } from '../data/cityLayouts/montpellier';
import { montpellierApproach } from './RegionalCity';
import { winterCityRoute } from './WinterCity';
import {
  CITY_TRANSITION_MINUTES, getActiveRouteLegs, isPendingStop, liveRouteCruiseKmh, plannedRoadStopsOnLeg
} from './RoutePlanner';

interface NavigationSegment {
  highwayName: string;
  from: string;
  to: string;
  remainingKm: number;
  current: boolean;
}

interface RemainingRoute {
  destination: string;
  segments: NavigationSegment[];
  remainingKm: number;
  etaMinutes: number;
}

function stageDestination(run: RunState, leg: LevelRouteLegSpec, index: number, city: string): string | undefined {
  if (leg.citySegmentAtEnd === 'hannover_messe') return 'Hannover Messe';
  if (leg.citySegmentAtEnd === 'innsbruck_finish') return `Innsbruck · ${INNSBRUCK_HOTEL_LABEL}`;
  if (leg.citySegmentAtEnd === 'montpellier_finish') return MONTPELLIER_HOTEL_LABEL;
  if (leg.overnightAtEnd && !run.triggeredEventIds.includes(`evt_hotel_overnight@${index}`)) return `Schlafpause · ${city}`;
  if (leg.destinationAtEnd) return city;
  if (leg.citySegmentAtEnd === 'ferry_denmark') return `Fährterminal · ${city}`;
  if (leg.citySegmentAtEnd === 'aachen_finish') return city;
  return undefined;
}

export function buildRemainingRoute(level: LevelConfig, run: RunState): RemainingRoute {
  const legs = getActiveRouteLegs(level, run.plan);
  const vehicle = getVehicleById(run.plan.vehicleId);
  const route: RemainingRoute = { destination: '', segments: [], remainingKm: 0, etaMinutes: 0 };

  for (let index = run.currentLegIndex; index < legs.length; index++) {
    const leg = legs[index];
    const edge = getEdgeById(leg.edgeId);
    const current = index === run.currentLegIndex;
    const from = getCityById(leg.reverse ? edge.toCityId : edge.fromCityId).name;
    const to = getCityById(leg.reverse ? edge.fromCityId : edge.toCityId).name;
    const startKm = current ? Math.max(0, Math.min(edge.distanceKm, run.legProgressKm)) : 0;
    const charger = plannedRoadStopsOnLeg(run.plan, leg, index).find(({ stop, progress }) =>
      progress * edge.distanceKm >= startKm && isPendingStop(run, stop)
    );
    const endKm = charger ? charger.progress * edge.distanceKm : edge.distanceKm;
    const remainingKm = endKm - startKm;
    const destination = charger?.station.name ?? stageDestination(run, leg, index, to) ??
      (index === legs.length - 1 ? to : undefined);

    if (remainingKm > 0 || destination) {
      const endpoint = leg.citySegmentAtEnd === 'innsbruck_finish'
        ? winterCityRoute(run.plan.selectedRouteId).innsbruckApproach.label
        : leg.citySegmentAtEnd === 'montpellier_finish' ? montpellierApproach(run.plan.selectedRouteId).exit.label : to;
      route.segments.push({ highwayName: edge.highwayName, from, to: charger?.station.name ?? endpoint, remainingKm, current });
    }
    route.remainingKm += remainingKm;

    route.etaMinutes += remainingKm / liveRouteCruiseKmh(run, leg, edge, index, vehicle) * 60;
    if (!charger && leg.citySegmentAtEnd) {
      route.etaMinutes += CITY_TRANSITION_MINUTES[leg.citySegmentAtEnd] ?? 0;
    }

    if (destination) {
      route.destination = destination;
      break;
    }
  }

  return route;
}

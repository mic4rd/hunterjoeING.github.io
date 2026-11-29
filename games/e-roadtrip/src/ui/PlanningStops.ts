import type { CampaignSave, LevelConfig, LevelRouteLegSpec, PlannedStop, RouteOption, TripPlan } from '../types';
import { getVehicleById } from '../data/vehicles';
import { getChargerById } from '../data/europeMap';
import {
  createDefaultPlan, getActiveRouteLegs, getActiveRouteOption, getReturnRouteOption, isStationOnLeg,
  levelHasReturnRoutes, routeOutboundLegs, routeReturnLegs, snapSpeedKmh
} from '../sim/RoutePlanner';

function routeSuggestions(route: RouteOption, legs: LevelRouteLegSpec[]) {
  return (route.suggestedPlannedStops ?? route.defaultPlannedStops ?? []).flatMap(stop => {
    const legIndex = legs.indexOf(route.legs[stop.legIndex]);
    return legIndex < 0 ? [] : [{ ...stop, legIndex }];
  });
}

function stopGroups(level: LevelConfig, plan: TripPlan) {
  const outbound = getActiveRouteOption(level, plan);
  if (!levelHasReturnRoutes(level)) {
    return [{ key: `${level.id}:out:${outbound.id}`, legs: outbound.legs, suggested: routeSuggestions(outbound, outbound.legs), offset: 0 }];
  }
  const inbound = getReturnRouteOption(level, plan);
  const outgoing = routeOutboundLegs(outbound);
  const incoming = routeReturnLegs(inbound);
  return [
    {
      key: `${level.id}:out:${outbound.id}`, legs: outgoing, offset: 0,
      suggested: routeSuggestions(outbound, outgoing)
    },
    {
      key: `${level.id}:return:${inbound.id}`, legs: incoming, offset: outgoing.length,
      suggested: routeSuggestions(inbound, incoming)
    }
  ];
}

export function loadPlanningStops(level: LevelConfig, plan: TripPlan, save: Pick<CampaignSave, 'planningStops'>): void {
  plan.plannedStops = stopGroups(level, plan).flatMap(group => {
    const saved = save.planningStops?.[group.key];
    const stops = Array.isArray(saved) ? saved : group.suggested;
    return stops.flatMap(stop => {
      const station = typeof stop?.chargerId === 'string' ? getChargerById(stop.chargerId) : undefined;
      return station && Number.isInteger(stop.legIndex) && isStationOnLeg(station, group.legs[stop.legIndex]) &&
        Number.isFinite(stop.targetSocPct) && stop.targetSocPct >= 0 && stop.targetSocPct <= 100
        ? [{ ...stop, legIndex: stop.legIndex + group.offset }] : [];
    });
  });
}

export function loadPlayerRoute(level: LevelConfig, plan: TripPlan, save: Pick<CampaignSave, 'planningStops'>): void {
  loadPlanningStops(level, plan, save);
  const maxSpeed = getVehicleById(plan.vehicleId).maxSpeedKmh;
  getActiveRouteLegs(level, plan).forEach((leg, i) => {
    if (leg.suggestedTargetSpeedKmh !== undefined) {
      plan.legPlans[i].targetSpeedKmh = snapSpeedKmh(leg.suggestedTargetSpeedKmh, maxSpeed);
    }
  });
}

export function createPlayerPlan(level: LevelConfig, vehicleId: string, save: CampaignSave): TripPlan {
  const plan = createDefaultPlan(level, vehicleId);
  loadPlayerRoute(level, plan, save);
  return plan;
}

export function suggestedLegs(level: LevelConfig, plan: TripPlan, save: CampaignSave): Set<number> {
  return new Set(stopGroups(level, plan).flatMap(group => Array.isArray(save.planningStops?.[group.key])
    ? [] : group.suggested.map(stop => stop.legIndex + group.offset)));
}

export function rememberPlanningStops(level: LevelConfig, plan: TripPlan, save: CampaignSave, legIndex?: number): void {
  const store = save.planningStops ??= {};
  for (const group of stopGroups(level, plan)) {
    const contains = (index: number) => index >= group.offset && index < group.offset + group.legs.length;
    if (legIndex !== undefined && !contains(legIndex)) continue;
    store[group.key] = plan.plannedStops.filter(stop => contains(stop.legIndex))
      .map((stop): PlannedStop => ({ ...stop, legIndex: stop.legIndex - group.offset }));
  }
}

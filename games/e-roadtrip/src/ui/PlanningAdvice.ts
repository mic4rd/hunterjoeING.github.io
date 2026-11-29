import type { LevelConfig, RouteOption, TripPlan, VehicleSpec } from '../types';
import { getEdgeById } from '../data/europeMap';
import { SUBSCRIPTIONS } from '../data/subscriptions';
import { computeSubscriptionTripCost, estimateChargeSession, getBestPriceForStation } from '../sim/EnergyModel';
import {
  createDefaultPlan, evaluateTripPlan, getActiveRouteOption, levelHasReturnRoutes,
  routeOutboundLegs, type PlanForecast
} from '../sim/RoutePlanner';
import { loadPlayerRoute } from './PlanningStops';
import { NETWORK_LABELS } from './TripDisplay';

export function subscriptionsForLevel(level: LevelConfig): typeof SUBSCRIPTIONS {
  const french = level.id === 'level_2_family_summer';
  return SUBSCRIPTIONS.filter(sub => {
    if (french && (sub.provider === 'enbw' || sub.provider === 'ewego')) return false;
    return french || (sub.provider !== 'atlante' && sub.provider !== 'vianeo');
  });
}

export function adviseSubscription(level: LevelConfig, forecast: PlanForecast, vehicle: VehicleSpec) {
  const sessions = forecast.legForecasts.flatMap(leg => leg.stopSummaries)
    .filter(stop => stop.departSoc > stop.arriveSoc && stop.arriveSoc > 0 && !stop.station.fairStay)
    .map(({ station, arriveSoc, departSoc }) => {
      const quote = estimateChargeSession(vehicle, station, arriveSoc, departSoc, []);
      return { station, kwh: quote.kwhAdded, basePrice: quote.tariff.pricePerKwh };
    });
  let best = { id: 'adhoc', savingsEur: 0, text: 'Für die geplanten Ladestopps rechnet sich derzeit kein einzelnes Zusatzabo.' };
  if (sessions.length === 0) {
    return { ...best, text: 'Sobald du einen Ladestopp mit Energiebedarf planst, prüfen wir die Tarife.' };
  }
  for (const sub of subscriptionsForLevel(level)) {
    if (sub.id === 'adhoc' || (sub.id === 'tesla_suc' && vehicle.isTesla)) continue;
    const networks = new Set<string>();
    let savings = -computeSubscriptionTripCost([sub.id], vehicle);
    for (const stop of sessions) {
      const withSub = getBestPriceForStation(stop.station, [sub.id], vehicle).pricePerKwh;
      if (withSub >= stop.basePrice) continue;
      networks.add(NETWORK_LABELS[stop.station.network]);
      savings += (stop.basePrice - withSub) * stop.kwh;
    }
    const rounded = Math.round(savings * 100) / 100;
    if (rounded <= best.savingsEur) continue;
    best = { id: sub.id, savingsEur: rounded, text: `${sub.name} spart an deinen Stopps bei ${[...networks].join(' und ')} ca. ${rounded.toLocaleString('de-DE', { minimumFractionDigits: 2 })} € inklusive Grundgebühr-Anteil.` };
  }
  return best;
}

export function routeComparisonText(level: LevelConfig, plan: TripPlan): string {
  if (level.routeOptions.length < 2) return '';
  const hasReturn = levelHasReturnRoutes(level);
  const current = getActiveRouteOption(level, plan);
  const stats = (route: RouteOption) => {
    const candidate = createDefaultPlan(level, plan.vehicleId, route.id);
    loadPlayerRoute(level, candidate, {});
    const outbound = routeOutboundLegs(route);
    const legs = evaluateTripPlan(level, candidate).legForecasts.slice(0, outbound.length);
    return {
      route,
      distance: legs.reduce((sum, leg) => sum + leg.distanceKm, 0),
      ascent: legs.reduce((sum, leg) => sum + leg.elevationGainM, 0),
      energy: legs.reduce((sum, leg) => sum + leg.distanceKm * leg.consumptionKwh100 / 100, 0)
    };
  };
  const baseline = stats(current);
  const alternative = level.routeOptions.filter(route => route.id !== current.id)
    .map(stats).sort((a, b) => a.energy - b.energy)[0];
  const delta = (value: number, unit: string, more: string, less: string, same: string) =>
    Math.round(value) === 0 ? same : `${Math.abs(Math.round(value)).toLocaleString('de-DE')} ${unit} ${value > 0 ? more : less}`;
  const distance = delta(alternative.distance - baseline.distance, 'km', 'länger', 'kürzer', 'gleich lang');
  const ascent = delta(alternative.ascent - baseline.ascent, 'Höhenmeter', 'mehr bergauf', 'weniger bergauf', 'mit gleichem Anstieg');
  const energy = delta(alternative.energy - baseline.energy, 'kWh', 'mehr', 'weniger', 'gleich viel Energie');
  return `${alternative.route.shortLabel} ist ${hasReturn ? 'auf dem Hinweg ' : ''}gegenüber ${current.shortLabel} ${distance}, führt ${ascent} und braucht bei vorgeschlagenem Tempo etwa ${energy}.`;
}

import type { CityNode, HighwayEdge } from '../types';
import { projectMapPoint } from './europeGeography';
import { SCOTLAND_LEGS, SCOTLAND_NODES } from './routes/scotlandTour';

export const SCOTLAND_CITIES: CityNode[] = Object.entries(SCOTLAND_NODES).map(([id, [name, country, lat, lon]]) => {
  const { x, y } = projectMapPoint([lat, lon]);
  return { id, name, country, mapX: x, mapY: y, isMajor: id === 'glasgow' };
});

export const SCOTLAND_EDGES: HighwayEdge[] = SCOTLAND_LEGS.map(leg => {
  const [, , fromLat, fromLon] = SCOTLAND_NODES[leg.from];
  const [, , toLat, toLon] = SCOTLAND_NODES[leg.to];
  return {
    id: leg.id, fromCityId: leg.from, toCityId: leg.to, highwayName: leg.roadName, distanceKm: leg.distanceKm,
    speedLimitKmh: 0, elevationGainM: 0, elevationLossM: 0, baseTrafficRisk: 0, policeRiskBase: 0, tollEur: 0,
    defaultWeather: 'clear',
    waypoints: [[fromLat, fromLon] as const, ...leg.via, [toLat, toLon] as const].map(projectMapPoint)
  };
});

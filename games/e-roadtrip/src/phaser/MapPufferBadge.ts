import type * as Phaser from 'phaser';
import type { PlanForecast } from '../sim/RoutePlanner';
import type { CityNode } from '../types';
import { pufferForecast, pufferPoints, pufferZoneRange, PUFFER_COLORS, PUFFER_ZERO_COLOR } from '../ui/PufferPoker';
import type { MapDecoration } from './EuropeMapLabels';

export function createMapPufferBadge(scene: Phaser.Scene, city: CityNode, forecast: PlanForecast, isLight: boolean): MapDecoration {
  const arrival = pufferForecast(forecast.valid, forecast.exactFinalArrivalSocPct);
  const zone = arrival.zone;
  const title = zone ? `Ziel ${arrival.socText} · ${pufferPoints(zone.points)}` : 'Ziel nicht erreichbar';
  const hint = zone
    ? arrival.index === 0 ? 'Puffer-Poker-Zone' : `Zone ${pufferZoneRange(zone)}`
    : 'Puffer-Poker · 0 %';
  const color = Number.parseInt((zone ? PUFFER_COLORS[arrival.index] : PUFFER_ZERO_COLOR).slice(1), 16);
  const text = scene.add.text(0, -5, title, {
    fontFamily: 'system-ui, sans-serif', fontSize: '11px', fontStyle: 'bold',
    color: isLight ? '#101a2b' : '#f3f6fc', resolution: 3
  }).setOrigin(0.5);
  const detail = scene.add.text(0, 8, hint, {
    fontFamily: 'system-ui, sans-serif', fontSize: '10px',
    color: isLight ? '#36455c' : '#cbd5e1', resolution: 3
  }).setOrigin(0.5);
  const width = Math.max(text.width, detail.width) + 16;
  const height = 36;
  const background = scene.add.rectangle(0, 0, width, height, isLight ? 0xf8fafc : 0x121d30, 0.97);
  background.setStrokeStyle(1, color);
  const line = scene.add.rectangle(0, height / 2 - 1.5, width, 3, color);
  const tether = scene.add.graphics();
  const object = scene.add.container(city.mapX, city.mapY, [tether, background, line, text, detail]);
  const pointToCity = (x: number, y: number, zoom: number) => {
    tether.clear().lineStyle(1.4, color, 0.94)
      .lineBetween(0, 0, (city.mapX - x) * zoom, (city.mapY - y) * zoom);
  };
  return { id: 'puffer-arrival', kind: 'arrival', object, x: city.mapX, y: city.mapY, width, height, pointToCity };
}

import type * as Phaser from 'phaser';
import type { CaravanSpec } from '../data/caravans';
import { isMotorway } from '../data/driveModes';
import type { TourStep } from '../sim/TourDrive';
import { applyVehicleScale } from './VehicleSprites';

export type RoadStep = Extract<TourStep, { type: 'drive' }>;
export interface RoadView { step: RoadStep; van: CaravanSpec; vehicleId: string }

export function caravanRoof(scene: Phaser.Scene, van: CaravanSpec) {
  const g = scene.add.graphics().setDepth(10);
  const w = van.widthM * 10, h = (van.lengthM - 1) * 10;
  const stripe = van.brand === 'Kip' ? 0xe8a937 : van.brand === 'Eriba' ? 0x159f9a : 0x435771;
  g.lineStyle(2, 0xc6d0cf).strokeTriangle(-6, -h / 2, 0, -h / 2 - 10, 6, -h / 2);
  g.fillStyle(0x091323, 0.42).fillRoundedRect(-w / 2 + 2, -h / 2 + 3, w, h, 5);
  g.fillStyle(0x111827).fillRect(-w / 2 - 1.5, -4, w + 3, 10);
  g.fillStyle(0xd1dadd).fillRoundedRect(-w / 2, -h / 2, w, h, 5);
  g.fillStyle(0xfffdf4).fillRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 5, 4);
  g.fillStyle(stripe).fillRect(-w / 2, -h / 2 + 7, w, 3);
  g.fillStyle(0x93aaaf).fillRect(-5, -3, 10, 10);
  g.fillStyle(0xc7e5eb).fillRect(-4, -2, 8, 7);
  for (const side of [-1, 1]) g.fillStyle(0xdc4234).fillRect(side * (w / 2 - 4) - 2, h / 2 - 3, 4, 3);
  return g;
}

export function buildScotlandRoad(scene: Phaser.Scene, view: RoadView, mid: (y: number) => number,
  tangent: (y: number) => number, spacing: () => number) {
  const car = applyVehicleScale(scene.add.image(0, 0, 'car_' + view.vehicleId)).setDepth(10);
  const van = caravanRoof(scene, view.van);
  const truck = applyVehicleScale(scene.add.image(0, 0, 'npc_truck')).setDepth(8);
  const traffic = ['npc_fast_red', 'npc_compact_green', 'npc_van_white', 'npc_sedan_blue']
    .map(key => applyVehicleScale(scene.add.image(0, 0, key)).setDepth(8));
  const trees = Array.from({ length: 54 }, (_, i) => scene.add.image(0, 0, 'pixel_tree').setScale(0.7 + (i % 4) * 0.19));
  const weather = scene.add.graphics().setDepth(15);
  let travel = 0;
  return (dt: number) => {
    const { width: w, height: h } = scene.scale;
    const { leg, mode, forecast, rain } = view.step;
    const motorway = isMotorway(leg), single = leg.roadType === 'single_track';
    const side = leg.country === 'UK' ? -1 : 1;
    const lane = single ? 0 : side * spacing() * (motorway ? (mode === 'fast' ? 0 : 1) : 0.5);
    travel += dt * forecast.speedKmh * 2;
    const y = Math.min(h * 0.59, h - 100);
    car.setPosition(mid(y) + lane, y).setRotation(tangent(y));
    const behind = y + 24 + (view.van.lengthM + 1) * 5;
    van.setPosition(mid(behind) + lane, behind).setRotation(tangent(behind));
    const ahead = y - Math.max(124, h * 0.29);
    truck.setVisible(!single && mode === 'calm').setPosition(mid(ahead) + lane, ahead).setRotation(tangent(ahead));
    traffic.forEach((npc, i) => {
      const ny = ((h + 120) * (i + 0.25) / 4 + travel * (motorway ? -0.18 : 1.45)) % (h + 120);
      const v = (ny + h + 120) % (h + 120) - 60;
      const offset = motorway ? (mode === 'fast' || i % 2 === 0 ? -side : 0) : -side * 0.5;
      npc.setPosition(mid(v) + spacing() * offset, v).setRotation(tangent(v) + (motorway ? 0 : Math.PI)).setVisible(!single);
    });
    trees.forEach((tree, i) => {
      const ty = (i * 143 + travel) % (h + 96) - 48;
      const bank = (single ? 86 : motorway ? spacing() * 1.55 + 64 : 151) + ((i * 67) % Math.max(40, w / 2 - 150));
      tree.setPosition(mid(ty) + (i % 2 ? 1 : -1) * bank, ty);
    });
    weather.clear();
    if (rain) {
      weather.fillStyle(0x3a516c, 0.22).fillRect(0, 0, w, h).lineStyle(1, 0xceeaff, 0.5);
      for (let i = 0; i < 105; i++) {
        const x = (i * 223) % w, drop = (i * 71 + travel * 2) % h;
        weather.lineBetween(x, drop, x - 4, drop + 12);
      }
    }
  };
}

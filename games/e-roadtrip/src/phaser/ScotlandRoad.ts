import type * as Phaser from 'phaser';
import type { CaravanSpec } from '../data/caravans';
import type { TourStep } from '../sim/TourDrive';
import { applyVehicleScale } from './VehicleSprites';
import { roadBackdrop, roadGeometry } from './ScotlandHighway';
import { juneWeather } from './HighlandArt';

export type RoadStep = Extract<TourStep, { type: 'drive' }>;
export interface RoadView { step: RoadStep; van: CaravanSpec; vehicleId: string; minute?: number }

export function loadCaravan(scene: Phaser.Scene, van: CaravanSpec) {
  if (!scene.textures.exists(van.id)) scene.load.image(van.id, './assets/sprites/caravans/' + van.id + '.webp');
}

export function caravanRoof(scene: Phaser.Scene, van: CaravanSpec) {
  const w = van.widthM * 10, h = (van.lengthM - 1) * 10;
  const shadow = scene.add.rectangle(3, 4, w, h, 0x142532, 0.42);
  const roof = scene.add.image(0, -5, van.id).setDisplaySize(w + 4, h + 12);
  return scene.add.container(0, 0, [shadow, roof]).setDepth(10);
}

export function buildScotlandRoad(scene: Phaser.Scene, view: RoadView) {
  const { leg, rain, time } = view.step;
  const { dual, track, axis, side, lane } = roadGeometry(leg);
  const backdrop = roadBackdrop(scene, leg);
  const car = applyVehicleScale(scene.add.image(0, 0, 'car_' + view.vehicleId)).setDepth(10);
  const van = caravanRoof(scene, view.van);
  const truck = applyVehicleScale(scene.add.image(0, 0, 'npc_truck')).setDepth(8);
  const traffic = track ? [] : ['npc_fast_red', 'npc_compact_green', 'npc_van_white', 'npc_sedan_blue']
    .map(key => applyVehicleScale(scene.add.image(0, 0, key)).setDepth(8));
  const weather = juneWeather(scene, time, rain, track && time % 1440 < 480);
  let travel = 0;
  return (dt: number) => {
    const { width: w, height: h } = scene.scale;
    const { mode, forecast } = view.step;
    travel += dt * forecast.speedKmh * 2;
    backdrop(travel);
    const mid = (y: number) => w / 2 + axis(y - travel);
    const tangent = (y: number) => Math.atan2(mid(y - 12) - mid(y + 12), 24);
    const y = Math.min(h * 0.59, h - 110);
    const angle = tangent(y);
    car.setPosition(mid(y) + lane, y).setRotation(angle);
    const length = (view.van.lengthM + 1) * 5, tow = tangent(y + 24 + length / 2);
    van.setPosition(car.x - 24 * Math.sin(angle) - length * Math.sin(tow),
      y + 24 * Math.cos(angle) + length * Math.cos(tow)).setRotation(tow);
    const ahead = y - Math.max(124, h * 0.29);
    truck.setVisible(!track && mode === 'calm').setPosition(mid(ahead) + lane, ahead).setRotation(tangent(ahead));
    traffic.forEach((npc, i) => {
      const overtaking = dual && i === 0;
      const ny = (h + 120) * (i + 0.33) / traffic.length + travel * (overtaking ? -0.21 : 1.55);
      const v = (ny % (h + 120) + h + 120) % (h + 120) - 60;
      const offset = overtaking ? side * 29 : -side * (dual ? i % 2 ? 70 : 29 : 24);
      npc.setPosition(mid(v) + offset, v).setRotation(tangent(v) + (overtaking ? 0 : Math.PI));
    });
    weather(dt, view.minute);
  };
}

import { bakePixels } from './ScotlandPixels';
import { paintTerminal } from './TerminalArt';
import { paintStop } from './ScotlandStops';
import { buildTraffic, paintPassingPlace } from './PassingView';
import { juneWeather } from './HighlandArt';
import { livestock } from '../sim/SingleTrack';
import type * as Phaser from 'phaser';
import { REVERSE_LIMIT, driveRig, isPassing, isPitch, rigBodies } from '../sim/Manoeuvres';
import type { TrailerRig } from './TrailerRig';
import { caravanRoof } from './ScotlandRoad';
import { applyVehicleScale } from './VehicleSprites';

export function buildManoeuvreView(scene: Phaser.Scene, rig: TrailerRig, vehicleId: string) {
  const { kind, target } = rig.yard;
  const passing = isPassing(kind), pitch = isPitch(kind);
  const terminal = ['deck', 'exit', 'kiosk', 'gate', 'shuttle'].includes(kind);
  const animal = rig.traffic && livestock(rig.traffic.event);
  const top = Math.min(-500, rig.yard.start.y - 390);
  const height = Math.max(500, rig.yard.start.y + 430) - top;
  const background = bakePixels(scene, 1600, height, p => {
    p.c.translate(800, -top);
    if (passing) paintPassingPlace(p, rig, top, height);
    else if (terminal) paintTerminal(p, rig.yard);
    else paintStop(p, rig);
  });
  scene.add.image(0, top, background).setOrigin(0.5, 0);
  const car = (x: number, y: number, key: string) => applyVehicleScale(scene.add.image(x, y, key)).setDepth(5);
  if (kind === 'deck' || kind === 'exit') {
    const direction = kind === 'exit' ? -1 : 1;
    for (const sign of [-1, 1]) for (let i = 0; i < 3; i++)
      car(sign * 55, direction * (-34 - i * 75), ['npc_sedan_blue', 'npc_van_white', 'npc_fast_black'][i]);
    for (const sign of [-1, 1]) for (let i = 0; i < 2; i++)
      car(sign * 110, direction * (-45 - i * 94), i ? 'npc_truck' : 'npc_fast_red');
    if (kind === 'deck') car(0, -144, 'npc_compact_green');
  } else if (kind === 'kiosk' || kind === 'gate') {
    for (const i of [-3, -2, -1, 1, 2, 3]) car(i * 118, 43 + i * 23, i % 2 ? 'npc_van_white' : 'npc_sedan_blue');
  } else if (pitch) {
    for (const sign of [-1, 1]) for (let i = 0; i < 5; i++) {
      const x = sign * (103 + i * 104) - 19;
      if (i % 2) car(x, target.y + 44, i === 1 ? 'npc_sedan_blue' : 'npc_compact_green');
      else caravanRoof(scene, rig.van).setPosition(x, target.y + 40);
    }
  } else if (!passing && !terminal) {
    for (const sign of [-1, 1]) for (let i = 0; i < 7; i++) {
      if ((sign + i) % 3) car(sign * (94 + 53 * i), -35, ['npc_van_white', 'npc_fast_red', 'npc_sedan_blue'][i % 3]);
    }
  }
  const g = scene.add.graphics();
  if (!animal) {
    g.fillStyle(0x3aeda4, 0.26).fillRect(target.x, target.y, target.w, target.h);
    g.lineStyle(4, 0x144b40).strokeRect(target.x, target.y, target.w, target.h);
    g.lineStyle(2, 0x94ffbc).strokeRect(target.x, target.y, target.w, target.h);
  }
  const player = car(0, 0, 'car_' + vehicleId);
  const van = caravanRoof(scene, rig.van);
  const traffic = rig.traffic && buildTraffic(scene, rig);
  const weather = juneWeather(scene, rig.context.time ?? 720, !!rig.context.rain);
  let last = 0;
  const lines = scene.add.graphics().setDepth(4);
  const camera = scene.cameras.main;
  return (steer: number) => {
    const { pose } = rig;
    const bodies = rigBodies(pose, rig.van);
    player.setPosition(bodies.car.x, bodies.car.y).setRotation(pose.yaw);
    if (kind === 'couple') van.setPosition(0, (rig.van.lengthM + 1) * 5);
    else van.setPosition(bodies.trailer.x, bodies.trailer.y).setRotation(bodies.trailer.yaw);
    traffic?.();
    weather(rig.log.seconds - last);
    last = rig.log.seconds;
    const span = passing ? rig.traffic?.event.following ? 574 : 530 : terminal ? 522 : kind === 'visitor' || rig.context.legend ? 548 : 466;
    camera.setZoom(Math.min(scene.scale.width / 325, scene.scale.height / span, 2.1));
    const follow = rig.traffic?.event.following;
    const cy = passing ? Math.max(36, pose.y - 145 + (follow ? 89 : 0)) : terminal ? 28 : kind === 'visitor' || rig.context.legend ? -12 : 0;
    const delta = pose.y + 35 - cy;
    const offset = Math.sign(delta) * Math.max(0, Math.abs(delta) - 170);
    camera.centerOn(0, passing ? Math.min(cy, pose.y + 53) : cy + offset);
    lines.clear();
    if (rig.look || rig.log.guided) {
      lines.lineStyle(1.5, 0xf9df72).lineBetween(pose.x, pose.y, target.x + target.w / 2, target.y + target.h / 2);
      lines.lineStyle(2, 0xffdc6b).strokeRect(target.x - 4, target.y - 4, target.w + 8, target.h + 8);
    }
    if (!rig.done && (rig.yard.reverse || pose.speed < 0)) {
      let future = { ...pose, speed: -REVERSE_LIMIT };
      for (let i = 0; i < 24; i++) {
        future = driveRig(future, rig.van, kind, -1, steer, 0.09, rig.assist);
        const { hitch, rear } = rigBodies(future, rig.van);
        const point = kind === 'couple' ? hitch : rear;
        for (const side of [-1, 1]) {
          const r = side * (kind === 'couple' ? 4 : rig.van.widthM * 5);
          lines.fillStyle(i < 16 ? 0xfde58b : 0xff9e68).fillCircle(point.x + r * Math.cos(point.yaw), point.y + r * Math.sin(point.yaw), 1.4);
        }
      }
    }
  };
}

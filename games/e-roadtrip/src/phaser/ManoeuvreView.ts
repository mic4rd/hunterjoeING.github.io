import type * as Phaser from 'phaser';
import { REVERSE_LIMIT, driveRig, isPassing, isPitch, rigBodies } from '../sim/Manoeuvres';
import type { TrailerRig } from './TrailerRig';
import { caravanRoof } from './ScotlandRoad';
import { applyVehicleScale } from './VehicleSprites';

export function buildManoeuvreView(scene: Phaser.Scene, rig: TrailerRig, vehicleId: string) {
  const { kind, walls, target } = rig.yard;
  const passing = isPassing(kind), pitch = isPitch(kind);
  const gate = kind === 'gate' || kind === 'kiosk';
  const sea = kind === 'deck' || kind === 'exit';
  const train = kind === 'shuttle';
  const g = scene.add.graphics();
  const label = (x: number, y: number, text: string, color = '#ffffff', size = 12) =>
    scene.add.text(x, y, text, { fontFamily: 'monospace', fontSize: size, fontStyle: 'bold', color,
      align: 'center', backgroundColor: '#152a36', padding: { x: 6, y: 4 } }).setOrigin(0.5).setResolution(2);
  const rect = (color: number, x: number, y: number, w: number, h: number) => g.fillStyle(color).fillRect(x, y, w, h);
  const car = (x: number, y: number, key: string) => applyVehicleScale(scene.add.image(x, y, key)).setDepth(5);
  const road = 0x4a5762, stripe = 0xffd365;
  rect(passing || pitch ? 0x347054 : sea ? 0x174a63 : 0x394957, -1800, -1100, 3600, 2000);
  if (passing || pitch) {
    for (let i = 0; i < 240; i++) {
      const x = (i % 2 ? -1 : 1) * (100 + (i * 193) % 610);
      const y = (i * 101) % 1480 - 980;
      if (pitch && (y < 12 && y > -215 || Math.abs(x) < 165)) continue;
      scene.add.image(x, y, 'pixel_tree').setScale(0.6 + i % 5 * 0.11);
    }
  }
  if (passing) {
    rect(0x949180, -34, -1000, 68, 1700);
    rect(road, -31, -1000, 62, 1700);
    const side = kind === 'wait' ? 1 : -1;
    g.fillStyle(road).fillPoints([{ x: 29 * side, y: -218 }, { x: 67 * side, y: -132 },
      { x: 67 * side, y: 132 }, { x: 29 * side, y: 218 }], true);
    for (let i = -10; i < 5; i++) for (const sign of [-1, 1]) {
      if (sign === side && Math.abs(i) <= 2) continue;
      rect(0xe3e9dd, sign * 36, i * 90, 4, 8);
      rect(0xfa7746, sign * 36, i * 90, 4, 3);
    }
    g.fillStyle(0xffffff).fillRect(-98, -110, 4, 28);
    g.fillStyle(0xfafafa).fillPoints([{ x: -96, y: -138 }, { x: -80, y: -122 }, { x: -96, y: -106 }, { x: -112, y: -122 }], true);
    label(-98, -78, 'PASSING\nPLACE', '#fff', 10);
  } else if (sea || train) {
    rect(0x283743, -154, -500, 308, 520);
    rect(road, -142, -500, 284, 497);
    rect(0x73808a, -57, -12, 114, 480);
    for (let i = 0; i < 21; i++) rect(0x475662, -52, 10 + 5 * i, 104, 2);
    for (const sign of [-1, 1]) {
      rect(stripe, sign * 48, 0, 3, 410);
      if (!train) {
        for (let i = 0; i < 3; i++) car(sign * 65, -44 - i * 83, i === 0 ? 'npc_sedan_blue' : 'npc_van_white');
        rect(0xded9c6, sign * 93, -320, 2, 312);
      } else {
        for (let i = 0; i < 5; i++) {
          rect(0xb6c2c6, sign * 65 - 27, -365 + 87 * i, 54, 81);
          rect(0x364451, sign * 65 - 15, -347 + 87 * i, 30, 42);
        }
      }
    }
    label(-100, 68, train ? 'LARGE' : 'RAMPE');
    label(91, 142, train ? 'LE SHUTTLE' : 'DFDS · B', '#ffe291');
    if (kind === 'deck') car(0, -144, 'npc_compact_green');
  } else if (gate) {
    for (let i = -2; i <= 2; i++) {
      rect(road, i * 118 - 44, -430, 88, 860);
      rect(stripe, i * 118 + 38, -400, 2, 840);
      if (i) car(i * 118, i * 41, 'npc_van_white');
    }
    label(-92, -118, kind === 'gate' ? 'DFDS · B' : 'LARGE');
    label(0, -159, 'CHECK-IN');
  } else {
    rect(road, -720, pitch && kind !== 'through' ? -224 : 0, 1440, 224);
    for (let i = -12; i <= 12; i++) rect(0xd9dfd6, i * 52, pitch && kind !== 'through' ? -111 : 119, 24, 2);
    for (const sign of [-1, 1]) {
      const x = sign * 109;
      rect(pitch ? 0x6e9466 : road, x - 36, target.y, 72, 99);
      if (pitch) caravanRoof(scene, rig.van).setPosition(x, target.y + 49);
      else car(x, target.y + 46, 'npc_van_white');
    }
    label(0, target.y + (rig.yard.reverse ? 135 : -28), pitch ? 'PITCH 07' :
      kind === 'visitor' ? 'BUS · CARAVAN' : kind === 'couple' ? 'KUPPLUNG' : 'DC · DRIVE THROUGH');
  }
  for (const wall of walls) {
    if ((kind === 'deck' && wall.y === -168) || kind === 'couple') continue;
    rect(pitch ? 0x1b4f38 : 0xa1aeb5, wall.x, wall.y, wall.w, wall.h);
    for (let dy = 2; dy < wall.h - 5; dy += 13)
      rect(pitch ? 0x47854d : stripe, wall.x, wall.y + dy, wall.w, 5);
  }
  g.fillStyle(0x3aeda4, 0.24).fillRect(target.x, target.y, target.w, target.h);
  g.lineStyle(2, 0x8effba).strokeRect(target.x, target.y, target.w, target.h);
  const player = car(0, 0, 'car_' + vehicleId);
  const van = caravanRoof(scene, rig.van);
  const oncoming = passing ? car(16, rig.oncomingY, 'npc_fast_red').setRotation(Math.PI) : undefined;
  const lines = scene.add.graphics().setDepth(4);
  const camera = scene.cameras.main;
  return (steer: number) => {
    const { pose } = rig;
    const bodies = rigBodies(pose, rig.van);
    player.setPosition(bodies.car.x, bodies.car.y).setRotation(pose.yaw);
    if (kind === 'couple') van.setPosition(0, (rig.van.lengthM + 1) * 5);
    else van.setPosition(bodies.trailer.x, bodies.trailer.y).setRotation(bodies.trailer.yaw);
    oncoming?.setY(rig.oncomingY);
    const span = passing ? 544 : sea || train ? 510 : 462;
    camera.setZoom(Math.min(scene.scale.width / 310, scene.scale.height / span, 2.1));
    const cy = passing ? Math.min(44, Math.max(pose.y + 55, -600)) : sea || train ? 32 : 0;
    const delta = pose.y + 35 - cy;
    const offset = Math.sign(delta) * Math.max(0, Math.abs(delta) - 170);
    camera.centerOn(0, passing ? cy : cy + offset);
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

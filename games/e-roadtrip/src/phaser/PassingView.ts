import type { TrailerRig } from './TrailerRig';
import { livestock } from '../sim/SingleTrack';
import { bakePixels, type Pixels } from './ScotlandPixels';
import { diamond, grid, highlands, phone } from './HighlandArt';
import { applyVehicleScale } from './VehicleSprites';

export function paintPassingPlace(p: Pixels, rig: TrailerRig, top: number, h: number) {
  const e = rig.traffic!.event;
  highlands(p, rig.context.leg, 800, top, h, 132);
  const side = e.side === 'left' ? -1 : 1;
  for (let y = top; y < top + h; y += 2) {
    const extra = livestock(e) ? 0 : Math.max(0, Math.min(38, (224 - Math.abs(y)) * 0.46));
    const left = -31 - (side === -1 ? extra : 0);
    p.box(left - 6, y, 74 + extra, 2, '#c3b489');
    p.box(left - 3, y, 68 + extra, 2, '#918777');
    p.box(left, y, 62 + extra, 2, '#5e6366');
    p.box(left + p.rand(60), y, 2 + p.rand(5), 1, '#41494d60');
    for (const x of [-16, 12]) p.box(x, y, 5, 2, '#777d7c55');
    if (y % 80 === 0) for (const s of [-1, 1]) {
      if (s === side && Math.abs(y) < 220) continue;
      p.box(s * 40 - 2, y, 5, 12, '#f1f1dd');
      p.box(s * 40 - 2, y + 2, 5, 4, '#232b31');
      p.box(s * 40 - 1, y + 2, 3, 2, '#f25c32');
    }
  }
  for (const s of [-1, 1]) {
    for (let y = top + 22; y < top + h - 60; y += 52) {
      if (s !== side || Math.abs(y) > 235) p.wall(s > 0 ? 62 : -72, y, 52, true);
      if (Math.abs(y) > 225 || s !== side) p.gorse(s * 86, y + 14, p.rand(2) === 0);
    }
  }
  if (!livestock(e)) diamond(p, side * 108, -64);
  grid(p, 0, -215, 62);
  phone(p, -side * 106, 86);
  for (let n = 0; n < 3; n++) p.sheep(-side * (94 + n * 12), -33 - n * 18);
}

function specialVehicle(p: Pixels, tractor: boolean) {
  p.box(6, 4, 26, 57, '#1e293b77');
  if (tractor) {
    for (const x of [2, 25]) {
      p.box(x, 6, 8, 13, '#222226');
      p.box(x - 1, 32, 10, 26, '#202529');
      for (let j = 0; j < 6; j++) p.box(x, 33 + j * 4, 8, 2, '#4b5358');
    }
    p.box(10, 3, 15, 52, '#286449');
    p.box(12, 5, 11, 19, '#80ae3b');
    p.box(6, 22, 23, 25, '#1b3542');
    p.box(8, 23, 19, 5, '#88b8bf');
    p.box(6, 29, 23, 16, '#ffcc3d');
    p.box(8, 31, 19, 9, '#ffe664');
    p.box(3, 28, 5, 5, '#fa7b27');
  } else {
    p.box(4, 2, 27, 61, '#8d9999');
    p.box(5, 3, 25, 58, '#f8f4df');
    p.box(7, 7, 21, 10, '#283e4c');
    p.box(8, 8, 19, 5, '#688b98');
    p.box(6, 20, 23, 3, '#b04e36');
    for (const y of [29, 45]) {
      p.box(11, y, 13, 10, '#788997');
      p.box(12, y + 1, 11, 6, '#c1d2d5');
    }
    for (const x of [5, 25]) p.box(x, 60, 5, 3, '#ad3020');
  }
}

export function buildTraffic(scene: Phaser.Scene, rig: TrailerRig) {
  const { event } = rig.traffic!;
  const animal = livestock(event);
  const { traffic } = event;
  const sprite = animal ? scene.add.image(0, 0, bakePixels(scene, 74, 70, p => {
    p.sheep(22, 20, traffic === 'cattle');
    p.sheep(48, 43, traffic === 'cattle');
    if (traffic === 'sheep') p.sheep(18, 54);
  })) : traffic === 'motorhome' || traffic === 'tractor'
    ? scene.add.image(0, 0, bakePixels(scene, 36, 66, p => specialVehicle(p, traffic === 'tractor')))
    : applyVehicleScale(scene.add.image(0, 0, traffic === 'post' ? 'npc_van_white' : 'npc_fast_red'));
  if (traffic === 'post') sprite.setTint(0xff5142);
  sprite.setDepth(6).setRotation(animal || event.following ? 0 : Math.PI);
  const wave = scene.add.image(0, 0, bakePixels(scene, 36, 34, p => {
    p.oval(18, 16, 17, 16, '#fef8d6');
    p.box(13, 14, 12, 12, '#bb6330');
    for (let i = 0; i < 4; i++) p.box(10 + i * 4, 5 + Math.abs(2 - i) * 2, 3, 14, '#bd6733');
    p.box(18, 19, 11, 4, '#bd6733');
    p.box(14, 16, 8, 7, '#ffb04f');
  })).setDepth(9);
  return () => {
    const { x, y, phase } = rig.traffic!;
    sprite.setPosition(x, animal ? 48 : y);
    wave.setPosition(x + 32, y).setRotation(Math.sin(rig.log.seconds * 14) * 0.35)
      .setVisible(!animal && !rig.log.blocked && !rig.log.contact && phase === 'passing' && Math.abs(y) < 110);
  };
}

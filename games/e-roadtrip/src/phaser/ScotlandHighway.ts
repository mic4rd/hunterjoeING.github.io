import { isMotorway } from '../data/driveModes';
import { SCOTLAND_NODES, type TourLeg } from '../data/routes/scotlandTour';
import { bakePixels, type Pixels } from './ScotlandPixels';
import { diamond, grid, highlands, phone } from './HighlandArt';

const HEIGHT = 1536;
const mode = (leg: TourLeg) => leg.roadType === 'single_track' ? 'track' : isMotorway(leg) ? 'dual' : 'land';
export function roadGeometry(leg: TourLeg) {
  const type = mode(leg), dual = type === 'dual', track = type === 'track';
  const radius = dual ? 100 : track ? 26 : 53;
  const axis = (y: number) => {
    const a = y * Math.PI * 2 / HEIGHT;
    return Math.sin(a * 2) * (track ? 38 : 18) + Math.sin(a * 3) * (track ? 12 : 8);
  };
  const side = leg.country === 'UK' ? -1 : 1;
  return { dual, track, radius, axis, side, lane: track ? 0 : side * (dual ? 70 : 24) };
}

function roadPaint(p: Pixels, leg: TourLeg, half: number) {
  const { dual, track, axis, radius } = roadGeometry(leg);
  const width = radius * 2;
  highlands(p, leg, half, 0, HEIGHT, radius + (track ? 87 : 66));
  for (let y = 0; y < HEIGHT; y += 2) {
    const x = Math.round(axis(y));
    const bay = track ? Math.min(36, Math.max(0, (136 - Math.abs(y % 512 - 256)) * 0.65)) : 0;
    const left = x - radius - (y < 512 || y > 1024 ? bay : 0), right = left + width + bay;
    const bank = dual ? 15 : 7;
    p.box(left - bank - p.rand(3), y, right - left + bank * 2 + 4, 2, '#a3a080');
    p.box(left - bank + 2, y, right - left + bank * 2 - 4, 2, dual ? '#636e73' : '#827f70');
    p.box(left, y, right - left, 2, track ? '#626566' : '#454e58');
    p.box(left + p.rand(right - left - 4), y, 3, 1, '#aeb4ac4a');
    if (track) continue;
    for (const s of [-1, 1]) {
      p.box(x + s * (radius - 5), y, 2, 2, '#fbf7de');
      p.box(x + s * (radius + 23), y, 4, 2, dual ? '#475460' : '#535544');
      if (dual) {
        p.box(x + s * (radius + 22), y, 2, 2, '#b5bdba');
        if (y % 48 < 20) p.box(x + s * 49 - 1, y, 2, 2, '#ebece0');
        p.box(x + s * 9 - 1, y, 2, 2, '#f0eed9');
      } else {
        p.box(x + s * (radius + 23), y, 6, 2, y % 10 === 0 ? '#6c675d' : '#999479');
        p.box(x + s * (radius + 22), y, 2, 2, '#c3b798');
      }
    }
    if (dual) {
      p.box(x - 6, y, 12, 2, '#627b41');
      p.box(x - 2, y, 4, 2, '#28353d');
      p.box(x - 2, y, 2, 2, '#d0d4c6');
    } else if (y % 48 < 24) p.box(x - 1, y, 2, 2, '#fff9dc');
  }
  if (track) {
    for (let i = 0; i < 3; i++) {
      const y = i * 512 + 219;
      diamond(p, axis(y) + (i === 1 ? 101 : -101), y);
      grid(p, axis(y + 233), y + 233, width);
      if (i !== 1) phone(p, axis(y) + 58, y + 39);
      else p.wall(axis(y) - 67, y - 26, 140, true);
    }
  } else {
    for (let y = 12; y < HEIGHT; y += 64) for (const s of [-1, 1]) {
      const x = axis(y) + s * (radius + 13);
      p.box(x - 2, y, 5, 11, '#f9f5dc');
      p.box(x - 2, y + 2, 5, 4, '#212c30');
      p.box(x - 1, y + 2, 3, 2, s === -1 ? '#ee5438' : '#faf2c0');
      if (dual) p.box(axis(y) - 3, y, 6, 3, '#96a2a3');
    }
    if (leg.from === 'kyle' || leg.from === 'skye' && leg.to === 'fort_william') {
      p.water(-half, 93, half * 2, 326);
      for (let y = 93; y < 419; y++) {
        const x = axis(y);
        p.box(x - 66, y, 132, 1, '#c4bfb0');
        p.box(x - 54, y, 108, 1, '#48535f');
        if (y % 48 < 24) p.box(x - 1, y, 2, 1, '#f8f6d5');
        for (const s of [-1, 1]) {
          p.box(x + s * 50, y, 2, 1, '#eeeecc');
          p.box(x + s * 61, y, 3, 1, '#394b58');
          if (y % 32 < 5) p.box(x + s * 61 - 2, y, 7, 1, '#e1e4db');
        }
      }
    }
  }
}

export function roadBackdrop(scene: Phaser.Scene, leg: TourLeg) {
  const half = Math.max(800, Math.ceil(scene.scale.width / 2));
  const key = bakePixels(scene, 2 * half, HEIGHT, p => {
    p.c.translate(half, 0);
    roadPaint(p, leg, half);
  });
  const panels = [0, 1].map(() => scene.add.image(0, 0, key).setOrigin(0.5, 0));
  const route = leg.roadName.split(/ [·/]/)[0];
  const destination = SCOTLAND_NODES[leg.to][0].split(' ·')[0];
  const primary = leg.country === 'UK' && route.startsWith('A');
  const w = Math.max(100, Math.min(162, destination.length * 8 + 38));
  const sign = bakePixels(scene, w, 65, p => {
    for (const x of [12, w - 16]) {
      p.box(x, 46, 5, 18, '#374151');
      p.box(x, 46, 2, 18, '#b6c4c0');
    }
    p.box(0, 0, w, 50, '#1d3340');
    p.box(1, 1, w - 2, 47, '#fcfdeb');
    p.box(3, 3, w - 6, 43, primary ? '#096040' : '#104d9e');
    p.text(16, 25, '↑', '#fff', 22);
    p.text(w / 2 + 7, 16, route, primary ? '#ffdf46' : '#fff', 17, w - 32);
    p.text(w / 2 + 7, 35, destination, '#fff', 14, w - 30);
  });
  const marker = scene.add.image(0, 0, sign).setOrigin(0, 0).setDepth(12).setVisible(!roadGeometry(leg).track);
  return (travel: number) => {
    const { width, height } = scene.scale;
    const offset = Math.round(travel) % HEIGHT;
    panels.forEach((panel, i) => panel.setPosition(width / 2, offset + HEIGHT * (i - 1)));
    const { side, radius } = roadGeometry(leg);
    const left = Math.max(6, width / 2 - radius - w - 61);
    marker.setPosition(side === -1 ? left : width - left - w, Math.min(36, height / 12));
  };
}

import type { Yard } from '../sim/Manoeuvres';
import type { Pixels } from './ScotlandPixels';

function marshal(p: Pixels, x: number, y: number) {
  p.oval(x + 3, y + 4, 10, 5, '#11223377');
  for (const s of [-1, 1]) {
    p.box(x + s * 4 - 2, y - 5, 4, 11, '#142436');
    p.box(x + s * 7 - 2, y - 15, 4, 9, '#fb822d');
    p.box(x + s * 9 - 2, y - 19, 4, 7, '#fee6b3');
    p.box(x + s * 10 - 2, y - 28, 4, 10, '#ff5325');
  }
  p.box(x - 6, y - 14, 12, 11, '#ff881d');
  p.box(x - 6, y - 9, 12, 3, '#feff83');
  p.box(x - 4, y - 19, 8, 8, '#b87042');
  p.oval(x, y - 19, 6, 4, '#ffe345');
}

function hazard(p: Pixels, x: number, y: number, h: number) {
  p.box(x, y, 8, h, '#222e39');
  for (let j = 0; j < h - 7; j += 14) for (let k = 0; k < 4; k++)
    p.box(x + 2 * k, y + j + k, 2, 6, '#ffbd34');
}

function kiosk(p: Pixels, x: number, y: number) {
  p.box(x + 5, y + 6, 48, 64, '#172a3677');
  p.box(x, y, 46, 66, '#f2edd8');
  p.box(x + 3, y + 4, 43, 54, '#264856');
  p.box(x + 4, y + 8, 38, 25, '#80b3b7');
  p.box(x - 2, y - 2, 44, 46, '#205783');
  p.box(x, y, 40, 40, '#4d849b');
  for (let j = 0; j < 5; j++) p.box(x + 3, y + 4 + j * 7, 32, 2, '#6593aa');
  p.box(x + 4, y + 61, 38, 4, '#ffbc36');
  p.box(x + 38, y + 50, 9, 10, '#193c45');
  p.box(x + 40, y + 52, 5, 5, '#48fa91');
}

function rail(p: Pixels, x: number, top: number, span: number) {
  for (let y = top; y < top + span; y += 10) p.box(x - 26, y, 52, 5, '#574f4c');
  for (const s of [-1, 1]) {
    p.box(x + s * 16, top, 5, span, '#343c42');
    p.box(x + s * 16, top, 2, span, '#b2afa4');
  }
  for (let y = top; y < top + span - 80; y += 130) {
    p.box(x - 20, y, 40, 130, '#202b34');
    p.box(x - 31, y, 62, 124, '#334754');
    p.box(x - 29, y + 2, 58, 118, '#a3b2b5');
    p.box(x - 25, y + 3, 48, 113, '#d3d9ce');
    for (let i = 0; i < 13; i++) p.box(x - 21, y + 10 + i * 8, 40, 2, '#aebcbc');
    for (const i of [19, 76]) {
      p.box(x - 15, y + i, 30, 25, '#6e7f88');
      for (let k = 0; k < 5; k++) p.box(x - 12, y + i + k * 4 + 2, 24, 2, '#384655');
    }
    p.box(x - 30, y + 116, 60, 4, '#f5ac27');
  }
}

export function paintTerminal(p: Pixels, yard: Yard) {
  const { kind, walls } = yard;
  const gate = kind === 'gate' || kind === 'kiosk', train = kind === 'shuttle';
  p.box(-800, -500, 1600, 1000, '#616970');
  p.grit(-800, -500, 1600, 1000, 12500, '#25384555');
  if (gate) {
    for (let i = -5; i <= 5; i++) {
      const x = i * 118;
      p.box(x - 79, -450, 55, 470, '#c9c7ae');
      p.box(x - 77, -450, 50, 465, '#858b88');
      kiosk(p, x - 70, -102);
      hazard(p, x + 28, -110, 90);
      p.box(x - 21, -7, 49, 4, '#faf1c8');
      for (let y = 20; y < 420; y += 51) p.box(x + 35, y, 3, 31, '#f9db88');
    }
    p.plaque(0, -166, 'CHECK-IN', '#204e78');
    p.plaque(-87, -126, kind === 'gate' ? 'DFDS · B' : 'LARGE');
    return;
  }
  if (train) {
    for (const s of [-1, 1]) {
      rail(p, s * 99, -450, 528);
      rail(p, s * 205, -420, 595);
      rail(p, s * 477, -406, 833);
      p.box(s * 350 - 61, -400, 122, 735, '#9b9b8b');
      for (let i = -2; i <= 2; i++) {
        kiosk(p, s * 350 - 22, i * 113);
        hazard(p, s * 350 + 32, i * 113, 85);
      }
    }
    p.box(-44, -484, 88, 574, '#293748');
    p.box(-28, -484, 56, 572, '#898f8b');
    for (const s of [-1, 1]) {
      p.box(s * 34 - 5, -480, 10, 565, '#cad4ce');
      p.box(s * 34 - 3, -480, 5, 563, '#728795');
      p.box(s * 17 - 1, -480, 2, 552, '#f8c439');
      for (let y = -320; y < 88; y += 128) {
        p.box(s * 34 - 7, y, 14, 9, '#364954');
        p.box(s * 34 - 4, y + 10, 8, 4, '#f4df93');
        p.box(-20, y, 40, 5, '#35424e');
      }
      kiosk(p, s * 101 - 23, 120);
    }
    p.plaque(101, 99, 'LeShuttle', '#23517c');
    p.plaque(-94, 99, 'LARGE', '#23517c');
    marshal(p, 53, 162);
  } else {
    const exit = kind === 'exit';
    p.c.save();
    if (exit) p.c.scale(1, -1);
    p.water(-800, -500, 1600, 1000);
    p.box(-800, 124, 1600, 400, '#858684');
    p.box(-800, 124, 1600, 12, '#35454b');
    p.box(-800, 136, 1600, 3, '#ffc75a');
    for (let y = -490; y < 32; y += 2) {
      const half = 205 - Math.max(0, y + 30) * 0.8;
      p.box(-half, y, half * 2, 2, '#e5e9da');
      p.box(-half + 7, y, half * 2 - 14, 2, '#285873');
      p.box(-half + 14, y, half * 2 - 28, 2, '#536977');
    }
    for (let x = -137; x <= 140; x += 55) {
      p.box(x, -460, 2, 469, '#ffffcf');
      for (let k = -390; k < 14; k += 47) {
        p.box(x - 3, k, 8, 7, '#293e4b');
        p.box(x - 1, k + 1, 4, 3, '#91a4ac');
      }
    }
    for (const s of [-1, 1]) {
      p.box(s * 144 - 6, -286, 12, 290, '#afe2ce');
      for (let i = 0; i < 10; i++) p.box(s * 144 - 6, -286 + 30 * i, 12, 4, '#358982');
      p.box(s * 107 - 50, 14, 100, 11, '#f1ebd8');
      for (let k = 0; k < 6; k++) p.oval(s * (112 + 71 * k), 132, 10, 7, '#263640');
    }
    p.box(-55, 8, 110, 145, '#364a5a');
    for (let i = 0; i < 27; i++) {
      p.box(-49, 11 + i * 5, 98, 4, '#728794');
      p.box(-49, 11 + i * 5, 98, 1, '#c0ced1');
    }
    for (const s of [-1, 1]) hazard(p, s * 52 - 4, 11, 139);
    p.grit(-770, 144, 1540, 240, 3200, '#4c525550');
    for (let i = -5; i <= 5; i++) if (Math.abs(i) > 1) {
      const x = i * 99;
      p.box(x, 166, 75, 122, '#4b5359');
      for (let j = 0; j < 6; j++) p.box(x + 6, 173 + j * 20, 62, 3, '#d9ccb1');
    }
    p.c.restore();
    p.plaque(-101, exit ? -61 : 61, 'RAMPE');
    p.plaque(97, 159, 'DFDS · B', '#194e76');
    marshal(p, 39, exit ? 85 : -78);
    marshal(p, -68, exit ? -175 : 175);
  }
  for (const wall of walls.slice(0, 2)) {
    if (train) hazard(p, wall.x, wall.y, wall.h);
    else p.box(wall.x + 2, wall.y, 3, wall.h, '#ffcd43');
  }
  for (const s of [-1, 1]) p.box(s * 35, 155, 3, 300, '#ffde77');
}

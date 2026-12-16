import type { Pixels } from './ScotlandPixels';
import type { TrailerRig } from './TrailerRig';

function slate(p: Pixels, x: number, y: number, w: number, h: number, red = false) {
  p.box(x + 6, y + 7, w, h + 8, '#1f344559');
  p.box(x - 2, y - 2, w + 4, h + 6, '#303a41');
  p.box(x, y, w, h, red ? '#9f4b35' : '#434958');
  p.box(x, y, w, h / 2, red ? '#c67448' : '#626f7d');
  for (let k = 3; k < h; k += 5) {
    p.box(x, y + k, w, 1, '#121f3244');
    for (let i = k % 2 * 5; i < w - 2; i += 10) p.box(x + i, y + k - 3, 1, 3, '#21253266');
  }
  p.box(x, y + h / 2 - 2, w, 3, red ? '#e29058' : '#89949c');
  p.box(x, y + h, w, 2, '#e2d8b9');
}

function windowPane(p: Pixels, x: number, y: number, w = 13, h = 16) {
  p.box(x - 2, y - 2, w + 4, h + 5, '#c1bcac');
  p.box(x, y, w, h, '#203644');
  p.box(x + 1, y + 2, w - 2, h / 2, '#6d939a');
  p.box(x + w / 2, y, 1, h, '#e4e1ce');
  p.box(x, y + h / 2, w, 1, '#e4e1ce');
}

function kiln(p: Pixels, x: number, base: number) {
  p.box(x - 23, base - 44, 46, 46, '#f1ebd9');
  p.box(x + 9, base - 44, 14, 46, '#c3c7bd');
  windowPane(p, x - 14, base - 25);
  for (let tier = 0; tier < 2; tier++) {
    const y = base - 46 - tier * 32;
    const w = tier ? 19 : 32;
    p.box(x - 9, y - 32, 18, 15, '#e9e2c6');
    for (let k = -7; k < 8; k += 4) p.box(x + k, y - 31, 2, 10, '#303747');
    for (let k = 0; k < 22; k += 2) {
      const span = Math.round((w - 7) * (1 - k / 22) ** 1.65 + 7 - tier * 4);
      p.box(x - span, y - k, span * 2, 2, '#303841');
      p.box(x - span, y - k, span, 2, '#617181');
      p.box(x - span, y - k, 2, 2, '#a0adb1');
    }
    p.box(x - w, y, w * 2, 3, '#252c36');
  }
  p.box(x - 1, base - 112, 3, 16, '#252c36');
  p.box(x - 1, base - 112, 12, 5, '#c8422d');
}

function cask(p: Pixels, x: number, y: number) {
  p.oval(x + 3, y + 7, 8, 4, '#24303066');
  p.box(x - 7, y - 6, 14, 14, '#6d3721');
  p.box(x - 5, y - 6, 7, 14, '#ad5c2f');
  for (const d of [-3, 4]) p.box(x - 7, y + d, 14, 2, '#30373a');
  p.oval(x, y - 6, 7, 4, '#462c24');
  p.oval(x, y - 6, 5, 3, '#d59353');
}

function distillery(p: Pixels, rig: TrailerRig) {
  const site = rig.context.distillery;
  const id = site?.id ?? '';
  const kilnCount = ['strathisla', 'dalwhinnie'].includes(id) ? 2 :
    ['glenfiddich', 'cardhu', 'glen_ord', 'glengoyne', 'glen_grant', 'auchentoshan'].includes(id) ? 1 : 0;
  const white = id === 'glenkinchie' ? '#b06042' : site?.region === 'speyside' ? '#c8b699' : '#eee7cd';
  p.box(-670, -138, 1340, 365, '#888578');
  p.grit(-670, -135, 1340, 360, 5500, '#484f535c');
  // The centre aisle stays open all the way past the trailer target.
  p.box(-38, -282, 76, 191, '#888578');
  for (const k of [-3, -2, -1, 1, 2, 3]) {
    const w = Math.abs(k) === 1 ? 136 : 218;
    const x = k > 0 ? k === 1 ? 38 : 202 + (k - 2) * 242 : k === -1 ? -174 : -420 + (k + 2) * 242;
    p.box(x + 6, -197, w + 3, 84, '#28333055');
    p.box(x, -197, w, 74, white);
    p.box(x, -133, w, 10, '#807869');
    p.grit(x, -183, w - 3, 49, 100, '#836f502f');
    slate(p, x - 2, -214, w + 4, 40);
    if (k === 1) {
      p.box(x + 14, -159, 107, 33, '#223a44');
      for (let n = 0; n < 4; n++) {
        const cx = x + 27 + n * 26;
        p.box(cx - 3, -156, 6, 21, '#b15e31');
        p.box(cx - 2, -155, 2, 16, '#f4ad58');
        p.oval(cx, -137, 9, 9, '#a84f29');
        p.oval(cx - 2, -139, 6, 6, '#db7e36');
        p.box(cx - 5, -141, 3, 5, '#ffca78');
        p.box(cx + 11, -159, 2, 33, '#beb6a1');
      }
      p.plaque(106, -174, site?.name ?? 'Distillery', '#213e38', 122);
    } else if (k === -1) {
      for (let n = 0; n < 4; n++) windowPane(p, x + 13 + n * 31, -154);
      if (!kilnCount) {
        p.box(-85, -241, 15, 60, '#984531');
        p.box(-87, -240, 19, 5, '#663629');
        p.box(-82, -235, 3, 52, '#d58350');
      }
      for (let i = 0; i < kilnCount; i++) kiln(p, -138 + i * 62, -128);
    } else {
      for (let j = 0; j < 3; j++) {
        const a = x + 13 + 70 * j;
        p.box(a, -161, 33, 38, '#34443c');
        p.box(a + 2, -159, 29, 36, '#714634');
        for (let i = 6; i < 30; i += 6) p.box(a + i, -158, 1, 34, '#4c362a');
        windowPane(p, a + 40, -157);
        for (let n = 0; n < 3; n++) cask(p, a + n * 16, -111);
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) cask(p, s * (68 + 17 * k), -102);
    p.wall(s < 0 ? -570 : 61, 199, 508);
    for (let k = 0; k < 17; k++) p.pine(s * (86 + k * 27), 245 + p.rand(20));
  }
  p.plaque(-102, -76, 'P · CARAVAN', '#18518b');
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const x = s * (242 + k * 133);
    p.hedge(x - 50, 29, 100, 19);
    p.pine(x, 39, 1.12);
    p.gorse(x - 27, 35);
  }
}

function tent(p: Pixels, x: number, y: number) {
  p.oval(x + 4, y + 5, 26, 18, '#2b443366');
  for (let i = 0; i < 28; i += 2) {
    p.box(x - i * 0.67 - 7, y - 22 + i, 31 + i * 0.72, 2, '#c66227');
    p.box(x - i * 0.67 - 7, y - 22 + i, i * 1.25 + 2, 2, '#f9b336');
    p.box(x - i * 0.35 - 7, y - 22 + i, i * 0.68, 2, '#453c3a');
  }
}

function post(p: Pixels, x: number, y: number, green = false) {
  p.box(x + 3, y + 4, 12, 22, '#2431325c');
  p.box(x, y, 12, 23, green ? '#195031' : '#adb4ae');
  p.box(x, y + 2, 9, 18, green ? '#39844b' : '#fffcdb');
  p.box(x - 1, y, 14, 4, green ? '#82bf65' : '#2982c5');
  p.box(x + 2, y + 6, 6, 6, '#243447');
  p.box(x + 2, y + 15, 5, 3, '#3ab882');
}

function campsite(p: Pixels, rig: TrailerRig) {
  const { target, reverse, kind } = rig.yard;
  const gravel = kind !== 'hedge';
  const y = target.y;
  const path = reverse ? -95 : 92;
  p.box(-780, path - 51, 1560, 102, '#ae9c78');
  p.box(-780, path - 47, 1560, 94, '#c8b792');
  const entryY = reverse ? path : -245;
  const length = reverse ? y - path : 525;
  p.box(-47, entryY, 94, length, '#c8b792');
  p.grit(-46, entryY, 90, length, length, '#7d705650');
  if (!reverse) p.box(-680, -233, 1360, 58, '#b5a584');
  p.grit(-750, path - 46, 1500, 92, 1900, '#72695255', 5);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = s * (103 + i * 104);
      p.box(x - 39, y, 78, 99, '#9fb05d');
      p.hedge(x - 45, y, 9, 105);
      if ((i + (s === 1 ? 1 : 0)) % 3 !== 0) tent(p, x + 6, y + 79);
      else {
        p.oval(x + 6, y + 74, 16, 9, '#668045');
        p.oval(x + 6, y + 68, 14, 10, '#eeeed2');
        p.box(x + 2, y + 58, 8, 20, '#de6531');
        p.box(x - 7, y + 65, 26, 6, '#de6531');
      }
      p.box(x - 37, y + 13, 35, 51, '#b5ad90');
      post(p, x + 20, y + 14);
      p.box(x, y + 36, 25, 11, '#70452b');
      p.box(x, y + 36, 25, 7, '#c5945b');
      for (const d of [-4, 12]) p.box(x - 1, y + 36 + d, 27, 3, '#90603c');
      p.pine(x + 32, y + 123, 1.04);
    }
    p.hedge(s < 0 ? -658 : 65, path - 65, 592, 11);
  }
  p.c.save();
  if (!reverse) p.c.translate(105, 0);
  const buildingY = reverse ? -158 : 224;
  p.box(-65, buildingY - 49, 130, 49, '#e2d7ae');
  for (let k = 0; k < 4; k++) windowPane(p, -57 + k * 31, buildingY - 20, 14, 13);
  slate(p, -68, buildingY - 63, 136, 40, true);
  p.plaque(0, buildingY - 25, 'WC · SHOWERS', '#294b54');
  p.c.restore();
  if (gravel) {
    p.box(target.x, y, target.w, target.h, '#c4bca5');
    p.grit(target.x, y, target.w - 3, target.h, 300, '#70655271');
    post(p, 48, y + 10);
  }
  if (reverse) p.plaque(0, 180, 'PITCH 07');
  else p.plaque(-102, -145, '07 · THROUGH');
}

export function paintStop(p: Pixels, rig: TrailerRig) {
  const { kind, walls, target } = rig.yard;
  p.lawn(-800, -430, 1600, 900);
  for (let i = 0; i < 350; i++) {
    const x = p.rand(1500) - 750, y = p.rand(760) - 360;
    if (Math.abs(y) > 260 || Math.abs(x) > 170) p.pine(x, y, 0.65 + p.rand(7) / 10);
  }
  const pitch = ['pitch', 'through', 'hedge'].includes(kind);
  if (pitch) campsite(p, rig);
  else {
    if (kind === 'visitor') distillery(p, rig);
    else {
      p.box(-700, -145, 1400, 358, '#626b70');
      p.box(-48, -290, 96, 176, '#626b70');
      p.grit(-700, -145, 1400, 350, 3300, '#232b3a55');
      if (rig.context.legend) {
        p.c.save();
        p.c.translate(-104, -5);
        p.oval(0, -180, 62, 62, '#738b94');
        p.oval(-7, -187, 55, 53, '#c1c9c4');
        p.oval(-16, -200, 36, 31, '#e1e5dc');
        p.box(-66, -145, 132, 19, '#5b747c');
        p.plaque(0, -148, 'DOUNREAY');
        p.c.restore();
      } else p.plaque(-105, -173, kind === 'couple' ? 'KUPPLUNG' : 'DC · DURCHFAHRT', '#193e47', 117);
      if (rig.context.legend) {
        post(p, 51, -116, true);
        p.box(64, -109, 4, 22, '#213735');
        p.box(57, -89, 10, 3, '#213735');
      } else for (let i = -5; i <= 5; i++) post(p, i * 108 + 50, target.y);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) {
      const x = s * (67 + 53 * i);
      p.box(x, -80, 2, 94, '#eee8c3');
      p.box(x, -80, s * 52, 2, '#eee8c3');
      p.box(x, 120, s * 23, 2, '#eee8c3');
    }
  }
  for (const b of walls) {
    if (kind === 'couple') continue;
    if (pitch && kind !== 'through') p.hedge(b.x, b.y, b.w, b.h);
    else {
      p.box(b.x, b.y, b.w, b.h, '#596367');
      p.box(b.x, b.y, b.w - 3, b.h - 3, '#d5d2bc');
      for (let i = 3; i < b.h - 4; i += 15) p.box(b.x, b.y + i, b.w - 3, 6, '#d99830');
    }
  }
}

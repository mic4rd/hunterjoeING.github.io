import type { TourLeg } from '../data/routes/scotlandTour';
import type { Pixels } from './ScotlandPixels';

// A layered, stepped ridge with a sunlit western face. Keep the silhouettes beyond the verge.
function ridge(p: Pixels, x: number, base: number, width: number, height: number, crag: boolean) {
  for (let i = -width; i <= width; i += 3) {
    const t = i / width;
    const summit = crag ? Math.abs(t) ** 0.83 : Math.max(0, Math.abs(t) - 0.18) * 1.22;
    const h = Math.round(height * (1 - summit + Math.sin(i / 11) * 0.041 + Math.sin(i / 3) * 0.021));
    if (h < 2) continue;
    const shade = i + Math.sin(i / 12) * 15 > 0;
    p.box(x + i, base - h, 3, h, shade ? '#40545c' : '#687873');
    const scree = Math.min(h, Math.round(height * (0.36 + Math.cos(i / 19) * 0.09 + p.rand(7) / 100)));
    p.box(x + i, base - scree, 3, scree, shade ? '#536c55' : '#75824c');
    p.box(x + i, base - h, 3, 2 + p.rand(4), shade ? '#788285' : '#b7b098');
    if (h > height * 0.5) p.box(x + i, base - h + 8, 3, p.rand(h / 3), shade ? '#333f4c' : '#93978a');
    p.box(x + i, base - 5 - p.rand(10), 3, 16, '#516b48');
  }
}

function lighthouse(p: Pixels, x: number, y: number) {
  p.oval(x + 7, y, 24, 9, '#20363877');
  for (let r = 0; r < 44; r += 2) {
    const w = 6 + Math.floor(r / 7);
    p.box(x - w, y - 44 + r, w * 2, 2, '#efecd5');
    p.box(x + w - 5, y - 44 + r, 5, 2, '#a6b4b2');
  }
  p.box(x - 3, y - 12, 6, 12, '#385064');
  p.box(x - 11, y - 46, 22, 5, '#2c4048');
  p.box(x - 7, y - 57, 14, 11, '#88322b');
  p.box(x - 5, y - 55, 10, 6, '#ffe27c');
  p.box(x - 9, y - 60, 18, 4, '#d74828');
  p.box(x - 5, y - 63, 10, 4, '#d74828');
  p.box(x, y - 69, 2, 7, '#233842');
}

export function phone(p: Pixels, x: number, y: number) {
  p.box(x + 3, y + 2, 18, 34, '#213d3266');
  p.box(x, y, 18, 32, '#952522');
  p.box(x, y, 14, 31, '#d73e28');
  p.box(x + 2, y - 3, 14, 3, '#ef4c29');
  p.box(x + 2, y + 2, 11, 4, '#ffe8b2');
  for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++)
    p.box(x + 2 + i * 4, y + 8 + j * 5, 3, 4, '#85b0ad');
}

export function highlands(p: Pixels, leg: TourLeg | undefined, half: number, top: number, height: number, inset: number) {
  p.lawn(-half, top, half * 2, height);
  const sea = leg && ['kyle','torridon','skye','carbost','wick','tain','john_o_groats','north_shields'].includes(leg.from);
  const moor = leg?.from === 'dounreay';
  const assynt = leg?.from === 'durness';
  const water = sea || moor || assynt || leg?.to === 'glasgow' || leg?.a9Section;
  const edge = (y: number) => Math.round(inset + 34 + Math.cos(y * Math.PI / 192) * 23 + Math.sin(y * Math.PI / 96) * 11 + 5 * Math.cos(y * Math.PI / 16));
  if (water) {
    p.water(inset - 8, top, half - inset + 8, height);
    for (let y = top; y < top + height; y += 2) {
      const a = edge(y), beach = Math.cos(y * Math.PI / 192) > 0;
      const bank = beach ? '#e0c689' : '#665b50';
      const cliff = beach ? 7 : 15;
      p.box(inset - 9, y, a - inset + 9, 2, '#7e954e');
      p.box(a, y, cliff, 2, bank);
      p.box(a - 4, y, 5, 2, beach ? '#bfb375' : '#a29a79');
      if (!beach) p.box(a + 5, y, 4 + p.rand(5), 2, '#47494a');
      p.box(a + cliff, y, 9 + p.rand(7), 2, '#62b7b5');
      p.box(a + cliff, y, 4 + p.rand(3), 2, '#cfebd5');
    }
  }
  for (let i = 0; i < height * half / 1300; i++) {
    const y = top + p.rand(height);
    const x = (i % 2 ? -1 : 1) * (inset - 30 + p.rand(half - inset + 26));
    if (water && x > edge(y) - 14) continue;
    if (i % 11 === 0) p.sheep(x, y, i % 55 === 0);
    else if (i % 4 === 0 || moor && i % 3 === 0) p.gorse(x, y, i % 8 !== 0);
    else if (!moor || i % 7 === 0) p.pine(x, y, 0.52 + p.rand(8) * 0.09);
    else p.oval(x, y, 9 + p.rand(12), 5, '#766d4066');
  }
  for (let y = Math.ceil((top + 115) / 384) * 384; y < top + height; y += 384) {
    if (water && !moor) {
      ridge(p, -inset - 199, y - 6, 162, 102, true);
      ridge(p, -inset - 101, y + 25, 94, assynt ? 94 : 76, !assynt);
      for (let i = 0; i < 12; i++) p.pine(-inset - 24 - i * 16, y + 36 + p.rand(20), 0.68 + p.rand(5) / 12);
    }
    if (sea) lighthouse(p, edge(y) - 24, y);
    if (moor) {
      const x = -inset - 125 - p.rand(175);
      for (let dy = -51; dy < 52; dy += 2) {
        const a = Math.round(Math.sqrt(1 - (dy / 52) ** 2) * (112 + 18 * Math.cos(dy / 8)));
        const start = x - a + Math.sin(dy / 12) * 29;
        p.box(start - 8, y + dy, a * 2 + 16, 2, '#6a7b47');
        p.box(start, y + dy, a * 2, 2, '#467e82');
        p.box(start + 3, y + dy, 6 + p.rand(11), 2, '#69a394');
        if (a > 23) p.box(start + p.rand(a * 2 - 20), y + dy, p.rand(18), 2, '#8ebcae');
      }
      for (let i = 0; i < 8; i++) p.gorse(x - 105 + p.rand(195), y + 55 + p.rand(17), true);
    }
  }
}

export function diamond(p: Pixels, x: number, y: number) {
  p.box(x - 2, y, 5, 45, '#58606a');
  p.box(x - 2, y, 2, 45, '#d6e0de');
  for (let i = -31; i <= 31; i++) {
    const w = 32 - Math.abs(i);
    p.box(x - w, y + i, w * 2, 1, '#243841');
    if (w > 3) p.box(x - w + 3, y + i, w * 2 - 6, 1, '#fffdf2');
  }
  p.text(x, y - 5, 'PASSING', '#1c2830', 10);
  p.text(x, y + 6, 'PLACE', '#1c2830', 10);
}

export function grid(p: Pixels, x: number, y: number, w: number) {
  p.box(x - w / 2, y, w, 20, '#293943');
  for (let k = 0; k < 20; k += 4) p.box(x - w / 2, y + k, w, 2, '#a1acaa');
  for (const s of [-1, 1]) p.box(x + s * (w / 2 + 3) - 3, y - 3, 6, 25, '#e4e3bb');
}

export function juneWeather(scene: Phaser.Scene, start: number, rain: boolean, mist = false) {
  const fx = scene.add.graphics().setDepth(18).setScrollFactor(0);
  let elapsed = 0;
  return (dt: number, minute = start) => {
    elapsed += dt;
    const { width: w, height: h } = scene.scale;
    const hour = minute % 1440 / 60;
    fx.clear();
    const light = document.documentElement.dataset.theme === 'light';
    const night = hour < 4 || hour >= 22.5;
    const tint = night ? 0x152247 : rain ? 0x24476b : hour > 18 ? 0xffa344 : mist ? 0xd6e6ee : 0x132544;
    const alpha = night ? 0.42 : rain ? 0.19 : hour > 18 ? 0.18 : mist ? 0.2 : light ? 0 : 0.07;
    fx.fillStyle(tint, alpha).fillRect(-w, -h, w * 3, h * 3);
    if (!rain) return;
    fx.lineStyle(1, 0xe0f4ff, 0.5);
    for (let j = 0; j < 145; j++) {
      const x = ((j * 313 - elapsed * 84) % w + w) % w, y = (j * 107 + elapsed * 275) % h;
      fx.lineBetween(x, y, x - 4, y + 12);
    }
  };
}

import * as Phaser from 'phaser';
import { tourRandom } from '../sim/TourRandom';

let serial = 0;

// Bake once in world pixels. No per-frame draw calls for grass, slate, ripples or masonry.
export function bakePixels(scene: Phaser.Scene, w: number, h: number, draw: (p: Pixels) => void) {
  const key = 'l4-pixels-' + serial++;
  const texture = scene.textures.createCanvas(key, w, h)!;
  draw(new Pixels(texture.context));
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  texture.refresh();
  scene.events.once('shutdown', () => scene.textures.remove(key));
  return key;
}

export class Pixels {
  random = tourRandom(2306);
  constructor(readonly c: CanvasRenderingContext2D) {}
  rand(n: number) { return Math.floor(this.random() * n); }
  box(x: number, y: number, w: number, h: number, color: string) {
    this.c.fillStyle = color;
    this.c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  oval(x: number, y: number, w: number, h: number, color: string) {
    for (let i = -h; i < h; i += 2) {
      const r = Math.round(w * Math.sqrt(1 - ((i + 1) / h) ** 2));
      this.box(x - r, y + i, r * 2, 2, color);
    }
  }
  grit(x: number, y: number, w: number, h: number, amount: number, color: string, size = 4) {
    for (let i = 0; i < amount; i++) this.box(x + this.rand(w), y + this.rand(h), 1 + this.rand(size), 1 + this.rand(2), color);
  }
  text(x: number, y: number, str: string, color = '#fffde6', size = 12, max = 300) {
    this.c.fillStyle = color;
    this.c.font = 'bold ' + size + 'px monospace';
    this.c.textAlign = 'center';
    this.c.textBaseline = 'middle';
    this.c.fillText(str, x, y, max);
  }
  plaque(x: number, y: number, text: string, color = '#193e47', width = text.length * 8 + 16) {
    this.box(x - width / 2 + 3, y - 7, width, 22, '#12273366');
    this.box(x - width / 2, y - 11, width, 22, '#efeacb');
    this.box(x - width / 2 + 1, y - 10, width - 2, 20, color);
    this.text(x, y + 1, text, '#fffdee', 12, width - 6);
  }
  lawn(x: number, y: number, w: number, h: number) {
    this.box(x, y, w, h, '#859b50');
    for (let i = 0; i < w * h / 4000; i++) {
      const cx = x + this.rand(w), cy = y + this.rand(h);
      const tint = ['#607e4340','#bcc55544','#5e82433b','#8faf5644'][i % 4];
      for (let j = 0; j < 6; j++) this.oval(cx + this.rand(90), cy + this.rand(55), 12 + this.rand(40), 5 + this.rand(15), tint);
    }
    this.grit(x, y, w, h, w * h / 80, '#38593855', 6);
    this.grit(x, y, w, h, w * h / 95, '#e2da8066', 5);
  }
  pine(x: number, y: number, s = 1) {
    this.oval(x + 7 * s, y + 2, 17 * s, 8 * s, '#14373566');
    this.box(x - 3, y - 16 * s, 6, 19 * s, '#563f2f');
    for (let j = 0; j < 3; j++) {
      const half = (17 - 3 * j) * s, base = y - (4 + j * 12) * s;
      for (let i = 0; i < half; i += 2) {
        const r = half - i + this.rand(3);
        this.box(x - r, base - i * 1.5, r * 2, 3, '#183e38');
        this.box(x - r + 1, base - i * 1.5, r + this.rand(4), 3, ['#245841','#2e684a','#40784d'][j]);
        if (i > 3) this.box(x - r, base - i * 1.5, r * 0.55 + 1, 3, '#629052');
      }
    }
  }
  hedge(x: number, y: number, w: number, h: number) {
    this.box(x + 3, y + 5, w + 2, h, '#20382d66');
    this.box(x, y, w, h, '#224935');
    this.box(x, y, w - 2, h - 4, '#427139');
    for (let i = 0; i < w * h / 16; i++) {
      const dy = this.rand(h - 3);
      this.box(x + this.rand(w - 2), y + dy - 1, 3, 3, dy < 4 ? '#98b952' : i % 3 ? '#60933e' : '#315c36');
    }
  }
  wall(x: number, y: number, length: number, vertical = false) {
    const stone = (a: number, b: number, w: number, h: number, color: string) =>
      vertical ? this.box(x + b, y + a, h, w, color) : this.box(x + a, y + b, w, h, color);
    stone(2, 3, length, 11, '#152f323f');
    stone(0, 0, length, 10, '#444644');
    for (let k = 0; k < 2; k++) for (let i = 0; i < length;) {
      const n = Math.min(length - i, 4 + this.rand(9));
      stone(i, k * 5, n - 1, 4, ['#aaa68b','#949483','#777e70','#626862'][this.rand(2) + k * 2]);
      if (!k) stone(i, -1, n - 2, 2, '#c6bf99');
      i += n;
    }
  }
  water(x: number, y: number, w: number, h: number) {
    this.box(x, y, w, h, '#23687e');
    for (let i = 0; i < w * h / 720; i++) {
      const a = x + this.rand(w), b = y + this.rand(h);
      this.box(a, b, 7 + this.rand(48), 2, i % 2 ? '#16527099' : '#3d91a688');
      this.box(a + 6, b - 2, 3 + this.rand(11), 2, i % 6 ? '#5fb8bc88' : '#d0ece1');
    }
  }
  sheep(x: number, y: number, cow = false) {
    this.oval(x + 2, y + 6, cow ? 16 : 10, 4, '#22312866');
    for (const d of [-1, 1]) this.box(x + d * (cow ? 9 : 5), y + 2, 3, cow ? 8 : 5, '#483528');
    if (cow) {
      this.oval(x, y, 14, 9, '#823c22');
      this.oval(x - 2, y - 3, 12, 6, '#c7692e');
      this.grit(x - 12, y - 6, 20, 9, 22, '#e28b40', 3);
      for (const d of [-1, 1]) {
        this.box(x + 10 + d * 7 - 3, y - 7, 6, 3, '#fbe2af');
        this.box(x + 9 + d * 10, y - 11, 2, 6, '#ffedc6');
      }
      this.box(x + 4, y - 7, 12, 12, '#8b4128');
      this.box(x + 5, y - 8, 10, 5, '#e18131');
      this.box(x + 7, y + 1, 7, 4, '#e9b37c');
    } else {
      this.oval(x, y, 9, 6, '#d0cbbb');
      this.oval(x - 1, y - 2, 8, 5, '#fffde9');
      this.box(x + 5, y - 3, 6, 6, '#302f33');
      this.box(x + 6, y - 5, 3, 2, '#46433e');
    }
  }
  gorse(x: number, y: number, cotton = false) {
    for (let i = 0; i < 7; i++) {
      const a = x + this.rand(21) - 10, b = y - this.rand(9);
      this.box(a, b, cotton ? 2 : 6, 6, cotton ? '#718247' : '#526e34');
      this.box(a, b - 1, 3, 3, cotton ? '#f6edd1' : i % 3 ? '#f7c334' : '#f4dd5c');
    }
  }
}

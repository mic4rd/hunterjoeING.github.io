import { SHOWROOM_CAMERA, SHOWROOM_HEIGHT, SHOWROOM_WIDTH } from './ShowroomGeometry';

const LETTERS: Record<string, readonly string[]> = {
  A: ['01110', '11011', '11011', '11111', '11011', '11011', '11011'],
  U: ['11011', '11011', '11011', '11011', '11011', '11011', '01110'],
  T: ['11111', '11111', '00100', '00100', '00100', '00100', '00100'],
  O: ['01110', '11011', '11011', '11011', '11011', '11011', '01110'],
  H: ['11011', '11011', '11011', '11111', '11011', '11011', '11011'],
  S: ['01111', '11000', '11000', '01110', '00011', '00011', '11110']
};

const showroomPalette = (light: boolean) => light ? {
  wall: '#597281', frame: '#2c4754', sky: '#b6deec', horizon: '#d3e9da',
  hill: '#82a9a7', skyline: '#74959c', window: '#e8fbf7', street: '#87a2a7',
  tile: ['#879799', '#7e8f92'], grout: '#51636b', pool: '#fff8d626', lamp: '#fff3bd',
  sign: '#fff4cd', windowGlow: '#eefaff2b', edge: '#889da2', deck: '#526b73', deckInner: '#5c7b83',
  lip: '#d7ba86', shadow: '#273943', backgroundCars: ['#55747a', '#647478'], trim: '#5b7a7c'
} : {
  wall: '#354254', frame: '#202c39', sky: '#365771', horizon: '#b38279',
  hill: '#4a536e', skyline: '#343d56', window: '#f8c38b', street: '#424555',
  tile: ['#596067', '#525a63'], grout: '#343c49', pool: '#ffc97835', lamp: '#ffc984',
  sign: '#ffe0a8', windowGlow: '#d9c9bc22', edge: '#6c7881', deck: '#41555f', deckInner: '#4a6369',
  lip: '#e5aa5b', shadow: '#21313e', backgroundCars: ['#586972', '#525465'], trim: '#746d67'
};

export function pixelEllipse(
  ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string
): void {
  ctx.fillStyle = color;
  for (let row = Math.ceil(y - ry); row <= y + ry; row++) {
    const span = rx * Math.sqrt(Math.max(0, 1 - ((row - y) / ry) ** 2));
    const left = Math.ceil(x - span);
    ctx.fillRect(left, row, Math.floor(x + span) - left + 1, 1);
  }
}

export function paintShowroom(ctx: CanvasRenderingContext2D, light: boolean): void {
  const p = showroomPalette(light);
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const poly = (color: string, ...points: number[]) => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  const width = SHOWROOM_WIDTH, height = SHOWROOM_HEIGHT;
  rect(0, 0, width, height, p.wall);
  rect(10, 42, width - 20, 91, p.sky);
  rect(10, 84, width - 20, 45, p.horizon);
  if (!light) pixelEllipse(ctx, 271, 86, 12, 12, '#edb091');
  poly(p.hill, 10,108, 48,88, 65,96, 97,75, 139,103, 172,89,
    215,107, 245,91, 286,103, 314,88, 342,104, 342,128, 10,128);
  for (let i = 0; i < 18; i++) {
    const x = 13 + i * 18, tall = 8 + (i * 7 % 20), y = 115 - tall;
    rect(x, y, 13, tall + 12, p.skyline);
    rect(x + 3, y + 3, 2, 2, p.window);
    if (i % 3) rect(x + 8, y + 8, 2, 2, p.window);
  }
  rect(12, 116, 328, 17, p.street);
  for (let x = 13; x < 338; x += 27) rect(x, 122, 11, 1, p.edge);
  for (let x = 10; x <= 342; x += 66) {
    rect(x, 40, 4, 94, p.frame);
    rect(x + 4, 43, 1, 88, p.edge);
    poly(p.windowGlow, x+15,44, x+24,44, x+7,131, x+1,131);
  }
  rect(11, 101, 330, 2, p.frame);
  rect(9, 130, 334, 4, p.frame);
  rect(9, 129, 334, 1, p.edge);

  rect(0, 134, width, height - 134, p.grout);
  const rows = [134, 143, 157, 175, 200, 231, height];
  for (let row = 0; row < rows.length - 1; row++) {
    const y1 = rows[row] + 1, y2 = rows[row + 1];
    for (let i = -6; i < 6; i++) {
      const tile = (y: number, offset: number) => Math.round(176 + (i * 37 + offset) * (1 + (y - 134) / 105));
      const parity = (i + row + 20) % 2;
      poly(p.tile[parity], tile(y1,1),y1, tile(y1,36),y1, tile(y2,36),y2, tile(y2,1),y2);
    }
  }

  // Show cars in the rear bays, behind the centre podium.
  for (const [index, x] of [55, 287].entries()) {
    const y = index ? 145 : 148;
    pixelEllipse(ctx, x, y + 3, 32, 5, p.shadow);
    rect(x - 18, y - 5, 7, 8, p.shadow);
    rect(x + 11, y - 5, 7, 8, p.shadow);
    poly(p.backgroundCars[index], x-27,y-1, x-25,y-12, x-14,y-15, x-8,y-24,
      x+8,y-24, x+16,y-15, x+26,y-11, x+27,y-2);
    poly(p.frame, x-12,y-15, x-6,y-22, x+7,y-22, x+14,y-15);
    rect(x - 22, y - 10, 6, 2, p.edge);
    rect(x + 16, y - 10, 6, 2, p.edge);
    rect(x - 4, y - 4, 8, 2, p.trim);
    rect(x + 29, y - 13, 1, 14, p.shadow);
    rect(x + 26, y - 19, 9, 7, p.edge);
    rect(x + 27, y - 17, 6, 1, p.trim);
  }

  rect(0, 0, width, 35, p.frame);
  rect(0, 35, width, 3, p.wall);
  rect(0, 39, width, 3, p.shadow);
  rect(119, 8, 114, 24, p.wall);
  rect(121, 10, 110, 20, p.shadow);
  for (const [index, char] of [...'AUTOHAUS'].entries()) {
    LETTERS[char].forEach((row, y) => [...row].forEach((dot, x) => {
      if (dot === '1') rect(129 + index * 12 + x * 2, 13 + y * 2, 2, 2, p.sign);
    }));
  }
  for (const x of [57, 165, 273]) {
    poly(p.pool, x,39, x+22,39, x+52,149, x-34,149);
    pixelEllipse(ctx, x + 10, 150, 34, 8, p.pool);
    rect(x - 3, 36, 28, 5, p.shadow);
    rect(x, 38, 22, 2, p.lamp);
    rect(x + 2, 40, 18, 1, p.trim);
  }

  const { x, y, platformRadius, pitch, scale } = SHOWROOM_CAMERA;
  const rx = platformRadius * scale;
  const ry = rx * Math.sin(pitch);
  pixelEllipse(ctx, x, y + 10, rx + 8, ry + 4, p.shadow);
  pixelEllipse(ctx, x, y + 6, rx + 1, ry + 1, p.frame);
  pixelEllipse(ctx, x, y, rx + 1, ry + 1, p.lip);
  pixelEllipse(ctx, x, y, rx - 3, ry - 2, p.deck);
  pixelEllipse(ctx, x, y, rx - 8, ry - 5, p.deckInner);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    rect(Math.round(x + (rx - 5) * Math.cos(a)), Math.round(y + (ry - 3) * Math.sin(a)), 2, 1, p.edge);
  }
}

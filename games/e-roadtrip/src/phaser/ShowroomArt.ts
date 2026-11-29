function showroomPalette(light: boolean) {
  return light ? {
    wall: '#54656b', wallTrim: '#314653', sky: '#b0dbdd', hills: '#82afb4',
    outside: '#7caba1', city: '#64949a', cityShade: '#709fa5', glassLine: '#9bd5d9', glare: '#e3fbf626',
    pavement: '#87aaa9', roadLine: '#e8eee1', ceiling: '#374953', lightWash: '#fff1be32',
    lamp: '#fff4d4', lampDim: '#dec8a1', grout: '#525b63', tile: '#7f898b', tileAlt: '#859193',
    floorShine: '#c6ded633', deskShadow: '#394a55', staff: '#464154', skin: '#c48e72',
    desk: '#758183', deskFront: '#b9b3a3', pot: '#a86d50', plant: '#285f4e', plantLit: '#4c8a6d',
    deckRim: '#e7c287', deck: '#526472', deckLight: '#6c8188'
  } : {
    wall: '#223242', wallTrim: '#10232e', sky: '#345970', hills: '#3c536b',
    outside: '#3d5866', city: '#344455', cityShade: '#456070', glassLine: '#5d8e94', glare: '#bbf0ef1e',
    pavement: '#57646f', roadLine: '#9b9ba1', ceiling: '#192431', lightWash: '#ffe1a426',
    lamp: '#ffe1b2', lampDim: '#b89d7b', grout: '#172632', tile: '#3a4651', tileAlt: '#414f59',
    floorShine: '#8aaead35', deskShadow: '#132733', staff: '#34464e', skin: '#a87465',
    desk: '#677573', deskFront: '#938377', pot: '#884c40', plant: '#267267', plantLit: '#419182',
    deckRim: '#c08e58', deck: '#394f56', deckLight: '#4c6269'
  };
}

export const SHOWROOM_WIDTH = 480;
export const SHOWROOM_HEIGHT = 320;

export function paintShowroom(ctx: CanvasRenderingContext2D, light: boolean): void {
  const p = showroomPalette(light);
  const polygon = (color: string, points: number[]) => {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) {
      if (i === 0) ctx.moveTo(points[i], points[i + 1]);
      else ctx.lineTo(points[i], points[i + 1]);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  rect(0, 0, 480, 320, p.wall);
  rect(25, 39, 430, 143, p.wallTrim);
  rect(34, 47, 412, 123, p.sky);

  // Outdoor skyline past the glazed frontage.
  polygon(p.hills, [34,134, 57,119, 76,129, 113,99, 126,106, 150,89, 171,97, 206,130, 247,135, 280,110, 313,122, 346,108, 377,130, 415,115, 446,130, 446,169, 34,169]);
  rect(34, 145, 412, 25, p.outside);
  for (let i = 0; i < 18; i++) {
    const x = 37 + i * 24 + (i % 3) * 4;
    const h = 10 + (i * 9 % 22);
    rect(x, 147 - h, 18, h + 14, i % 2 ? p.city : p.cityShade);
    rect(x + 3, 148 - h, 2, 4, p.glassLine);
    rect(x + 10, 155 - h, 3, 2, p.glassLine);
  }
  rect(34, 154, 412, 12, p.pavement);
  for (let x = 44; x < 440; x += 37) rect(x, 160, 14, 1, p.roadLine);
  for (let x = 34; x <= 446; x += 68) {
    polygon(p.glare, [x + 17, 47, x + 22, 47, x - 20, 168, x - 29, 168]);
    rect(x, 45, 5, 129, p.wallTrim);
    rect(x + 5, 48, 1, 124, p.glassLine);
  }
  rect(36, 116, 409, 2, p.wallTrim);
  rect(35, 169, 411, 5, p.glassLine);
  rect(20, 176, 440, 5, p.wallTrim);

  // A ceiling valance, recessed light strips and a warm wash on the tiles.
  polygon(p.ceiling, [0,0, 480,0, 480,29, 427,48, 51,48, 0,28]);
  polygon(p.wallTrim, [0,28, 49,48, 430,48, 480,28, 480,34, 429,53, 50,53, 0,34]);
  for (const x of [91, 218, 342]) {
    polygon(p.lightWash, [x,28, x + 45,28, x + 87,198, x - 37,198]);
    rect(x - 4, 24, 51, 5, p.wallTrim);
    rect(x, 25, 42, 2, p.lamp);
    rect(x + 6, 27, 30, 1, p.lampDim);
  }

  // Perspective floor joints and discrete reflections under each light.
  rect(0, 181, 480, 139, p.grout);
  const rows = [181, 195, 214, 241, 275, 320];
  for (let row = 0; row < rows.length - 1; row++) {
    const y1 = rows[row] + 1;
    const y2 = rows[row + 1] - 1;
    for (let i = -3; i < 13; i++) {
      const x = (i * 53 - 240);
      const edge = (y: number, gap: number) => Math.round(240 + (x + gap) * (1 + (y - 181) / 160));
      polygon((i + row) % 2 ? p.tile : p.tileAlt,
        [edge(y1, 1), y1, edge(y1, 52), y1, edge(y2, 52), y2, edge(y2, 1), y2]);
    }
  }
  for (const x of [71, 220, 369]) {
    polygon(p.floorShine, [x+8,182, x+28,182, x+53,316, x-9,316]);
    polygon(p.glare, [x+16,188, x+23,188, x+31,290, x+20,290]);
  }

  // Reception desk in the rear and a small pair of planters.
  polygon(p.deskShadow, [356,180, 432,180, 450,195, 351,195]);
  rect(394, 129, 12, 27, p.staff);
  rect(397, 123, 8, 8, p.skin);
  rect(397, 122, 7, 3, p.wallTrim);
  polygon(p.desk, [353,153, 419,153, 430,143, 367,143]);
  rect(353, 153, 66, 32, p.deskFront);
  polygon(p.deskShadow, [419,153, 430,143, 430,177, 419,185]);
  rect(359, 159, 52, 2, p.lampDim);
  rect(360, 163, 51, 14, p.desk);
  rect(373, 132, 16, 10, p.wallTrim);
  rect(375, 134, 12, 6, p.glassLine);
  rect(379, 142, 4, 4, p.wallTrim);
  for (const [x, y] of [[55, 188], [448, 189]]) {
    polygon(p.deskShadow, [x-17,y, x+10,y, x+18,y+7, x-13,y+8]);
    polygon(p.pot, [x-11,y-21, x+10,y-21, x+7,y, x-8,y]);
    rect(x-11,y-23,21,3,p.desk);
    rect(x-1,y-47,2,25,p.plant);
    for (let i=0; i<6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const top = y - 29 - i * 4;
      polygon(i % 3 ? p.plant : p.plantLit, [x,top+6, x+side*(10-i),top, x+side*(14-i),top-8, x+side*5,top-5]);
    }
  }

  // Inset metal platform with a lit edge.
  const platform = (height: number, rx: number, ry: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(240, height, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  platform(233, 157, 44, p.deskShadow);
  platform(225, 151, 42, p.wallTrim);
  platform(221, 150, 42, p.deckRim);
  platform(219, 146, 40, p.deck);
  platform(214, 129, 29, p.deckLight);
}

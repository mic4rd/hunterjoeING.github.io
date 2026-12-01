import type { ShowroomPoint as Point, ShowroomProfile } from './ShowroomGeometry';
import type { ShowroomFace } from './ShowroomRaster';
import { packedRGB, TRIM_WIDTH, TRIM_HEIGHT, type TrimUV } from './ShowroomTrim';

type Fill = (hex: number, ...points: Point[]) => void;
type Surface = (u: number, t: number, relief?: number) => Point;
type Pane = NonNullable<ShowroomFace['glass']>;
const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

// Each strip follows the bumper itself around the corners. The thin diffuser fins,
// optical cells and plate surround remain separate from the luminous elements.
export function addJuniperFascia(end: number, surface: Surface, fill: Fill): void {
  const strip = (hex: number, a: number, b: number, top: (u: number) => number,
    bottom: (u: number) => number, relief: number) => {
    const n = Math.max(1, Math.ceil(Math.abs(b - a) * 28));
    for (let i = 0; i < n; i++) {
      const l = a + (b - a) * i / n, r = a + (b - a) * (i + 1) / n;
      const highL = top(l), highR = top(r), spanL = bottom(l) - highL, spanR = bottom(r) - highR;
      const rows = Math.max(1, Math.ceil(Math.max(Math.abs(spanL), Math.abs(spanR)) * 18));
      for (let j = 0; j < rows; j++) {
        const v = j / rows, w = (j + 1) / rows;
        fill(hex, surface(l, highL + v * spanL, relief), surface(r, highR + v * spanR, relief),
          surface(r, highR + w * spanR, relief), surface(l, highL + w * spanL, relief));
      }
    }
  };
  const rect = (hex: number, l: number, r: number, t: number, b: number, d: number) =>
    strip(hex, l, r, () => t, () => b, d);
  if (end > 0) {
    const visor = (u: number) => .952 + .044 * Math.abs(u) ** 4;
    strip(0x151b22, -.997, .997, visor, u => visor(u) - .056, .002);
    strip(0xc3d0d5, -.978, .978, u => visor(u) - .009, u => visor(u) - .044, .004);
    strip(0xecfffb, -.964, .964, u => visor(u) - .014, u => visor(u) - .037, .005);
    for (const s of [-1, 1]) {
      const hi = (u: number) => .664 + .091 * Math.abs(u);
      strip(0x20262d, s * .655, s * .984, hi, u => hi(u) - .068 * smooth((Math.abs(u) - .655) / .065), .003);
      strip(0x515e69, s * .711, s * .967, u => hi(u) - .015, u => hi(u) - .048, .005);
      for (let i = 0; i < 3; i++) {
        const a = .847 + i * .041;
        strip(0xc8d7dc, s * a, s * (a + .022), u => hi(u) - .017, u => hi(u) - .036, .006);
      }
      strip(0x333b40, s * .941, s * .970, u => .682, u => .27 + .045 * (1 - Math.abs(u)), .003);
      strip(0x56616a, s * .710, s * .959, u => .236 + .07 * Math.abs(u) ** 3, u => .222 + .07 * Math.abs(u) ** 3, .003);
    }
    const intake = (u: number) => .236 - .100 * smooth((Math.abs(u) - .57) / .17);
    strip(0x161b20, -.73, .73, intake, () => .071, .003);
    for (const y of [.109, .149, .190]) rect(0x343d43, -.58, .58, y, y - .007, .004);
  } else {
    const band = (u: number) => .971 - .030 * Math.abs(u) ** 2;
    const lens = (u: number) => band(u) - .038 - .043 * smooth((Math.abs(u) - .78) / .17);
    strip(0x181b24, -1, 1, band, u => band(u) - .151 + .035 * (1 - Math.abs(u)), .002);
    strip(0x722534, -.976, .976, lens, u => lens(u) - .060, .004);
    strip(0xe64850, -.958, .958, u => lens(u) - .009, u => lens(u) - .049, .005);
    strip(0xff555b, -.935, .935, u => lens(u) - .012, u => lens(u) - .032, .006);
    for (const s of [-1, 1]) {
      strip(0xaa3444, s * .71, s * .969, u => .828 - .030 * Math.abs(u), u => .814 - .029 * Math.abs(u), .004);
      strip(0x515861, s * .763, s * .770, () => .822, () => .374, .004);
      strip(0x962733, s * .53, s * .777, u => .289 - .028 * Math.abs(u), u => .272 - .028 * Math.abs(u), .004);
    }
    strip(0x4e565e, -.77, .77, u => .376 + .015 * u * u, u => .367 + .015 * u * u, .004);
    strip(0x171d24, -.88, .88, u => .286 - .15 * smooth((Math.abs(u) - .67) / .21), () => .046, .003);
    strip(0x424a50, -.83, .83, u => .114 - .049 * smooth((Math.abs(u) - .34) / .16), u => .102 - .049 * smooth((Math.abs(u) - .34) / .16), .004);
  }
  const h = end > 0 ? .525 : .242;
  const height = end > 0 ? .195 : .126;
  rect(0x313a43, -.297, .297, h, h - height, .007);
  rect(0xdce3e4, -.290, .290, h - .009, h - height + .009, .010);
  rect(0x284768, -end * .286, -end * .255, h - .011, h - height + .011, .012);
  // Neutral display plate, ER Y 25. Rectangular strokes remain legible on the compact card.
  const glyphs = ['111100110100111', '110101110101101', '101101010010010', '110001010100111', '111100110001110'];
  glyphs.forEach((glyph, i) => {
    const x = -.168 + i * .070 + (i > 1 ? .022 : 0);
    for (let j = 0; j < glyph.length; j++) if (glyph[j] === '1') {
      const left = x + j % 3 * .013, top = h - .24 * height - Math.floor(j / 3) * height * .109;
      rect(0x38414a, end * left, end * (left + .014), top, top - height * .114, .014);
    }
  });
}

export function addJuniperWheels(p: ShowroomProfile, fill: Fill): void {
  const turns = 48, step = 2 * Math.PI / turns;
  for (const s of [-1, 1]) for (const z of [p.rearAxle, p.frontAxle]) {
    const at = (r: number, a: number, offset: number): Point =>
      [s * (p.halfTrack + offset), p.tire + r * Math.cos(a), z + r * Math.sin(a)];
    const disc = (hex: number, r: number, x: number) =>
      fill(hex, ...Array.from({ length: turns }, (_, i) => at(r, i * step, x)));
    const tire = [[p.tire * .91, -.126], [p.tire, -.102], [p.tire, .087], [p.tire * .975, .116],
    [p.tire * .925, .1275], [p.tire * .86, .1275], [p.rim + .014, .119], [p.rim, .120]];
    disc(0x171b20, tire[0][0], tire[0][1]);
    for (let i = 0; i < turns; i++) {
      const a = i * step, b = a + step;
      for (let j = 1; j < tire.length; j++) {
        const [r, x] = tire[j - 1], [R, X] = tire[j];
        const shade = Math.round([0, 24, 29, 39, 45, 43, 38, 47][j] + 7 * Math.cos(a) + 2 * Math.sin(2 * a));
        fill(shade * 0x010101 + 0x000205, at(r, a, x), at(r, b, x), at(R, b, X), at(R, a, X));
      }
    }
    disc(0x1c252c, p.rim + .002, .120); // Sidewall bead behind the rim.
    disc(0x8c969d, p.rim, .121);
    disc(0x293037, p.rim - .007, .122);
    disc(0x4c5359, p.rim * .75, .123);
    disc(0x333940, p.rim * .62, .124);
    // Seven swept split spokes. Machined faces and darker returns catch the ceiling light separately.
    for (let i = 0; i < p.spokes; i++) {
      const a = i * 2 * Math.PI / p.spokes, shine = Math.round(150 + 37 * Math.cos(a - .5));
      const metal = shine * 0x010101 + 0x000508;
      fill(0x515b62, at(.045, a - .17, .128), at(.118, a + .01, .130), at(.230, a + .28, .123), at(.225, a + .46, .123), at(.062, a + .40, .128));
      fill(metal, at(.050, a - .16, .131), at(.132, a - .08, .132), at(.232, a + .16, .125), at(.230, a + .25, .125), at(.124, a + .055, .132), at(.060, a + .22, .131));
      fill(0xb5bfc4, at(.117, a + .10, .132), at(.232, a + .45, .125), at(.228, a + .56, .125), at(.105, a + .25, .131));
    }
    disc(0x7d888f, .063, .133);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4;
      fill(0x353c42, at(.040, a - .14, .134), at(.052, a - .11, .134), at(.052, a + .11, .134), at(.040, a + .14, .134));
    }
    disc(0x3c444b, .029, .135);
  }
}

function glassMap(pane: Pane) {
  const pixels = new Uint32Array(TRIM_WIDTH * TRIM_HEIGHT);
  for (let y = 0; y < TRIM_HEIGHT; y++) for (let x = 0; x < TRIM_WIDTH; x++) {
    const u = (x + .5) / TRIM_WIDTH, v = (y + .5) / TRIM_HEIGHT;
    const side = pane === 'left' || pane === 'right';
    const stripe = u + .24 * v + .055 * Math.sin(3 * v);
    const skylight = 14 * Math.exp(-(((stripe - .32) / .14) ** 2)) + 10 * Math.exp(-(((stripe - .88) / .17) ** 2));
    let gray: number;
    if (pane === 'roof') {
      gray = 18 + 7 * (1 - v) + skylight * .65 + 7 * smooth((.42 - stripe) / .08);
    } else if (side) {
      // Through the side glass the far cant rail frames a second strip of sky.
      // Lower seat shoulders and the dark far B-pillar sit behind the reflection.
      const rail = .19 + .82 * (u - .42) ** 2;
      const farSky = smooth((v - rail) / .06) * smooth((.68 + .12 * u - v) / .11);
      const farPillar = 1 - .78 * Math.exp(-(((u - .53 - .05 * v) / .025) ** 2));
      const seatX = Math.min(Math.abs(u - .405 + .025 * v), Math.abs(u - .680 + .025 * v));
      const headrest = smooth((.041 - seatX) / .018) * smooth((v - .55) / .055);
      const seatback = smooth((.088 - seatX) / .038) * smooth((v - .735 - .7 * seatX) / .065);
      gray = 36 + 17 * (1 - v) + skylight + 32 * farSky * farPillar - 10 * headrest - 13 * seatback
        + 16 * smooth((u - .56) / .09) + 16 * smooth((.48 - stripe) / .045);
    } else if (pane === 'backlight') {
      gray = 34 + 30 * (1 - v) + skylight + 11 * smooth((.38 - stripe) / .05)
        - (y % 7 === 0 && v > .18 && v < .82 ? 3 : 0);
    } else {
      const farGlass = smooth((v - .19) / .08) * smooth((.67 - v) / .06) * smooth((.49 - Math.abs(u - .5)) / .07);
      gray = 62 + 43 * (1 - v) + skylight + 12 * farGlass + 12 * smooth((.56 - stripe) / .09);
      const head = Math.min(Math.abs(u - .28), Math.abs(u - .72));
      const headrest = (head / .064) ** 4 + ((v - .58) / .123) ** 4;
      const back = (head / .112) ** 2 + ((v - .88) / .22) ** 2;
      const wheel = Math.hypot((u - .72) / .085, (v - .828) / .122);
      gray -= 22 * smooth((1.2 - headrest) / .8) + 18 * smooth((1.2 - back) / .7)
        + 11 * smooth((.12 - Math.abs(wheel - 1)) / .10) * smooth((.93 - v) / .06) + 20 * smooth((v - .82 - .045 * Math.cos(4 * u)) / .08);
      if (Math.abs(u - .50) < .038 && v > .10 && v < .15) gray -= 14;
    }
    gray = Math.round(gray);
    const tint = pane === 'roof' ? 5 : 13;
    pixels[y * TRIM_WIDTH + x] = packedRGB(gray, gray + tint, gray + tint + 5);
  }
  return pixels;
}

export function juniperGlass(p: ShowroomProfile) {
  const maps = new Map<Pane, Uint32Array>();
  const tail = p.canopy[0][0], nose = p.canopy[p.canopy.length - 1][0];
  const rear = p.canopy[p.headers[0]][0], front = p.canopy[p.headers[1]][0];
  const pin = (t: number, extent: number) => .5 + Math.max(0, Math.min(1, t)) * (extent - 1);
  return (pane: Pane, points: Point[]) => {
    let pixels = maps.get(pane);
    if (!pixels) { pixels = glassMap(pane); maps.set(pane, pixels); }
    const side = pane === 'left' || pane === 'right';
    const uv = points.map(([x, h, z]): TrimUV => {
      const pos = z / p.halfLength, u = side ? (pos - tail) / (nose - tail) : .5 + x / (1.82 * p.halfWidth);
      const v = side ? (p.roof - h) / .64 : pane === 'windscreen' ? (pos - front) / (nose - front)
        : pane === 'backlight' ? (rear - pos) / (rear - tail) : (pos - rear) / (front - rear);
      return [pin(u, TRIM_WIDTH), pin(v, TRIM_HEIGHT)];
    });
    return { pixels, uv };
  };
}

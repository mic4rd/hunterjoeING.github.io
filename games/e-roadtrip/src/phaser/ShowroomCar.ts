import type { VehicleSpec } from '../types';
import { SHOWROOM_RIBS, showroomProfile, type ShowroomPoint } from './ShowroomGeometry';
import { createJuniper } from './ShowroomJuniper';
import { showroomGlass } from './ShowroomGlass';
import { buildShowroomCabin } from './ShowroomCabin';
import { BONNET_EDGE, BUMPER_CORNER, paintShowroomTrim, TRIM_HEIGHT, type TrimUV } from './ShowroomTrim';
import type { ShowroomFace } from './ShowroomRaster';

type RGB = ShowroomFace['color'];

function litColor(hex: number, light: number): RGB {
  const channel = (shift: number) => {
    const value = (hex >> shift) & 255;
    return Math.round(light > 1 ? value + (255 - value) * (light - 1) : value * light);
  };
  return [channel(16), channel(8), channel(0)];
}

export function createShowroomCar(vehicle: VehicleSpec): ShowroomFace[] {
  const p = showroomProfile(vehicle);
  if (vehicle.id === 'tesla_model_y_lr') return createJuniper(vehicle, p);
  const L = p.halfLength;
  const W = p.halfWidth;
  const clearance = p.clearance ?? p.tire * .68;
  const ev6 = vehicle.id === 'kia_ev6_gtline';
  const mg4 = vehicle.id === 'mg4_standard';
  const faces: ShowroomFace[] = [];
  const face = (color: RGB, ...points: ShowroomPoint[]) => faces.push({ color, points });
  const fill = (hex: number, ...points: ShowroomPoint[]) => face(litColor(hex, 1), ...points);
  const body = (light: number, ...points: ShowroomPoint[]) => face(litColor(vehicle.primaryColor, light), ...points);

  const nose = paintShowroomTrim(vehicle.id, true), tail = paintShowroomTrim(vehicle.id, false);
  // Attach the drawing to the same vertices that carry the paint: no floating
  // decals or depth bias at a wing, bumper seam or wheel opening.
  const skin = (shade: number, pixels: Uint32Array, uv: TrimUV[], ...points: ShowroomPoint[]) =>
    faces.push({ color: litColor(vehicle.primaryColor, shade), points, skin: { pixels, uv } });

  const axles = [p.rearAxle, p.frontAxle];
  const arch = p.tire + .034;
  const nearWheel = (z: number) => Math.min(Math.abs(z - p.frontAxle), Math.abs(z - p.rearAxle));
  const archHeight = (z: number) => p.tire + Math.sqrt(Math.max(0, arch ** 2 - nearWheel(z) ** 2));
  const cuts = [...new Set([...p.deck.map(([z]) => z * L), ...axles.flatMap(axle =>
    Array.from({ length: 13 }, (_, i) => axle + arch * Math.cos(i * Math.PI / 12)))])].sort((a, b) => a - b);

  function section(z: number) {
    let i = 1;
    while (i < p.deck.length - 1 && p.deck[i][0] * L < z) i++;
    const a = p.deck[i - 1], b = p.deck[i];
    const t = (z / L - a[0]) / (b[0] - a[0]);
    const width = W * (a[1] + t * (b[1] - a[1]));
    const height = a[2] + t * (b[2] - a[2]);
    const swell = Math.max(0, 1 - (nearWheel(z) / (arch * 1.55)) ** 2);
    const ridge = Math.max(height + p.fenderRise * swell, archHeight(z) + .085);
    const { crest, crown, wrap, taper, round, shoulder } = p.shape;
    // Crown, fender crest and corner wrap are per model, so the same loft can
    // read as a flat Juniper nose, a round Polo or a Taycan haunch.
    function top(u: number): ShowroomPoint {
      const x = Math.abs(u);
      const mid = crest * (0.55 + 0.1 * round);
      const swellH = Math.max(0, ridge - height);
      let h: number;
      if (x <= mid) {
        const t = mid === 0 ? 0 : x / mid;
        h = height + crown * (1 - t * (0.65 - 0.25 * round));
      } else if (x <= crest) {
        const t = (x - mid) / (crest - mid);
        const eased = t * t * (3 - 2 * t) * round + t * (1 - round);
        h = height + crown * 0.35 + swellH * eased;
      } else {
        const t = (x - crest) / Math.max(0.04, 1 - crest);
        const endBlend = Math.max(0, (Math.abs(z / L) - .76) / .24);
        h = ridge - (.045 + .035 * (1 - round)) * (1 - .75 * endBlend) * t;
      }
      // Start the corner before the end station so the outer flank still advances
      // toward the bumper at every cut, even on the short Polo.
      const cornerLength = Math.max((1 - taper) * L, .75 * wrap);
      const end = Math.max(0, 1 - (L - Math.abs(z)) / cornerLength);
      const setback = end * end * (2 - end) * (.035 + .32 * x ** 3 + .12 * x ** 6) * wrap;
      return [u * width, h, z - Math.sign(z) * setback];
    }
    function flank(side: number, h: number, inset = 0): ShowroomPoint {
      const [x, high, edgeZ] = top(side);
      const drop = Math.max(0, high - h);
      const t = Math.min(1, drop / Math.max(.1, high - clearance));
      const bulge = (.030 + round * .030) * Math.sin(Math.PI * t);
      return [x + side * (bulge - shoulder * drop - inset), h, edgeZ];
    }
    return { z, width, top, flank };
  }

  const endDistance = (z: number) => L - Math.abs(z);
  function bumperRow(rear: boolean, top: number, h: number): number {
    // The EV6 quarter blade follows the height of the boot, even as the
    // shoulder rises over the axle. Using the local fender here kinks the arc.
    const datum = ev6 && rear ? .99 : top;
    return BONNET_EDGE + (TRIM_HEIGHT - BONNET_EDGE) * (datum - h) / (datum - clearance);
  }
  const sections = cuts.map(section);
  const ribs = SHOWROOM_RIBS;
  const deckLight = (u0: number, u1: number) => {
    const u = (u0 + u1) / 2;
    const band = Math.abs(u);
    const lit = band > .93 ? .90 : band > .82 ? 1.04 : band > .68 ? 1.17 : band > .42 ? 1.09 : 1.13;
    return u > 0 ? lit * .96 : lit;
  };
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    for (let j = 1; j < ribs.length; j++) {
      const u = ribs[j - 1], v = ribs[j];
      const points = [a.top(u), a.top(v), b.top(v), b.top(u)];
      if (!(ev6 && b.z < 0) && Math.min(endDistance(a.z), endDistance(b.z)) < .52) {
        const uv = (rib: number, z: number): TrimUV => [Math.abs(rib) * BUMPER_CORNER, BONNET_EDGE * (1 - endDistance(z) / .52)];
        skin(deckLight(u, v), b.z > 0 ? nose : tail, [uv(u,a.z), uv(v,a.z), uv(v,b.z), uv(u,b.z)], ...points);
      } else body(deckLight(u, v), ...points);
    }
    const insideArch = nearWheel((a.z + b.z) / 2) < arch;
    const floor: ShowroomPoint[][] = [];
    for (const s of [-1, 1]) {
      const bottom = (part: typeof a) => insideArch ? archHeight(part.z) : clearance;
      const baseA = bottom(a), baseB = bottom(b);
      const band = (part: typeof a, base: number) => Math.max(base, part.top(s)[1] - .14);
      const midA = a.flank(s, band(a, baseA)), midB = b.flank(s, band(b, baseB));
      const lowA = a.flank(s, baseA), lowB = b.flank(s, baseB);
      const sidePaint = (shade: number, aa: ShowroomPoint, bb: ShowroomPoint, bc: ShowroomPoint, ad: ShowroomPoint) => {
        if (L - Math.max(Math.abs(a.z), Math.abs(b.z)) >= 1.1) {
          body(shade, aa, bb, bc, ad);
          return;
        }
        const uv = (part: typeof a, point: ShowroomPoint): TrimUV => {
          const top = part.top(s)[1];
          return [BUMPER_CORNER + endDistance(part.z) * 40, bumperRow(part.z < 0, top, point[1])];
        };
        skin(shade, b.z > 0 ? nose : tail, [uv(a,aa),uv(b,bb),uv(b,bc),uv(a,ad)], aa,bb,bc,ad);
      };
      const mgSill = mg4 && !insideArch && a.z >= p.rearAxle && b.z <= p.frontAxle;
      const bowl = (part: typeof a, floor: number) => {
        // The MG's lower door skin meets the rising dark sill on the same vertices.
        const height = mgSill ? p.shape.cladding + .14 * Math.max(0, 1 - ((part.z / L + .2) / .68) ** 2) : .18 + .10 * Math.abs(part.z / L);
        return part.flank(s, Math.max(floor, clearance + height));
      };
      const bowlA = bowl(a, baseA), bowlB = bowl(b, baseB);
      const edge = (Math.abs(a.z) + Math.abs(b.z)) / (2 * L);
      const roll = (s < 0 ? 1 : .94) - .09 * edge ** 3;
      sidePaint(1.08 * roll, a.top(s), b.top(s), midB, midA);
      sidePaint(.94 * roll, midA, midB, bowlB, bowlA);
      if (mgSill) fill(0x283239, bowlA, bowlB, lowB, lowA);
      else sidePaint(.74 * roll, bowlA, bowlB, lowB, lowA);
      if (insideArch) {
        // A rolled arch lip follows the tire radially, including at its two ends.
        const axle = (a.z + b.z) / 2 < (p.frontAxle + p.rearAxle) / 2 ? p.rearAxle : p.frontAxle;
        const moulding = (z: number, h: number, radius: number) => {
          const ratio = radius / arch;
          return section(axle + (z - axle) * ratio).flank(s, p.tire + (h - p.tire) * ratio, -.009);
        };
        const clad = vehicle.id === 'xpeng_g6_lr' || vehicle.id === 'mg4_standard';
        const radius = arch + (clad ? .042 : .022);
        face(clad ? litColor(0x36414b, 1) : litColor(vehicle.primaryColor, 1.08),
          moulding(a.z, baseA, arch), moulding(b.z, baseB, arch),
          moulding(b.z, baseB, radius), moulding(a.z, baseA, radius));
        const innerA: ShowroomPoint = [s * W * .69, baseA, lowA[2]];
        const innerB: ShowroomPoint = [s * W * .69, baseB, lowB[2]];
        fill(0x263038, lowA, lowB, innerB, innerA);
        const bottomA: ShowroomPoint = [innerA[0], clearance, innerA[2]];
        const bottomB: ShowroomPoint = [innerB[0], clearance, innerB[2]];
        fill(0x242d34, innerA, innerB, bottomB, bottomA);
        floor.push([bottomA, bottomB]);
      } else {
        floor.push([lowA, lowB]);
      }
    }
    // The undertray stays below the bonnet between the two wheel wells.
    fill(0x222d34, floor[0][0], floor[0][1], floor[1][1], floor[1][0]);
    if (insideArch) {
      for (const edge of [a, b]) {
        if (Math.abs(nearWheel(edge.z) - arch) > .000001) continue;
        for (const s of [-1, 1]) {
          const high = edge.flank(s, p.tire), low = edge.flank(s, clearance);
          fill(0x232c32, low, high, [s * W * .69, p.tire, high[2]], [s * W * .69, clearance, low[2]]);
        }
      }
    }
  }

  const glassSurface = showroomGlass(p);
  const cabin = buildShowroomCabin(p, vehicle.id, (z, u) => section(z).top(.86 * u), body, fill,
    (glass, hex, ...points) => faces.push({ glass, skin: glassSurface(glass, points), color: litColor(hex, 1), points }));
  const [rearHeader, frontHeader] = p.headers;
  const [, quarter, pillar, glassEnd] = p.sideGlass;

  for (const s of [-1, 1]) {
    // Sill and flush handles follow the local side, including the rising hatchback waist.
    const sill = (z: number, h: number) => section(z).flank(s, h, -.011);
    const rear = p.rearAxle + arch + .02, front = p.frontAxle - arch - .02;
    face(litColor(vehicle.accentColor, .43), sill(rear, clearance + .06), sill(front, clearance + .064), sill(front, clearance + .032), sill(rear, clearance + .02));
    if (p.shape.cladding > 0 && !mg4) {
      const rocker = clearance + p.shape.cladding;
      fill(0x1b242c, sill(rear, rocker), sill(front, rocker + .012), sill(front, clearance), sill(rear, clearance));
    }
    const flush = vehicle.id !== 'mg4_standard' && vehicle.id !== 'vw_id3_pro';
    const handles = quarter === null ? [pillar + .08] : [quarter + .07, pillar + .08];
    for (const z of handles) {
      const handle = (pos: number, drop: number) => {
        const part = section(pos * L);
        return part.flank(s, part.top(s)[1] - drop, -.01);
      };
      const length = flush ? .05 : .068;
      const high = flush ? .062 : .08;
      const low = flush ? .09 : .115;
      body(flush ? .42 : .52, handle(z, high), handle(z + length, high), handle(z + length * .9, low), handle(z + .004, low));
    }
    if (vehicle.id === 'vw_id3_pro') {
      // The rear handle sits in the C-pillar instead of the door skin.
      const handle = (pos: number, drop: number) => {
        const part = section(pos * L);
        return part.flank(s, part.top(s)[1] - drop, -.012);
      };
      const z = p.sideGlass[0] + .02;
      fill(0x1b242c, handle(z, .05), handle(z + .045, .05), handle(z + .04, .09), handle(z, .09));
    }
    const seam = (z: number, h: number) => section(z * L).flank(s, h, -.018);
    for (const joint of quarter === null ? [pillar] : [quarter, pillar]) {
      const doorTop = section(joint * L).top(s)[1] - .025;
      const overRearArch = joint === quarter && (mg4 || vehicle.id === 'xpeng_g6_lr');
      const bottomZ = overRearArch ? (p.rearAxle + .78 * arch) / L : joint - .03;
      const bottomH = overRearArch ? archHeight(bottomZ * L) + .055 : clearance + .1;
      const shoulder = doorTop - .17;
      const waist = joint - .010;
      body(.78, seam(joint, doorTop), seam(joint + .008, doorTop),
        seam(waist + .008, shoulder), seam(waist, shoulder));
      body(.76, seam(waist, shoulder), seam(waist + .008, shoulder), seam(bottomZ + .008, bottomH), seam(bottomZ, bottomH));
    }
    const shoulderLine: readonly (readonly number[])[] = {
      mg4_standard: [[-.72, .055], [-.1, .09], [.5, .075]],
      tesla_model_s_2015: [[-.7, .05], [.05, .06], [.55, .05]],
      vw_id3_pro: [[-.65, .04], [.05, .05], [.55, .04]],
      tesla_model_3_highland: [[-.62, .04], [.15, .045], [.6, .035]],
      xpeng_g6_lr: [[-.7, .04], [.1, .045], [.6, .04]],
      kia_ev6_gtline: [[.55, .11], [0, .08], [-.4, .05], [-.56, .04]],
      vw_id7_tourer: [[-.88, .04], [-.15, .05], [.5, .04]],
      porsche_taycan: [[-.58, .09], [.05, .1], [.55, .08]]
    }[vehicle.id] ?? [];
    const onShoulder = (z: number, drop: number) => {
      const part = section(z * L);
      return part.flank(s, part.top(s)[1] - drop, -.012);
    };
    for (let i = 1; i < shoulderLine.length; i++) {
      const a = onShoulder(shoulderLine[i - 1][0], shoulderLine[i - 1][1]);
      const b = onShoulder(shoulderLine[i][0], shoulderLine[i][1]);
      const low = (point: ShowroomPoint): ShowroomPoint => [point[0], point[1] - .032, point[2]];
      body(s < 0 ? 1.12 : .83, a, b, low(b), low(a));
    }
    const kick = vehicle.id === 'kia_ev6_gtline' ? .22 : vehicle.id === 'porsche_taycan' ? .16 : .12;
    const creaseZ = vehicle.id === 'kia_ev6_gtline' ? -.45 : -.25;
    if (!mg4) body(.76, sill(rear, clearance + kick), sill(creaseZ * L, clearance + .09),
      sill(front, clearance + .11), sill(creaseZ * L, clearance + .05));
    // Bonnet creases run out toward the lamps. A short Polo or G6 hood keeps a single ridge.
    const start = p.canopy[p.canopy.length - 1][0] * L;
    const end = .9 * L;
    if (end - start > .18) {
      const spread = vehicle.id === 'kia_ev6_gtline' || vehicle.id === 'porsche_taycan' ? .24 : .14;
      const fold = (z: number, d: number): ShowroomPoint => {
        const u = Math.min(.9, .4 + spread * (z - start) / (end - start) + d);
        const [x, h, depth] = section(z).top(s * u);
        return [x, h + .008, depth];
      };
      const run = [start, ...cuts.filter(z => z > start && z < end), end];
      for (let i = 1; i < run.length; i++) {
        const a = run[i - 1], b = run[i];
        body(s < 0 ? 1.18 : 1.07, fold(a, 0), fold(a, .03), fold(b, .03), fold(b, 0));
      }
    }
    const base = section((glassEnd - .09) * L).top(s * .86);
    const [x, y, z] = base;
    const m = (w: number, h: number, d: number): ShowroomPoint => [x + s * w, y + h, z + d];
    const mirror = [m(.04, .13, -.095), m(.22, .14, -.075), m(.24, .13, .012), m(.11, .12, .11)];
    const underside = ([x, h, z]: ShowroomPoint): ShowroomPoint => [x, h - .085, z];
    fill(0x26333b, ...mirror.map(underside));
    body(1.22, ...mirror);
    for (let i = 0; i < mirror.length; i++) {
      const v = mirror[i], next = mirror[(i + 1) % mirror.length];
      fill(i === 0 ? 0x68909e : 0x293944, v, next, underside(next), underside(v));
    }
    fill(0x26333b, m(-.02, 0, .11), m(.10, .05, .11), m(.13, .095, -.05), m(-.03, .06, -.03));
  }

  for (const end of [-1, 1]) {
    const part = section(end * L);
    function fascia(u: number, t: number, offset = 0): ShowroomPoint {
      const [x, h, z] = part.top(u);
      const drop = (h - clearance) * (1 - t);
      const bulge = Math.sin(Math.PI * t);
      return [x + u * ((.030 + p.shape.round * .030) * bulge - p.shape.shoulder * drop), h - drop,
        z + end * (offset + (.075 * bulge - .11 * (1 - t)) * (1 - u * u))];
    }
    for (let j = 1; j < ribs.length; j++) {
      const l = ribs[j - 1], r = ribs[j];
      const panel = (shade: number, high: number, low: number) => {
        const uv = (u: number, t: number): TrimUV => {
          const top = part.top(u)[1];
          return [Math.abs(u) * BUMPER_CORNER, bumperRow(end < 0, top, clearance + t * (top - clearance))];
        };
        skin(shade, end > 0 ? nose : tail, [uv(l,high), uv(r,high), uv(r,low), uv(l,low)],
          fascia(l,high), fascia(r,high), fascia(r,low), fascia(l,low));
      };
      const light = 1.025 - .13 * Math.abs((l + r) / 2) ** 3;
      panel(light, 1, .72);
      panel(.96 * light, .72, .38);
      panel(.84 * light, .38, .14);
      panel(.71 * light, .14, 0);
    }
    fill(0x263038, ...ribs.map(u => fascia(u, 0)), part.flank(1, clearance), part.flank(-1, clearance));
    if (end < 0 && vehicle.id === 'vw_id3_pro') {
      // The liftgate shut line turns in below the lenses and runs above the bumper plate.
      for (const s of [-1, 1]) {
        const lip = (u: number, t: number) => fascia(s * u, t, .009);
        body(.73, lip(.84, .79), lip(.856, .79), lip(.826, .505), lip(.806, .51));
        body(.73, lip(.806, .51), lip(.826, .505), lip(.74, .459), lip(.73, .478));
        for (const [l, r] of [[0, .52], [.52, .74]]) {
          body(.73, lip(l, .478), lip(r, .478), lip(r, .459), lip(l, .459));
        }
      }
    }
  }

  // The MG wing is split around the centre brake lamp. Other roofs carry a short lip.
  const header = cabin[rearHeader];
  const roofWing = (reach: number, rise: number, spans: readonly (readonly [number, number])[]) => {
    const wing = (u: number, trailing: boolean): ShowroomPoint => {
      const [x, h, z] = header.top(u);
      return [x * (trailing ? 1.06 : 1), h + (trailing ? rise * .3 : rise), z - (trailing ? reach : 0)];
    };
    for (const [l, r] of spans) {
      const top = [wing(l, false), wing(r, false), wing(r, true), wing(l, true)];
      if (ev6 || vehicle.id === 'mg4_standard') fill(0x35424b, ...top);
      else body(1.12, ...top);
      const lower = ([x, h, z]: ShowroomPoint): ShowroomPoint => [x, h - .04, z];
      for (let i = 0; i < 4; i++) {
        const a = top[i], b = top[(i + 1) % 4];
        fill(0x25333e, a, b, lower(b), lower(a));
      }
      fill(0x25333e, ...top.map(lower));
    }
  };
  if (vehicle.id === 'mg4_standard') {
    roofWing(.32, .025, [[-1, -.14], [.14, 1]]);
    const [cx, ch, cz] = header.top(0);
    fill(0xff555b, [cx - .045, ch + .01, cz], [cx + .045, ch + .01, cz],
      [cx + .04, ch + .02, cz - .1], [cx - .04, ch + .02, cz - .1]);
  } else if (vehicle.id === 'kia_ev6_gtline') {
    roofWing(.16, .03, [[-1, 1]]);
  } else if (vehicle.id === 'vw_id3_pro' || vehicle.id === 'xpeng_g6_lr' || vehicle.id === 'vw_id7_tourer') {
    roofWing(.12, .018, [[-.92, .92]]);
  }
  if (vehicle.id === 'vw_id7_tourer') {
    for (const s of [-1, 1]) for (let i = rearHeader + 1; i <= frontHeader; i++) {
      const rail = (j: number, u: number, h: number): ShowroomPoint => {
        const [x, y, z] = cabin[j].top(s * u);
        return [x, y + h, z];
      };
      fill(0x788994, rail(i - 1, .90, .006), rail(i, .90, .006), rail(i, .90, .041), rail(i - 1, .90, .041));
      fill(0xb9c6c9, rail(i - 1, .90, .041), rail(i, .90, .041), rail(i, .83, .041), rail(i - 1, .83, .041));
    }
  }
  for (const side of [-1, 1]) {
    for (const axle of axles) {
      const outer = p.halfTrack + .096, inner = p.halfTrack - .096;
      const at = (r: number, angle: number, x: number): ShowroomPoint =>
        [side * x, p.tire + Math.cos(angle) * r, axle + Math.sin(angle) * r];
      const wheel = (r: number, x: number) => Array.from({ length: 20 }, (_, i) => at(r, i * Math.PI / 10, x));
      const tread = wheel(p.tire * .95, outer), shoulder = wheel(p.tire, outer - .030), back = wheel(p.tire, inner);
      fill(0x202a30, ...back);
      tread.forEach((v, i) => {
        const j = (i + 1) % tread.length;
        const bright = i < 5 || i >= 15;
        fill(bright ? 0x36414a : 0x222b33, shoulder[i], shoulder[j], back[j], back[i]);
        fill(bright ? 0x45535b : 0x29333a, v, tread[j], shoulder[j], shoulder[i]);
      });
      fill(0x1c252c, ...tread);
      fill(0x8998a0, ...wheel(p.rim, outer + .004));
      fill(0x34414b, ...wheel(p.rim * .89, outer + .008));
      const step = Math.PI * 2 / p.spokes;
      const metal = p.wheel === 'blade' ? 0xabb5ba : p.wheel === 'turbine' ? 0xc3cdd1 : 0x96a4ac;
      for (let i = 0; i < p.spokes; i++) {
        const angle = i * step, x = outer + .014;
        if (p.wheel === 'aero') {
          fill(metal, at(.05, angle, x), at(p.rim * .97, angle + step * .02, x),
            at(p.rim * .97, angle + step * (.02 + Math.min(.82, p.bladeWidth)), x), at(.06, angle + step * .5, x));
          fill(0x1e2830, at(p.rim * .22, angle + step * .35, x), at(p.rim * .8, angle + step * .16, x),
            at(p.rim * .8, angle + step * .3, x), at(p.rim * .3, angle + step * .58, x));
        } else if (p.wheel === 'turbine') {
          fill(metal, at(.045, angle, x), at(p.rim * .96, angle + step * .12, x),
            at(p.rim * .96, angle + step * (.12 + p.bladeWidth), x), at(p.rim * .22, angle + step * .7, x));
        } else if (p.wheel === 'blade') {
          fill(metal, at(.04, angle + step * .08, x), at(p.rim * .95, angle - step * .04, x),
            at(p.rim * .95, angle + step * p.bladeWidth, x), at(.045, angle + step * .32, x));
          fill(0x33404a, at(p.rim * .34, angle + step * .16, x + .002),
            at(p.rim * .93, angle + step * .07, x + .002), at(p.rim * .93, angle + step * .20, x + .002));
        } else if (p.wheel === 'star') {
          fill(metal, at(.05, angle, x), at(p.rim * .94, angle + step * .04, x),
            at(p.rim * .94, angle + step * (.04 + p.bladeWidth), x), at(p.rim * .34, angle + step * .18, x));
        } else {
          fill(metal, at(.04, angle, x), at(p.rim * .93, angle + step * .1, x),
            at(p.rim * .93, angle + step * (.1 + p.bladeWidth), x), at(p.rim * .42, angle + step * .28, x));
        }
      }
      fill(0x84929b, ...wheel(.067, outer + .02));
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * .4;
        fill(0x38434c, at(.043,a-.11,outer+.022), at(.057,a-.13,outer+.022),
          at(.059,a+.12,outer+.022), at(.042,a+.13,outer+.022));
      }
      fill(p.wheel === 'blade' ? 0xc6a15a : 0x243038, ...wheel(.028, outer + .026));
    }
  }
  return faces;
}

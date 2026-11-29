import type { VehicleSpec } from '../types';
import { showroomProfile, type ShowroomPoint } from './ShowroomGeometry';
import { buildShowroomCabin } from './ShowroomCabin';
import { showroomLamps } from './ShowroomTrim';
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
  const L = p.halfLength;
  const W = p.halfWidth;
  const clearance = p.tire * .68;
  const juniper = vehicle.id === 'tesla_model_y_lr';
  const faces: ShowroomFace[] = [];
  const face = (color: RGB, ...points: ShowroomPoint[]) => faces.push({ color, points });
  const fill = (hex: number, ...points: ShowroomPoint[]) => face(litColor(hex, 1), ...points);
  const body = (light: number, ...points: ShowroomPoint[]) => face(litColor(vehicle.primaryColor, light), ...points);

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
    const wrap = Math.max(0, (Math.abs(z / L) - .84) / .16) * Math.sign(z);
    // Cross-section from bonnet crown to wing crest to the outside edge.
    function top(u: number): ShowroomPoint {
      const x = Math.abs(u);
      const h = x <= .52 ? height + .025 - .018 * x / .52
        : x <= .86 ? height + .007 + (ridge - height - .007) * (x - .52) / .34 : ridge - .064 * (x - .86) / .14;
      const setback = x <= .52 ? .022 * x / .52 : x <= .86 ? .022 + .069 * (x - .52) / .34 : .091 + .095 * (x - .86) / .14;
      return [u * width, h, z - wrap * setback];
    }
    function flank(side: number, h: number, inset = 0): ShowroomPoint {
      const [x, high, edgeZ] = top(side);
      return [x - side * (.075 * Math.max(0, high - h) + inset), h, edgeZ];
    }
    return { z, width, top, flank };
  }

  const sections = cuts.map(section);
  const ribs = [-1, -.86, -.52, 0, .52, .86, 1];
  const deckShades = [1.10, 1.22, 1.16, 1.16, 1.10, .88];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    for (let j = 1; j < ribs.length; j++) {
      const u = ribs[j - 1], v = ribs[j];
      body(deckShades[j - 1], a.top(u), a.top(v), b.top(v), b.top(u));
    }
    const insideArch = nearWheel((a.z + b.z) / 2) < arch;
    const floor: ShowroomPoint[][] = [];
    for (const s of [-1, 1]) {
      const bottom = (part: typeof a) => insideArch ? archHeight(part.z) : clearance;
      const baseA = bottom(a), baseB = bottom(b);
      const band = (part: typeof a, base: number) => Math.max(base, part.top(s)[1] - .14);
      const midA = a.flank(s, band(a, baseA)), midB = b.flank(s, band(b, baseB));
      const lowA = a.flank(s, baseA), lowB = b.flank(s, baseB);
      body(s < 0 ? 1.055 : .91, a.top(s), b.top(s), midB, midA);
      body(s < 0 ? .87 : .72, midA, midB, lowB, lowA);
      if (insideArch) {
        if (juniper) {
          // The moulding follows the tire radially, even at the ends of the arch.
          const axle = (a.z + b.z) / 2 < (p.frontAxle + p.rearAxle) / 2 ? p.rearAxle : p.frontAxle;
          const moulding = (z: number, h: number, radius: number) => {
            const ratio = radius / arch;
            return section(axle + (z - axle) * ratio).flank(s, p.tire + (h - p.tire) * ratio, -.009);
          };
          fill(0x414b52, moulding(a.z, baseA, arch), moulding(b.z, baseB, arch),
            moulding(b.z, baseB, arch + .047), moulding(a.z, baseA, arch + .047));
        }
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

  const cabin = buildShowroomCabin(p, vehicle.id, (z, u) => section(z).top(.86 * u), body, fill,
    (glass, hex, ...points) => faces.push({ glass, color: litColor(hex, 1), points }));
  const [rearHeader, frontHeader] = p.headers;
  const [, quarter, pillar, glassEnd] = p.sideGlass;

  for (const s of [-1, 1]) {
    // Sill and flush handles follow the local side, including the rising hatchback waist.
    const sill = (z: number, h: number) => section(z).flank(s, h, -.011);
    const rear = p.rearAxle + arch + .02, front = p.frontAxle - arch - .02;
    if (juniper) {
      fill(0x414b52, sill(rear, clearance + .087), sill(front, clearance + .105), sill(front, clearance), sill(rear, clearance));
    } else {
      body(.53, sill(rear, clearance + .055), sill(front, clearance + .095), sill(front, clearance), sill(rear, clearance));
    }
    // The Polo's rear handle is concealed at the C-pillar.
    const handles = quarter === null ? [pillar + .095] : [quarter + .09, pillar + .095];
    for (const z of handles) {
      const handle = (pos: number, drop: number) => {
        const part = section(pos * L);
        return part.flank(s, part.top(s)[1] - drop, -.01);
      };
      body(.52, handle(z, .083), handle(z + .071, .083), handle(z + .065, .115), handle(z + .004, .115));
    }
    const seam = (z: number, h: number) => section(z * L).flank(s, h, -.013);
    const doorTop = section(pillar * L).top(s)[1] - .025;
    const bottomZ = pillar - .034;
    body(.63, seam(pillar, doorTop), seam(pillar + .010, doorTop),
      seam(bottomZ + .013, clearance + .10), seam(bottomZ, clearance + .10));
    if (vehicle.id === 'kia_ev6_gtline') {
      // The rear light blade curls down the shoulder toward the rear wheel.
      const blade = (z: number, drop: number) => {
        const part = section(z * L);
        return part.flank(s, part.top(s)[1] - drop, -.014);
      };
      for (const [a, b, da, db] of [[-1, -.86, .037, .064], [-.86, -.71, .064, .17]]) {
        fill(0x44343b, blade(a, da), blade(b, db), blade(b, db + .074), blade(a, da + .074));
        fill(0xff5960, blade(a, da - .018), blade(b, db - .018), blade(b, db + .025), blade(a, da + .025));
      }
    }
    const creaseZ = vehicle.id === 'kia_ev6_gtline' ? -.40 : -.27;
    const kick = vehicle.id === 'kia_ev6_gtline' ? .24 : .13;
    body(.76, sill(rear, clearance + kick), sill(creaseZ * L, clearance + .10),
      sill(front, clearance + .12), sill(creaseZ * L, clearance + .06));
    // Two fine bonnet folds lead from the windscreen to the lamp housings.
    const start = p.canopy[p.canopy.length - 1][0] * L;
    const end = .87 * L;
    const fold = (z: number, d: number): ShowroomPoint => {
      const u = .71 - .18 * (z - start) / (end - start) + d;
      const [x, h, depth] = section(z).top(s * u);
      return [x, h + .006, depth];
    };
    const run = [start, ...cuts.filter(z => z > start && z < end), end];
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i];
      body(s < 0 ? 1.24 : 1.028, fold(a, 0), fold(a, .028), fold(b, .028), fold(b, 0));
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
      return [x * (.95 + .05 * t), clearance + (h - clearance) * t, z + end * (offset - .09 * (1 - t))];
    }
    for (let j = 1; j < ribs.length; j++) {
      const l = ribs[j - 1], r = ribs[j];
      body(1.01 - .12 * Math.abs((l + r) / 2), fascia(l, 1), fascia(r, 1), fascia(r, .42), fascia(l, .42));
      body(.79, fascia(l, .42), fascia(r, .42), fascia(r, 0), fascia(l, 0));
    }
    // Close the return between the sloping bumper and the sill/undertray.
    for (const s of [-1, 1]) {
      body(.78, fascia(s, 1), fascia(s, 0), part.flank(s, clearance));
    }
    fill(0x263038, ...ribs.map(u => fascia(u, 0)), part.flank(1, clearance), part.flank(-1, clearance));
    if (end < 0 && (juniper || vehicle.id === 'vw_id3_pro')) {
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
    showroomLamps(vehicle, end, (u, t, lift) => fascia(u, t, .014 + lift), (u, z, lift) => {
      const [x, h, d] = section(z * L).top(u);
      return [x, h + .014 + lift, d];
    }, cuts.filter(z => Math.abs(z / L) > .73).map(z => z / L), fill);
    if (juniper || vehicle.id === 'vw_id3_pro') {
      // Wrap the outer lens onto the wing so its tip also reads in profile.
      const front = end > 0;
      const tip = section(end * L * (front ? .855 : .87));
      for (const s of [-1, 1]) {
        const lens = (t: number) => tip.flank(s, clearance + (tip.top(s)[1] - clearance) * t, -.012);
        fill(0x263641, fascia(s, .95, .019), lens(.96), lens(.87), fascia(s, .74, .019));
        fill(front ? 0xc2d9e0 : 0xb5414d, fascia(s, front ? .92 : .85, .027),
          lens(.94), lens(.906), fascia(s, front ? .86 : .80, .027));
      }
    }
  }

  // Low tailgate wing on the EV6; the MG's roof spoiler splits above the rear screen.
  if (vehicle.id === 'kia_ev6_gtline' || vehicle.id === 'mg4_standard') {
    const mg = vehicle.id === 'mg4_standard';
    const header = cabin[rearHeader];
    const wing = (u: number, trailing: boolean): ShowroomPoint => {
      const [x, h, z] = header.top(u);
      return [x * (trailing ? 1.13 : 1), h + (trailing ? .015 : 0), z - (trailing ? (mg ? .29 : .24) : 0)];
    };
    for (const [l, r] of mg ? [[-1, -.12], [.12, 1]] : [[-1, 1]]) {
      const top = [wing(l, false), wing(r, false), wing(r, true), wing(l, true)];
      body(1.10, ...top);
      const lower = ([x, h, z]: ShowroomPoint): ShowroomPoint => [x, h - .043, z];
      for (let i = 0; i < 4; i++) {
        const a = top[i], b = top[(i + 1) % 4];
        fill(0x25333e, a, b, lower(b), lower(a));
      }
      fill(0x25333e, ...top.map(lower));
    }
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
      const tread = wheel(p.tire, outer), back = wheel(p.tire, inner);
      fill(0x202a30, ...back);
      tread.forEach((v, i) => {
        const j = (i + 1) % tread.length;
        fill(i < 5 || i >= 15 ? 0x36414a : 0x222b33, v, tread[j], back[j], back[i]);
      });
      fill(0x1c252c, ...tread);
      fill(0x8998a0, ...wheel(p.rim, outer + .004));
      fill(0x34414b, ...wheel(p.rim * .89, outer + .008));
      const step = Math.PI * 2 / p.spokes;
      for (let i = 0; i < p.spokes; i++) {
        const angle = i * step, x = outer + .014;
        fill(0xb1bcc1, at(.04, angle, x), at(p.rim * .93, angle + step * .13, x),
          at(p.rim * .93, angle + step * (.13 + p.bladeWidth), x), at(p.rim * .50, angle + step * .32, x));
      }
      fill(0xbac7ca, ...wheel(.052, outer + .018));
    }
  }
  return faces;
}

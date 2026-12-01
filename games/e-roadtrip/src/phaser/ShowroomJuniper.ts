import type { VehicleSpec } from '../types';
import { buildShowroomCabin } from './ShowroomCabin';
import type { ShowroomPoint as Point, ShowroomProfile } from './ShowroomGeometry';
import { addJuniperFascia, addJuniperWheels, juniperGlass } from './ShowroomJuniperDetails';
import type { ShowroomFace } from './ShowroomRaster';
import { packedRGB, TRIM_WIDTH, TRIM_HEIGHT, type TrimUV } from './ShowroomTrim';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
const bump = (x: number) => Math.exp(-x * x);

// A one-dimensional pearl paint ramp in the existing perspective-correct sampler.
// Adjacent panels share vertex intensities, including where a highlight crosses a wheel arch.
function paintRamp(hex: number) {
  const pixels = new Uint32Array(TRIM_WIDTH * TRIM_HEIGHT);
  const channel = (shift: number, x: number, cool: number) =>
    Math.min(255, Math.round(((hex >> shift) & 255) * (.31 + .69 * x) + cool * (1 - x)));
  for (let x = 0; x < TRIM_WIDTH; x++) {
    const t = x / (TRIM_WIDTH - 1);
    pixels[x] = packedRGB(channel(16, t, 0), channel(8, t, 11), channel(0, t, 20));
  }
  return pixels;
}

export function createJuniper(vehicle: VehicleSpec, p: ShowroomProfile): ShowroomFace[] {
  const faces: ShowroomFace[] = [];
  const fill = (hex: number, ...points: Point[]) => {
    faces.push({ color: [hex >> 16, hex >> 8 & 255, hex & 255], points });
  };
  const paint = paintRamp(vehicle.primaryColor);
  const painted = (points: Point[], values: number[]) => {
    const uv: TrimUV[] = values.map(value => [.5 + clamp(value) * (TRIM_WIDTH - 1), .5]);
    faces.push({ points, color: [248, 250, 252], skin: { pixels: paint, uv } });
  };
  const L = p.halfLength, clearance = p.clearance!;
  const axles = [p.rearAxle, p.frontAxle];
  const arch = p.tire + .039;
  const nearWheel = (z: number) => Math.min(Math.abs(z - p.frontAxle), Math.abs(z - p.rearAxle));
  const archHeight = (z: number) => p.tire + Math.sqrt(Math.max(0, arch * arch - nearWheel(z) ** 2));

  // Width, belt height and rail height are independent. In particular the rear
  // haunch can swell outwards below the quarter pane without lifting the window sill.
  const doorFold = (z: number) => .70 + .091 * Math.sin(z * 1.24);
  const flankRows = (z: number) => [0, .055, .12, .19, .27, .39, .50, doorFold(z) - .081, doorFold(z), .84, .91, 1];
  const cornerAngle = (u: number) => clamp((Math.abs(u) - .58) / .42) * Math.PI / 2;
  const rearSwell = (z: number) => bump((z - p.rearAxle + .080) / .72);
  function section(z: number) {
    const pos = Math.max(-1, Math.min(1, z / L));
    let i = 1;
    while (i < p.deck.length - 1 && p.deck[i][0] < pos) i++;
    const a = p.deck[i - 1], b = p.deck[i], t = (pos - a[0]) / (b[0] - a[0]);
    const width = (a[1] + t * (b[1] - a[1])) * p.halfWidth;
    const belt = a[2] + t * (b[2] - a[2]);
    const swell = bump(nearWheel(z) / .64);
    const q = clamp((Math.abs(pos) - p.shape.taper) / (1 - p.shape.taper));
    const atRear = pos < 0;
    const corner = atRear ? q * q * (3 - 2 * q) : q * q;
    const haunch = rearSwell(z);
    const hood = clamp((pos - .38) / .35);
    const beltRise = .056 * bump((z + .18) / 1.32);
    const shoulderInset = .055 * haunch;
    const height = (u: number) => belt + p.shape.crown * (1 - u * u)
      + beltRise * u ** 4 + (p.fenderRise * swell + .018 * hood) * bump((Math.abs(u) - p.shape.crest) / .18)
      - .084 * Math.abs(u) ** 12;

    // A quarter ellipse turns the hatch into the flank with a fore/aft tangent.
    // The upper shoulder rolls in over the full-width outer rear wheelhouse.
    const top = (u: number): Point => {
      const v = Math.abs(u), edge = clamp((v - .58) / .42);
      const angle = cornerAngle(u);
      const breadth = atRear ? v + corner * .42 * (Math.sin(angle) - edge) : v;
      const wrap = atRear ? .368 * (1 - Math.cos(angle)) : p.shape.wrap * v ** 3.8;
      return [Math.sign(u) * (width * breadth - shoulderInset * v ** 6), height(u),
        z - Math.sign(z) * corner * (.034 + wrap)];
    };
    const high = height(1), flankZ = top(1)[2];
    const flank = (s: number, h: number, outward = 0): Point => {
      const t = clamp((high - h) / (high - clearance));
      const fold = doorFold(z);
      const tuck = p.shape.shoulder * t ** 2 + .009 * Math.sin(t * Math.PI * 2)
        + .019 * bump((t - fold + .10) / .12) - .010 * bump((t - fold) / .066)
        + shoulderInset * bump(t / .155);
      const kick = atRear ? corner * (.080 * t * t - .014 * Math.sin(Math.PI * t)) : 0;
      return [s * Math.min(p.halfWidth, width - tuck + outward), h, flankZ + kick];
    };
    return { top, flank };
  }

  const ribs = steps(32).map(u => 2 * u - 1);
  const hatchFoot = p.canopy[0][0], cowl = p.canopy[p.canopy.length - 1][0];
  const stations = [...new Set([hatchFoot * L, cowl * L, ...steps(48).map(t => L * (2 * t - 1)), ...p.deck.map(([z]) => z * L),
  ...axles.flatMap(axle => steps(24).map(t => axle + arch * Math.cos(Math.PI * t)))])].sort((a, b) => a - b);
  const sections = stations.map(section);
  const deckShade = (z: number, u: number) => {
    const fender = bump((Math.abs(u) - .81) / .12);
    const light = .88 + .10 * fender - .34 * Math.abs(u) ** 9 - .07 * (z / L) ** 2
      + .055 * Math.sin(2.6 * z + 4 * u) - .035 * u;
    const roll = clamp((Math.abs(u) - .90) / .10);
    return light + roll * roll * (sideShade(z, Math.sign(u), 0) - light);
  };
  const sideShade = (z: number, s: number, t: number) => {
    const haunch = rearSwell(z);
    const waist = .19 + .038 * Math.sin(2.1 * z) + .11 * haunch;
    const fold = doorFold(z);
    return .62 - .13 * t - .08 * (z / L) ** 4 - .035 * s
      + .28 * bump((t - .05) / .15) - .12 * bump((t - waist) / .10)
      + .23 * bump((t - fold) / .067) - .11 * bump((t - fold + .115) / .14) - .20 * bump((t - .91) / .09)
      + .042 * Math.cos(z * 2.8 + t * 1.2)
      + haunch * (.16 * bump((t - .136) / .085) - .14 * bump((t - .38) / .18));
  };
  for (let i = 1; i < stations.length; i++) {
    const za = stations[i - 1], zb = stations[i], a = sections[i - 1], b = sections[i];
    for (let j = 1; j < ribs.length; j++) {
      const u = ribs[j - 1], v = ribs[j];
      // Leave the opening under the glass clear, with a narrow overlap under the seals.
      if (za >= hatchFoot * L && zb <= cowl * L && u >= -.875 && v <= .875) continue;
      painted([a.top(u), a.top(v), b.top(v), b.top(u)],
        [deckShade(za, u), deckShade(za, v), deckShade(zb, v), deckShade(zb, u)]);
    }
    const inArch = nearWheel((za + zb) / 2) < arch;
    for (const s of [-1, 1]) {
      const lower = (z: number) => inArch ? archHeight(z) : clearance;
      const sideRow = (z: number, part: typeof a, t: number) => {
        const high = part.top(s)[1], h = Math.max(lower(z), high + (clearance - high) * t);
        return part.flank(s, h);
      };
      const rowsA = flankRows(za), rowsB = flankRows(zb);
      for (let j = 1; j < rowsA.length; j++) {
        const highA = rowsA[j - 1], lowA = rowsA[j], highB = rowsB[j - 1], lowB = rowsB[j];
        const pts = [sideRow(za, a, highA), sideRow(zb, b, highB), sideRow(zb, b, lowB), sideRow(za, a, lowA)];
        if (pts[0][1] === pts[3][1] && pts[1][1] === pts[2][1]) continue;
        if (highA >= .84) fill(highA >= .91 ? 0x222931 : 0x323941, ...pts);
        else painted(pts, [sideShade(za, s, highA), sideShade(zb, s, highB), sideShade(zb, s, lowB), sideShade(za, s, lowA)]);
      }
      const well = (part: typeof a, z: number): Point => [s * .64, lower(z), part.flank(s, lower(z))[2]];
      if (inArch) fill(0x20242a, well(a, za), well(b, zb),
        [s * .64, clearance, b.flank(s, clearance)[2]], [s * .64, clearance, a.flank(s, clearance)[2]]);
      fill(0x171c22, a.flank(s, lower(za)), b.flank(s, lower(zb)), well(b, zb), well(a, za));
    }
    const floorA = a.flank(1, clearance)[2], floorB = b.flank(1, clearance)[2];
    fill(0x20262c, [-.64, clearance, floorA], [.64, clearance, floorA], [.64, clearance, floorB], [-.64, clearance, floorB]);
  }

  const glassSkin = juniperGlass(p);
  const cabinShade = (shade: number, [x, h, z]: Point) => {
    const light = .72 * shade + .04 * Math.cos(2 * z + x) - .05 * (1.4 - h);
    // The painted sail flows into the quarter above the wheel. Match its highlight
    // to the shoulder as the distance between rail and sill diminishes.
    const sail = clamp((-z - .92) / .50) * clamp((Math.abs(x) - .66) / .16);
    if (!sail) return light;
    const sillHeight = section(z).top(.95)[1];
    const blend = sail * clamp((sillHeight + .12 - h) / .12);
    return light + blend * (deckShade(z, Math.sign(x) * .95) - light);
  };
  buildShowroomCabin(p, vehicle.id, (z, u) => section(z).top(.95 * u),
    (shade, ...pts) => painted(pts, pts.map(point => cabinShade(shade, point))),
    fill, (glass, hex, ...points) => faces.push({
      glass, points, color: [hex >> 16, hex >> 8 & 255, hex & 255],
      skin: glassSkin(glass, points)
    }));

  for (const end of [-1, 1]) {
    const part = section(end * L);
    const outerTop = part.top(1);
    const edgeRows = flankRows(end * L).map(row => 1 - row).reverse();
    const edgePoints = edgeRows.map(t => part.flank(1, clearance + (outerTop[1] - clearance) * t));
    const fascia = (u: number, t: number, relief = 0): Point => {
      const [x, top, z] = part.top(u), h = clearance + (top - clearance) * t;
      // Follow the same polygonal edge as the flank even between fascia rows.
      let i = 1;
      while (i < edgeRows.length - 1 && t > edgeRows[i]) i++;
      const f = (t - edgeRows[i - 1]) / (edgeRows[i] - edgeRows[i - 1]);
      const a = edgePoints[i - 1], b = edgePoints[i];
      const ratio = (a[0] + f * (b[0] - a[0])) / outerTop[0];
      const cornerZ = a[2] + f * (b[2] - a[2]) - outerTop[2];
      const waist = 9 / 14;
      const front = t < waist ? .034 - .116 * ((waist - t) / waist) ** 2
        : .034 * (1 - ((t - waist) / (1 - waist)) ** 2);
      const plateRecess = .016 * clamp((.61 - t) / .07) * clamp((t - .25) / .07);
      const roll = end > 0 ? front - plateRecess : .034 * Math.sin(t * Math.PI) - .082 * (1 - t) ** 3;
      const normalAngle = end < 0 ? cornerAngle(u) : 0;
      return [x * ratio + relief * Math.sign(u) * Math.sin(normalAngle), h,
        z + cornerZ * u * u + end * (relief * Math.cos(normalAngle) + roll * (1 - u * u))];
    };
    const bands = [...new Set([...steps(14), ...edgeRows])].sort((a, b) => a - b);
    const shade = (u: number, t: number) => {
      const flat = .58 + .23 * t + .11 * bump((t - .54) / .14)
        - .17 * bump((t - .25) / .12) - .16 * Math.abs(u) ** 4 + .05 * u;
      const turn = end < 0 ? Math.sin(cornerAngle(u)) ** 2 : 0;
      return flat + turn * (sideShade(end * L, Math.sign(u), 1 - t) - flat);
    };
    for (let j = 1; j < ribs.length; j++) for (let k = 1; k < bands.length; k++) {
      const l = ribs[j - 1], r = ribs[j], a = bands[k - 1], b = bands[k];
      const pts = [fascia(l, a), fascia(r, a), fascia(r, b), fascia(l, b)];
      if (end < 0 && b <= 1 - .84) fill(b <= 1 - .91 ? 0x222931 : 0x323941, ...pts);
      else if (end > 0 && b < .19) fill(0x30363c, ...pts);
      else painted(pts, [shade(l, a), shade(r, a), shade(r, b), shade(l, b)]);
    }
    for (let j = 1; j < ribs.length; j++) {
      const l = ribs[j - 1], r = ribs[j];
      fill(0x22282e, fascia(l, 0), fascia(r, 0), [r * .64, clearance, part.flank(1, clearance)[2]], [l * .64, clearance, part.flank(1, clearance)[2]]);
    }
    addJuniperFascia(end, fascia, fill);
    // Outer lenses disappear into the quarter panel just before the wheel.
    for (const s of [-1, 1]) {
      const light = (t: number, row: number): Point => {
        const part = section(end * L * (1 - (end < 0 ? .114 : .090) * t));
        return part.flank(s, clearance + row * (part.top(s)[1] - clearance), .0025);
      };
      for (let j = 0; j < 8; j++) {
        const a = j / 8, b = (j + 1) / 8;
        const top = (t: number) => end < 0 ? .941 - .020 * t : .989 - .023 * t;
        const base = (t: number) => top(t) - (end < 0 ? .151 : .056) * (1 - t);
        fill(0x262b33, light(a, top(a)), light(b, top(b)), light(b, base(b)), light(a, base(a)));
        if (end < 0) {
          const red = (t: number) => base(t) + .038 * (1 - t);
          fill(0x9d3544, light(a, red(a)), light(b, red(b)), light(b, base(b) + .01 * (1 - b)), light(a, base(a) + .01 * (1 - a)));
        }
      }
    }
    if (end < 0) {
      // The lip grows out of the hatch just below the glass. Its tip sets the rear extent.
      const root = section(-.956 * L);
      const lip = (u: number): Point => {
        const [x, h, z] = part.top(u), lift = 1 - u ** 6;
        return [x, h + .037 * lift, z - .034 * lift];
      };
      for (let j = 1; j < ribs.length; j++) {
        const u = ribs[j - 1], v = ribs[j];
        painted([root.top(u), root.top(v), lip(v), lip(u)], [.78, .78, .95, .95]);
        fill(0x3c4148, lip(u), lip(v), part.top(v), part.top(u));
      }
    }
  }

  for (const s of [-1, 1]) {
    for (const axle of axles) {
      // The side mesh has an actual opening, a rounded plastic lip and a recessed liner.
      const lip = (theta: number, r: number, outward: number) => {
        const z = axle + r * Math.cos(theta);
        return section(z).flank(s, p.tire + r * Math.sin(theta), outward);
      };
      const radii = [arch - .013, arch, arch + .029, arch + .039];
      for (let i = 0; i < 32; i++) for (let j = 1; j < radii.length; j++) {
        const a = i * Math.PI / 32, b = (i + 1) * Math.PI / 32, r = radii[j - 1], R = radii[j];
        const lifts = [.001, .009, .009, .001];
        const level = Math.round(33 + 16 * Math.sin((a + b) / 2) + (j === 3 ? 17 : 0));
        fill(level * 0x010101 + 0x00040a, lip(a, r, lifts[j - 1]), lip(b, r, lifts[j - 1]), lip(b, R, lifts[j]), lip(a, R, lifts[j]));
      }
      for (const sign of [-1, 1]) {
        const za = axle + sign * arch, zb = axle + sign * (arch + .038);
        fill(0x303940, section(za).flank(s, p.tire, .009), section(zb).flank(s, p.tire, .002),
          section(zb).flank(s, clearance, .002), section(za).flank(s, clearance, .009));
      }
    }
    // Press line at the bonnet edge. It converges with the visor at the nose.
    for (let i = 0; i < 16; i++) {
      const edge = (i: number, inset: number): Point => {
        const t = i / 16;
        const z = (cowl + (1 - cowl) * t) * L;
        const [x, h, d] = section(z).top(s * (.90 - .20 * t + inset));
        return [x, h + .0015, d];
      };
      fill(0x89969d, edge(i, 0), edge(i, .006), edge(i + 1, .006), edge(i + 1, 0));
    }
    // Folding mirror on a short black stalk, 2,129 mm tip to tip.
    const mirror = (x: number, h: number, z: number): Point => [s * x, h + .026, z - .155];
    fill(0x20262d, mirror(.889, 1.016, .87), mirror(.906, 1.038, 1.11),
      mirror(.995, 1.118, 1.01), mirror(.992, 1.081, .89));
    const rim = [[.927, .859], [.974, .840], [1.034, .855], [1.0645, .903],
    [1.057, .969], [1.022, 1.029], [.973, 1.044], [.928, .994]];
    const cap = (i: number, t: number, h: number) => {
      const [x, z] = rim[i];
      return mirror(.99 + t * (x - .99), h, .946 + t * (z - .946));
    };
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length;
      fill(i < 3 ? 0x798c97 : 0x262d34, cap(i, .89, 1.089), cap(j, .89, 1.089), cap(j, 1, 1.137), cap(i, 1, 1.137));
      painted([cap(i, 1, 1.137), cap(j, 1, 1.137), cap(j, .71, 1.170), cap(i, .71, 1.170)], [.56, .60, .92, .89]);
    }
    fill(0xdce1e4, ...rim.map((_, i) => cap(i, .71, 1.170)));
    const skin = (z: number, h: number, offset = .005) => section(z).flank(s, h, offset);
    // Start at the foot of the corresponding glass division, cross the rolled shoulder,
    // then follow the actual outer door skin. The rear cut ends at the arch moulding.
    const [, quarter, pillar, front] = p.sideGlass;
    const rearJoin = p.rearAxle + .145;
    const archLip = arch + .039;
    const rearJoinHeight = p.tire + Math.sqrt(archLip ** 2 - (rearJoin - p.rearAxle) ** 2);
    for (const [station, bottomZ, bottomH] of [
      [quarter!, rearJoin, rearJoinHeight], [pillar, -.153, clearance + .11], [front, 1.013, clearance + .11]
    ]) {
      const startZ = station * L - .08 * Math.max(-1, Math.min(1, station / (station < 0 ? .60 : .38)));
      const seamWidth = .006;
      const shoulder = (u: number, dz: number): Point => {
        const [x,h,z] = section(startZ + dz).top(s * u);
        return [x + s * .0018, h + .0013, z];
      };
      for (let j = 0; j < 5; j++) {
        const l = .95 + j * .01, r = l + .01;
        fill(0x78838a, shoulder(l,0), shoulder(l,seamWidth), shoulder(r,seamWidth), shoulder(r,0));
      }
      const topH = section(startZ).top(s)[1];
      const cut = (t: number, dz: number) => {
        const bend = t * t * (3 - 2 * t);
        return skin(startZ + (bottomZ - startZ) * bend + dz, topH + (bottomH - topH) * t, .0028);
      };
      for (let j = 0; j < 14; j++) {
        const a = j / 14, b = (j + 1) / 14;
        fill(0x78838a, cut(a,0), cut(a,seamWidth), cut(b,seamWidth), cut(b,0));
      }
    }
    for (const z of [-1.10, -.04]) {
      const h = section(z).top(s * .95)[1] - .079;
      fill(0x3b4147, skin(z, h), skin(z + .147, h - .004), skin(z + .153, h - .012),
        skin(z + .121, h - .025), skin(z + .008, h - .023));
      fill(0xa6afb3, skin(z + .013, h - .004, .003), skin(z + .126, h - .007, .003),
        skin(z + .117, h - .011, .003), skin(z + .015, h - .009, .003));
    }
  }
  addJuniperWheels(p, fill);
  return faces;
}

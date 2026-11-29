import type { VehicleSpec } from '../types';
import { showroomProfile, type ShowroomPoint } from './ShowroomGeometry';
import type { ShowroomFace } from './ShowroomRaster';

type RGB = ShowroomFace['color'];
type Section = { z: number; width: number; height: number };

function litColor(hex: number, light: number): RGB {
  const channel = (shift: number) => {
    const value = (hex >> shift) & 255;
    return Math.round(light > 1 ? value + (255 - value) * (light - 1) : value * light);
  };
  return [channel(16), channel(8), channel(0)];
}

function between(a: ShowroomPoint, b: ShowroomPoint, fraction: number): ShowroomPoint {
  return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction, a[2] + (b[2] - a[2]) * fraction];
}

export function createShowroomCar(vehicle: VehicleSpec): ShowroomFace[] {
  const p = showroomProfile(vehicle);
  const L = p.halfLength;
  const W = p.halfWidth;
  const clearance = p.tire * .68;
  const faces: ShowroomFace[] = [];
  const face = (color: RGB, ...points: ShowroomPoint[]) => faces.push({ color, points });
  const fill = (hex: number, ...points: ShowroomPoint[]) => face(litColor(hex, 1), ...points);
  const body = (light: number, ...points: ShowroomPoint[]) => face(litColor(vehicle.primaryColor, light), ...points);

  const shoulders: Section[] = [
    { z: -L, width: W * .79, height: p.belt - .09 },
    { z: -.90 * L, width: W * .94, height: p.belt - .035 },
    { z: -.62 * L, width: W, height: p.belt },
    { z: .25 * L, width: W, height: p.belt },
    { z: .53 * L, width: W * .99, height: p.belt - .025 },
    { z: .87 * L, width: W * .95, height: p.hood + .025 },
    { z: L, width: W * .80, height: p.hood }
  ];
  const rawSection = (z: number): Section => {
    const index = shoulders.findIndex(part => part.z >= z);
    if (index <= 0) return shoulders[index === 0 ? 0 : shoulders.length - 1];
    const a = shoulders[index - 1], b = shoulders[index];
    const t = (z - a.z) / (b.z - a.z);
    return { z, width: a.width + (b.width - a.width) * t, height: a.height + (b.height - a.height) * t };
  };

  const archRadius = p.tire + .041;
  const axleCenters = [-p.axle, p.axle];
  const archHeight = (z: number) => {
    const offset = Math.min(...axleCenters.map(axle => Math.abs(axle - z)));
    return offset <= archRadius ? p.tire + Math.sqrt(Math.max(0, archRadius ** 2 - offset ** 2)) : clearance;
  };
  const archVertices = axleCenters.flatMap(axle => Array.from({ length: 13 }, (_, i) =>
    axle + Math.cos(i * Math.PI / 12) * archRadius));
  const samples = [...new Set([...shoulders.map(part => part.z), ...archVertices])].sort((a, b) => a - b);
  const section = (z: number): Section => {
    const part = rawSection(z);
    return { ...part, height: Math.max(part.height, archHeight(z) + .071) };
  };
  function bodySide(side: number, part: Section, height: number, offset = 0): ShowroomPoint {
    return [side * (part.width * (.96 + .04 * height / p.belt) + offset), height, part.z];
  }

  for (let i = 1; i < samples.length; i++) {
    const a = section(samples[i - 1]), b = section(samples[i]);
    const centerA = rawSection(a.z).height, centerB = rawSection(b.z).height;
    const top = (side: number, part: Section, height = part.height): ShowroomPoint => [side * part.width, height, part.z];
    body(1.28, top(-.65, a, centerA), top(.65, a, centerA), top(.65, b, centerB), top(-.65, b, centerB));
    for (const side of [-1, 1]) {
      body(side < 0 ? 1.35 : 1.19, top(side * .65, a, centerA), top(side, a),
        top(side, b), top(side * .65, b, centerB));
    }
  }

  for (const side of [-1, 1]) {
    for (let i = 1; i < samples.length; i++) {
      const a = section(samples[i - 1]), b = section(samples[i]);
      // At the outer corner of the arch the sill is vertical.
      const inside = axleCenters.some(axle => Math.abs((a.z + b.z) / 2 - axle) < archRadius);
      const baseA = inside ? archHeight(a.z) : clearance;
      const baseB = inside ? archHeight(b.z) : clearance;
      const topA = a.height - .012, topB = b.height - .012;
      const midA = Math.min(topA, Math.max(baseA, a.height - .13));
      const midB = Math.min(topB, Math.max(baseB, b.height - .13));
      body(side < 0 ? 1.13 : .98, bodySide(side, a, a.height), bodySide(side, b, b.height),
        bodySide(side, b, midB), bodySide(side, a, midA));
      body(side < 0 ? .95 : .81, bodySide(side, a, midA), bodySide(side, b, midB),
        bodySide(side, b, Math.min(topB, baseB)), bodySide(side, a, Math.min(topA, baseA)));
      if (inside) {
        const lipA = Math.min(topA, baseA), lipB = Math.min(topB, baseB);
        body(.49, bodySide(side, a, Math.min(topA, lipA + .057), .009),
          bodySide(side, b, Math.min(topB, lipB + .057), .009),
          bodySide(side, b, lipB, .009), bodySide(side, a, lipA, .009));
      }
    }

    for (const z of [-.17, .40]) {
      const a = section(z * L), b = section((z + .086) * L);
      const h1 = a.height - .146, h2 = b.height - .146;
      body(.49, bodySide(side, a, h1, .011), bodySide(side, b, h2, .011),
        bodySide(side, b, h2 - .039, .011), bodySide(side, a, h1 - .039, .011));
    }
  }

  const rear = section(p.rearGlass * L), front = section(p.frontGlass * L);
  const cabin = (s: number, part: Section, bias = 0): ShowroomPoint => [s * (part.width * .89 + bias), part.height + .015, part.z];
  const roof = (s: number, z: number, bias = 0): ShowroomPoint => [s * (p.roofWidth * W + bias), p.roof, z * L];
  body(1.31, roof(-1, p.rearRoof), roof(1, p.rearRoof), roof(1, p.frontRoof), roof(-1, p.frontRoof));
  fill(0x21414f, cabin(-1, rear), cabin(1, rear), roof(1, p.rearRoof), roof(-1, p.rearRoof));
  fill(0x355864, roof(-1, p.frontRoof), roof(1, p.frontRoof), cabin(1, front), cabin(-1, front));
  const screen = (s: number, t: number) => between(roof(s, p.frontRoof), cabin(s, front), t);
  const glassHighlight = (side: number, t: number): ShowroomPoint => {
    const [x, h, z] = screen(side, t);
    return [x, h + .004, z + .009];
  };
  fill(0x75989d, glassHighlight(-.86, .13), glassHighlight(.87, .13), glassHighlight(.88, .19), glassHighlight(-.86, .19));
  if (vehicle.id.startsWith('tesla_') || vehicle.shape === 'sport') {
    const glassRoof = (s: number, z: number): ShowroomPoint => [s * p.roofWidth * W, p.roof + .006, z * L];
    fill(0x30474e, glassRoof(-.76, p.rearRoof + .045), glassRoof(.76, p.rearRoof + .045),
      glassRoof(.76, p.frontRoof - .035), glassRoof(-.76, p.frontRoof - .035));
  }

  for (const side of [-1, 1]) {
    const upperA = roof(side, p.rearRoof), upperB = roof(side, p.frontRoof);
    const lowerA = cabin(side, rear), lowerB = cabin(side, front);
    fill(0x172a36, upperA, upperB, lowerB, lowerA);
    const pane = (u: number, t: number): ShowroomPoint => {
      const a = between(upperA, upperB, u), b = between(lowerA, lowerB, u);
      const [x, h, z] = between(a, b, t);
      return [x + side * .012, h, z];
    };
    const paneColor = side < 0 ? 0x4e747c : 0x365967;
    fill(paneColor, pane(.058, .10), pane(.41, .10), pane(.43, .86), pane(.091, .86));
    fill(paneColor, pane(.49, .10), pane(.93, .10), pane(.91, .86), pane(.48, .86));
    fill(0x8ba7a8, pane(.53, .14), pane(.86, .14), pane(.82, .20), pane(.52, .20));
    const z = front.z - .12;
    const x = side * W * .88;
    body(1.23, [x, front.height + .19, z - .10], [x + side * .24, front.height + .19, z - .10],
      [x + side * .24, front.height + .11, z + .06], [x, front.height + .09, z + .06]);
  }

  for (const end of [-1, 1]) {
    const rim = section(end * L);
    body(.93, [-rim.width, rim.height, rim.z], [rim.width, rim.height, rim.z],
      [rim.width * .93, clearance, rim.z], [-rim.width * .93, clearance, rim.z]);
    const endPoint = (x: number, h: number, offset = .009): ShowroomPoint => [x * rim.width, h, rim.z + end * offset];
    const bumper = clearance + .07;
    fill(0x24333a, endPoint(-.82, bumper + .11), endPoint(.82, bumper + .11), endPoint(.76, bumper), endPoint(-.76, bumper));
    const lampY = rim.height - .036;
    for (const side of [-1, 1]) {
      const light = end < 0 ? 0xff6971 : 0xe3ffff;
      fill(0x273b43, endPoint(side * .41, lampY), endPoint(side * .98, lampY + .013),
        endPoint(side * .91, lampY - .109), endPoint(side * .44, lampY - .088));
      fill(light, endPoint(side * .47, lampY - .021, .017), endPoint(side * .94, lampY - .007, .017),
        endPoint(side * .89, lampY - .064, .017), endPoint(side * .50, lampY - .057, .017));
    }
    fill(0xc9d4d1, endPoint(-.20, bumper + .12, .019), endPoint(.20, bumper + .12, .019),
      endPoint(.20, bumper + .054, .019), endPoint(-.20, bumper + .054, .019));
  }

  const floor: ShowroomPoint[] = [[-W * .75, clearance, -L * .91], [W * .75, clearance, -L * .91],
    [W * .75, clearance, L * .91], [-W * .75, clearance, L * .91]];
  fill(0x20292e, ...floor);

  for (const side of [-1, 1]) {
    for (const axle of axleCenters) {
      const outer = Math.min(W * .955, section(axle).width * .98);
      const wheel = (r: number, x: number): ShowroomPoint[] => Array.from({ length: 24 }, (_, i) => {
        const a = i * Math.PI / 12;
        return [side * x, p.tire + Math.cos(a) * r, axle + Math.sin(a) * r];
      });
      const inner = wheel(p.tire, outer - .22), tread = wheel(p.tire, outer);
      fill(0x181f27, ...inner);
      tread.forEach((a, i) => {
        const next = (i + 1) % tread.length;
        fill(i < 6 || i >= 18 ? 0x333d42 : 0x1f282f, a, tread[next], inner[next], inner[i]);
      });
      fill(0x18232c, ...tread);
      fill(0x8d9ba0, ...wheel(p.tire * .69, outer + .008));
      fill(0x35434d, ...wheel(p.tire * .55, outer + .016));
      const rim = wheel(p.tire * .51, outer + .022);
      for (let i = 0; i < rim.length; i += 4) {
        fill(0xabbabf, [side * (outer + .025), p.tire, axle], rim[i], rim[(i + 1) % rim.length]);
      }
      fill(0xc2cbd1, ...wheel(p.tire * .16, outer + .032));
    }
  }
  return faces;
}

import type { VehicleShape, VehicleSpec } from '../types';

type Point = [x: number, height: number, z: number];
type Face = { points: Point[]; color: string };
type Profile = { width: number; length: number; roof: number; rear: number; hood: number };

const PROFILES: Record<VehicleShape, Profile> = {
  hatchback: { width: .88, length: 1.95, roof: 1.43, rear: -.72, hood: .85 },
  sedan_aero: { width: .94, length: 2.22, roof: 1.36, rear: -.40, hood: .92 },
  suv: { width: 1, length: 2.16, roof: 1.67, rear: -.82, hood: .94 },
  touring: { width: .94, length: 2.28, roof: 1.45, rear: -.82, hood: .87 },
  sport: { width: .98, length: 2.17, roof: 1.23, rear: -.49, hood: .76 }
};

function showroomColor(color: number, light: number): string {
  const levels = [16, 8, 0].map(shift => {
    const channel = (color >> shift) & 255;
    return Math.round(light > 1 ? channel + (255 - channel) * (light - 1) : channel * light);
  });
  return `rgb(${levels.join(',')})`;
}

export function createShowroomCar(vehicle: VehicleSpec): (ctx: CanvasRenderingContext2D, yaw: number, x: number, y: number, scale: number) => void {
  const { width: w, length: l, roof, rear, hood } = PROFILES[vehicle.shape];
  const faces: Face[] = [];
  const frontDetails: Face[] = [];
  const rearDetails: Face[] = [];
  const paint = (light: number) => showroomColor(vehicle.primaryColor, light);
  const accent = (light: number) => showroomColor(vehicle.accentColor, light);
  const face = (color: string, ...points: Point[]) => faces.push({ color, points });

  const shoulder = [
    [-l, .80, hood - .09], [-l + .18, .96, hood + .01], [-l * .49, 1, hood + .05],
    [l * .42, 1, hood + .04], [l - .19, .94, hood - .03], [l, .77, hood - .10]
  ];
  for (let i = 0; i < shoulder.length - 1; i++) {
    const [z1, a, h1] = shoulder[i];
    const [z2, b, h2] = shoulder[i + 1];
    face(paint(i === 3 ? 1.28 : 1.18), [-a * w, h1, z1], [a * w, h1, z1], [b * w, h2, z2], [-b * w, h2, z2]);
    for (const side of [-1, 1]) {
      face(paint(side < 0 ? .84 : 1.03), [side * a * w, h1, z1], [side * b * w, h2, z2],
        [side * (b + .045) * w, .44, z2], [side * (a + .045) * w, .44, z1]);
      face(paint(.57), [side * (a + .045) * w, .44, z1], [side * (b + .045) * w, .44, z2],
        [side * b * w * .93, .26, z2], [side * a * w * .93, .26, z1]);
    }
  }

  const rearRoof = l * rear;
  const rearGlass = Math.max(-l + .13, rearRoof - .45);
  const frontRoof = l * .23;
  const frontGlass = l * .54;
  const roofWidth = w * .70;
  const glassWidth = w * .89;
  face(paint(1.25), [-roofWidth, roof, rearRoof], [roofWidth, roof, rearRoof],
    [roofWidth, roof, frontRoof], [-roofWidth, roof, frontRoof]);
  face('#3e626b', [-roofWidth, roof, frontRoof], [roofWidth, roof, frontRoof],
    [glassWidth, hood + .055, frontGlass], [-glassWidth, hood + .055, frontGlass]);
  face('#304952', [-roofWidth, roof, rearRoof], [roofWidth, roof, rearRoof],
    [glassWidth, hood + .065, rearGlass], [-glassWidth, hood + .065, rearGlass]);
  face('#72939a', [-roofWidth * .88, roof - .018, frontRoof + .014], [roofWidth * .88, roof - .018, frontRoof + .014],
    [roofWidth * .91, roof - .057, frontRoof + .047], [-roofWidth * .91, roof - .057, frontRoof + .047]);

  for (const side of [-1, 1]) {
    face('#182e38', [side * glassWidth, hood + .07, rearGlass], [side * roofWidth, roof, rearRoof],
      [side * roofWidth, roof, frontRoof], [side * glassWidth, hood + .06, frontGlass]);
    face('#496973', [side * roofWidth * 1.025, roof - .047, rearRoof + .05], [side * roofWidth * 1.025, roof - .047, frontRoof - .06],
      [side * glassWidth * .994, hood + .13, frontGlass - .16], [side * glassWidth * .994, hood + .13, rearGlass + .16]);
    face('#20343c', [side * roofWidth * 1.04, roof - .045, -.07], [side * roofWidth * 1.04, roof - .045, .045],
      [side * glassWidth * 1.01, hood + .117, .045], [side * glassWidth * 1.01, hood + .117, -.07]);
    const mirrorZ = frontGlass - .13;
    face(paint(1.15), [side * w * .90, hood + .21, mirrorZ - .12], [side * w * 1.13, hood + .21, mirrorZ - .12],
      [side * w * 1.14, hood + .14, mirrorZ + .085], [side * w * .92, hood + .14, mirrorZ + .085]);
    face(paint(.69), [side * w * 1.012, hood - .075, -.26], [side * w * 1.012, hood - .075, -.04],
      [side * w * 1.012, hood - .115, -.04], [side * w * 1.012, hood - .115, -.26]);
  }

  for (const end of [-1, 1]) {
    const z = end * l;
    const fascia = end > 0 ? .77 : .80;
    face(paint(.91), [-w * fascia, hood - .1, z], [w * fascia, hood - .1, z], [w * .82, .42, z], [-w * .82, .42, z]);
    face(accent(.55), [-w * .75, .42, z * 1.002], [w * .75, .42, z * 1.002],
      [w * .69, .27, z * .986], [-w * .69, .27, z * .986]);
    const details = end > 0 ? frontDetails : rearDetails;
    const light = end > 0 ? '#d9fbf5' : '#ff6366';
    const decal = (color: string, ...points: Point[]) => details.push({ color, points });
    for (const side of [-1, 1]) {
      decal('#26363e', [side * w * .34, hood - .13, z], [side * w * .77, hood - .16, z],
        [side * w * .73, hood - .26, z], [side * w * .39, hood - .22, z]);
      decal(light, [side * w * .38, hood - .144, z], [side * w * .74, hood - .172, z],
        [side * w * .71, hood - .211, z], [side * w * .42, hood - .192, z]);
      decal('#4c5d64', [side * w * .59, .37, z], [side * w * .73, .37, z],
        [side * w * .67, .31, z], [side * w * .58, .31, z]);
    }
    decal('#c0ccca', [-.19, .52, z], [.19, .52, z], [.19, .45, z], [-.19, .45, z]);
    decal('#526168', [-.14, .493, z], [.14, .493, z], [.14, .477, z], [-.14, .477, z]);

  }

  for (const side of [-1, 1]) {
    for (const axle of [-.68, .68]) {
      const wheel = (radius: number, x: number): Point[] => Array.from({ length: 16 }, (_, i) => {
        const angle = i * Math.PI / 8;
        return [x, .34 + Math.cos(angle) * radius, l * axle + Math.sin(angle) * radius];
      });
      const inner = wheel(.34, side * w * .81);
      const outer = wheel(.34, side * w * 1.065);
      face('#171d22', ...inner);
      outer.forEach((p, i) => {
        const j = (i + 1) % outer.length;
        face(i > 3 && i < 12 ? '#141b1e' : '#303a40', p, outer[j], inner[j], inner[i]);
      });
      face('#141b20', ...outer);
      face('#81949c', ...wheel(.222, side * w * 1.073));
      face('#303d44', ...wheel(.176, side * w * 1.080));
      const rim = wheel(.171, side * w * 1.088);
      for (const i of [0, 3, 6, 9, 12, 15]) {
        face('#c0cbd0', [side * w * 1.089, .34, l * axle], rim[i], rim[(i + 1) % rim.length]);
      }
      face('#adbcc2', ...wheel(.053, side * w * 1.095));
    }
  }

  return (ctx, yaw, x, y, scale) => {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const project = ({ color, points }: Face) => {
      let depth = 0;
      const shape = points.map(([width, height, length]) => {
        const across = width * cos + length * sin;
        const away = length * cos - width * sin;
        depth += away + height * .48;
        return [Math.round(x + across * scale), Math.round(y + (away * .42 - height) * scale)];
      });
      return { color, shape, depth: depth / shape.length };
    };
    const projected = faces.map(project).sort((a, b) => a.depth - b.depth);
    if (cos > .19) projected.push(...frontDetails.map(project));
    if (cos < -.19) projected.push(...rearDetails.map(project));

    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    for (const { color, shape } of projected) {
      ctx.beginPath();
      shape.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.fill();
      ctx.stroke();
    }
  };
}

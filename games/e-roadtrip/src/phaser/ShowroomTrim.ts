import type { ShowroomPoint } from './ShowroomGeometry';
import type { VehicleSpec } from '../types';

type UV = readonly [number, number];
type Surface = (u: number, v: number, lift: number) => ShowroomPoint;
type Paint = (color: number, ...points: ShowroomPoint[]) => void;

// Clip the lamp artwork at creases in its supporting panel before mapping it to 3D.
// A single flat polygon across a wing crest would sink into the paint or float above it.
function splitPolygons(polygons: UV[][], axis: 0 | 1, cut: number): UV[][] {
  return polygons.flatMap(poly => {
    if (!poly.some(v => v[axis] < cut) || !poly.some(v => v[axis] > cut)) return [poly];
    const left: UV[] = [], right: UV[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (a[axis] <= cut) left.push(a);
      if (a[axis] >= cut) right.push(a);
      if ((a[axis] - cut) * (b[axis] - cut) < 0) {
        const t = (cut - a[axis]) / (b[axis] - a[axis]);
        const cross: UV = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        left.push(cross);
        right.push(cross);
      }
    }
    return [left, right];
  });
}

export function showroomLamps(vehicle: VehicleSpec, end: number, fascia: Surface, deck: Surface, deckCuts: readonly number[], fill: Paint): void {
  const id = vehicle.id;
  const ink = 0x263641, white = 0xecfffb, red = 0xff555b, ruby = 0x9d2637;
  const paint = (surface: Surface, color: number, outline: UV[], lift = 0) => {
    let polygons = [outline];
    for (const cut of [-.86, -.52, 0, .52, .86]) polygons = splitPolygons(polygons, 0, cut);
    if (surface !== fascia) {
      for (const cut of deckCuts) polygons = splitPolygons(polygons, 1, cut);
    }
    // Raised lenses and the core of the nose cone clear the underlying inset and its triangulation.
    for (const polygon of polygons) fill(color, ...polygon.map(([u, v]) => surface(u, v, lift)));
  };
  const plate = (surface: Surface, color: number, left: number, right: number, bottom: number, top: number, lift = 0) =>
    paint(surface, color, [[left, bottom], [right, bottom], [right, top], [left, top]], lift);
  const band = (color: number, inner: number, outer: number, a: number, b: number, thickness: number, lift = 0) => {
    for (const side of [-1, 1]) {
      paint(fascia, color, [[side * inner, a], [side * outer, b],
      [side * outer, b - thickness], [side * inner, a - thickness]], lift);
    }
  };
  if (id === 'vw_id3_pro') {
    if (end > 0) {
      band(ink, 0, .80, .245, .29, .14);
      band(ink, 0, .98, .903, .931, .105);
      band(white, .07, .94, .877, .909, .052, .021);
      for (const s of [-1, 1]) {
        const lamp: Surface = (u, h, lift) => fascia(s * u, h, lift);
        paint(lamp, ink, [[.53, .91], [.985, .98], [.93, .765], [.76, .697], [.57, .727]], .012);
        paint(lamp, white, [[.56, .885], [.965, .955], [.95, .902], [.58, .842]], .033);
        paint(lamp, 0xb4d6dd, [[.58, .766], [.78, .746], [.94, .849], [.87, .748], [.76, .708], [.60, .724]], .03);
        plate(lamp, ink, .89, .95, .25, .51);
      }
    } else {
      band(ink, 0, 1, .955, .925, .225);
      band(ruby, 0, .98, .846, .82, .043, .016);
      // Two small rectangular LED loops at each end of the dark tailgate panel.
      for (const s of [-1, 1]) {
        const lamp: Surface = (u, h, lift) => fascia(s * u, h, lift);
        for (const x of [.52, .75]) {
          plate(lamp, red, x, x + .17, .755, .894, .022);
          plate(lamp, ink, x + .041, x + .13, .79, .851, .034);
        }
      }
      band(ink, 0, .92, .42, .31, .29);
    }
    const badgeY = end > 0 ? .845 : .85;
    paint(fascia, 0xc3d1d6, [[-.058, badgeY], [-.035, badgeY + .061], [.035, badgeY + .061],
      [.058, badgeY], [.035, badgeY - .061], [-.035, badgeY - .061]], .036);
  } else if (id === 'tesla_model_y_lr') {
    if (end > 0) {
      // A slim daytime light at the hood edge, with the projectors down in the bumper.
      band(ink, 0, .99, .94, .976, .137);
      band(white, 0, .975, .907, .942, .057, .019);
      for (const s of [-1, 1]) {
        const lamp: Surface = (u, h, lift) => fascia(s * u, h, lift);
        paint(lamp, ink, [[.63, .625], [.97, .685], [.93, .452], [.75, .474]]);
        plate(lamp, 0xb8cdd3, .79, .92, .53, .594, .018);
      }
      band(ink, 0, .80, .235, .258, .155);
    } else {
      // The red light reflects off the recessed face below the black lip of the hatch.
      band(ink, 0, 1, .96, .935, .226);
      band(ruby, 0, .977, .868, .847, .111, .018);
      band(red, 0, .956, .851, .831, .051, .033);
      band(ink, 0, .92, .19, .27, .15);
    }
  } else if (end > 0) {
    const inlet = id === 'porsche_taycan' ? .49 : id === 'tesla_model_s_2015' ? .58 : .78;
    band(ink, 0, inlet, .21, .26, .15);
    if (id === 'tesla_model_s_2015') {
      paint(fascia, 0x99a6ad, [[-.54, .86], [.54, .86], [.48, .59], [.28, .47], [-.28, .47], [-.48, .59]]);
      paint(fascia, 0x1d2932, [[-.49, .81], [.49, .81], [.43, .61], [.26, .53], [-.26, .53], [-.43, .61]], .021);
    }
    if (id === 'xpeng_g6_lr' || id === 'vw_id7_tourer') {
      band(white, id === 'xpeng_g6_lr' ? 0 : .07, .98, .82, .90, .092);
    }
    for (const side of [-1, 1]) {
      const hood: Surface = (u, z, lift) => deck(side * u, z, lift);
      const bumper: Surface = (u, h, lift) => fascia(side * u, h, lift);
      if (id === 'porsche_taycan') {
        // The lamp sits on the high wing, above the dark vertical air curtain.
        paint(hood, ink, [[.55, .89], [.69, .975], [.935, .945], [.95, .825], [.73, .82]]);
        for (const x of [.65, .84]) for (const z of [.849, .916]) plate(hood, white, x, x + .092, z, z + .041, .024);
        paint(bumper, ink, [[.72, .86], [.98, .91], [.90, .26], [.79, .32]]);
      } else if (id === 'xpeng_g6_lr') {
        paint(bumper, ink, [[.70, .68], [.99, .74], [.94, .39], [.72, .42]]);
        plate(bumper, 0xbcd7dc, .76, .90, .51, .60, .021);
      } else if (id === 'vw_id7_tourer') {
        paint(hood, ink, [[.42, .97], [.66, .992], [.97, .916], [.88, .84], [.65, .89]]);
        paint(hood, white, [[.48, .968], [.67, .966], [.91, .888], [.85, .874], [.65, .941]], .021);
      } else if (id === 'mg4_standard' || id === 'kia_ev6_gtline') {
        paint(hood, ink, [[.35, .987], [.82, .975], [.987, .802], [.78, .864]]);
        paint(hood, white, [[.39, .978], [.79, .960], [.961, .824], [.76, .907]], .024);
        paint(bumper, ink, [[.57, .36], [.98, .66], [.91, .16], [.76, .15]]);
        if (id === 'kia_ev6_gtline') paint(hood, white, [[.78, .92], [.89, .89], [.86, .924], [.76, .945]], .021);
      } else {
        // Highland's narrow blades and the old S swept lamp.
        const tip = id === 'tesla_model_3_highland' ? .78 : .82;
        paint(hood, ink, [[.46, .97], [.72, .983], [.96, .89], [.93, .81], [tip, .875]]);
        paint(hood, white, [[.49, .962], [.71, .972], [.93, .856], [.88, .838], [.70, .909]], .024);
      }
    }
  } else {
    if (id === 'porsche_taycan' || id === 'xpeng_g6_lr' || id === 'vw_id7_tourer' || id === 'kia_ev6_gtline') {
      const kia = id === 'kia_ev6_gtline';
      band(ink, 0, 1, .91, kia ? .99 : .90, .16);
      band(red, 0, 1, .89, kia ? .98 : .89, .075, .021);
      if (kia) band(0xb9aaa2, .69, 1, .38, .66, .045);
    } else if (id === 'mg4_standard') {
      band(ruby, 0, 1, .80, .96, .12);
      band(red, .44, 1, .82, .965, .07, .021);
    } else if (id === 'tesla_model_s_2015') {
      band(0xb4bfc4, 0, .64, .81, .86, .06);
      band(ruby, .48, 1, .86, .96, .21);
      band(red, .52, 1, .85, .94, .075, .021);
    } else {
      // The Highland's open C returns inwards below the top blade.
      band(ink, .41, 1, .81, .945, .23);
      band(red, .41, 1, .81, .925, .084, .021);
      band(red, .89, 1, .81, .89, .20, .021);
      band(red, .55, .96, .60, .71, .079, .021);
    }
    for (const side of [-1, 1]) {
      paint(deck, ruby, [[side * .74, -.984], [side * .99, -.917], [side * .99, -.78], [side * .93, -.842]]);
      paint(deck, red, [[side * .78, -.98], [side * .98, -.925], [side * .98, -.808], [side * .95, -.858]], .021);
    }
    band(ink, 0, .92, .17, .22, .12);
  }
  plate(fascia, 0xd6dfda, -.19, .19, .295, .445);
  plate(fascia, 0x45788d, -.19, -.145, .295, .445, .021);
}

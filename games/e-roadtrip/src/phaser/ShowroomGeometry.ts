import type { VehicleSpec } from '../types';

export type ShowroomPoint = readonly [x: number, height: number, z: number];

export const SHOWROOM_DENSITY = 3;
export const SHOWROOM_WIDTH = 352 * SHOWROOM_DENSITY;
export const SHOWROOM_HEIGHT = 256 * SHOWROOM_DENSITY;
export const SHOWROOM_CAMERA = {
  x: SHOWROOM_WIDTH / 2, y: 173 * SHOWROOM_DENSITY, scale: 48 * SHOWROOM_DENSITY,
  pitch: Math.PI * 12 / 180, distance: 8.8, platformRadius: 3.10
};

// Shared transverse sections of the painted body.
export const SHOWROOM_RIBS = [-1, -.96, -.88, -.73, -.54, -.32, 0, .32, .54, .73, .88, .96, 1] as const;

// Stations run from the rear (-1) to the nose (+1), in fractions of half-length.
// The deck carries the window sill and bonnet. The canopy traces the glass and roof above it.
type DeckStation = readonly [position: number, halfBreadth: number, deckMetres: number];
// A zero canopy height terminates the windscreen or rear window on the local deck surface.
type CanopyStation = readonly [position: number, fractionOfHeight: number, halfBreadth: number];
export type ShowroomWheel = 'five' | 'turbine' | 'aero' | 'blade' | 'star';

// Cross-section character. The crest is the fender peak, as a fraction of half-width.
interface BodyShape {
  crest: number;
  crown: number; // metres of centreline dome above the deck station
  wrap: number; // how far the corners trail the centre of the nose and tail
  taper: number; // |z| fraction where that wrap begins
  round: number; // 0 taut, 1 rounded flank
  cladding: number; // dark rocker height in metres
  shoulder: number; // inward tuck of the flank, metres per metre of drop
}

interface Model {
  dimensions: readonly [length: number, width: number, height: number, wheelbase: number];
  frontOverhang: number; // mm, positions both axles relative to the bumpers
  clearance?: number; // metres from the ground to the lower bumper and sill
  wheels: readonly [trackMm: number, tireRadiusMm: number, rimInches: number, spokes: number, bladeWidth: number];
  wheel: ShowroomWheel;
  deck: readonly DeckStation[];
  canopy: readonly CanopyStation[];
  // Indices of the rear and front roof headers, and the extent of the side glazing.
  headers: readonly [rear: number, front: number];
  sideGlass: readonly [rearEnd: number, quarterPillar: number | null, bPillar: number, frontEnd: number];
  glassRoof: boolean;
  fenderRise: number;
  shape: BodyShape;
}

const MODELS: Record<string, Model> = {
  // Sharp compact hatch: split lamps, kicked shoulder, split roof wing.
  mg4_standard: {
    dimensions: [4287, 1836, 1504, 2705], frontOverhang: 830, clearance: .15, wheels: [1550, 327, 17, 5, .48], wheel: 'five',
    deck: [[-1, .83, .91], [-.78, .98, 1.00], [-.48, 1, 1.00], [-.05, .99, .94], [.28, .98, .86], [.54, .98, .77], [.82, .96, .68], [1, .87, .56]],
    canopy: [[-.94, 0, .82], [-.79, .83, .74], [-.67, .90, .69], [-.41, .96, .68], [-.16, .975, .67], [.04, .95, .68], [.16, .90, .69], [.34, .75, .79], [.51, 0, .86]],
    headers: [2, 6], sideGlass: [-.73, -.51, -.12, .45], glassRoof: false, fenderRise: .09,
    shape: { crest: .90, crown: .02, wrap: .9, taper: .80, round: .22, cladding: .055, shoulder: .07 }
  },
  // 2015 liftback: long bonnet, oval nose, fastback and a panoramic roof.
  tesla_model_s_2015: {
    dimensions: [4970, 1964, 1445, 2960], frontOverhang: 950, wheels: [1660, 351, 19, 10, .28], wheel: 'turbine',
    deck: [[-1, .78, .82], [-.82, .97, .92], [-.55, 1, .93], [-.12, .96, .92], [.22, .98, .90], [.52, .99, .84], [.78, .98, .78], [1, .90, .73]],
    canopy: [[-.86, 0, .80], [-.68, .72, .74], [-.50, .90, .70], [-.22, .985, .68], [.02, 1, .67], [.18, .94, .68], [.34, .80, .79], [.50, 0, .84]],
    headers: [2, 5], sideGlass: [-.72, -.46, -.08, .44], glassRoof: true, fenderRise: .085,
    shape: { crest: .84, crown: .045, wrap: .82, taper: .78, round: .72, cladding: 0, shoulder: .065 }
  },
  // ID. Polo, not an ID.3: short bonnet, round nose, upright hatch, wide C-pillar.
  vw_id3_pro: {
    dimensions: [4053, 1816, 1530, 2592], frontOverhang: 740, clearance: .16, wheels: [1535, 326, 18, 5, .55], wheel: 'five',
    deck: [[-1, .89, .97], [-.80, 1, 1.06], [-.42, .99, 1.05], [.05, .98, 1.01], [.38, .99, .96], [.62, 1, .86], [.84, .96, .77], [1, .88, .69]],
    canopy: [[-.95, 0, .83], [-.85, .82, .76], [-.74, .905, .73], [-.51, .95, .71], [-.23, .975, .71], [-.05, .975, .71], [.14, .93, .72], [.36, .79, .79], [.56, 0, .86]],
    headers: [2, 6], sideGlass: [-.69, null, -.10, .50], glassRoof: false, fenderRise: .045,
    shape: { crest: .82, crown: .032, wrap: .64, taper: .79, round: .88, cladding: .05, shoulder: .055 }
  },
  // Highland: low aero nose, thin blades, fastback and an open-C tail.
  tesla_model_3_highland: {
    dimensions: [4720, 1850, 1441, 2875], frontOverhang: 875, wheels: [1580, 334, 18, 7, .72], wheel: 'aero',
    deck: [[-1, .82, .86], [-.80, .98, .94], [-.52, 1, .93], [-.08, .97, .88], [.28, .98, .86], [.55, .99, .80], [.80, .95, .70], [1, .86, .60]],
    canopy: [[-.84, 0, .82], [-.66, .74, .76], [-.46, .92, .70], [-.18, .99, .69], [.02, 1, .68], [.20, .94, .69], [.38, .80, .80], [.54, 0, .84]],
    headers: [2, 5], sideGlass: [-.68, -.48, -.12, .48], glassRoof: true, fenderRise: .065,
    shape: { crest: .88, crown: .018, wrap: .78, taper: .84, round: .4, cladding: 0, shoulder: .06 }
  },
  // Photo-fitted shoulder and roof rail widths (fraction of the body half-width).
  // Tesla's EU Premium dimensions locate the axles, underbody and 255/45 R19 tires.
  tesla_model_y_lr: {
    dimensions: [4790, 1921, 1624, 2890], frontOverhang: 889, clearance: .167, wheels: [1636, 356, 19, 7, .78], wheel: 'aero',
    deck: [[-1, .913, 1.020], [-.91, .973, 1.075], [-.78, .994, 1.106], [-.58, 1, 1.146], [-.40, .982, 1.166],
      [-.16, .969, 1.148], [.10, .966, 1.125], [.29, .974, 1.095], [.455, .990, 1.025], [.63, 1, .920],
      [.80, .987, .816], [.93, .957, .735], [1, .911, .701]],
    // One descending arc from the B-pillar to the lip. Rail breadth through the rear axle stays at .90.
    canopy: [[-.974, 0, .878], [-.925, .684, .885], [-.84, .725, .894], [-.72, .782, .900],
      [-.57, .851, .900], [-.43, .910, .895], [-.25, .973, .890], [-.145, .995, .887], [-.075, 1, .884],
      [-.022, .996, .880], [.075, .969, .872], [.20, .881, .865], [.33, .767, .878], [.464, 0, .910]],
    headers: [4, 9], sideGlass: [-.696, -.518, -.075, .426], glassRoof: true, fenderRise: .045,
    shape: { crest: .83, crown: .026, wrap: .31, taper: .72, round: .40, cladding: .095, shoulder: .095 }
  },
  // Coupe-SUV: high roof that falls toward a full-width blade lamp.
  xpeng_g6_lr: {
    dimensions: [4753, 1920, 1650, 2890], frontOverhang: 890, wheels: [1635, 365, 20, 5, .5], wheel: 'five',
    deck: [[-1, .86, 1.00], [-.85, .98, 1.065], [-.62, 1, 1.09], [-.35, 1, 1.04], [-.05, .99, 1.00], [.32, 1, .96], [.58, 1, .90], [.82, .97, .87], [1, .90, .78]],
    canopy: [[-.92, 0, .84], [-.75, .74, .77], [-.54, .845, .72], [-.38, .91, .69], [-.22, .965, .68], [-.06, .993, .68], [.07, 1, .69], [.23, .95, .72], [.44, .81, .82], [.66, 0, .84]],
    headers: [2, 7], sideGlass: [-.76, -.51, -.07, .56], glassRoof: true, fenderRise: .05,
    shape: { crest: .88, crown: .03, wrap: .95, taper: .82, round: .48, cladding: .05, shoulder: .065 }
  },
  // GT-line: rising belt, sharp haunch, tiger-face lamps and a blade that runs down the quarter.
  kia_ev6_gtline: {
    dimensions: [4680, 1880, 1550, 2900], frontOverhang: 830, wheels: [1620, 365, 20, 5, .36], wheel: 'star',
    deck: [[-1, .86, 1.06], [-.84, 1, 1.14], [-.52, 1, 1.04], [-.10, .98, .95], [.32, .99, .90], [.58, 1, .84], [.82, .97, .79], [1, .91, .70]],
    canopy: [[-.94, 0, .84], [-.78, .82, .78], [-.60, .96, .73], [-.32, .995, .73], [.04, 1, .74], [.22, .95, .73], [.44, .81, .83], [.62, 0, .84]],
    headers: [2, 5], sideGlass: [-.76, -.50, -.06, .56], glassRoof: false, fenderRise: .13,
    shape: { crest: .93, crown: .012, wrap: .7, taper: .78, round: .16, cladding: .035, shoulder: .085 }
  },
  // Estate: roof held high to an upright tail, cargo quarter and roof rails.
  vw_id7_tourer: {
    dimensions: [4961, 1862, 1551, 2966], frontOverhang: 965, wheels: [1575, 350, 19, 10, .34], wheel: 'turbine',
    deck: [[-1, .86, .98], [-.84, .99, 1.02], [-.48, 1, 1.00], [-.05, .985, .97], [.30, .99, .92], [.55, 1, .84], [.80, .96, .76], [1, .89, .68]],
    canopy: [[-.985, 0, .84], [-.93, .84, .80], [-.86, .96, .76], [-.55, .995, .75], [-.08, 1, .75], [.16, .96, .73], [.36, .81, .81], [.56, 0, .84]],
    headers: [2, 5], sideGlass: [-.90, -.70, -.02, .48], glassRoof: true, fenderRise: .055,
    shape: { crest: .86, crown: .03, wrap: .85, taper: .82, round: .45, cladding: .04, shoulder: .06 }
  },
  // 2020 Turbo: lowest roof, long nose, wide haunches, four-point lamps.
  porsche_taycan: {
    dimensions: [4963, 1966, 1379, 2900], frontOverhang: 990, wheels: [1670, 357, 21, 5, .3], wheel: 'blade',
    deck: [[-1, .84, .78], [-.82, .99, .90], [-.56, 1, .95], [-.16, .90, .82], [.20, .94, .78], [.48, .98, .72], [.72, 1, .64], [.90, .98, .62], [1, .93, .54]],
    canopy: [[-.80, 0, .78], [-.64, .78, .75], [-.48, .92, .72], [-.24, .99, .71], [-.02, 1, .71], [.13, .95, .72], [.30, .79, .77], [.48, 0, .86]],
    headers: [2, 5], sideGlass: [-.68, -.46, -.12, .42], glassRoof: true, fenderRise: .14,
    shape: { crest: .95, crown: .04, wrap: .85, taper: .74, round: .18, cladding: 0, shoulder: .09 }
  }
};

export function showroomProfile(vehicle: Pick<VehicleSpec, 'id'>) {
  const model = MODELS[vehicle.id];
  if (!model) throw new Error(`Missing showroom model for ${vehicle.id}`);
  const [length, width, height, wheelbase] = model.dimensions;
  const [track, radius, rimInches, spokes, bladeWidth] = model.wheels;
  const frontAxle = (length / 2 - model.frontOverhang) / 1000;
  return {
    ...model, halfLength: length / 2000, halfWidth: width / 2000, roof: height / 1000,
    frontAxle, rearAxle: frontAxle - wheelbase / 1000, halfTrack: track / 2000, tire: radius / 1000,
    rim: rimInches * .0254 / 2, spokes, bladeWidth
  };
}

export type ShowroomProfile = ReturnType<typeof showroomProfile>;

export function showroomProjection(yaw: number, heightSign = 1, zoom = 1) {
  const { x, y, scale, pitch, distance } = SHOWROOM_CAMERA;
  const focalScale = scale * zoom;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  const into = ([width, height, length]: ShowroomPoint, pixel: { x: number; y: number; depth: number }) => {
    const along = length * cosYaw - width * sinYaw;
    const z = height * heightSign;
    // Reciprocal camera distance is affine in screen space, including in the mirror.
    const depth = distance / (distance - along * cosPitch - z * sinPitch);
    pixel.x = x + focalScale * depth * (width * cosYaw + length * sinYaw);
    pixel.y = y + focalScale * depth * (along * sinPitch - z * cosPitch);
    pixel.depth = depth;
    return pixel;
  };
  return Object.assign((point: ShowroomPoint) => into(point, { x: 0, y: 0, depth: 0 }), { into });
}

/** Exact screen ellipse of the ground circle under the showroom projection. */
export function showroomDeck(zoom = 1) {
  const { x, y, scale, pitch, distance, platformRadius } = SHOWROOM_CAMERA;
  const focalScale = scale * zoom;
  const k = platformRadius * Math.cos(pitch) / distance;
  const ry = focalScale * platformRadius * Math.sin(pitch) / (1 - k * k);
  return { x, y: y + k * ry, rx: focalScale * platformRadius / Math.sqrt(1 - k * k), ry };
}

export function wheelContacts(profile: ShowroomProfile): ShowroomPoint[] {
  return [-1, 1].flatMap(side => [profile.rearAxle, profile.frontAxle].map(z => [side * profile.halfTrack, 0, z] as const));
}

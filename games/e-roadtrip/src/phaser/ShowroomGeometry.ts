import type { VehicleSpec } from '../types';

export type ShowroomPoint = readonly [x: number, height: number, z: number];

export const SHOWROOM_WIDTH = 352;
export const SHOWROOM_HEIGHT = 256;
export const SHOWROOM_CAMERA = {
  x: SHOWROOM_WIDTH / 2, y: 170, scale: 36,
  pitch: Math.PI * 14 / 180, distance: 6.6, platformRadius: 3.14
};

// Stations run from the rear (-1) to the nose (+1), in fractions of half-length.
// The deck carries the window sill and bonnet. The canopy traces the glass and roof above it.
type DeckStation = readonly [position: number, halfBreadth: number, deckMetres: number];
// A zero canopy height terminates the windscreen or rear window on the local deck surface.
type CanopyStation = readonly [position: number, fractionOfHeight: number, halfBreadth: number];
interface Model {
  dimensions: readonly [length: number, width: number, height: number, wheelbase: number];
  frontOverhang: number; // mm, positions both axles relative to the bumpers
  wheels: readonly [trackMm: number, tireRadiusMm: number, rimInches: number, spokes: number, bladeWidth: number];
  deck: readonly DeckStation[];
  canopy: readonly CanopyStation[];
  // Indices of the rear and front roof headers, and the extent of the side glazing.
  headers: readonly [rear: number, front: number];
  sideGlass: readonly [rearEnd: number, quarterPillar: number | null, bPillar: number, frontEnd: number];
  glassRoof: boolean;
  fenderRise: number;
}

const MODELS: Record<string, Model> = {
  mg4_standard: {
    dimensions: [4287, 1836, 1504, 2705], frontOverhang: 830, wheels: [1550, 327, 17, 5, .53],
    deck: [[-1, .86, .99], [-.78, .99, 1.04], [-.46, 1, 1.00], [.22, .99, .89], [.59, 1, .81], [.86, .95, .73], [1, .82, .60]],
    canopy: [[-.91, 0, .86], [-.74, .89, .80], [-.64, .97, .74], [-.40, 1, .74], [-.08, .995, .73], [.12, .95, .72], [.57, 0, .85]],
    headers: [2, 5], sideGlass: [-.70, -.48, -.09, .52], glassRoof: false, fenderRise: .09
  },
  tesla_model_s_2015: {
    dimensions: [4970, 1964, 1445, 2960], frontOverhang: 950, wheels: [1660, 351, 19, 10, .32],
    deck: [[-1, .80, .85], [-.83, .98, .93], [-.57, 1, .96], [.0, .98, .92], [.46, .99, .89], [.76, .99, .75], [1, .81, .63]],
    canopy: [[-.84, 0, .85], [-.65, .79, .77], [-.42, .92, .71], [-.22, .985, .68], [.0, 1, .68], [.15, .95, .69], [.49, 0, .85]],
    headers: [2, 5], sideGlass: [-.71, -.49, -.08, .46], glassRoof: true, fenderRise: .095
  },
  vw_id3_pro: {
    dimensions: [4053, 1816, 1530, 2592], frontOverhang: 740, wheels: [1535, 326, 18, 5, .62],
    deck: [[-1, .91, 1.045], [-.79, 1, 1.04], [-.40, .99, 1.01], [.29, .99, .97], [.62, 1, .90], [.85, .98, .82], [1, .88, .765]],
    canopy: [[-.97, 0, .88], [-.91, .875, .84], [-.82, .975, .80], [-.49, 1, .79], [.02, .997, .78], [.265, .957, .75], [.65, 0, .85]],
    headers: [2, 5], sideGlass: [-.74, null, -.045, .60], glassRoof: false, fenderRise: .04
  },
  tesla_model_3_highland: {
    dimensions: [4720, 1850, 1441, 2875], frontOverhang: 875, wheels: [1580, 334, 18, 7, .65],
    deck: [[-1, .84, .88], [-.81, .98, .94], [-.55, 1, .93], [.03, .98, .89], [.51, .99, .85], [.80, .96, .68], [1, .78, .60]],
    canopy: [[-.82, 0, .85], [-.64, .765, .77], [-.42, .915, .71], [-.19, .988, .70], [-.04, 1, .70], [.18, .95, .69], [.56, 0, .85]],
    headers: [2, 5], sideGlass: [-.70, -.50, -.13, .51], glassRoof: true, fenderRise: .075
  },
  tesla_model_y_lr: {
    dimensions: [4790, 1921, 1624, 2890], frontOverhang: 885, wheels: [1640, 359, 19, 7, .78],
    deck: [[-1, .89, 1.105], [-.84, .99, 1.16], [-.60, 1, 1.125], [-.08, .99, 1.06], [.43, 1, 1.015], [.68, 1, .91], [.85, .97, .82], [1, .87, .735]],
    canopy: [[-.955, 0, .87], [-.845, .85, .82], [-.66, .947, .76], [-.37, .989, .73], [-.12, 1, .73], [.165, .96, .72], [.655, 0, .86]],
    headers: [2, 5], sideGlass: [-.82, -.53, -.105, .60], glassRoof: true, fenderRise: .065
  },
  xpeng_g6_lr: {
    dimensions: [4753, 1920, 1650, 2890], frontOverhang: 890, wheels: [1635, 365, 20, 5, .72],
    deck: [[-1, .85, 1.04], [-.80, .99, 1.08], [-.5, 1, 1.04], [.16, 1, .98], [.57, 1, .94], [.82, .96, .85], [1, .84, .78]],
    canopy: [[-.92, 0, .85], [-.72, .825, .81], [-.49, .94, .78], [-.24, .994, .76], [.05, 1, .75], [.20, .965, .73], [.64, 0, .85]],
    headers: [2, 5], sideGlass: [-.83, -.57, -.14, .60], glassRoof: true, fenderRise: .045
  },
  kia_ev6_gtline: {
    dimensions: [4680, 1880, 1550, 2900], frontOverhang: 830, wheels: [1620, 365, 20, 5, .44],
    deck: [[-1, .88, 1.055], [-.84, 1, 1.105], [-.54, 1, 1.035], [-.13, .99, .965], [.53, 1, .89], [.82, .98, .81], [1, .82, .71]],
    canopy: [[-.94, 0, .86], [-.76, .84, .80], [-.59, .966, .73], [-.40, .991, .73], [.035, 1, .74], [.21, .964, .73], [.64, 0, .85]],
    headers: [2, 5], sideGlass: [-.78, -.51, -.08, .59], glassRoof: false, fenderRise: .095
  },
  vw_id7_tourer: {
    dimensions: [4961, 1862, 1551, 2966], frontOverhang: 965, wheels: [1575, 350, 19, 10, .45],
    deck: [[-1, .86, .96], [-.81, .99, .99], [-.40, 1, .98], [.21, .985, .955], [.53, 1, .90], [.83, .95, .76], [1, .80, .67]],
    canopy: [[-.965, 0, .86], [-.91, .875, .79], [-.83, .967, .75], [-.58, .99, .75], [-.15, 1, .75], [.13, .966, .72], [.54, 0, .85]],
    headers: [2, 5], sideGlass: [-.88, -.48, -.03, .50], glassRoof: false, fenderRise: .06
  },
  porsche_taycan: {
    dimensions: [4963, 1966, 1379, 2900], frontOverhang: 990, wheels: [1670, 357, 21, 5, .34],
    deck: [[-1, .80, .80], [-.81, .985, .89], [-.58, 1, .90], [-.08, .945, .84], [.42, .97, .79], [.66, 1, .70], [.87, .97, .635], [1, .83, .545]],
    canopy: [[-.79, 0, .85], [-.61, .785, .74], [-.43, .935, .66], [-.25, .99, .65], [-.10, 1, .64], [.055, .951, .66], [.405, 0, .85]],
    headers: [2, 5], sideGlass: [-.66, -.48, -.16, .37], glassRoof: true, fenderRise: .22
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

export function showroomProjection(yaw: number, heightSign = 1) {
  const { x, y, scale, pitch, distance } = SHOWROOM_CAMERA;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  return ([width, height, length]: ShowroomPoint) => {
    const along = length * cosYaw - width * sinYaw;
    const z = height * heightSign;
    // Reciprocal camera distance is affine in screen space, including in the mirror.
    const depth = distance / (distance - along * cosPitch - z * sinPitch);
    return {
      x: x + scale * depth * (width * cosYaw + length * sinYaw),
      y: y + scale * depth * (along * sinPitch - z * cosPitch),
      depth
    };
  };
}

/** Exact screen ellipse of the ground circle under the showroom projection. */
export function showroomDeck() {
  const { x, y, scale, pitch, distance, platformRadius } = SHOWROOM_CAMERA;
  const k = platformRadius * Math.cos(pitch) / distance;
  const ry = scale * platformRadius * Math.sin(pitch) / (1 - k * k);
  return { x, y: y + k * ry, rx: scale * platformRadius / Math.sqrt(1 - k * k), ry };
}

export function wheelContacts(profile: ShowroomProfile): ShowroomPoint[] {
  return [-1, 1].flatMap(side => [profile.rearAxle, profile.frontAxle].map(z => [side * profile.halfTrack, 0, z] as const));
}

import type { VehicleShape, VehicleSpec } from '../types';

export type ShowroomPoint = readonly [x: number, height: number, z: number];

export const SHOWROOM_WIDTH = 352;
export const SHOWROOM_HEIGHT = 256;
export const SHOWROOM_CAMERA = {
  x: SHOWROOM_WIDTH / 2, y: 170, scale: 36,
  pitch: Math.PI * 28 / 180, platformRadius: 3.14
};

export interface ShowroomProfile {
  halfWidth: number;
  halfLength: number;
  belt: number;
  hood: number;
  roof: number;
  roofWidth: number;
  rearGlass: number;
  rearRoof: number;
  frontRoof: number;
  frontGlass: number;
  tire: number;
  axle: number;
}

const BODY_PROFILES: Record<VehicleShape, ShowroomProfile> = {
  hatchback: { halfWidth: .89, halfLength: 1.94, belt: .88, hood: .67, roof: 1.46, roofWidth: .73,
    rearGlass: -.94, rearRoof: -.61, frontRoof: .04, frontGlass: .53, tire: .31, axle: 1.26 },
  sedan_aero: { halfWidth: .95, halfLength: 2.25, belt: .88, hood: .66, roof: 1.36, roofWidth: .68,
    rearGlass: -.77, rearRoof: -.32, frontRoof: .10, frontGlass: .59, tire: .34, axle: 1.46 },
  suv: { halfWidth: 1, halfLength: 2.14, belt: 1.00, hood: .83, roof: 1.64, roofWidth: .75,
    rearGlass: -.90, rearRoof: -.56, frontRoof: .10, frontGlass: .62, tire: .37, axle: 1.43 },
  touring: { halfWidth: .94, halfLength: 2.32, belt: .87, hood: .70, roof: 1.48, roofWidth: .75,
    rearGlass: -.94, rearRoof: -.79, frontRoof: .13, frontGlass: .57, tire: .33, axle: 1.48 },
  sport: { halfWidth: 1.01, halfLength: 2.21, belt: .72, hood: .54, roof: 1.19, roofWidth: .62,
    rearGlass: -.70, rearRoof: -.32, frontRoof: .03, frontGlass: .46, tire: .34, axle: 1.43 }
};

const MODEL_PROFILES: Record<string, Partial<ShowroomProfile>> = {
  mg4_standard: { rearGlass: -.88, rearRoof: -.53, roof: 1.43 },
  vw_id3_pro: { halfLength: 1.83, axle: 1.22, roof: 1.53, rearRoof: -.72, hood: .63, frontGlass: .63 },
  tesla_model_s_2015: { halfLength: 2.36, axle: 1.49, rearRoof: -.29, rearGlass: -.82 },
  tesla_model_3_highland: { halfLength: 2.13, axle: 1.38, roof: 1.36, roofWidth: .71, rearGlass: -.68 },
  tesla_model_y_lr: { roof: 1.68, rearRoof: -.36, rearGlass: -.93, frontRoof: .03 },
  xpeng_g6_lr: { halfWidth: 1.04, roof: 1.59, roofWidth: .77, rearRoof: -.44, hood: .76, axle: 1.46 },
  kia_ev6_gtline: { halfLength: 2.21, roof: 1.49, rearRoof: -.59, hood: .71, frontGlass: .58, tire: .35 },
};

export function showroomProfile(vehicle: Pick<VehicleSpec, 'id' | 'shape'>): ShowroomProfile {
  return { ...BODY_PROFILES[vehicle.shape], ...MODEL_PROFILES[vehicle.id] };
}

export function showroomProjection(yaw: number, heightSign = 1) {
  const { x, y, scale, pitch } = SHOWROOM_CAMERA;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  return ([width, height, length]: ShowroomPoint) => {
    const along = length * cosYaw - width * sinYaw;
    const z = height * heightSign;
    return {
      x: x + scale * (width * cosYaw + length * sinYaw),
      y: y + scale * (along * sinPitch - z * cosPitch),
      depth: along * cosPitch + z * sinPitch
    };
  };
}

export function wheelContacts(profile: ShowroomProfile): ShowroomPoint[] {
  return [-1, 1].flatMap(side => [-1, 1].map(axle => [side * profile.halfWidth * .91, 0, axle * profile.axle] as const));
}

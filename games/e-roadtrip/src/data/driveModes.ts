export type RoadType = 'motorway' | 'dual_carriageway' | 'single_carriageway' | 'single_track' | 'ferry' | 'shuttle';
export type DriveMode = 'calm' | 'fast';
export type TourCountry = 'DE' | 'NL' | 'BE' | 'FR' | 'UK';
export type RoadModeContext = { roadType: RoadType; country: TourCountry; a9Section?: boolean };

export interface Fine {
  amount: number;
  currency: 'EUR' | 'GBP';
}

// Level 4 game speeds and enforcement chances. Fines are the plan's rate including fees where specified.
const MOTORWAY = {
  DE: { limit: 100, fast: 107, chance: 0.02, amount: 30 },
  NL: { limit: 90, fast: 95, chance: 0.03, amount: 43 },
  BE: { limit: 90, fast: 95, chance: 0.03, amount: 68.67 },
  FR: { limit: 90, fast: 95, chance: 0.02, amount: 68 },
  UK: { limit: 96, fast: 100, chance: 0.02, amount: 100 }
};

export const TOW_MAX_SPEED_KMH = 115;
export const SINGLE_TRACK_SPEED_KMH = 45;
export const CAMERA_STRESS = 6;
export const DRIVE_MODES = ['calm', 'fast'] as const;

export function isMotorway(road: RoadModeContext): boolean {
  return road.roadType === 'motorway' || road.roadType === 'dual_carriageway';
}

export function hasDriveModes(road: RoadModeContext): boolean {
  return isMotorway(road) || road.roadType === 'single_carriageway';
}

export function driveModeName(road: RoadModeContext, mode: DriveMode): string {
  if (road.roadType === 'single_track') return 'Single-Track';
  if (!hasDriveModes(road)) return road.roadType === 'ferry' ? 'Nachtfähre' : 'Autozug';
  return mode === 'fast' ? 'Schnellstmöglich' : isMotorway(road) ? 'Hinter Lkw bleiben' : 'Gemütlich';
}

export function driveModeProfile(road: RoadModeContext, mode: DriveMode, trainMassKg: number) {
  if (!hasDriveModes(road)) {
    const single = road.roadType === 'single_track';
    return { speedKmh: single ? SINGLE_TRACK_SPEED_KMH : 0, limitKmh: single ? 80 : 0, cameraChance: 0, fine: null };
  }
  const motorway = isMotorway(road);
  const light = trainMassKg <= 3500;
  let rule = MOTORWAY[road.country];
  if (road.country === 'UK' && !motorway) {
    rule = { limit: 80, fast: 85, chance: road.a9Section ? 0.04 : 0.02, amount: 100 };
  } else if (light && (road.country === 'BE' || road.country === 'FR')) {
    const limit = road.country === 'BE' ? 120 : 130;
    rule = { limit, fast: limit + 5, chance: 0, amount: 0 };
  }
  const speedKmh = mode === 'fast' ? Math.min(TOW_MAX_SPEED_KMH, rule.fast) : motorway ? 88 : road.a9Section ? 80 : 64;
  const fine: Fine | null = speedKmh > rule.limit ? { amount: rule.amount, currency: road.country === 'UK' ? 'GBP' : 'EUR' } : null;
  return { speedKmh, limitKmh: rule.limit, cameraChance: fine ? rule.chance : 0, fine };
}

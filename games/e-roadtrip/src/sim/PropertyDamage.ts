import type { CityDrivePreset, RunState } from '../types';
import { applyStress } from './PauseEffects';

/** Below this speed, city and pass contacts only give bump feedback. */
export const MIN_DAMAGE_IMPACT_PX_PER_SEC = 60;
export const DENT_IMPACT_PX_PER_SEC = 110;
export const AIRBAG_IMPACT_PX_PER_SEC = 200;
export const STATIC_CONTACT_CLEARANCE_PX = 6;

const SCRATCH = { tier: 'scratch', lossEur: 800, stressDelta: 10 } as const;
const DENT = { tier: 'dent', lossEur: 1300, stressDelta: 20 } as const;
const AIRBAG = { tier: 'airbag', lossEur: 5000, stressDelta: 0 } as const;

export type PropertyDamage = typeof SCRATCH | typeof DENT | typeof AIRBAG;

export function evaluatePropertyDamage(speedPxPerSec: number): PropertyDamage | null {
  const impactSpeed = Math.abs(speedPxPerSec);
  if (!(impactSpeed >= MIN_DAMAGE_IMPACT_PX_PER_SEC)) return null;
  if (impactSpeed >= AIRBAG_IMPACT_PX_PER_SEC) return AIRBAG;
  if (impactSpeed >= DENT_IMPACT_PX_PER_SEC) return DENT;
  return SCRATCH;
}

export function useAachenDepartureGrace(run: RunState | null, preset: CityDrivePreset, speed: number): boolean {
  if (!run || run.levelId !== 'level_1_aachen_hannover' || preset !== 'aachen_start' ||
      run.aachenDepartureGraceUsed || Math.abs(speed) < AIRBAG_IMPACT_PX_PER_SEC) return false;
  run.aachenDepartureGraceUsed = true;
  return true;
}

export function recordConeHit(
  run: Pick<RunState, 'stress' | 'peakStress'>, hitCones: Set<number>, coneId: number
): boolean {
  if (hitCones.has(coneId)) return false;
  hitCones.add(coneId);
  applyStress(run, 1);
  return true;
}

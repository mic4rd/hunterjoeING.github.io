import type { CityDrivePreset, RunState } from '../types';
import { applyStress } from './PauseEffects';

/** Below this speed, city and pass contacts only give bump feedback. */
export const MIN_DAMAGE_IMPACT_PX_PER_SEC = 60;
export const DENT_IMPACT_PX_PER_SEC = 110;
export const HARD_IMPACT_PX_PER_SEC = 200;
export const STATIC_CONTACT_CLEARANCE_PX = 6;
export const PROPERTY_DAMAGE_COOLDOWN_MS = 1200;
export const MAX_PROPERTY_DAMAGE_POINTS = 80;
export const PROPERTY_DAMAGE_TOAST_MS = 1800;

const SCRATCH = { title: 'Kratzer am Auto', points: 8 } as const;
const DENT = { title: 'Beule am Auto', points: 18 } as const;
const HARD_IMPACT = { title: 'Harter Stoß am Auto', points: 30 } as const;

export type PropertyDamage = typeof SCRATCH | typeof DENT | typeof HARD_IMPACT;

export function propertyDamagePoints(run: Pick<RunState, 'propertyDamagePenaltyPoints'>): number {
  return Math.min(MAX_PROPERTY_DAMAGE_POINTS, run.propertyDamagePenaltyPoints ?? 0);
}

export function propertyDamageMessage(points: number): string {
  return `Schäden am Fahrzeug −${points}`;
}

export function evaluatePropertyDamage(speedPxPerSec: number): PropertyDamage | null {
  const impactSpeed = Math.abs(speedPxPerSec);
  if (!(impactSpeed >= MIN_DAMAGE_IMPACT_PX_PER_SEC)) return null;
  if (impactSpeed >= HARD_IMPACT_PX_PER_SEC) return HARD_IMPACT;
  if (impactSpeed >= DENT_IMPACT_PX_PER_SEC) return DENT;
  return SCRATCH;
}

export function useAachenDepartureGrace(run: RunState | null, preset: CityDrivePreset, speed: number): boolean {
  if (!run || run.levelId !== 'level_1_aachen_hannover' || preset !== 'aachen_start' ||
      run.aachenDepartureGraceUsed || Math.abs(speed) < HARD_IMPACT_PX_PER_SEC) return false;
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

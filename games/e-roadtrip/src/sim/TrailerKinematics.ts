// Inputs are metres, seconds and radians. Geometry and limits are Level 4 game estimates.
export const REFERENCE_HITCH_OFFSET_M = 1.15;
export const REFERENCE_WHEELBASE_M = 2.89;
export const REFERENCE_STEERING_RAD = 32 * Math.PI / 180;
export const JACKKNIFE_RAD = 70 * Math.PI / 180;

export function stepTrailerAngle(angle: number, carYawRadPerSec: number, speedMps: number, hitchToAxleM: number,
  hitchOffsetM: number, seconds: number, limitRad = JACKKNIFE_RAD): number {
  // Small substeps keep forward motion stable even when the caller uses a long frame.
  const substeps = Math.max(1, Math.ceil(seconds / 0.02));
  const dt = seconds / substeps;
  for (let i = 0; i < substeps; i++) {
    const rate = carYawRadPerSec * (1 + hitchOffsetM / hitchToAxleM * Math.cos(angle))
      - speedMps / hitchToAxleM * Math.sin(angle);
    angle = Math.max(-limitRad, Math.min(limitRad, angle + rate * dt));
  }
  return angle;
}

export function criticalTrailerAngle(hitchToAxleM: number, hitchOffsetM = REFERENCE_HITCH_OFFSET_M,
  wheelbaseM = REFERENCE_WHEELBASE_M, maxSteeringRad = REFERENCE_STEERING_RAD, limitRad = JACKKNIFE_RAD): number {
  const steering = Math.tan(maxSteeringRad);
  let low = 0;
  let high = limitRad;
  for (let i = 0; i < 32; i++) {
    const angle = (low + high) / 2;
    if (wheelbaseM * Math.sin(angle) < steering * (hitchToAxleM + hitchOffsetM * Math.cos(angle))) low = angle;
    else high = angle;
  }
  return high;
}

export function trailerOffTrackM(radiusM: number, hitchToAxleM: number, hitchOffsetM = REFERENCE_HITCH_OFFSET_M): number {
  return radiusM - Math.sqrt(Math.max(0, radiusM ** 2 + hitchOffsetM ** 2 - hitchToAxleM ** 2));
}

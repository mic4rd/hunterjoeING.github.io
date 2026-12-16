import type { CaravanSpec } from '../data/caravans';
import { evaluatePropertyDamage } from './PropertyDamage';
import { REFERENCE_HITCH_OFFSET_M, REFERENCE_STEERING_RAD, REFERENCE_WHEELBASE_M,
  stepTrailerAngle } from './TrailerKinematics';

export type Manoeuvre = 'gate' | 'kiosk' | 'deck' | 'shuttle' | 'exit' | 'pitch' | 'hedge' | 'through'
  | 'passing' | 'backtrack' | 'wait' | 'visitor' | 'couple' | 'charger';
export const PX_M = 10;
export const REVERSE_LIMIT = 46;
export const YAW_LIMIT = 1.4;
export const DEPOSIT_LIMIT = 1000;
export const DEG = Math.PI / 180;
export const forwardOnly = (kind: Manoeuvre) => ['shuttle', 'kiosk', 'exit'].includes(kind);
export const isPassing = (kind: Manoeuvre) => ['passing', 'backtrack', 'wait'].includes(kind);
export const isPitch = (kind: Manoeuvre) => ['pitch', 'hedge', 'through'].includes(kind);

export interface Pose { x: number; y: number; yaw: number }
export interface RigPose extends Pose { angle: number; speed: number }
export function along(p: Pose, px: number): Pose {
  return { x: p.x + Math.sin(p.yaw) * px, y: p.y - Math.cos(p.yaw) * px, yaw: p.yaw };
}

// The reference point is the car's rear axle. The drawbar rotates around the hitch.
export function rigBodies(p: RigPose, van: CaravanSpec) {
  const car = along(p, 13);
  const hitch = along(p, -REFERENCE_HITCH_OFFSET_M * PX_M);
  const trailer = along({ ...hitch, yaw: p.yaw - p.angle }, -(van.lengthM + 1) * PX_M / 2);
  return { car, hitch, trailer, front: along(car, 22), rear: along(trailer, -(van.lengthM - 1) * PX_M / 2) };
}

export function driveRig(p: RigPose, van: CaravanSpec, kind: Manoeuvre, throttle: number, steer: number,
  dt: number, assist = false): RigPose {
  const reverse = throttle < 0 && !forwardOnly(kind);
  const target = reverse ? -REVERSE_LIMIT : throttle > 0 ? 92 : 0;
  const delta = (target === 0 || target * p.speed < 0 ? 360 : 95) * dt;
  const speed = Math.max(forwardOnly(kind) ? 0 : -REVERSE_LIMIT, p.speed + Math.max(-delta, Math.min(delta, target - p.speed)));
  const solo = kind === 'couple';
  if (assist && speed < 0 && !solo) {
    // Control the trailer's path in reverse. With the steering released, damp articulation.
    steer = Math.max(-1, Math.min(1, 4 * (p.angle - steer * 0.38)));
  }
  const v = speed / PX_M;
  const rate = Math.max(-YAW_LIMIT, Math.min(YAW_LIMIT, v * Math.tan(steer * REFERENCE_STEERING_RAD) / REFERENCE_WHEELBASE_M));
  const next = along({ ...p, yaw: p.yaw + rate * dt / 2 }, speed * dt);
  return { ...next, speed, yaw: p.yaw + rate * dt, angle: solo ? 0 :
    stepTrailerAngle(p.angle, rate, v, van.hitchToAxleM, REFERENCE_HITCH_OFFSET_M, dt) };
}

export interface Box { x: number; y: number; w: number; h: number }
export interface Yard {
  kind: Manoeuvre; start: RigPose; target: Box; walls: Box[]; reverse: boolean;
}
export function makeYard(kind: Manoeuvre, van: CaravanSpec): Yard {
  const start = { x: 0, y: 125, speed: 0, angle: 0, yaw: 0 };
  const walls: Box[] = [];
  const target = { x: -26, y: -78, w: 52, h: 42 };
  const reverse = ['pitch', 'hedge', 'couple', 'backtrack'].includes(kind);
  if (kind === 'deck' || kind === 'shuttle' || kind === 'exit') {
    const side = kind === 'shuttle' ? 20 : 23;
    for (const x of [-side - 8, side]) walls.push({ x, y: -240, w: 8, h: 320 });
    start.y = 176;
    if (kind === 'deck') {
      walls.push({ x: -14, y: -168, w: 28, h: 48 });
      Object.assign(target, { x: -18, w: 36, y: -115, h: 5 });
    } else Object.assign(target, { x: -18, w: 36, y: -170, h: 58 });
  } else if (kind === 'kiosk' || kind === 'gate') {
    walls.push({ x: -70, y: -102, w: 46, h: 66 }, { x: 28, y: -110, w: 7, h: 90 });
    Object.assign(target, { x: -21, w: 42, y: -96, h: 60 });
  } else if (isPassing(kind)) {
    Object.assign(target, { x: kind === 'wait' ? -30 : -64, y: -94, w: kind === 'wait' ? 40 : 58, h: 188 });
    start.x = -6;
    start.y = reverse ? -600 : 190;
    if (kind === 'wait') start.x = -10;
  } else if (kind === 'couple') {
    start.y = -139;
    Object.assign(target, { x: -6, y: -6, w: 12, h: 12 });
    walls.push({ x: -12, y: 10, w: 24, h: van.lengthM * PX_M - 10 });
  } else {
    const half = kind === 'hedge' ? 22 : kind === 'pitch' ? 30 : 33;
    Object.assign(target, { x: -half, w: half * 2, y: reverse ? 42 : -116, h: 94 });
    start.y = reverse ? -116 : 140;
    start.x = kind === 'hedge' ? 5 : kind === 'pitch' ? 12 : 0;
    for (const x of [-half - 15, half + 2]) walls.push({ x, y: target.y, w: 13, h: target.h });
    if (reverse) walls.push({ x: -half - 15, y: 142, w: half * 2 + 30, h: 12 });
  }
  return { kind, start, target, walls, reverse };
}

export function deckStop(gapM: number, speed: number): boolean {
  return gapM >= 0.5 && gapM <= 1 && Math.abs(speed) <= 6;
}

export function insideBay(p: Pose, width: number, length: number, box: Box): boolean {
  const c = Math.abs(Math.cos(p.yaw)), s = Math.abs(Math.sin(p.yaw));
  return Math.abs(2 * (p.x - box.x) - box.w) + width * c + length * s <= box.w
    && Math.abs(2 * (p.y - box.y) - box.h) + width * s + length * c <= box.h;
}

export function reachedTarget(yard: Yard, p: RigPose, van: CaravanSpec, direction: number): boolean {
  if (Math.abs(p.speed) > 6) return false;
  // A driver who missed a forward bay may still correct in reverse.
  if (yard.reverse ? direction !== -1 : !isPassing(yard.kind) && direction !== 1) return false;
  const { kind, target } = yard;
  const { car, hitch, front, trailer } = rigBodies(p, van);
  const straight = (pose: Pose, degrees: number) => Math.cos(pose.yaw) >= Math.cos(degrees * DEG);
  if (kind === 'deck') return deckStop((front.y + 120) / PX_M, p.speed) && straight(car, 8)
    && straight(trailer, 8) && Math.abs(front.x) <= 9;
  if (kind === 'couple') return Math.hypot(hitch.x, hitch.y) <= 6 && straight(car, 10);
  if (isPassing(kind)) return insideBay(car, 28, 44, target)
    && insideBay(trailer, van.widthM * PX_M, (van.lengthM - 1) * PX_M, target);
  if (['gate', 'kiosk', 'shuttle', 'exit'].includes(kind)) return insideBay(car, 22, 20, target) && straight(car, 12);
  return straight(trailer, 14) && insideBay(trailer, van.widthM * PX_M, (van.lengthM - 1) * PX_M, target);
}

export function trailerImpact(speed: number, jackknife = false) {
  const v = Math.abs(speed);
  if (jackknife) return { label: 'Quergeschlagen', stress: 8, eur: 150 };
  if (v >= 70) return { label: 'Harter Stoß', stress: 10, eur: 700 };
  if (v >= 35) return { label: 'Delle', stress: 6, eur: 300 };
  if (v >= 15) return { label: 'Kratzer', stress: 3, eur: 80 };
  return { label: 'Berührung', stress: 0, eur: 0 };
}

export function manoeuvreLog() {
  return { moves: 0, seconds: 0, contact: false, guided: false, assisted: false, extraSeconds: 0,
    blocked: false, waved: false, horn: false, stress: 0, damage: 0, eur: 0, skipped: false };
}
export type ManoeuvreLog = ReturnType<typeof manoeuvreLog>;
export function impact(log: ManoeuvreLog, body: 'car' | 'trailer' | 'jackknife', speed: number) {
  log.contact = true;
  if (body === 'car') {
    const damage = evaluatePropertyDamage(speed);
    log.damage += damage?.points ?? 0;
    return damage ? damage.title + ' · −' + damage.points + ' Punkte' : 'Berührung';
  }
  const hit = trailerImpact(speed, body === 'jackknife');
  log.eur += hit.eur;
  log.stress += hit.stress * (log.guided ? 0.5 : 1);
  return hit.label + (hit.eur ? ' · ' + hit.eur + ' €' : '');
}
export function gradeManoeuvre(log: ManoeuvreLog, van: CaravanSpec, paid: number, kind: Manoeuvre) {
  const goal = van.lengthFactor > 1 ? 4 : 3;
  const slow = log.skipped || log.moves > goal + 3 || log.seconds > (kind === 'backtrack' ? 120 : 90);
  const clean = !slow && !log.blocked && !log.contact && !log.assisted && !log.guided && log.moves <= goal;
  const extra = kind === 'backtrack' && !log.skipped ? van.lengthFactor * 2 : 0;
  const stress = log.stress + ((slow ? 2 : 0) + extra) * (log.guided ? 0.5 : 1) - (clean ? 4 : 0);
  const eur = Math.min(log.eur, Math.max(0, DEPOSIT_LIMIT - paid));
  const label = clean ? 'Sauber! Die Frau lobt dich. „Wie ein Profi!“ Der Hund wedelt.'
    : log.blocked ? 'Bucht blockiert · eine Minute verloren' : log.skipped ? 'Einparkservice' : slow ? 'Zäh · die Frau winkt ein' : log.contact ? 'Mit Kontakt' : 'Ordentlich';
  return { label, clean, stress, eur, minutes: (log.seconds + log.extraSeconds) / 60 + (log.skipped ? 1 : 0) };
}

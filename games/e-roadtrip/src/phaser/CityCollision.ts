import type { Rect } from './PlaceStyles';

export interface Point {
  x: number;
  y: number;
}

export interface Capsule {
  a: Point;
  b: Point;
  radius: number;
}

// Texture coordinates of the opaque footprints, excluding cast shadows.
export const CAR_SIZE = { w: 32, h: 52 };
export const CAR_CHASSIS: Rect = { x: 5, y: 4, w: 22, h: 44 };
export const CAR_FOOTPRINT: Rect = { ...CAR_CHASSIS, x: 2, w: 28 }; // including wheels
export const TRUCK_SIZE = { w: 36, h: 92 };
export const TRUCK_FOOTPRINT: Rect = { x: 2, y: 4, w: 32, h: 84 };
export const CHARGER_SIZE = { w: 20, h: 20 };
export const CHARGER_FOOTPRINT: Rect = { x: 3, y: 2, w: 14, h: 14 };
export const WHEEL_STOP_SIZE = { w: 28, h: 6 };
export const MCD_KIOSK = { size: { w: 72, h: 48 }, footprint: { x: 2, y: 2, w: 66, h: 40 } };
export const BISTRO_KIOSK = { size: { w: 64, h: 44 }, footprint: { x: 2, y: 2, w: 58, h: 36 } };

export function rotatedCarBounds(x: number, y: number, rotation: number): Rect {
  const sin = Math.abs(Math.sin(rotation));
  const cos = Math.abs(Math.cos(rotation));
  const w = CAR_FOOTPRINT.w * cos + CAR_FOOTPRINT.h * sin;
  const h = CAR_FOOTPRINT.w * sin + CAR_FOOTPRINT.h * cos;
  return { x: x - w / 2, y: y - h / 2, w, h };
}

export function spriteFootprint(
  x: number, y: number, size: { w: number; h: number }, box: Rect, scale: number
): Rect {
  return {
    x: x + (box.x - size.w / 2) * scale,
    y: y + (box.y - size.h / 2) * scale,
    w: box.w * scale,
    h: box.h * scale
  };
}

export function vehicleCapsule(x: number, y: number, rotation: number, cyclist = false): Capsule {
  return orientedCapsule(x, y, rotation, cyclist ? 5 : CAR_FOOTPRINT.w / 2, cyclist ? 11 : CAR_FOOTPRINT.h / 2);
}

export function orientedCapsule(x: number, y: number, rotation: number, radius: number, halfLength: number): Capsule {
  const halfSpine = halfLength - radius;
  const dx = Math.sin(rotation) * halfSpine;
  const dy = -Math.cos(rotation) * halfSpine;
  return { a: { x: x - dx, y: y - dy }, b: { x: x + dx, y: y + dy }, radius };
}

export function circleAt(x: number, y: number, radius: number): Capsule {
  const center = { x, y };
  return { a: center, b: center, radius };
}

function pointSegmentFraction(p: Point, a: Point, dx: number, dy: number): number {
  const lengthSq = dx * dx + dy * dy;
  return lengthSq ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq)) : 0;
}

function closestPointOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = pointSegmentFraction(p, a, dx, dy);
  return { x: a.x + dx * t, y: a.y + dy * t };
}

function pointSegmentDistanceSq(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = pointSegmentFraction(p, a, dx, dy);
  return (p.x - a.x - dx * t) ** 2 + (p.y - a.y - dy * t) ** 2;
}

function cross(a: Point, b: Point, p: Point): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function segmentDistanceSq(a: Point, b: Point, c: Point, d: Point): number {
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
  return Math.min(
    pointSegmentDistanceSq(a, c, d), pointSegmentDistanceSq(b, c, d),
    pointSegmentDistanceSq(c, a, b), pointSegmentDistanceSq(d, a, b)
  );
}

export function capsulesOverlap(first: Capsule, second: Capsule): boolean {
  return segmentDistanceSq(first.a, first.b, second.a, second.b) < (first.radius + second.radius) ** 2;
}

export function capsuleOverlapsRect({ a, b, radius }: Capsule, rect: Rect): boolean {
  const right = rect.x + rect.w;
  const bottom = rect.y + rect.h;
  if (
    Math.max(a.x, b.x) + radius <= rect.x || Math.min(a.x, b.x) - radius >= right ||
    Math.max(a.y, b.y) + radius <= rect.y || Math.min(a.y, b.y) - radius >= bottom
  ) return false;

  const inside = (p: Point) => p.x >= rect.x && p.x <= right && p.y >= rect.y && p.y <= bottom;
  if (inside(a) || inside(b)) return true;
  const topLeft = { x: rect.x, y: rect.y };
  const topRight = { x: right, y: rect.y };
  const bottomLeft = { x: rect.x, y: bottom };
  const bottomRight = { x: right, y: bottom };
  const limit = radius * radius;
  return segmentDistanceSq(a, b, topLeft, topRight) < limit ||
    segmentDistanceSq(a, b, topRight, bottomRight) < limit ||
    segmentDistanceSq(a, b, bottomRight, bottomLeft) < limit ||
    segmentDistanceSq(a, b, bottomLeft, topLeft) < limit;
}

export function capsuleInsideWorld({ a, b, radius }: Capsule, w: number, h: number): boolean {
  return Math.min(a.x, b.x) >= radius && Math.max(a.x, b.x) <= w - radius &&
    Math.min(a.y, b.y) >= radius && Math.max(a.y, b.y) <= h - radius;
}

/** At a non-overlapping pose, the nearest pair of footprint points gives the outward normal. */
export function capsuleObstacleNormal({ a, b }: Capsule, obstacle: Rect | Capsule): Point {
  const corners = 'radius' in obstacle ? [obstacle.a, obstacle.b] : [
    { x: obstacle.x, y: obstacle.y },
    { x: obstacle.x + obstacle.w, y: obstacle.y },
    { x: obstacle.x + obstacle.w, y: obstacle.y + obstacle.h },
    { x: obstacle.x, y: obstacle.y + obstacle.h }
  ];
  let nearest = { x: 0, y: 0 };
  let distanceSq = Infinity;
  const consider = (player: Point, surface: Point) => {
    const x = player.x - surface.x;
    const y = player.y - surface.y;
    const d2 = x * x + y * y;
    if (d2 < distanceSq) {
      distanceSq = d2;
      nearest = { x, y };
    }
  };
  corners.forEach((corner, i) => {
    const next = corners[(i + 1) % corners.length];
    consider(closestPointOnSegment(corner, a, b), corner);
    consider(a, closestPointOnSegment(a, corner, next));
    consider(b, closestPointOnSegment(b, corner, next));
  });
  const distance = Math.sqrt(distanceSq);
  return distance ? { x: nearest.x / distance, y: nearest.y / distance } : nearest;
}

export function worldEdgeNormal({ a, b, radius }: Capsule, w: number, h: number): Point {
  const edges = [
    { clearance: Math.min(a.x, b.x) - radius, x: 1, y: 0 },
    { clearance: w - radius - Math.max(a.x, b.x), x: -1, y: 0 },
    { clearance: Math.min(a.y, b.y) - radius, x: 0, y: 1 },
    { clearance: h - radius - Math.max(a.y, b.y), x: 0, y: -1 }
  ];
  return edges.reduce((nearest, edge) => edge.clearance < nearest.clearance ? edge : nearest);
}

/** Resolve one bounded city substep against the full rotated footprint. */
export function slideAlongProperty<Block>(
  start: Point,
  rotation: number,
  step: Point,
  findBlock: (shape: Capsule) => Block | undefined,
  onContact: (block: Block, at: Point, safe: Capsule, blocked: Capsule) => Point
) {
  let position = { x: start.x, y: start.y };
  let velocity = step;
  let remaining = 1;
  let clipped = false;
  // Allow for a second wall at a corner and recheck the resulting pose.
  for (let attempt = 0; attempt < 3; attempt++) {
    if (Math.hypot(velocity.x, velocity.y) < 1e-8) break;
    const advance = (fraction: number) => ({
      x: position.x + velocity.x * remaining * fraction,
      y: position.y + velocity.y * remaining * fraction
    });
    const target = advance(1);
    let blocked = vehicleCapsule(target.x, target.y, rotation);
    let block = findBlock(blocked);
    if (!block) {
      position = target;
      break;
    }

    // Keep the last free pose and use the blocker at the near end of the collision.
    let safeFraction = 0;
    let blockedFraction = 1;
    for (let i = 0; i < 8; i++) {
      const fraction = (safeFraction + blockedFraction) / 2;
      const candidate = advance(fraction);
      const shape = vehicleCapsule(candidate.x, candidate.y, rotation);
      const contact = findBlock(shape);
      if (contact) {
        blockedFraction = fraction;
        blocked = shape;
        block = contact;
      } else {
        safeFraction = fraction;
      }
    }
    const at = advance(blockedFraction);
    position = advance(safeFraction);
    const safe = vehicleCapsule(position.x, position.y, rotation);
    const normal = onContact(block, at, safe, blocked);
    const into = velocity.x * normal.x + velocity.y * normal.y;
    if (into >= 0) {
      // A degenerate or simultaneous contact may have no inward component for this normal.
      break;
    }
    velocity = { x: velocity.x - into * normal.x, y: velocity.y - into * normal.y };
    remaining *= 1 - safeFraction;
    clipped = true;
  }
  return { ...position, velocity, clipped };
}

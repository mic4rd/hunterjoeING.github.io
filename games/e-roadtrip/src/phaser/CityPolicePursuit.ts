import type * as Phaser from 'phaser';
import type { CityPoliceOffense } from '../types';
import { capsulesOverlap, vehicleCapsule, type Capsule, type Point } from './CityCollision';
import type { TrafficCarAgent } from './CityTraffic';

export const POLICE_COOLDOWN_SEC = 6;
const POLICE_BRAKE_PX_PER_SEC2 = 125;
const PATROL_SPEED_PX_PER_SEC = 310;
const PATROL_STOP_GAP_PX = 76;
const PATROL_APPROACH_LIMIT_SEC = 3.2;
const OFFICER_EXIT_SEC = 0.22;
const OFFICER_WALK_SPEED_PX_PER_SEC = 104;

type Pose = Point & { rotation: number };
type Camera = Phaser.Cameras.Scene2D.Camera;
type IsBlocked = (shape: Capsule) => boolean;

const distanceBetween = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function officerDetour(from: Point, to: Point, blocked: IsBlocked): Point | undefined {
  const clear = (a: Point, b: Point) => !blocked({ a, b, radius: 6 });
  const length = distanceBetween(from, to);
  if (length === 0 || clear(from, to)) return;
  const nx = (from.y - to.y) / length;
  const ny = (to.x - from.x) / length;
  for (const offset of [32, -32, 72, -72, 128, -128]) {
    const bend = { x: (from.x + to.x) / 2 + nx * offset, y: (from.y + to.y) / 2 + ny * offset };
    if (clear(from, bend) && clear(bend, to)) return bend;
  }
}

// Capture the last image the player actually saw, before the next simulation step moves the sprites.
export function visiblePatrols(camera: Camera, cars: TrafficCarAgent[]): TrafficCarAgent[] {
  const view = camera.worldView;
  return cars.filter(({ route, sprite }) => {
    if (!route.isPolice || !camera.renderList.includes(sprite)) return false;
    const bounds = sprite.getBounds();
    return bounds.x < view.right && bounds.right > view.x && bounds.y < view.bottom && bounds.bottom > view.y;
  });
}

export function brakeForPolice(speed: number, dt: number): number {
  return Math.sign(speed) * Math.max(0, Math.abs(speed) - POLICE_BRAKE_PX_PER_SEC2 * dt) || 0;
}

export class CityPolicePursuit {
  private elapsed = 0;
  private officer?: Phaser.GameObjects.Image;
  private walkFrom?: Point;
  private walkTo?: Point;
  private walkVia?: Point;
  private walkSplit = 0;
  private walkElapsed = 0;
  private walkDuration = 0;
  private confronted = false;
  private returning = false;
  private readonly trail: Pose[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    readonly patrol: TrafficCarAgent,
    readonly offense: CityPoliceOffense
  ) {
    const { x, y, rotation } = patrol.sprite;
    this.trail.push({ x, y, rotation });
    patrol.ghostSec = patrol.blockedSec = patrol.holdLeft = 0;
  }

  get active(): boolean {
    return !this.returning;
  }

  // Returns true once, when the stopped player's window has been reached.
  step(dt: number, player: Pose, stopped: boolean, hitsProperty: IsBlocked, hitsTraffic: IsBlocked): boolean {
    if (this.confronted) return false;
    if (this.officer) {
      this.walkElapsed += dt;
      const progress = Math.max(0, Math.min(1, (this.walkElapsed - OFFICER_EXIT_SEC) / this.walkDuration));
      let from = this.walkFrom!;
      let to = this.walkTo!;
      let along = progress;
      if (this.walkVia && progress < this.walkSplit) {
        to = this.walkVia;
        along = progress / this.walkSplit;
      } else if (this.walkVia) {
        from = this.walkVia;
        along = (progress - this.walkSplit) / (1 - this.walkSplit);
      }
      this.officer.setPosition(from.x + (to.x - from.x) * along,
        from.y + (to.y - from.y) * along + (progress < 1 && progress > 0 ? Math.sin(progress * 32) * 1.5 : 0));
      this.confronted = progress === 1;
      return this.confronted;
    }

    this.elapsed += dt;
    const { sprite } = this.patrol;
    this.driveToward(dt, player, shape => hitsProperty(shape) || hitsTraffic(shape));
    const distance = distanceBetween(sprite, player);
    if (stopped && (distance <= PATROL_STOP_GAP_PX + 1 || this.elapsed >= PATROL_APPROACH_LIMIT_SEC)) {
      this.patrol.currentSpeed = this.patrol.vx = this.patrol.vy = 0;
      const beside = (pose: Pose, toward: Point, offset: number): Point => {
        const dx = Math.cos(pose.rotation);
        const dy = Math.sin(pose.rotation);
        const side = dx * (toward.x - pose.x) + dy * (toward.y - pose.y) < 0 ? -1 : 1;
        return { x: pose.x + dx * offset * side, y: pose.y + dy * offset * side };
      };
      this.walkFrom = beside(sprite, player, 19);
      const window = beside(player, sprite, 24);
      const farWindow = { x: 2 * player.x - window.x, y: 2 * player.y - window.y };
      this.walkTo = hitsProperty({ a: window, b: window, radius: 6 }) ? farWindow : window;
      const playerShape = vehicleCapsule(player.x, player.y, player.rotation);
      this.walkVia = officerDetour(this.walkFrom, this.walkTo, shape => hitsProperty(shape) || capsulesOverlap(shape, playerShape));
      const firstLeg = distanceBetween(this.walkFrom, this.walkVia ?? this.walkTo);
      const walkDistance = firstLeg + (this.walkVia ? distanceBetween(this.walkVia, this.walkTo) : 0);
      this.walkSplit = walkDistance > 0 ? firstLeg / walkDistance : 0;
      this.walkDuration = Math.min(4, Math.max(0.55, walkDistance / OFFICER_WALK_SPEED_PX_PER_SEC));
      this.officer = this.scene.add.image(this.walkFrom.x, this.walkFrom.y, 'ped_police').setScale(1.18).setDepth(18);
    }
    return false;
  }

  private driveToward(dt: number, player: Pose, blocked: (shape: Capsule) => boolean): void {
    const { sprite } = this.patrol;
    const { x, y } = sprite;
    const dx = player.x - x;
    const dy = player.y - y;
    const distance = Math.hypot(dx, dy);
    const step = Math.min(PATROL_SPEED_PX_PER_SEC * dt, distance - PATROL_STOP_GAP_PX);
    this.patrol.currentSpeed = this.patrol.vx = this.patrol.vy = 0;
    if (step <= 0) return;

    const direction = Math.atan2(dy, dx);
    const playerShape = vehicleCapsule(player.x, player.y, player.rotation);
    for (const offset of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
      const angle = direction + offset;
      const nextX = x + Math.cos(angle) * step;
      const nextY = y + Math.sin(angle) * step;
      const rotation = angle + Math.PI / 2;
      const shape = vehicleCapsule(nextX, nextY, rotation);
      if (blocked(shape) || capsulesOverlap(shape, playerShape)) continue;
      this.trail.push({ x: nextX, y: nextY, rotation });
      this.patrol.currentSpeed = step / dt;
      this.patrol.vx = (nextX - x) / dt;
      this.patrol.vy = (nextY - y) / dt;
      sprite.setPosition(nextX, nextY).setRotation(rotation);
      return;
    }
  }

  release(): void {
    this.officer?.destroy();
    this.officer = undefined;
    this.returning = true;
  }

  // Retrace the driven path to the interrupted waypoint route.
  returnToRoute(dt: number): boolean {
    const { sprite, route } = this.patrol;
    let remaining = dt * route.speed * 1.5;
    const startX = sprite.x;
    const startY = sprite.y;
    while (remaining > 0 && this.trail.length > 1) {
      const target = this.trail[this.trail.length - 2];
      const dx = target.x - sprite.x;
      const dy = target.y - sprite.y;
      const distance = Math.hypot(dx, dy);
      if (distance > remaining) {
        sprite.setPosition(sprite.x + dx * remaining / distance, sprite.y + dy * remaining / distance)
          .setRotation(Math.atan2(dy, dx) + Math.PI / 2);
        break;
      }
      this.trail.pop();
      sprite.setPosition(target.x, target.y).setRotation(distance > 0 ? Math.atan2(dy, dx) + Math.PI / 2 : target.rotation);
      remaining -= distance;
    }
    this.patrol.vx = (sprite.x - startX) / dt;
    this.patrol.vy = (sprite.y - startY) / dt;
    this.patrol.currentSpeed = Math.hypot(this.patrol.vx, this.patrol.vy);
    if (this.trail.length > 1) return false;
    sprite.setRotation(this.trail[0].rotation);
    return true;
  }
}

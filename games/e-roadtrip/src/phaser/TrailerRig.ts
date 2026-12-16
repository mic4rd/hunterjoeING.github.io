import type { CaravanSpec } from '../data/caravans';
import { along, driveRig, forwardOnly, impact, isPassing, makeYard, manoeuvreLog, PX_M, reachedTarget, rigBodies,
  type Manoeuvre, type RigPose, type Yard } from '../sim/Manoeuvres';
import { livestock, PassingTraffic } from '../sim/SingleTrack';
import type { YardContext } from '../sim/TourDrive';
import { JACKKNIFE_RAD } from '../sim/TrailerKinematics';
import { capsuleOverlapsRect, orientedCapsule, vehicleCapsule } from './CityCollision';

export class TrailerRig {
  readonly yard: Yard;
  readonly log = manoeuvreLog();
  pose: RigPose;
  direction = 0;
  assist = false;
  locked = false;
  done = false;
  look = 0;
  message = '';
  traffic?: PassingTraffic;
  private messageTime = 0;
  private lastHit = -5;
  private correction?: number;

  constructor(kind: Manoeuvre, readonly van: CaravanSpec, day = 0, readonly context: YardContext & { time?: number } = {}) {
    this.yard = makeYard(kind, van);
    // Start with an aligned pitch. Later approaches need a small steering correction.
    if (day > 2 && (kind === 'pitch' || kind === 'hedge')) {
      this.yard.start.angle = (day % 2 ? 1 : -1) * 0.025;
      this.yard.start.x *= day % 2 ? 1 : -1;
    }
    if (kind === 'visitor' && day % 3 === 0) this.yard.start.x = -34;
    if (isPassing(kind)) {
      this.traffic = new PassingTraffic(context.encounter ?? {
        km: 0, traffic: 'car', following: false, side: kind === 'wait' ? 'right' : 'left',
        reverse: kind === 'backtrack' ? 'rig' : 'neither', metres: kind === 'backtrack' ? 60 : 19
      }, this.yard, !!context.encounter);
    }
    this.pose = { ...this.yard.start };
  }

  reset() {
    this.pose = { ...this.yard.start };
    this.log.moves++;
    this.direction = 0;
    this.locked = false;
    this.correction = undefined;
    if (this.traffic) this.traffic = new PassingTraffic(this.traffic.event, this.yard, this.traffic.interactive);
    this.notify('Neu angesetzt');
  }

  inspect() {
    this.log.extraSeconds += 20;
    this.look = 5;
  }

  guide() {
    if (!this.log.guided) this.log.extraSeconds += 60;
    this.log.guided = true;
  }

  private notify(text: string) {
    this.message = text;
    this.messageTime = 2;
  }

  private collision(p: RigPose) {
    const { car, trailer } = rigBodies(p, this.van);
    const { walls, kind } = this.yard;
    const carShape = vehicleCapsule(car.x, car.y, car.yaw);
    const trailerShape = orientedCapsule(trailer.x, trailer.y, trailer.yaw,
      this.van.widthM * PX_M / 2, (this.van.lengthM - 1) * PX_M / 2);
    const obstacles = this.traffic ? [...walls, this.traffic.obstacle] : walls;
    if (kind !== 'couple' && obstacles.some(rect => capsuleOverlapsRect(trailerShape, rect))) return 'trailer';
    if (obstacles.some(rect => capsuleOverlapsRect(carShape, rect))) return 'car';
    if (Math.abs(p.x) > 155 || p.y > Math.max(245, this.yard.start.y + 45) || p.y < Math.min(-218, this.yard.start.y - 40)) return 'edge';
    if (isPassing(kind)) {
      for (const point of [car, trailer]) {
        if (point.x > 16 || point.x < (this.traffic?.event.side === 'left' && Math.abs(point.y) < 180 ? -55 : -16)) return 'edge';
      }
    }
  }

  step(dt: number, throttle: number, steer: number) {
    if (this.done) return;
    const { kind } = this.yard;
    this.log.seconds += dt;
    this.look = Math.max(0, this.look - dt);
    this.messageTime -= dt;
    if (this.messageTime < 0) this.message = '';
    if (this.traffic) {
      const blocked = this.log.blocked;
      const motion = this.traffic.tick(dt, this.pose, this.log, throttle);
      if (!blocked && this.log.blocked) this.notify('Blockiert · +1 min · zurück zum Feld');
      if (motion !== 'drive') {
        this.done = motion === 'leave' || livestock(this.traffic.event) && this.traffic.phase === 'clear';
        return;
      }
    }
    if (this.locked && throttle <= 0) return;
    for (let remaining = dt; remaining > 0; remaining -= 0.01) {
      const sub = Math.min(0.01, remaining);
      const p = this.pose;
      const next = driveRig(p, this.van, kind, throttle, steer, sub, this.assist);
      const dir = Math.sign(next.speed);
      if (dir && this.direction !== dir) {
        this.direction = dir;
        this.log.moves++;
      }
      if (this.assist && kind !== 'couple' && !forwardOnly(kind)) this.log.assisted = true;
      if (Math.abs(next.angle) >= JACKKNIFE_RAD && !this.locked) {
        this.pose = { ...next, speed: 0 };
        this.locked = true;
        this.notify(impact(this.log, 'jackknife', next.speed));
        return;
      }
      if (Math.abs(next.angle) < JACKKNIFE_RAD - 0.04) this.locked = false;
      const hit = this.collision(next);
      if (hit) {
        if (hit === 'edge') this.notify('Am Rand · anders ansetzen');
        else if (this.log.seconds - this.lastHit > 1.2) {
          this.notify(impact(this.log, hit, next.speed));
          this.lastHit = this.log.seconds;
        }
        p.speed = 0;
        break;
      }
      this.pose = next;
      const { front, car, hitch } = rigBodies(next, this.van);
      if (kind === 'deck') {
        const gap = front.y + 120;
        if (this.correction !== undefined && gap >= this.correction) this.correction = undefined;
        if (gap <= 10 && (Math.abs(front.x) > 9 || Math.cos(next.yaw) < Math.cos(8 * Math.PI / 180)
          || Math.cos(next.yaw - next.angle) < Math.cos(8 * Math.PI / 180))) this.correction ??= gap + 15;
        if (gap < 35 && next.speed > 0) next.speed = Math.min(next.speed, 14);
      }
      // Creep at the end of narrow forward-only lanes and under the hitch.
      if ((kind === 'couple' && hitch.y > -25 && next.speed < 0) ||
          (['exit', 'shuttle', 'gate', 'kiosk'].includes(kind) && car.y < this.yard.target.y + 72 && next.speed > 0))
        next.speed = dir * Math.min(Math.abs(next.speed), 24);
      if (['exit', 'shuttle', 'gate', 'kiosk'].includes(kind) && car.y <= this.yard.target.y + this.yard.target.h / 2
          && reachedTarget(this.yard, { ...next, speed: 0 }, this.van, dir)) {
        next.speed = 0;
        break;
      }
    }
    if (!this.correction && reachedTarget(this.yard, this.pose, this.van, this.direction)) {
      this.pose.speed = 0;
      if (this.traffic) {
        if (this.traffic.phase === 'waiting') this.traffic.release();
      }
      else this.done = true;
    }
  }

  guidance() {
    const { kind, target } = this.yard;
    const { front, trailer, car, hitch } = rigBodies(this.pose, this.van);
    if (this.locked) return 'Quergeschlagen! Gerade vorziehen.';
    if (this.traffic) {
      const { phase, event } = this.traffic;
      if (livestock(event)) return this.log.horn ? 'Gehupt · +2 Stress' : event.traffic === 'sheep' ? 'Der Hund will hüten!' : 'Die Herde zieht weiter …';
      if (phase === 'passing') return event.following ? 'Der Pkw überholt' : 'Warten · freie Fahrt nach dem Gruß';
      if (phase === 'clear') return 'Frei · jetzt vorwärts weiter!';
      if (phase === 'reverse' && !this.message) return 'Gegenverkehr setzt zurück · langsam folgen';
    }
    if (this.correction !== undefined) return 'Einweiser · 1,5 m zurück, dann gerade vor';
    if (this.message) return this.message;
    if (this.done) return 'Ziel erreicht';
    if (kind === 'deck') return 'Abstand ' + ((front.y + 120) / PX_M).toFixed(1) + ' m · bei 0,5–1 m halten';
    if (kind === 'couple') return 'Kupplung · ' + (Math.hypot(hitch.x, hitch.y) / PX_M).toFixed(1) + ' m';
    const center = isPassing(kind) ? along(car, -34) : ['gate', 'kiosk', 'shuttle', 'exit'].includes(kind) ? car : trailer;
    const dy = target.y + target.h / 2 - center.y;
    const dx = target.x + target.w / 2 - center.x;
    const gap = Math.hypot(dx, dy) / PX_M;
    if (this.look || this.log.guided) return (dx < 0 ? '← ' : '→ ') + Math.abs(dx / PX_M).toFixed(1) + ' m · '
      + (dy < 0 ? '↑ ' : '↓ ') + Math.abs(dy / PX_M).toFixed(1) + ' m';
    if (gap < 1.6) return 'Im Ziel anhalten · Tasten loslassen';
    return 'Zum Ziel ' + gap.toFixed(1) + ' m ' + (dy < 0 ? '↑' : '↓');
  }
}

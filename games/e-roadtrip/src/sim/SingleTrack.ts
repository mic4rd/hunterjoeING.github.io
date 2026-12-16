import type { TourLeg } from '../data/routes/scotlandTour';
import { tourRandom, randomBetween } from './TourRandom';
import { PX_M, type ManoeuvreLog, type Yard, type RigPose } from './Manoeuvres';

export type TrafficKind = 'car' | 'motorhome' | 'tractor' | 'post' | 'sheep' | 'cattle';
export type BaySide = 'left' | 'right';
export type PassingKind = 'passing' | 'wait' | 'backtrack';
export interface Encounter {
  km: number;
  traffic: TrafficKind;
  side: BaySide;
  reverse: 'rig' | 'traffic' | 'neither';
  metres: number;
  following: boolean;
}

export const trafficName = { car: 'Pkw', motorhome: 'Wohnmobil', tractor: 'Traktor', post: 'Postauto',
  sheep: 'Schafe', cattle: 'Hochlandrinder' };
export const livestock = (e: Encounter) => e.traffic === 'sheep' || e.traffic === 'cattle';
export const passingKind = (e: Encounter): PassingKind => e.reverse === 'rig' ? 'backtrack' : e.side === 'right' ? 'wait' : 'passing';

// Distances are measured back from each driver. A car can reverse farther than a towing team
// for the same effort. A bay between the vehicles takes precedence over either reverse route.
interface Bay { side: BaySide; metres: number }
export function chooseBay(traffic: TrafficKind, behindRig: Bay, behindTraffic: Bay, between?: Bay) {
  if (between) return { ...between, reverse: 'neither' as const };
  const effort = traffic === 'car' ? 0.55 : traffic === 'post' ? 0.72 : traffic === 'motorhome' ? 0.95 : 1.15;
  return behindRig.metres < behindTraffic.metres * effort
    ? { ...behindRig, reverse: 'rig' as const } : { ...behindTraffic, reverse: 'traffic' as const };
}

// Representative encounters per compressed driving leg, independent of weather, fines and stops.
export function trackEncounters(leg: TourLeg, seed: number, departure: number): Encounter[] {
  if (leg.roadType !== 'single_track') return [];
  let hash = seed;
  for (const c of leg.id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  const random = tourRandom(hash);
  const hour = departure % 1440 / 60;
  const density = hour < 8 || hour >= 18 ? 0.55 : hour < 10 || hour >= 16 ? 0.8 : 1;
  const spacing = leg.from === 'dounreay' ? 46 : leg.from === 'durness' ? 54 : 38;
  const count = Math.max(1, Math.floor(leg.distanceKm / spacing * density + random()));
  const side = (): BaySide => random() < 0.5 ? 'left' : 'right';
  const behind = () => ({ side: side(), metres: randomBetween(random, [60, 150]) });
  const mix = ['car', 'car', 'car', 'motorhome', 'motorhome', 'post', 'tractor'] as const;
  const events: Encounter[] = [];
  for (let i = 0; i < count; i++) {
    const km = Math.round(leg.distanceKm * (i + 0.22 + 0.56 * random()) / count * 10) / 10;
    const traffic = mix[Math.floor(random() * mix.length)];
    const following = traffic === 'car' && random() < 0.25;
    const between = following || random() < 0.6
      ? { side: following ? 'left' as const : side(), metres: randomBetween(random, [17, 23]) } : undefined;
    events.push({ km, traffic, following, ...chooseBay(traffic, behind(), behind(), between) });
  }
  if (random() < 0.55) {
    const km = random() < 0.5 ? leg.distanceKm * 0.06 : leg.distanceKm * 0.94;
    events.push({ km, traffic: random() < 0.5 ? 'sheep' : 'cattle', side: 'left', following: false, reverse: 'neither', metres: 19 });
  }
  return events.sort((a, b) => a.km - b.km);
}

export function passingInstruction(e: Encounter) {
  if (livestock(e)) return 'Warten, bis die Straße frei ist. Hupen kostet Laune.';
  const stop = e.side === 'left' ? 'Links in die Bucht fahren und warten.' : 'Links gegenüber der rechten Bucht halten.';
  if (e.following) return 'Pkw von hinten · Links in die Bucht fahren und überholen lassen.';
  const lead = e.reverse === 'traffic' ? ' setzt zurück. ' : e.reverse === 'rig' ? ' wartet. ' : ' kommt entgegen. ';
  return trafficName[e.traffic] + lead + (e.reverse === 'rig'
    ? e.metres + ' m zurück · ' + (e.side === 'left' ? 'links hinein.' : 'gegenüber halten.') : stop);
}

export class PassingTraffic {
  x = 0;
  y = 0;
  phase: 'approach' | 'reverse' | 'waiting' | 'passing' | 'clear' = 'approach';
  private idle = 0;
  private delay = 0;
  private lastY = 0;
  private parked = 0;
  constructor(readonly event: Encounter, yard: Yard, readonly interactive: boolean) {
    const { side, reverse, metres, following } = event;
    yard.reverse = reverse === 'rig';
    yard.start.x = side === 'right' ? -10 : -6;
    yard.start.y = metres * PX_M * (yard.reverse ? -1 : 1) + (reverse === 'traffic' ? 145 : 0);
    if (side === 'right') Object.assign(yard.target, { x: -30, w: 40 });
    this.lastY = yard.start.y;
    this.y = following ? yard.start.y + 155 : reverse === 'traffic' ? metres * PX_M :
      yard.reverse ? yard.start.y - 150 : -196;
    this.x = livestock(event) ? 0 : following ? -4 : 9;
    if (reverse === 'traffic') this.phase = 'reverse';
  }

  get obstacle() {
    const large = this.event.traffic === 'motorhome' || this.event.traffic === 'tractor';
    const h = large ? 62 : 46;
    return { x: this.x - 15, y: this.y - h / 2, w: 30, h };
  }

  action(log: ManoeuvreLog) {
    if (livestock(this.event)) {
      if (this.phase !== 'approach' || log.horn) return;
      log.horn = true;
      log.stress += 2;
      this.delay = 5;
    } else if (!log.waved && (this.phase === 'passing' || this.phase === 'clear') && !log.blocked) {
      log.waved = true;
      log.stress--;
    }
  }

  // During a pass the rig stays stopped. Only release the controls after the tail clears.
  tick(dt: number, pose: RigPose, log: ManoeuvreLog, throttle: number) {
    const { event } = this;
    if (livestock(event)) {
      this.delay += dt;
      if (this.delay >= 5) {
        this.phase = 'passing';
        this.x += dt * 32;
      }
      if (this.x >= 90) this.phase = 'clear';
      return 'hold';
    }
    if (this.phase === 'clear') {
      this.parked += dt;
      if (this.parked > 8) this.block(log);
      return !this.interactive || throttle > 0 || this.parked > 8 ? 'leave' : 'hold';
    }
    if (this.phase === 'passing') {
      const turn = Math.max(0, Math.min(1, (172 - Math.abs(this.y)) / 68));
      this.x = 9 + (event.side === 'right' ? 29 : 3) * turn;
      this.y += dt * (event.following ? -120 : 120);
      if (event.following ? this.y < -175 : this.y > 175) this.phase = 'clear';
      return 'hold';
    }
    if (Math.abs(this.lastY - pose.y) > 8) {
      this.lastY = pose.y;
      this.idle = 0;
    } else this.idle += dt;
    if (this.idle > 20 || (event.reverse === 'rig' ? pose.y > 55 : pose.y < -65)) this.block(log);
    if (this.phase === 'reverse') {
      this.y = Math.max(-145, this.y - dt * 105);
      if (this.y <= -145) this.phase = 'waiting';
    } else if (event.following) {
      this.y = Math.max(145, pose.y + 135, this.y - dt * 105);
      if (this.y <= 175 && pose.y <= 40) this.phase = 'waiting';
    } else {
      this.y = Math.min(-145, pose.y - 96, this.y + dt * 72);
      if (this.y >= -160 && pose.y >= -60) this.phase = 'waiting';
    }
    return 'drive';
  }

  private block(log: ManoeuvreLog) {
    if (log.blocked) return;
    log.blocked = true;
    log.stress += log.guided ? 1 : 2;
    log.extraSeconds += 60;
  }

  release() {
    this.phase = 'passing';
    this.x = this.event.following ? 10 : 9;
  }
}

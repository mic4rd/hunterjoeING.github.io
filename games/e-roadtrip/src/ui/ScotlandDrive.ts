import { CARAVANS } from '../data/caravans';
import type { DriveMode } from '../data/driveModes';
import { getVehicleById } from '../data/vehicles';
import { pressTouchPointer, releaseTouchPointer, resetTouchInput, type TouchControlKey } from '../phaser/GameBridge';
import type { RoadStep, RoadView } from '../phaser/ScotlandRoad';
import { livestock, passingInstruction, trafficName } from '../sim/SingleTrack';
import { SoundFX } from '../phaser/SoundFX';
import { TrailerRig } from '../phaser/TrailerRig';
import { crossingSignal } from '../sim/CrossingRisk';
import { DEG, forwardOnly, gradeManoeuvre } from '../sim/Manoeuvres';
import type { ScotlandResult } from '../sim/ScotlandTour';
import { tourClock } from '../sim/TourDays';
import type { TourAction, TourStep } from '../sim/TourDrive';
import type { TourSession } from '../sim/TourSession';
import { criticalTrailerAngle } from '../sim/TrailerKinematics';
import { cardContent, roadControls, roadTitle, YARDS } from './TourCards';
import { decimal, scotlandMoney } from './ScotlandSummary';

const KEYS: Record<string, TouchControlKey> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right'
};
const speeds = [2.8, 11, 28];
const buttons = (reverse: boolean) => `<div class="l4-pads">${['left', 'right', 'down', 'up'].map((key, i) =>
  `<button data-pad="${key}" aria-label="${['Links', 'Rechts', 'Rückwärts', 'Vorwärts'][i]}" ${!reverse && i === 2 ? 'disabled' : ''}>${'◀▶▼▲'[i]}</button>`).join('')}</div>`;

interface Host {
  road: (view: RoadView) => void;
  yard: (rig: TrailerRig) => void;
  exit: (result?: ScotlandResult) => void;
}
export class ScotlandDrive {
  private head = document.createElement('div');
  private foot = document.createElement('div');
  private overlay = document.createElement('div');
  private listeners = new AbortController();
  private rig?: TrailerRig;
  private road?: RoadView;
  private assisted = false;
  private elapsed = 0;
  private rate = 0;
  private frame = 0;
  private last = 0;
  private paused = false;
  private graded = false;
  private van = CARAVANS.find(v => v.id === this.session.plan.caravanId)!;
  private vehicle = getVehicleById(this.session.plan.vehicleId);

  constructor(private session: TourSession, panel: HTMLElement, private host: Host) {
    this.head.className = 'l4-dashboard';
    this.foot.className = 'l4-dashboard l4-controls';
    this.overlay.className = 'l4-overlay';
    panel.append(this.head, this.foot, this.overlay);
    const { signal } = this.listeners;
    for (const root of [this.head, this.foot, this.overlay]) {
      root.addEventListener('click', e => this.act((e.target as HTMLElement).closest('button')?.dataset.action), { signal });
    }
    this.foot.addEventListener('pointerdown', e => {
      const pad = (e.target as HTMLElement).closest('button');
      if (!pad || !pad.dataset.pad || pad.disabled || this.paused) return;
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      pressTouchPointer(e.pointerId, pad.dataset.pad as TouchControlKey);
    }, { signal });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.foot.addEventListener(event, e => releaseTouchPointer(e.pointerId), { signal });
    window.addEventListener('keydown', e => {
      if (this.paused || !this.rig || this.graded || e.ctrlKey || e.altKey || e.metaKey) return;
      if (KEYS[e.code]) {
        e.preventDefault();
        if (!e.repeat) pressTouchPointer(-1 - Object.keys(KEYS).indexOf(e.code), KEYS[e.code]);
      }
      if (e.code === 'KeyH' && !e.repeat) this.act('traffic');
      if (e.code === 'KeyG' && !e.repeat) this.act('look');
    }, { signal });
    window.addEventListener('keyup', e => {
      if (KEYS[e.code]) releaseTouchPointer(-1 - Object.keys(KEYS).indexOf(e.code));
    }, { signal });
    window.addEventListener('blur', resetTouchInput, { signal });
    document.addEventListener('visibilitychange', resetTouchInput, { signal });
    this.render();
    this.frame = requestAnimationFrame(this.tick);
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    resetTouchInput();
    this.foot.inert = this.overlay.inert = paused;
    this.head.classList.toggle('l4-paused', paused);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.listeners.abort();
    resetTouchInput();
    for (const el of [this.head, this.foot, this.overlay]) el.remove();
  }

  private advance(action?: TourAction) {
    if (this.session.practice) return this.host.exit();
    this.session.advance(action);
    if (this.session.result) this.host.exit(this.session.result);
    else this.render();
  }

  private act(action?: string) {
    if (!action || this.paused) return;
    const s = this.session.step!;
    const rig = this.rig;
    if (action === 'exit') this.host.exit();
    else if (action === 'next' || action === 'reroute') this.advance({ reroute: action === 'reroute' });
    else if (s.type === 'drive') {
      if (action === 'speed') {
        this.rate = (this.rate + 1) % speeds.length;
        this.foot.querySelector('[data-action=speed]')!.textContent = 'Zeitraffer ' + [1, 5, 15][this.rate] + '×';
      } else if (action === 'skip') this.advance();
      else if (s.comparison && ['fast', 'calm'].includes(action) && action !== s.mode) {
        this.advance({ km: this.elapsed * s.forecast.speedKmh / 60, mode: action as DriveMode });
      }
    } else if (rig) {
      if (action === 'traffic' && rig.traffic) {
        if (livestock(rig.traffic.event) && rig.traffic.phase === 'approach') SoundFX.horn();
        rig.traffic.action(rig.log);
      } else if (action === 'finish') this.advance({ log: rig.log });
      else if (action === 'skip') {
        rig.log.skipped = true;
        this.advance({ log: rig.log });
      } else if (action === 'reset') rig.reset();
      else if (action === 'look') rig.inspect();
      else if (action === 'guide') {
        rig.guide();
        const guide = this.foot.querySelector<HTMLButtonElement>('[data-action=guide]')!;
        guide.setAttribute('aria-pressed', 'true');
        guide.textContent = 'Einweisung aktiv';
      } else if (action === 'assist') {
        this.assisted = rig.assist = !this.assisted;
        this.foot.querySelector('[data-action=assist]')!.setAttribute('aria-pressed', String(this.assisted));
      }
    }
  }

  private render() {
    const s = this.session.step!;
    this.elapsed = 0;
    this.graded = false;
    this.rig = undefined;
    resetTouchInput();
    this.overlay.hidden = true;
    this.overlay.innerHTML = '';
    this.head.innerHTML = `<div class="l4-line"><b>Tag ${s.day + 1}</b><strong id="l4-live"></strong>
      <button data-action="exit">Planer</button></div><div class="l4-instruction"></div><div id="l4-info"></div>`;
    const instruction = this.head.querySelector<HTMLElement>('.l4-instruction')!;
    this.foot.hidden = false;
    if (s.type === 'drive') {
      instruction.innerHTML = '<b>' + roadTitle(s) + '</b> · ' + s.leg.country + (s.leg.country === 'UK' ? ' · links' : '')
        + (s.rain ? ' · Regen' : '') + (s.wind ? ' · Gegenwind' : '');
      this.foot.innerHTML = roadControls(s) + `<div class="l4-line"><button data-action="speed">Zeitraffer ${[1, 5, 15][this.rate]}×</button>
        <b id="l4-km"></b><button data-action="skip">Vorspulen ▸▸</button></div>`;
      if (this.road && this.road.step.leg.id === s.leg.id) this.road.step = s;
      else {
        this.road = { step: s, van: this.van, vehicleId: this.vehicle.id };
        this.host.road(this.road);
      }
      this.updateRoad(s);
    } else if (s.type === 'yard') {
      this.road = undefined;
      this.rig = new TrailerRig(s.kind, this.van, this.session.practice ? 3 : s.day, s);
      this.rig.assist = this.assisted && !forwardOnly(s.kind) && s.kind !== 'couple';
      const [title, hint] = YARDS[s.kind];
      const animal = s.encounter && livestock(s.encounter);
      instruction.innerHTML = s.encounter ? '<b>Single-Track' + (animal ? ' · ' + trafficName[s.encounter.traffic] : '') +
        '</b> · ' + passingInstruction(s.encounter) : '<b>' + (this.session.practice ? 'Übung · ' : '') + title + '</b> · ' + hint;
      this.foot.innerHTML = animal ? '<b>Warten · +3 min</b><button data-action="traffic">H · Hupen · +1 min · +2 Stress</button>' :
        `<div class="l4-line l4-tools"><button data-action="look" title="Aussteigen und schauen">G · Schauen +20 s</button>
        <button data-action="guide" aria-pressed="false">Hilfe +1 min</button>
        ${forwardOnly(s.kind) || s.kind === 'couple' ? '' : `<button data-action="assist" aria-pressed="${this.assisted}">Assistent</button>`}
        <button data-action="reset">Neu</button></div>
        ${buttons(!forwardOnly(s.kind))}
        <div class="l4-line">${s.encounter ? '<button data-action="traffic" disabled>H · Grüßen</button>' : '<span class="l4-keys">Pfeile / WASD · Loslassen bremst</span>'}
        <button data-action="skip">${this.session.practice ? 'Übung beenden' : 'Einparkservice · +2 Stress'}</button></div>`;
      this.host.yard(this.rig);
      this.updateRig(s, this.rig);
    } else {
      this.foot.hidden = true;
      this.overlay.innerHTML = cardContent(s);
      this.overlay.hidden = false;
      this.overlay.scrollTop = 0;
      this.live(s.time, s.soc, s.stress);
    }
  }

  private live(time: number, soc: number, stress: number) {
    const s = this.session.step!;
    const mood = stress < 30 ? '🙂' : stress < 65 ? '😐' : '😟';
    const field = this.head.querySelector('#l4-live')!;
    const text = tourClock(time) + ' · ⚡ ' + Math.round(soc) + '% · ' + mood + ' ' + Math.round(stress) + ' · ' + scotlandMoney(s.budget);
    if (field.textContent !== text) field.textContent = text;
  }

  private updateRoad(s: RoadStep) {
    const km = this.elapsed * s.forecast.speedKmh / 60;
    const time = s.time + this.elapsed;
    if (this.road) this.road.minute = time;
    this.live(time, s.soc - km * s.forecast.consumption / this.vehicle.batteryKwh, Math.min(100, s.stress + s.stressRate * this.elapsed));
    this.foot.querySelector('#l4-km')!.textContent = Math.ceil(s.leg.distanceKm - s.km - km) + ' km';
    const info = this.head.querySelector<HTMLElement>('#l4-info')!;
    const check = s.checkIn;
    if (s.upcoming && s.length - km < 6) {
      const next = s.upcoming;
      info.textContent = (next.following ? 'Pkw von hinten' : trafficName[next.traffic] +
        (livestock(next) ? ' auf der Fahrbahn' : ' im Gegenverkehr')) + ' · in ' + Math.ceil(s.length - km) + ' km';
    } else if (check) {
      const buffer = Math.floor(check.deadline - check.eta);
      info.className = 'l4-' + crossingSignal(buffer);
      info.textContent = '● Check-in ' + tourClock(check.deadline) + ' · noch ' + Math.max(0, Math.ceil(check.deadline - time))
        + ' min · Puffer ' + buffer + ' min';
    } else info.textContent = s.forecast.speedKmh + ' km/h · ' + (s.forecast.charges[0] ?
      'Laden in ' + Math.ceil(s.forecast.charges[0].km - km) + ' km' : 'Ankunft ' + tourClock(s.time + s.forecast.totalMinutes));
  }

  private updateRig(s: Extract<TourStep, { type: 'yard' }>, rig: TrailerRig) {
    const { log, pose } = rig;
    const time = s.time + (log.seconds + log.extraSeconds) / 60;
    this.live(time, s.soc, Math.min(100, s.stress + log.stress));
    const angle = Math.abs(pose.angle) / DEG;
    const hidden = s.kind === 'couple' || this.van.brand === 'Kip' && angle < 10;
    const info = this.head.querySelector<HTMLElement>('#l4-info')!;
    const critical = criticalTrailerAngle(this.van.hitchToAxleM) / DEG;
    info.className = angle >= critical - 1 ? 'l4-red' : angle > critical * 0.68 ? 'l4-yellow' : '';
    info.textContent = (hidden ? '' : 'Knick ' + Math.round(angle) + '° · ') + log.moves + ' Züge · ' +
      (angle >= critical && !rig.locked ? 'Kipppunkt · vorziehen!' : rig.guidance()) +
      (s.deadline ? ' · Frist ' + tourClock(s.deadline) + ' · ' + Math.ceil(s.deadline - time) + ' min' : '');
    if (s.deadline) info.className = 'l4-' + crossingSignal(s.deadline - time);
    if (rig.traffic) {
      const { phase, event } = rig.traffic;
      const action = this.foot.querySelector<HTMLButtonElement>('[data-action=traffic]')!;
      if (livestock(event)) {
        info.textContent = rig.guidance();
        action.disabled = phase !== 'approach';
      } else {
        action.disabled = log.waved || log.blocked || phase !== 'passing' && phase !== 'clear';
        if (log.waved) action.textContent = 'Gegrüßt · −1';
      }
    }
    if (rig.done && !this.graded) {
      this.graded = true;
      resetTouchInput();
      if (s.encounter && livestock(s.encounter)) {
        this.foot.innerHTML = '<strong>Straße frei · ' + (log.horn ? '+1 min · +2 Stress' : '+3 min') +
          '</strong><button data-action="finish" class="l4-primary">Weiter</button>';
        return;
      }
      const grade = gradeManoeuvre(log, this.van, s.paid, s.kind);
      this.foot.innerHTML = `<strong>${grade.label}</strong>
        <span>${decimal(grade.stress)} Stress · ${scotlandMoney(grade.eur)} Kaution · ${log.damage} Schadenspunkte</span>
        <button data-action="finish" class="l4-primary">Weiter</button>`;
    }
  }

  private tick = (now: number) => {
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now;
    this.frame = requestAnimationFrame(this.tick);
    if (this.paused || document.hidden || this.graded) return;
    const s = this.session.step!;
    if (s.type === 'drive') {
      this.elapsed += dt * speeds[this.rate];
      if (this.elapsed * s.forecast.speedKmh / 60 >= s.length) this.advance();
      else this.updateRoad(s);
    } else if (s.type === 'yard' && this.rig) this.updateRig(s, this.rig);
  };
}

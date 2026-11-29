import type { HighwayEdge } from '../types';
import { getEdgeWaypoints, getPointAlongEdge } from '../phaser/MapLayout';
import { SoundFX } from '../phaser/SoundFX';
import type { cockpitReadoutLayout } from '../phaser/AutobahnCockpit';
import { snapSpeedKmh } from '../sim/RoutePlanner';
import { UNPLANNED_TOILET_STOP } from '../sim/PauseEffects';
import { speedSignHtml, speedSignLabel } from './speedSign';
import type { HighwayDisplay } from './HighwayDisplay';

export function renderStageComputer(
  edge: HighwayEdge,
  progress: number,
  reverse: boolean,
  tollsEur: number,
  pauseCostEur: number
): string {
  const pts = getEdgeWaypoints(edge, reverse);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  pts.forEach(p => {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  });
  const w = 210;
  const h = 96;
  const pad = 10;
  const sx = Math.max(1, maxX - minX);
  const sy = Math.max(1, maxY - minY);
  const scale = Math.min((w - pad * 2) / sx, (h - pad * 2) / sy);
  const ox = (w - sx * scale) / 2;
  const oy = (h - sy * scale) / 2;
  const project = (p: { x: number; y: number }) => ({ x: ox + (p.x - minX) * scale, y: oy + (p.y - minY) * scale });
  const mapped = pts.map(project);
  const d = mapped.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const dot = project(getPointAlongEdge(edge, progress, reverse));
  return `
    ${edge.tollEur > 0 || tollsEur > 0 ? `<div class="trip-road">Maut bisher ${tollsEur.toFixed(2)} € · Etappe ${edge.tollEur.toFixed(2)} €</div>` : ''}
    ${pauseCostEur > 0 ? `<div class="trip-road">Pausen bisher ${pauseCostEur.toFixed(2)} €</div>` : ''}
    <svg viewBox="0 0 ${w} ${h}" class="stage-map" aria-hidden="true">
      <path d="${d}" fill="none" stroke="rgba(148,163,184,0.85)" stroke-width="4" stroke-linecap="round" />
      <circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="5.5" fill="#38bdf8" stroke="#f8fafc" stroke-width="2" />
    </svg>
  `;
}

const SPEED_CONTROLS_TIMEOUT_MS = 5000;
const TIME_SCALES = [1, 5, 15];

type Panel = 'speed' | 'stop' | 'nav';

export interface HighwayActions {
  onSpeedChange: (speedKmh: number) => void;
  onTimeScaleChange: (scale: number) => void;
  onForceEarlierStop: () => void;
  onUnplannedToiletStop: () => void;
  onToggleMapPreview: () => void;
  onTailgate: () => void;
  isHighwayInputBlocked?: () => boolean;
}

interface SpeedReadout {
  current: number;
  target: number;
  max: number;
  sign: number;
  cap: string;
}

export class HighwayControls {
  private active = false;
  private laidOut = false;
  private paused = false;
  private overlayOpen = false;
  private panel?: Panel;
  private speedTimer?: number;
  private speed?: SpeedReadout;
  private timeScale = 5;

  constructor(private readonly root: HTMLElement, private readonly actions: HighwayActions) {
    root.innerHTML = `
      <div class="highway-a11y" data-field="cockpit-a11y"></div>
      <time class="cockpit-clock" data-field="current-clock" aria-hidden="true"></time>
      <div class="cockpit-readouts">
        <button type="button" id="cockpit-stop" aria-controls="cockpit-stop-panel cockpit-nav-panel" aria-expanded="false">
          <span class="cockpit-caption">Nächster Halt</span>
          <strong class="cockpit-stop-name"><span data-field="next-icon" aria-hidden="true"></span> <span data-field="next-stop"></span></strong>
          <span class="cockpit-reach" data-field="next-status"></span>
          <span class="cockpit-arrival"><span data-field="arrival-distance"></span><time data-field="arrival-clock"></time></span>
        </button>
        <button type="button" id="cockpit-speed" aria-controls="cockpit-speed-panel" aria-expanded="false" aria-describedby="cockpit-tempo-cap">
          <span class="cockpit-caption">Tempo <small>km/h</small></span>
          <span class="cockpit-speed-reading"><strong data-field="speed"></strong><span data-field="speed-sign"></span></span>
        </button>
        <button type="button" id="cockpit-scale">
          <span class="cockpit-caption">Zeitraffer</span>
          <strong data-field="time-scale"></strong>
        </button>
        <small id="cockpit-tempo-cap" class="cockpit-tempo-cap" data-field="tempo-cap"></small>
      </div>
      <div class="cockpit-popovers">
        <div id="cockpit-stop-panel" aria-label="Nächster Halt" role="group" hidden>
          <button type="button" id="btn-peek-map" aria-haspopup="dialog">Reiseplan</button>
          <button type="button" id="btn-navi" aria-controls="cockpit-nav-panel">Navi</button>
          <button type="button" id="btn-force-stop">Früher laden</button>
          <button type="button" id="btn-wc-stop">WC Stop <small>+${UNPLANNED_TOILET_STOP.minutes} min, −${UNPLANNED_TOILET_STOP.socCostPct} % SoC</small></button>
        </div>
        <div id="cockpit-nav-panel" aria-labelledby="cockpit-nav-title" role="region" hidden>
          <div class="cockpit-nav-heading">
            <strong id="cockpit-nav-title">Navi</strong>
            <button type="button" id="btn-close-navi" aria-label="Navi schließen">✕</button>
          </div>
          <div class="highway-nav">
            <strong data-field="nav-summary"></strong>
            <ol class="trip-segments" data-field="nav-segments" aria-label="Verbleibende Etappen" tabindex="0"></ol>
            <div id="er-trip-computer"></div>
          </div>
        </div>
        <div id="cockpit-speed-panel" aria-label="Zieltempo einstellen" role="group" hidden>
          <button type="button" id="btn-slower" aria-label="Zieltempo um 5 km/h senken">−5</button>
          <span class="cockpit-target" data-field="target-speed" aria-live="polite"></span>
          <button type="button" id="btn-faster" aria-label="Zieltempo um 5 km/h erhöhen">+5</button>
        </div>
        <button type="button" id="btn-tailgate" hidden>Lichthupe</button>
      </div>`;

    this.bind('cockpit-stop', () => this.showPanel(this.panel === 'stop' || this.panel === 'nav' ? undefined : 'stop', true));
    this.bind('cockpit-speed', () => this.showPanel(this.panel === 'speed' ? undefined : 'speed', true));
    this.bind('cockpit-scale', () => this.actions.onTimeScaleChange(TIME_SCALES[(TIME_SCALES.indexOf(this.timeScale) + 1) % TIME_SCALES.length]));
    this.bind('btn-slower', () => this.adjustSpeed(-5));
    this.bind('btn-faster', () => this.adjustSpeed(5));
    this.bind('btn-navi', () => this.showPanel('nav', true));
    this.bind('btn-close-navi', () => this.showPanel(undefined, true));
    this.bind('btn-peek-map', () => this.runStopAction(() => this.actions.onToggleMapPreview()));
    this.bind('btn-force-stop', () => this.runStopAction(() => this.actions.onForceEarlierStop()));
    this.bind('btn-wc-stop', () => this.runStopAction(() => this.actions.onUnplannedToiletStop()));
    this.bind('btn-tailgate', () => this.actions.onTailgate());

    document.addEventListener('pointerdown', event => {
      if (!this.panel) return;
      const target = event.target as HTMLElement | null;
      if (!target?.closest?.(`#cockpit-${this.panel}-panel, #${this.triggerId(this.panel)}`)) this.showPanel();
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.repeat || !this.panel || !this.canInteract()) return;
      this.showPanel(undefined, true);
      event.preventDefault();
    });
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.laidOut = false;
    this.showPanel();
    this.syncAvailability();
  }

  public setLayout(layout: ReturnType<typeof cockpitReadoutLayout>): void {
    const values = {
      'panel-left': layout.screen.x, 'panel-width': layout.screen.width, 'dash-height': layout.dashHeight,
      'readouts-bottom': layout.dashHeight - layout.top - layout.hitHeight, 'readouts-height': layout.hitHeight,
      'clock-left': layout.left, 'clock-bottom': layout.dashHeight - layout.bottom,
      'stop-x': layout.stopX, 'gap': layout.gap,
      'stop-width': layout.stopWidth, 'speed-width': layout.speedWidth, 'scale-width': layout.scaleWidth
    };
    for (const [key, px] of Object.entries(values)) this.root.style.setProperty(`--cockpit-${key}`, `${px}px`);
    this.laidOut = true;
    this.syncAvailability();
  }

  public setAvailability(paused: boolean, overlayOpen: boolean): void {
    if (this.paused === paused && this.overlayOpen === overlayOpen) return;
    this.paused = paused;
    this.overlayOpen = overlayOpen;
    if (paused || overlayOpen) this.showPanel();
    this.syncAvailability();
  }

  public update(display: HighwayDisplay, speed: SpeedReadout, timeScale: number, tailgateReady: boolean): void {
    this.speed = speed;
    this.timeScale = timeScale;

    const sign = speedSignLabel(speed.sign);
    this.setText('next-icon', display.nextStopIcon);
    this.setText('next-stop', display.nextStop);
    this.setText('next-status', display.nextStatus);
    this.setText('arrival-distance', `${display.distanceToNextKm}km • `);
    this.setText('arrival-clock', display.arrivalClock);
    this.setText('current-clock', display.currentClock);
    this.field('next-status').classList.toggle('unreachable', !display.reachesNext);
    this.setText('speed', String(speed.current));
    this.setText('tempo-cap', speed.cap);
    this.setHtml('speed-sign', speedSignHtml(speed.sign));
    this.setText('time-scale', display.timeScale);
    this.setText('target-speed', `Ziel ${speed.target} km/h`);
    this.field('target-speed').classList.toggle('over-limit', speed.sign > 0 && speed.target > speed.sign);
    const nextStopLabel = `Nächster Halt: ${display.nextStop}, ${display.nextStatus}, ${display.distanceToNextKm} Kilometer, ${display.arrivalClock} Uhr`;
    this.setText('cockpit-a11y', `Akku ${display.socText}. Aktuelle Uhrzeit ${display.currentClock} Uhr. ${nextStopLabel}. Ist-Tempo ${speed.current} km/h. ${sign}. Zeitraffer ${display.timeScale}.${display.needs ? ' ' + display.needs : ''}`);

    this.setLabel('cockpit-stop', nextStopLabel);
    this.setLabel('cockpit-speed', `Ist-Tempo ${speed.current} km/h. ${sign}. Zieltempo einstellen`);
    this.setLabel('cockpit-scale', `Zeitraffer ${display.timeScale}. Zeitraffer wechseln`);
    this.button('btn-tailgate').hidden = !tailgateReady;
  }

  public updateNav(summary: string, segments: string, map: string): void {
    this.setText('nav-summary', summary);
    this.setHtml('nav-segments', segments);
    const computer = this.root.querySelector('#er-trip-computer')!;
    if (computer.innerHTML !== map) computer.innerHTML = map;
  }

  private syncAvailability(): void {
    this.root.hidden = !this.active || !this.laidOut || this.overlayOpen;
    this.root.inert = this.root.hidden || this.paused;
  }

  private canInteract(): boolean {
    return !this.root.hidden && !this.root.inert && !this.actions.isHighwayInputBlocked?.();
  }

  private bind(id: string, action: () => void): void {
    const button = this.button(id);
    button.addEventListener('click', () => {
      if (!this.canInteract() || button.closest('[hidden]')) return;
      SoundFX.click();
      action();
    });
  }

  private adjustSpeed(delta: number): void {
    if (this.panel !== 'speed' || !this.speed) return;
    this.actions.onSpeedChange(snapSpeedKmh(this.speed.target + delta, this.speed.max));
    this.restartSpeedTimer();
  }

  private restartSpeedTimer(): void {
    window.clearTimeout(this.speedTimer);
    const panel = this.root.querySelector('#cockpit-speed-panel')!;
    this.speedTimer = window.setTimeout(() => {
      this.showPanel(undefined, panel.contains(document.activeElement));
    }, SPEED_CONTROLS_TIMEOUT_MS);
  }

  private runStopAction(action: () => void): void {
    this.showPanel(undefined, true);
    action();
  }

  private triggerId(panel: Panel): string {
    return panel === 'speed' ? 'cockpit-speed' : 'cockpit-stop';
  }

  private showPanel(panel?: Panel, moveFocus = false): void {
    if (this.panel === panel) return;
    const previous = this.panel;
    this.panel = panel;
    window.clearTimeout(this.speedTimer);
    this.speedTimer = undefined;
    for (const id of ['speed', 'stop', 'nav'] as const) {
      this.root.querySelector<HTMLElement>(`#cockpit-${id}-panel`)!.hidden = panel !== id;
    }
    this.button('cockpit-stop').setAttribute('aria-expanded', String(panel === 'stop' || panel === 'nav'));
    this.button('cockpit-speed').setAttribute('aria-expanded', String(panel === 'speed'));
    if (panel === 'speed') this.restartSpeedTimer();
    if (moveFocus) {
      const focus = panel === 'speed' ? 'btn-slower' : panel === 'stop' ? 'btn-peek-map' : panel === 'nav' ? 'btn-close-navi' :
        this.triggerId(previous!);
      this.button(focus).focus({ preventScroll: true });
    }
  }

  private button(id: string): HTMLButtonElement {
    return this.root.querySelector<HTMLButtonElement>(`#${id}`)!;
  }

  private field(name: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`[data-field="${name}"]`)!;
  }

  private setLabel(id: string, label: string): void {
    const button = this.button(id);
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
  }

  private setText(name: string, text: string): void {
    const node = this.field(name);
    if (node.textContent !== text) node.textContent = text;
  }

  private setHtml(name: string, html: string): void {
    const node = this.field(name);
    if (node.innerHTML !== html) node.innerHTML = html;
  }
}

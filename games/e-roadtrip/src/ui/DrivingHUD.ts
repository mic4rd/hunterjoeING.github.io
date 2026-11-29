import { LevelConfig, RunState } from '../types';
import { getEdgeById } from '../data/europeMap';
import { getVehicleById } from '../data/vehicles';
import { alpineLeg } from '../sim/AlpineDriving';
import { REGEN_MODES } from '../sim/AlpineDescent';
import { buildRemainingRoute } from '../sim/RouteNavigation';
import { getActiveRouteLegs, highwaySection, predictLiveTripSoc, snapSpeedKmh } from '../sim/RoutePlanner';
import { StopSkipCard } from './StopSkipCard';
import { renderHighwayControls, renderStageComputer } from './HighwayControls';
import { highwayDisplay, type HighwayDisplay } from './HighwayDisplay';
import { speedSignHtml } from './speedSign';
import { displayLiveSoc } from './TripDisplay';
import {
  TouchControlKey,
  isTouchKeyHeld,
  pressTouchPointer,
  releaseAllTouchPointers,
  releaseTouchPointer
} from '../phaser/GameBridge';
import { SoundFX } from '../phaser/SoundFX';

export interface DrivingHUDCallbacks {
  onHighwayDisplay?: (display: HighwayDisplay) => void;
  onSpeedChange: (speedKmh: number) => void;
  onTimeScaleChange: (scale: number) => void;
  onForceEarlierStop: () => void;
  onStopSkipDecision: (key: string, action: 'skip' | 'undo') => void;
  onUnplannedToiletStop: () => void;
  onToggleMapPreview: () => void;
  onTailgate: () => void;
}

export class DrivingHUD {
  private hudEl: HTMLElement;
  private touchEl: HTMLElement;
  private cb: DrivingHUDCallbacks;
  private mode: 'hidden' | 'autobahn' | 'city' = 'hidden';
  private forceTouchVisible = false;
  private shellKey = '';
  private replanFeedback = '';
  private readonly compactSoc = document.getElementById?.('er-compact-soc');
  private readonly compactGuide = document.getElementById?.('er-compact-guide');
  private readonly compactDistance = document.getElementById?.('er-compact-distance');
  private replanFeedbackTimer?: number;
  private stopSkipCard?: StopSkipCard;

  constructor(hudEl: HTMLElement, touchEl: HTMLElement, cb: DrivingHUDCallbacks) {
    this.hudEl = hudEl;
    this.touchEl = touchEl;
    this.cb = cb;

    try {
      this.forceTouchVisible =
        window.matchMedia('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    } catch (_) {
      this.forceTouchVisible = false;
    }
    this.hudEl.classList.toggle('touch-device', this.forceTouchVisible);
    this.renderTouchControls();
    this.hudEl.addEventListener('pointerdown', ev => this.onHudPointer(ev));
    this.hudEl.addEventListener('click', ev => {
      if (ev.detail === 0) this.onHudPointer(ev);
    });
    this.hudEl.addEventListener('input', ev => {
      const target = ev.target as HTMLInputElement | null;
      if (!target || !target.classList.contains('dhud-speed-slider')) return;
      const snapped = snapSpeedKmh(Number(target.value), Number(target.max), Number(target.min));
      if (target.value !== String(snapped)) target.value = String(snapped);
      this.cb.onSpeedChange(snapped);
    });
  }

  private onHudPointer(ev: Event): void {
    const target = ev.target as HTMLElement | null;
    const btn = target?.closest('button');
    if (!btn || btn.hasAttribute('data-stop-action') || !this.hudEl.contains(btn)) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (btn.hasAttribute('disabled')) return;
    const spd = btn.getAttribute('data-spd');
    const scale = btn.getAttribute('data-scale');
    if (spd) {
      SoundFX.click();
      this.cb.onSpeedChange(Number(spd));
    } else if (scale) {
      SoundFX.click();
      this.cb.onTimeScaleChange(Number(scale));
    } else if (btn.id === 'btn-force-stop') {
      SoundFX.click();
      this.cb.onForceEarlierStop();
    } else if (btn.id === 'btn-wc-stop') {
      SoundFX.click();
      this.cb.onUnplannedToiletStop();
    } else if (btn.id === 'btn-peek-map') {
      SoundFX.click();
      this.cb.onToggleMapPreview();
    } else if (btn.id === 'btn-tailgate') {
      SoundFX.click();
      this.cb.onTailgate();
    }
  }

  public isTouchVisible(): boolean {
    return this.forceTouchVisible;
  }

  public clearTouchStates(): void {
    releaseAllTouchPointers();
    this.paintTouchPads();
  }

  public showReplanFeedback(message: string): void {
    window.clearTimeout(this.replanFeedbackTimer);
    this.replanFeedback = message;
    this.setText('replan-feedback', message);
    this.replanFeedbackTimer = window.setTimeout(() => {
      this.replanFeedback = '';
      this.setText('replan-feedback', '');
    }, 7000);
  }

  public setMode(mode: 'hidden' | 'autobahn' | 'city'): void {
    this.mode = mode;
    this.hudEl.classList.toggle('city-hud', mode === 'city');
    this.setPaused(false);
    if (mode === 'hidden') {
      window.clearTimeout(this.replanFeedbackTimer);
      this.replanFeedback = '';
      this.shellKey = '';
    }
    this.hudEl.classList.toggle('hidden', mode === 'hidden');
    if (mode !== 'city') {
      this.clearTouchStates();
    }
    this.updateTouchVisibility();
  }

  public setPaused(paused: boolean): void {
    this.hudEl.inert = paused;
    this.touchEl.inert = paused;
    if (paused) this.clearTouchStates();
  }

  public updateCityGuidance(text: string): void {
    if (this.mode !== 'city') return;
    this.setText('route', text);
    this.setCompactGuide(text);
  }

  private setCompactGuide(text: string): void {
    if (!this.compactGuide || !this.compactDistance || this.compactGuide.title === text) return;
    const distance = text.match(/ · (\d+ k?m)$/);
    this.compactGuide.textContent = distance ? text.slice(0, distance.index) : text;
    this.compactDistance.textContent = distance ? distance[1] : '';
    this.compactGuide.title = text;
  }

  public toggleTouchOverlay(): boolean {
    this.forceTouchVisible = !this.forceTouchVisible;
    if (!this.forceTouchVisible) this.clearTouchStates();
    this.updateTouchVisibility();
    return this.forceTouchVisible;
  }

  private updateTouchVisibility(): void {
    const showTouch = this.mode === 'city' && this.forceTouchVisible;
    this.touchEl.classList.toggle('hidden', !showTouch);
    this.hudEl.classList.toggle('touch-active', this.forceTouchVisible);
  }

  public update(level: LevelConfig, run: RunState, timeScale: number, citySubtitle?: string): void {
    if (this.mode === 'hidden') return;
    const activeLegs = getActiveRouteLegs(level, run.plan);
    const leg = activeLegs[run.currentLegIndex] || activeLegs[0];
    const edge = getEdgeById(leg.edgeId);
    const vehicle = getVehicleById(run.plan.vehicleId);
    const pred = predictLiveTripSoc(level, run);

    const sliderMax = snapSpeedKmh(vehicle.maxSpeedKmh, vehicle.maxSpeedKmh);
    const signLimit = run.highwaySignLegIndex === run.currentLegIndex && run.highwaySignKmh !== undefined
      ? run.highwaySignKmh
      : highwaySection(edge, !!leg.reverse, run.legProgressKm, run.activeWeather, run.countryLimitKmh).signKmh;
    const onPass = this.mode === 'city' && run.alpinePass && !run.alpinePass.complete;
    const shellKey = `${onPass ? 'pass' : this.mode}|${sliderMax}`;
    if (this.shellKey !== shellKey) {
      this.shellKey = shellKey;
      this.hudEl.innerHTML =
        this.mode === 'autobahn' ? renderHighwayControls(sliderMax)
          : `
      <div class="dhud-row">
        <div class="dhud-pill soc" data-pill="soc">🔋 <span data-field="soc"></span></div>
        <div class="dhud-pill"><span data-field="route"></span></div>
      </div>
      <div class="dhud-controls">
        <div class="dhud-city-hint">
          🎮 ${onPass ? 'Passfahrt' : 'Stadtfahrt'}: <b>WASD / Pfeile</b> fahren · <b>Leertaste</b> bremsen · <b>H</b>&nbsp;hupen
          · ${onPass ? 'Gestrichelte Linie zum Überholen beachten!' : 'Ampeln, Radler &amp; Kinder beachten!'}
        </div>
      </div>`;
      const stopCard = this.mode === 'autobahn' ? this.hudEl.querySelector<HTMLElement>('.dhud-stop-card') : null;
      this.stopSkipCard = stopCard ? new StopSkipCard(stopCard, this.cb.onStopSkipDecision) : undefined;
    }
    if (this.mode === 'city') {
      const rangeEstKm = Math.max(0, Math.round(run.socPct * vehicle.batteryKwh / Math.max(10, pred.consumptionKwh100)));
      const compactSoc = `🔋 ${displayLiveSoc(run.socPct)} · ${rangeEstKm} km`;
      if (this.compactSoc && this.compactSoc.textContent !== compactSoc) this.compactSoc.textContent = compactSoc;
      this.setHtml('soc', `<strong>${displayLiveSoc(run.socPct)}</strong> (~${rangeEstKm} km)`);
      this.hudEl.querySelector('[data-pill="soc"]')?.classList.toggle('low', Math.round(run.socPct) < 15);
      if (citySubtitle) this.updateCityGuidance(citySubtitle);
      return;
    }

    const display = highwayDisplay(run, pred, timeScale);
    this.cb.onHighwayDisplay?.(display);
    this.setText('cockpit-a11y', `Akku ${display.socText}. ${display.nextStop} ${display.nextStatus}. Zeitraffer ${display.timeScale}.${display.needs ? ' ' + display.needs : ''}`);
    this.stopSkipCard?.update(level, run);

    const chosen = snapSpeedKmh(
      run.plan.legPlans.find(x => x.legIndex === run.currentLegIndex)?.targetSpeedKmh ?? sliderMax,
      sliderMax
    );
    const overSign = signLimit > 0 && chosen > signLimit;
    const speedSlider = this.hudEl.querySelector('.dhud-speed-slider') as HTMLInputElement | null;
    if (speedSlider) {
      speedSlider.classList.toggle('over-limit', overSign);
      speedSlider.setAttribute('aria-valuetext', `${chosen} km/h`);
      if (document.activeElement !== speedSlider && speedSlider.value !== String(chosen)) {
        speedSlider.value = String(chosen);
      }
    }
    this.setText('replan-feedback', this.replanFeedback);
    this.setHtml('speed-sign', speedSignHtml(signLimit));
    this.setText('tempo', `Ist ${Math.round(run.currentSpeedKmh)} · Ziel ${chosen}`);
    this.setText('road-notice', run.speedCapLabel ?? '');
    const descent = alpineLeg(level.id, edge, leg)?.descent;
    const regen = run.alpineDescent?.legIndex === run.currentLegIndex ? run.alpineDescent : undefined;
    const regenLabel = descent && regen && run.legProgressKm >= descent.startKm && run.legProgressKm <= descent.endKm
      ? `${REGEN_MODES[regen.mode].label} · +${regen.recoveredKwh.toFixed(1)} kWh` : '';
    this.setText('tempo-cap', [run.speedCapLabel, regenLabel].filter(Boolean).join(' · '));
    this.hudEl.querySelectorAll<HTMLButtonElement>('[data-spd]').forEach(btn => {
      const active = chosen === Number(btn.dataset.spd);
      btn.classList.toggle('active', active);
      btn.classList.toggle('over-limit', active && overSign);
    });
    this.hudEl.querySelectorAll<HTMLButtonElement>('[data-scale]').forEach(btn => {
      const active = timeScale === Number(btn.dataset.scale);
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    this.hudEl.querySelector('#btn-tailgate')?.classList.toggle('hidden', !run.tailgateReady);
    const computer = this.hudEl.querySelector('#er-trip-computer');
    if (computer && this.mode === 'autobahn') {
      const route = buildRemainingRoute(level, run);
      this.setText('nav-summary', `${route.destination} · ${Math.round(route.remainingKm)} km · ca. ${Math.ceil(route.etaMinutes)} Min`);
      this.setHtml('nav-segments', route.segments.map(segment => `
        <li${segment.current ? ' aria-current="step"' : ''}>
          <div><b>${segment.highwayName}</b> · ${segment.from} → ${segment.to}</div>
          <span>${Math.round(segment.remainingKm)} km</span>
        </li>`).join(''));
      const progress = Math.max(0, Math.min(1, run.legProgressKm / Math.max(1, edge.distanceKm)));
      computer.innerHTML = renderStageComputer(edge, progress, !!leg.reverse, run.tollsEur, run.pauseCostEur);
    }
  }

  private setText(field: string, text: string): void {
    const el = this.hudEl.querySelector(`[data-field="${field}"]`);
    if (el && el.textContent !== text) el.textContent = text;
  }

  private setHtml(field: string, html: string): void {
    const el = this.hudEl.querySelector(`[data-field="${field}"]`);
    if (el && el.innerHTML !== html) el.innerHTML = html;
  }

  private renderTouchControls(): void {
    if (this.touchEl.dataset.bound === '1') return;
    this.touchEl.dataset.bound = '1';
    this.touchEl.innerHTML = `
      <div class="touch-left">
        <button type="button" class="touch-pad" data-t="left" draggable="false" aria-label="Links lenken">◀</button>
        <button type="button" class="touch-pad" data-t="right" draggable="false" aria-label="Rechts lenken">▶</button>
      </div>
      <div class="touch-right">
        <button type="button" class="touch-pad horn" data-t="horn" draggable="false" aria-label="Hupen">📯</button>
        <button type="button" class="touch-pad stop" data-t="brake" draggable="false" aria-label="Handbremse">🛑</button>
        <button type="button" class="touch-pad brake" data-t="down" draggable="false" aria-label="Rückwärts">▼</button>
        <button type="button" class="touch-pad gas" data-t="up" draggable="false" aria-label="Gas geben">▲</button>
      </div>
    `;

    const root = this.touchEl;
    root.addEventListener('pointerdown', ev => this.onTouchPointerDown(ev as PointerEvent), { capture: true, passive: false });
    root.addEventListener('pointerleave', ev => this.onTouchPointerLeave(ev as PointerEvent), { capture: true });
    root.addEventListener('lostpointercapture', ev => this.onTouchPointerGone(ev as PointerEvent), { capture: true });
    root.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      this.clearTouchStates();
    });
    root.addEventListener('selectstart', ev => ev.preventDefault());
    root.addEventListener('dragstart', ev => ev.preventDefault());
    root.addEventListener('touchstart', ev => ev.preventDefault(), { passive: false });

    const gone = (ev: Event) => this.onTouchPointerGone(ev as PointerEvent);
    window.addEventListener('pointerup', gone, true);
    window.addEventListener('pointercancel', gone, true);
    window.addEventListener('blur', () => this.clearTouchStates());
    window.addEventListener('touchend', ev => this.onTouchContactEnd(ev), true);
    window.addEventListener('touchcancel', ev => this.onTouchContactEnd(ev), true);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') this.clearTouchStates();
    });
  }

  private padFromEvent(ev: Event): HTMLElement | null {
    const target = ev.target as HTMLElement | null;
    const btn = target?.closest?.('[data-t]') as HTMLElement | null;
    if (!btn || !this.touchEl.contains(btn)) return null;
    return btn;
  }

  private onTouchPointerDown(ev: PointerEvent): void {
    const btn = this.padFromEvent(ev);
    if (!btn) return;
    const key = btn.dataset.t as TouchControlKey | undefined;
    if (!key) return;
    ev.preventDefault();
    ev.stopPropagation();
    try {
      btn.setPointerCapture(ev.pointerId);
    } catch (_) {}
    pressTouchPointer(ev.pointerId, key);
    this.paintTouchPads();
  }

  private onTouchPointerLeave(ev: PointerEvent): void {
    const btn = this.padFromEvent(ev);
    if (!btn) return;
    if (typeof btn.hasPointerCapture === 'function' && btn.hasPointerCapture(ev.pointerId)) return;
    releaseTouchPointer(ev.pointerId);
    this.paintTouchPads();
  }

  private onTouchPointerGone(ev: PointerEvent): void {
    if (typeof ev.pointerId !== 'number') {
      this.clearTouchStates();
      return;
    }
    releaseTouchPointer(ev.pointerId);
    const btn = this.padFromEvent(ev);
    if (btn && typeof btn.releasePointerCapture === 'function' && btn.hasPointerCapture?.(ev.pointerId)) {
      try {
        btn.releasePointerCapture(ev.pointerId);
      } catch (_) {}
    }
    this.paintTouchPads();
  }

  private onTouchContactEnd(ev: TouchEvent): void {
    for (const touch of Array.from(ev.changedTouches)) {
      releaseTouchPointer(touch.identifier);
    }
    this.paintTouchPads();
  }

  private paintTouchPads(): void {
    this.touchEl.querySelectorAll<HTMLElement>('[data-t]').forEach(btn => {
      const key = btn.dataset.t as TouchControlKey | undefined;
      btn.classList.toggle('pressed', !!key && isTouchKeyHeld(key));
    });
  }
}

import type { LevelConfig, LiveSocPrediction, RunState } from '../types';
import { evaluateStopSkip, getRoadStopDecision, SKIP_RESERVE_SOC_PCT } from '../sim/RoutePlanner';
import { displaySoc } from './TripDisplay';

export const stopSkipCardHtml = `
  <section class="dhud-stop-card" hidden aria-label="Geplanter Ladestopp">
    <strong data-field="skip-title"></strong>
    <div class="dhud-stop-actions">
      <button type="button" class="dhud-btn dhud-keep-stop" data-stop-action="keep" aria-pressed="false" hidden>Anfahren</button>
      <button type="button" class="dhud-btn" data-stop-action="skip" aria-describedby="dhud-skip-warning" hidden>Auslassen</button>
      <button type="button" class="dhud-btn" data-stop-action="undo" hidden>Rückgängig</button>
    </div>
    <div class="dhud-stop-copy" data-field="skip-forecast"></div>
    <div class="dhud-stop-copy dhud-stop-warning" id="dhud-skip-warning" hidden></div>
  </section>`;

export class StopSkipCard {
  private readonly title: HTMLElement;
  private readonly forecast: HTMLElement;
  private readonly warning: HTMLElement;
  private readonly keep: HTMLButtonElement;
  private readonly skip: HTMLButtonElement;
  private readonly undo: HTMLButtonElement;
  private key?: string;

  constructor(private readonly root: HTMLElement, onDecision: (key: string, action: 'skip' | 'undo') => void) {
    this.title = root.querySelector<HTMLElement>('[data-field="skip-title"]')!;
    this.forecast = root.querySelector<HTMLElement>('[data-field="skip-forecast"]')!;
    this.warning = root.querySelector<HTMLElement>('#dhud-skip-warning')!;
    this.keep = root.querySelector<HTMLButtonElement>('[data-stop-action="keep"]')!;
    this.skip = root.querySelector<HTMLButtonElement>('[data-stop-action="skip"]')!;
    this.undo = root.querySelector<HTMLButtonElement>('[data-stop-action="undo"]')!;
    this.keep.addEventListener('click', () => {
      if (this.key && !this.keep.hidden) this.keep.setAttribute('aria-pressed', 'true');
    });
    this.skip.addEventListener('click', () => {
      if (!this.key || this.skip.hidden || this.skip.disabled) return;
      const moveFocus = document.activeElement === this.skip;
      onDecision(this.key, 'skip');
      if (moveFocus && !this.undo.hidden) this.undo.focus({ preventScroll: true });
    });
    this.undo.addEventListener('click', () => {
      if (!this.key || this.undo.hidden) return;
      const moveFocus = document.activeElement === this.undo;
      onDecision(this.key, 'undo');
      if (moveFocus && !this.keep.hidden) this.keep.focus({ preventScroll: true });
    });
  }

  public update(level: LevelConfig, run: RunState, prediction: Pick<LiveSocPrediction, 'nextStopKey'>): void {
    const approach = getRoadStopDecision(level, run, prediction);
    if ((this.key !== approach?.key || approach?.skipped) && this.keep.getAttribute('aria-pressed') === 'true') {
      this.keep.setAttribute('aria-pressed', 'false');
    }
    this.key = approach?.key;
    if (!approach) {
      this.root.hidden = true;
      return;
    }
    this.root.hidden = false;
    this.keep.hidden = this.skip.hidden = this.forecast.hidden = approach.skipped;
    this.undo.hidden = !approach.skipped;
    if (approach.skipped) {
      this.setText(this.title, `Ausgelassen · ${approach.station.name}`);
      this.warning.hidden = true;
      return;
    }

    const evaluation = evaluateStopSkip(level, run, approach.stop);
    this.setText(this.title, `Ladestopp ${approach.station.name} in ${Math.ceil(approach.distanceKm)} km`);
    this.skip.disabled = !evaluation.allowed;
    this.warning.hidden = evaluation.allowed;
    const soc = evaluation.projectedSocPct ?? 0;
    const arrival = !evaluation.allowed && Math.round(soc) >= SKIP_RESERVE_SOC_PCT
      ? `${(Math.floor(soc * 100) / 100).toLocaleString('de-DE')} %`
      : displaySoc(soc);
    const target = evaluation.nextTargetName.replace(/^Ziel\s+/, '');
    this.setText(this.forecast, `Ohne Laden: Ankunft ${target} ≈ ${arrival}`);
    this.setText(this.warning, `Reicht nicht – nur noch ≈ ${arrival} bei ${target}`);
  }

  private setText(element: HTMLElement, value: string): void {
    if (element.textContent !== value) element.textContent = value;
  }
}

import { SoundFX } from '../phaser/SoundFX';
import { drivingOverlayOpen } from './HighwayDisplay';

declare global {
  interface Window {
    ArcadeFeedback?: { openModal: (target: string) => void };
  }
}

type MapAction = 'in' | 'out' | 'fit' | 'europe';

interface GameControlCallbacks {
  setPaused: (value: boolean) => boolean;
  reset: () => void;
  boardId: () => string | undefined;
  openLocalLeaderboard?: () => void;
  openDealer: () => void;
  canOpenDealer: () => boolean;
  touchEnabled: () => boolean;
  toggleTouch: () => boolean;
  map: (action: MapAction) => void;
}

export class GameControls {
  private readonly menu = document.querySelector<HTMLDialogElement>('#er-game-menu')!;
  private readonly reset = document.querySelector<HTMLDialogElement>('#er-reset-dialog')!;
  private readonly pauseButtons = document.querySelectorAll<HTMLButtonElement>('[data-er-pause]');
  private readonly dealerButton = document.getElementById('btn-menu-dealer') as HTMLButtonElement | null;
  private readonly soundButton = document.getElementById('btn-mute');
  private driving = false;
  private paused = false;

  constructor(private readonly actions: GameControlCallbacks) {
    const bind = (id: string, click: () => void) => document.getElementById(id)?.addEventListener('click', () => {
      SoundFX.click();
      click();
    });
    bind('btn-menu-dealer', () => this.fromMenu(actions.openDealer));
    bind('btn-er-menu', () => this.openMenu());
    bind('btn-close-er-menu', () => this.menu.close());
    bind('btn-reset-campaign', () => this.fromMenu(() => this.reset.showModal()));
    bind('btn-cancel-reset', () => this.reset.close());
    bind('btn-confirm-reset', () => { this.reset.close(); this.actions.reset(); });
    bind('btn-er-leaderboard', () => this.fromMenu(() => {
      const board = actions.boardId();
      if (board) window.ArcadeScores?.openLeaderboardModal?.(board);
      else actions.openLocalLeaderboard?.();
    }));
    bind('btn-er-player', () => {
      if (actions.boardId()) this.fromMenu(() => window.ArcadeScores?.openPlayerNameModal?.());
    });
    bind('btn-er-feedback', () => {
      if (actions.boardId()) this.fromMenu(() => window.ArcadeFeedback?.openModal('eroadtrip'));
    });
    this.soundButton?.addEventListener('click', () => {
      window.ArcadeAudio?.toggleMute?.();
      this.updateSoundLabel();
    });
    this.updateSoundLabel();

    const touch = document.getElementById('btn-toggle-touch');
    const setTouchLabel = (on: boolean) => {
      if (!touch) return;
      touch.textContent = on ? 'Touch-Steuerung an' : 'Touch-Steuerung aus';
      touch.setAttribute('aria-pressed', String(on));
    };
    setTouchLabel(actions.touchEnabled());
    bind('btn-toggle-touch', () => setTouchLabel(actions.toggleTouch()));

    for (const action of ['in', 'out', 'fit', 'europe'] as const) {
      const suffix = action === 'in' || action === 'out' ? `zoom-${action}` : action;
      bind(`map-btn-${suffix}`, () => actions.map(action));
    }
    this.pauseButtons.forEach(button => button.addEventListener('click', () => this.togglePause()));
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented || this.menu.open || this.reset.open) return;
      if (this.togglePause()) event.preventDefault();
    });
  }

  private fromMenu(action: () => void): void {
    this.menu.close();
    action();
  }

  public openMenu(): void {
    this.updateSoundLabel();
    if (this.dealerButton) this.dealerButton.disabled = !this.actions.canOpenDealer();
    const localOnly = !this.actions.boardId();
    for (const id of ['btn-er-player', 'btn-er-feedback']) {
      const button = document.getElementById(id);
      if (button) button.hidden = localOnly;
    }
    if (!this.paused) this.togglePause(false);
    this.menu.showModal();
  }

  public setDriving(driving: boolean): void {
    this.driving = driving;
    this.paused = false;
    this.updatePauseButtons();
  }

  private togglePause(playSound = true): boolean {
    if (!this.driving || drivingOverlayOpen()) return false;
    if (!this.actions.setPaused(!this.paused)) return false;
    this.paused = !this.paused;
    this.updatePauseButtons();
    if (playSound) SoundFX.click();
    return true;
  }

  private updateSoundLabel(): void {
    if (!this.soundButton) return;
    const muted = window.ArcadeAudio?.isMuted() ?? false;
    this.soundButton.textContent = muted ? 'Ton aus' : 'Ton an';
    this.soundButton.classList.toggle('muted', muted);
  }

  private updatePauseButtons(): void {
    const label = this.paused ? 'Fortsetzen' : 'Pause';
    this.pauseButtons.forEach(button => {
      button.disabled = !this.driving;
      button.textContent = button.classList.contains('er-compact-pause') ? (this.paused ? '▶' : '⏸') : label;
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
    });
  }
}

import type { ScotlandPlan } from '../data/routes/scotlandTour';
import type { LevelConfig } from '../types';
import { tourSteps, type ScotlandResult } from './ScotlandTour';
import type { TourAction, TourStep } from './TourDrive';

export const TOUR_SAVE_KEY = 'eroadtrip_scotland_trip_v1';
interface Checkpoint { plan: ScotlandPlan; seed: number; actions: TourAction[]; day: number }

// Only decisions and completed boundaries are saved. Replaying the seed restores the generator,
// including inspection rolls and partial legs, without serialising callbacks or writing scores.
export class TourSession {
  practice = false;
  private readonly journey;
  private cursor: IteratorResult<TourStep, ScotlandResult>;
  private actions: TourAction[] = [];
  constructor(level: LevelConfig, readonly plan: ScotlandPlan, readonly seed: number, private storage?: Storage) {
    this.journey = tourSteps(level, plan, seed);
    this.cursor = this.journey.next();
  }

  get step(): TourStep | undefined {
    if (this.cursor.done) return;
    if (this.practice) return { ...this.cursor.value, type: 'yard', kind: 'pitch', paid: 0 };
    return this.cursor.value;
  }
  get result() { return this.cursor.done ? this.cursor.value : undefined; }

  advance(action: TourAction = {}) {
    if (this.cursor.done) return;
    this.cursor = this.journey.next(action);
    this.actions.push(action);
    this.save();
  }

  save() {
    if (!this.storage) return;
    try {
      if (this.step) {
        const checkpoint: Checkpoint = { plan: this.plan, seed: this.seed, actions: this.actions, day: this.step.day };
        this.storage.setItem(TOUR_SAVE_KEY, JSON.stringify(checkpoint));
      } else this.storage.removeItem(TOUR_SAVE_KEY);
    } catch { /* Storage may be disabled or full. Playing in memory still works. */ }
  }

  static restore(level: LevelConfig, storage?: Storage): TourSession | undefined {
    try {
      const saved = JSON.parse(storage?.getItem(TOUR_SAVE_KEY) ?? 'null') as Checkpoint | null;
      if (!saved || !Number.isInteger(saved.seed) || !Array.isArray(saved.actions) || saved.plan.days.length !== 14) return;
      const session = new TourSession(level, saved.plan, saved.seed);
      for (const action of saved.actions) {
        if (!session.step || !action || (action.km != null && !Number.isFinite(action.km))) return;
        session.advance(action);
      }
      if (session.step?.day !== saved.day) return;
      session.storage = storage;
      return session;
    } catch { return; }
  }
}

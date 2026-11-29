import type { LevelConfig, LiveSocPrediction, RunState } from '../types';
import { formatClock } from './DrivingStatus';
import { displaySoc } from './TripDisplay';

export const COCKPIT_NEED_THRESHOLD = 60;

export interface HighwayDisplay {
  socPct: number;
  socText: string;
  nextStop: string;
  nextStopIcon: '⚡' | '🏁';
  reachesNext: boolean;
  nextStatus: string;
  distanceToNextKm: number;
  currentClock: string;
  arrivalClock: string;
  timeScale: string;
  needs: string;
}

export function highwayDisplay(
  level: LevelConfig,
  run: Pick<RunState, 'socPct' | 'stress' | 'bladderNeed' | 'hungerNeed' | 'elapsedMinutes'>,
  prediction: Pick<LiveSocPrediction, 'nextStopName' | 'nextStopKind' | 'exactArrivalNextSocPct' | 'distanceToNextKm' | 'driveMinutesToNext'>,
  timeScale: number
): HighwayDisplay {
  const socPct = Math.max(0, Math.min(100, run.socPct));
  const arrival = prediction.exactArrivalNextSocPct;
  const needs = [
    ['Stress', run.stress],
    ['WC', run.bladderNeed],
    ['Hunger', run.hungerNeed]
  ] as const;
  return {
    socPct,
    socText: displaySoc(socPct),
    nextStop: prediction.nextStopName.replace(/^(?:Tesla Supercharger|Ziel)\s+/, ''),
    nextStopIcon: prediction.nextStopKind === 'charger' ? '⚡' : '🏁',
    reachesNext: arrival > 0,
    nextStatus: `Ankunft mit ${displaySoc(arrival).replace(' %', '%')}`,
    distanceToNextKm: Math.max(0, Math.round(prediction.distanceToNextKm)),
    currentClock: formatClock(level, run.elapsedMinutes),
    arrivalClock: formatClock(level, run.elapsedMinutes + prediction.driveMinutesToNext),
    timeScale: `${timeScale}×`,
    needs: needs.filter(([, value]) => value >= COCKPIT_NEED_THRESHOLD)
    .map(([label, value]) => `${label} ${Math.round(value)}%`).join(' · ')
  };
}

const DRIVING_OVERLAYS = [
  '#er-modal-overlay:not(.hidden)', '#er-results-overlay:not(.hidden)',
  '#arcade-modal-root', '#arcade-auth-modal-root', 'dialog[open]'
].join(', ');

export function drivingOverlayOpen(root: Pick<Document, 'querySelector'> = document): boolean {
  return Boolean(root.querySelector(DRIVING_OVERLAYS));
}

import type { LiveSocPrediction, RunState } from '../types';
import { displaySoc } from './TripDisplay';

export const COCKPIT_NEED_THRESHOLD = 60;

export interface HighwayDisplay {
  socPct: number;
  socText: string;
  nextStop: string;
  reachesNext: boolean;
  nextStatus: string;
  timeScale: string;
  needs: string;
}

export function highwayDisplay(
  run: Pick<RunState, 'socPct' | 'stress' | 'bladderNeed' | 'hungerNeed'>,
  prediction: Pick<LiveSocPrediction, 'nextStopName' | 'exactArrivalNextSocPct'>,
  timeScale: number
): HighwayDisplay {
  const socPct = Math.max(0, Math.min(100, run.socPct));
  const arrival = prediction.exactArrivalNextSocPct;
  const reachesNext = arrival > 0;
  const needs = [
    ['Stress', run.stress],
    ['WC', run.bladderNeed],
    ['Hunger', run.hungerNeed]
  ] as const;
  return {
    socPct,
    socText: displaySoc(socPct),
    nextStop: prediction.nextStopName,
    reachesNext,
    nextStatus: reachesNext ? `reicht · ${arrival < .5 ? '< 1 %' : displaySoc(arrival)}` : 'reicht nicht',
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

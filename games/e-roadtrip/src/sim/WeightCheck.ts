import type { CaravanSpec } from '../data/caravans';
import { WEIGHT_CHECK_CHANCE, WEIGHT_CHECK_DELAY_MIN, WEIGHT_CHECK_FINE, WEIGHT_CHECK_STRESS } from '../data/weightFines';
import type { VehicleSpec } from '../types';
import { comboStatus } from './Towing';

type CheckPoint = keyof typeof WEIGHT_CHECK_CHANCE;

export function overloadPct(vehicle: VehicleSpec, caravan: CaravanSpec, packedTrailerKg: number): number {
  const { status, payloadKg } = comboStatus(vehicle, caravan);
  if (!vehicle.towingCapacityKg || status === 'blocked') return 0;
  const excess = Math.max(0, packedTrailerKg - payloadKg);
  const allowedMass = status === 'emptyOnly' ? vehicle.towingCapacityKg : caravan.massReadyKg + payloadKg;
  return excess / allowedMass * 100;
}

export function weightFine(country: 'DE' | 'UK', percent: number) {
  const tier = percent <= 5 ? 0 : percent <= 10 ? 1 : percent <= 15 ? 2 : percent <= 20 ? 3
    : percent <= 25 ? 4 : percent < 30 ? 5 : 6;
  return {
    amount: WEIGHT_CHECK_FINE[country][tier],
    currency: country === 'DE' ? 'EUR' as const : 'GBP' as const,
    court: country === 'UK' && tier === 6
  };
}

export function checkWeight(checkpoint: CheckPoint, percent: number, random: () => number) {
  if (percent <= 0 || random() >= WEIGHT_CHECK_CHANCE[checkpoint]) return null;
  const country = checkpoint === 'aachen' ? 'DE' : 'UK';
  return { country, fine: weightFine(country, percent), prohibition: true, delayMinutes: WEIGHT_CHECK_DELAY_MIN,
    stress: WEIGHT_CHECK_STRESS } as const;
}

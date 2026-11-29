import type { BudgetEntry, CampaignSave, VehicleOwnership } from '../types';
import { VEHICLES } from '../data/vehicles';
import { currentOwnership } from './VehicleOwnership';

const SAVE_KEY = 'eroadtrip_campaign_v1';
export const STARTING_BUDGET_EUR = 26000;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const finite = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const knownVehicle = (value: unknown): string | undefined => VEHICLES.find(vehicle => vehicle.id === value)?.id;

function readOwnership(value: unknown): VehicleOwnership[] {
  const item = record(value);
  const vehicle = VEHICLES.find(car => car.id === item.vehicleId);
  if (!vehicle) return [];
  const purchasedAtLevel = Math.floor(finite(item.purchasedAtLevel, 0));
  const completedLevelIds = Array.isArray(item.completedLevelIds)
    ? item.completedLevelIds.filter((id): id is string => typeof id === 'string') : [];
  return [{
    vehicleId: vehicle.id,
    purchasePriceEur: Math.max(0, finite(item.purchasePriceEur, vehicle.priceEur)),
    purchasedAtLevel: purchasedAtLevel > 0 ? purchasedAtLevel : null,
    distanceKm: Math.max(0, finite(item.distanceKm, 0)),
    completedLevelIds: [...new Set(completedLevelIds)]
  }];
}

function readBudgetEntry(value: unknown): BudgetEntry[] {
  const item = record(value);
  const kind = item.kind;
  if (kind !== 'opening' && kind !== 'purchase' && kind !== 'trade-in' && kind !== 'prize') return [];
  const balanceEur = finite(item.balanceEur, NaN);
  if (!Number.isFinite(balanceEur) || balanceEur < 0) return [];
  const vehicleId = knownVehicle(item.vehicleId);
  const levelOrder = Math.floor(finite(item.levelOrder, 0));
  return [{
    kind,
    balanceEur,
    deltaEur: finite(item.deltaEur, 0),
    ...(vehicleId ? { vehicleId } : {}),
    ...(levelOrder > 0 ? { levelOrder } : {})
  }];
}

export function migrateCampaignSave(raw?: unknown): CampaignSave {
  const parsed = record(raw);
  const cashEur = Math.max(0, finite(parsed.cashEur, STARTING_BUDGET_EUR));
  const budgetHistory = Array.isArray(parsed.budgetHistory) ? parsed.budgetHistory.flatMap(readBudgetEntry) : [];
  const vehicleHistory = Array.isArray(parsed.vehicleHistory) ? parsed.vehicleHistory.flatMap(readOwnership) : [];
  const save: CampaignSave = {
    cashEur,
    ownedVehicleId: knownVehicle(parsed.ownedVehicleId) ?? null,
    unlockedLevelOrder: Math.max(1, Math.floor(finite(parsed.unlockedLevelOrder, 1))),
    completedLevels: record(parsed.completedLevels) as CampaignSave['completedLevels'],
    ...(parsed.planningStops && typeof parsed.planningStops === 'object' && !Array.isArray(parsed.planningStops)
      ? { planningStops: parsed.planningStops as CampaignSave['planningStops'] } : {}),
    vehicleHistory,
    budgetHistory: budgetHistory.length ? budgetHistory : [{ kind: 'opening', deltaEur: 0, balanceEur: cashEur }]
  };
  const owned = currentOwnership(save);
  if (owned && vehicleHistory[vehicleHistory.length - 1] !== owned) vehicleHistory.push(owned);
  return save;
}

export function loadCampaignSave(): CampaignSave {
  try {
    return migrateCampaignSave(JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'));
  } catch (_) {
    return migrateCampaignSave();
  }
}

export function saveCampaignState(save: CampaignSave): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (_) {}
}

export function resetCampaignSave(persist = true): CampaignSave {
  const fresh = migrateCampaignSave();
  if (persist) saveCampaignState(fresh);
  return fresh;
}

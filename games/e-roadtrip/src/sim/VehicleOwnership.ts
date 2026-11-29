import type { BudgetEntry, CampaignSave, LevelConfig, VehicleOwnership, VehicleSpec } from '../types';
import { VEHICLES } from '../data/vehicles';

export const TRADE_IN = { dealerRate: 0.10, eurPerKm: 0.60, levelRate: 0.05, floorRate: 0.25, roundingEur: 50 };

export function tradeInValue(ownership: VehicleOwnership) {
  const price = ownership.purchasePriceEur;
  const km = Math.round(ownership.distanceKm);
  const levels = ownership.completedLevelIds.length;
  const dealerDeduction = Math.round(price * TRADE_IN.dealerRate);
  const mileageDeduction = Math.round(km * TRADE_IN.eurPerKm);
  const levelDeduction = Math.round(price * TRADE_IN.levelRate * levels);
  const calculated = price - dealerDeduction - mileageDeduction - levelDeduction;
  const rounded = Math.round(calculated / TRADE_IN.roundingEur) * TRADE_IN.roundingEur;
  const floor = Math.ceil(price * TRADE_IN.floorRate / TRADE_IN.roundingEur) * TRADE_IN.roundingEur;
  return { price, km, levels, dealerDeduction, mileageDeduction, levelDeduction, calculated, floor, valueEur: Math.max(floor, rounded) };
}

export function currentOwnership(save: CampaignSave): VehicleOwnership | undefined {
  const last = save.vehicleHistory?.[save.vehicleHistory.length - 1];
  if (last?.vehicleId === save.ownedVehicleId) return last;
  const vehicle = VEHICLES.find(car => car.id === save.ownedVehicleId);
  return vehicle && { vehicleId: vehicle.id, purchasePriceEur: vehicle.priceEur, purchasedAtLevel: null, distanceKm: 0, completedLevelIds: [] };
}

export function vehicleAllowed(level: LevelConfig, vehicle: VehicleSpec): boolean {
  return !level.allowedVehicleIds || level.allowedVehicleIds.includes(vehicle.id);
}

export function vehicleOffer(save: CampaignSave, level: LevelConfig, vehicle: VehicleSpec) {
  const owned = currentOwnership(save);
  const alreadyOwned = owned?.vehicleId === vehicle.id;
  const trade = owned ? tradeInValue(owned) : undefined;
  const availableEur = save.cashEur + (trade?.valueEur ?? 0);
  const balanceEur = alreadyOwned ? save.cashEur : availableEur - vehicle.priceEur;
  const restriction = !vehicleAllowed(level, vehicle) ? 'Für dieses Level gesperrt'
    : vehicle.unlockLevel > save.unlockedLevelOrder ? `Freigeschaltet ab Level ${vehicle.unlockLevel}`
    : alreadyOwned ? 'Im Besitz'
    : balanceEur < 0 ? 'Budget reicht nicht' : '';
  return { owned, trade, balanceEur, restriction };
}

function balanceHistory(save: CampaignSave): BudgetEntry[] {
  return save.budgetHistory ?? [{ kind: 'opening', deltaEur: 0, balanceEur: save.cashEur }];
}

export function buyVehicle(save: CampaignSave, level: LevelConfig, vehicleId: string): CampaignSave | undefined {
  const vehicle = VEHICLES.find(car => car.id === vehicleId);
  if (!vehicle) return;
  const offer = vehicleOffer(save, level, vehicle);
  if (offer.restriction) return;

  const history = [...(save.vehicleHistory ?? [])];
  const budget = [...balanceHistory(save)];
  if (offer.owned && offer.trade) {
    if (history[history.length - 1] !== offer.owned) history.push(offer.owned);
    budget.push({
      kind: 'trade-in', levelOrder: level.order, vehicleId: offer.owned.vehicleId,
      deltaEur: offer.trade.valueEur, balanceEur: save.cashEur + offer.trade.valueEur
    });
  }
  history.push({
    vehicleId, purchasePriceEur: vehicle.priceEur, purchasedAtLevel: level.order, distanceKm: 0, completedLevelIds: []
  });
  budget.push({
    kind: 'purchase', levelOrder: level.order, vehicleId, deltaEur: -vehicle.priceEur, balanceEur: offer.balanceEur
  });
  return { ...save, ownedVehicleId: vehicleId, cashEur: offer.balanceEur, vehicleHistory: history, budgetHistory: budget };
}

export function recordVehicleTrip(
  save: CampaignSave, vehicleId: string, km: number, completedLevelId?: string
): void {
  const owned = currentOwnership(save);
  if (!owned || owned.vehicleId !== vehicleId) return;
  const history = save.vehicleHistory ??= [];
  const updated = {
    ...owned,
    distanceKm: owned.distanceKm + (Number.isFinite(km) ? Math.max(0, km) : 0),
    completedLevelIds: completedLevelId ? [...new Set([...owned.completedLevelIds, completedLevelId])] : owned.completedLevelIds
  };
  if (history[history.length - 1] === owned) history[history.length - 1] = updated;
  else history.push(updated);
}

export function creditTripPrize(save: CampaignSave, levelOrder: number, vehicleId: string, deltaEur: number): void {
  save.budgetHistory ??= balanceHistory(save);
  save.cashEur += deltaEur;
  save.budgetHistory.push({ kind: 'prize', levelOrder, vehicleId, deltaEur, balanceEur: save.cashEur });
}

import type { CampaignSave, ChargerNetwork, LevelConfig, SocShortfall, VehicleSpec } from '../types';
import type { PlanForecast } from '../sim/RoutePlanner';
import { getResaleValue } from '../sim/SaveState';
import { finalSocPenalty } from '../sim/ScoringEngine';

export const NETWORK_LABELS: Record<ChargerNetwork, string> = {
  tesla: 'Tesla Supercharger', enbw: 'EnBW', ewego: 'EWE Go', electra: 'Electra+', ionity: 'IONITY',
  ac_village: 'AC Dorf', fastned: 'Fastned', totalenergies: 'TotalEnergies', ac_dorfladen: 'AC-Dorfladen',
  atlante: 'Atlante', vianeo: 'ENGIE Vianeo', a22: 'Autobrennero', neogy: 'Neogy'
};

export const QUIET_SOC_PENALTY_POINTS = 50;

export function displaySoc(socPct: number): string {
  return `${Math.max(0, Math.round(socPct))} %`;
}

export function shortfallText(shortfall: SocShortfall, batteryKwh: number): string {
  if (shortfall.missingSocPct === 0) return `Schaffst du so nicht – vor ${shortfall.targetName} ist der Akku leer.`;
  const kwh = Math.max(1, Math.round(shortfall.missingSocPct * batteryKwh / 100));
  return `Schaffst du so nicht – dir fehlen ca. ${kwh} kWh vor ${shortfall.targetName}.`;
}

export function forecastRating(forecast: PlanForecast) {
  if (!forecast.valid) return { stable: false, target: 'Ziel 0 %', detail: 'Wertung erst bei Ankunft.' };
  const soc = forecast.exactFinalArrivalSocPct;
  const penalty = finalSocPenalty(soc);
  const targetSoc = penalty === finalSocPenalty(Math.round(soc))
    ? displaySoc(soc) : `${(Math.floor(soc * 10) / 10).toLocaleString('de-DE')} %`;
  return {
    stable: penalty <= QUIET_SOC_PENALTY_POINTS && forecast.warnings.length === 0,
    target: `Ziel ${targetSoc} · ${penalty ? `−${penalty}` : '0'} Pkt`,
    detail: penalty ? 'Weniger Restakku am Ziel kann den Abzug senken.' : 'Ohne Restakku-Abzug.'
  };
}

export function wholeEuros(amount: number): string {
  return `${amount.toLocaleString('de-DE')} €`;
}

export function tripStartDisplay(vehicle: VehicleSpec, save: CampaignSave, reachable: boolean) {
  const buying = save.ownedVehicleId !== vehicle.id;
  const affordable = !buying || save.cashEur >= vehicle.priceEur;
  const resale = buying && save.ownedVehicleId ? getResaleValue(save.ownedVehicleId) : 0;
  const balance = buying ? save.cashEur - vehicle.priceEur + resale : save.cashEur;
  const purchase = `${vehicle.shortName} kaufen · bleiben ${wholeEuros(balance)}`;
  const label = !affordable ? 'Budget reicht nicht für dieses Fahrzeug'
    : !reachable ? 'Trotz Reichweiten-Warnung starten'
    : buying ? `${vehicle.shortName} kaufen und losfahren · bleiben ${wholeEuros(balance)}`
    : 'Roadtrip starten';
  return { label, balance, buying, affordable, purchaseNote: affordable && !reachable && buying ? purchase : '' };
}

export function htmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderWinterRules(level: LevelConfig): string {
  return `
    <section class="winter-rules">
      <h4>Winterregeln</h4>
      <ul>${level.specialRulesSummary.map(rule => `<li>${htmlText(rule)}</li>`).join('')}</ul>
    </section>
  `;
}

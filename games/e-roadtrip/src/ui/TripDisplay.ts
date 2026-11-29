import type { ChargerNetwork, LevelConfig, SocShortfall } from '../types';
import type { PlanForecast } from '../sim/RoutePlanner';
import { pufferForecast, pufferPoints } from './PufferPoker';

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
  const arrival = pufferForecast(forecast.valid, forecast.exactFinalArrivalSocPct);
  if (!arrival.zone) return { stable: false, target: 'Ziel 0 %' };
  const penalty = arrival.zone.points;
  return {
    stable: penalty <= QUIET_SOC_PENALTY_POINTS && forecast.warnings.length === 0,
    target: `Ziel ${arrival.socText} · ${penalty ? pufferPoints(penalty) : '0 Pkt'}`
  };
}

export function wholeEuros(amount: number): string {
  return `${amount.toLocaleString('de-DE')} €`;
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

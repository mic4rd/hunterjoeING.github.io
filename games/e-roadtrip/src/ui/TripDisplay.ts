import type { ChargerNetwork, LevelConfig, SocShortfall, VehicleSpec, WeatherKind } from '../types';
import type { PlanForecast } from '../sim/RoutePlanner';

export const NETWORK_LABELS: Record<ChargerNetwork, string> = {
  tesla: 'Tesla Supercharger', enbw: 'EnBW', ewego: 'EWE Go', electra: 'Electra+', ionity: 'IONITY',
  ac_village: 'AC Dorf', fastned: 'Fastned', totalenergies: 'TotalEnergies', ac_dorfladen: 'AC-Dorfladen',
  atlante: 'Atlante', vianeo: 'ENGIE Vianeo', a22: 'Autobrennero', neogy: 'Neogy'
};

export function displaySoc(socPct: number): string {
  const rounded = Math.round(socPct);
  return `${rounded < 0 ? '−' : ''}${Math.abs(rounded)} %`;
}

export function displayLiveSoc(socPct: number): string {
  return displaySoc(Math.max(0, socPct));
}

const WEATHER_LABELS: Record<WeatherKind, string> = {
  clear: 'klar', rain: 'Regen', storm: 'Sturm', snow: 'Schnee', fog: 'Nebel'
};

export function weatherLabel(weather: WeatherKind): string {
  return WEATHER_LABELS[weather];
}

export function shortfallText(shortfall: SocShortfall, batteryKwh: number): string {
  if (shortfall.missingSocPct === 0) return `Schaffst du so nicht – vor ${shortfall.targetName} ist der Akku leer.`;
  const kwh = Math.max(1, Math.round(shortfall.missingSocPct * batteryKwh / 100));
  return `Schaffst du so nicht – dir fehlen ca. ${kwh} kWh vor ${shortfall.targetName}.`;
}

export function forecastRating(forecast: PlanForecast) {
  const target = `Ziel ${displaySoc(forecast.finalArrivalSocPct)}`;
  if (!forecast.valid) return { band: 'depleted', label: 'Reicht nicht', target } as const;
  if (forecast.minSocRaw < 10) return { band: 'caution', label: 'Planung ist knapp', target } as const;
  if (forecast.warnings.length) return { band: 'caution', label: 'Reicht · Hinweise', target } as const;
  return { band: 'stable', label: 'Planung stabil', target } as const;
}

export function wholeEuros(amount: number): string {
  return `${amount.toLocaleString('de-DE')} €`;
}

export function htmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function vehicleConditionBadge(condition: VehicleSpec['condition']): string {
  return `<small class="vehicle-condition" data-condition="${condition}">${condition === 'used' ? 'Gebraucht' : 'Neu'}</small>`;
}

export function renderWinterRules(level: LevelConfig): string {
  return `
    <section class="winter-rules">
      <h4>Winterregeln</h4>
      <ul>${level.specialRulesSummary.map(rule => `<li>${htmlText(rule)}</li>`).join('')}</ul>
    </section>
  `;
}

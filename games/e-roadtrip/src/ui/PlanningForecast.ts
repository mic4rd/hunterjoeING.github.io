import type { CampaignSave, LevelConfig, VehicleSpec } from '../types';
import type { PlanForecast } from '../sim/RoutePlanner';
import { formatClock, formatConsumption } from './DrivingStatus';
import { PUFFER_GUIDE, renderPufferBand } from './PufferPoker';
import { displaySoc, forecastRating, htmlText, shortfallText } from './TripDisplay';
import { vehicleAllowed } from '../sim/VehicleOwnership';

export function renderPlanningForecast(level: LevelConfig, f: PlanForecast, vehicle: VehicleSpec): string {
  const mins = (value: number) => `${Math.floor(value / 60)}h ${String(value % 60).padStart(2, '0')}m`;
  const nextCrit = f.firstStopArrivalSocPct <= 5 ? 'danger' : f.firstStopArrivalSocPct < 15 ? 'warn' : 'ok';
  const rating = forecastRating(f);
  const firstStopName = htmlText(f.firstStopName);
  const summary = f.shortfall ? shortfallText(f.shortfall, vehicle.batteryKwh)
    : rating.stable ? `Planung stabil · Min. SoC ${displaySoc(f.minSocEncountered)} · Schnitt ${formatConsumption(f.avgConsumptionKwh100)}`
    : f.warnings.length ? 'Reichweite reicht laut Prognose · Hinweise beachten.'
    : 'Reichweite reicht laut Prognose · hoher Puffer-Poker-Abzug.';

  return `
    <div class="forecast-strip">
      <div class="fc-metric"><span>Distanz</span><strong>${f.totalDistanceKm} km</strong></div>
      <div class="fc-metric">
        <span>Zeit (Ziel ${mins(level.targetArrivalMinutes)})</span><strong>${mins(f.totalMinutes)}</strong>
        ${level.id === 'level_2_family_summer'
          ? `<span>Abfahrt ${formatClock(level, 0)}${f.valid ? ` · Ankunft ca. ${formatClock(level, f.totalMinutes)}` : ''}</span>` : ''}
      </div>
      <div class="fc-metric">
        <span>Strom + Abos</span><strong>${(f.estimatedChargingCostEur + f.subscriptionCostEur).toFixed(2)} €</strong>
        ${f.tollsEur > 0 ? `<span>Maut ${f.tollsEur.toFixed(2)} €</span><span>Gesamt ${f.estimatedTotalCostEur.toFixed(2)} €</span>` : ''}
        ${f.withoutMesseCharge ? '<span>Bei freiem Messe-Ladepunkt</span>' : ''}
      </div>
      <div class="fc-metric ${nextCrit}">
        <span class="station-name" title="${firstStopName}">Ankunft: ${firstStopName}</span>
        <strong>${displaySoc(f.firstStopArrivalSocPct)} SoC</strong>
      </div>
    </div>
    <div class="${rating.stable ? 'forecast-ok' : 'forecast-warnings'}">
      <div>${rating.stable ? '✓' : '⚠️'} ${htmlText(summary)}</div>
      ${f.warnings.map(warning => `<div>${htmlText(warning)}</div>`).join('')}
      ${f.withoutMesseCharge?.reachable ? `<div>Ohne Messe-AC: ${displaySoc(f.withoutMesseCharge.finalSocPct)} am Ziel.</div>` : ''}
    </div>
    <div class="plan-puffer">
      <div class="plan-puffer-heading"><strong>Puffer-Poker</strong><strong>${htmlText(rating.target)}</strong></div>
      ${renderPufferBand(f.valid, f.exactFinalArrivalSocPct)}
      <p>${PUFFER_GUIDE}</p>
    </div>`;
}

export function renderPlanStart(level: LevelConfig, save: CampaignSave, f: PlanForecast, vehicle: VehicleSpec): string {
  const rating = forecastRating(f);
  const eligibleLevel = level.playable && level.order <= save.unlockedLevelOrder;
  const eligibleVehicle = save.ownedVehicleId === vehicle.id && vehicleAllowed(level, vehicle) && vehicle.unlockLevel <= save.unlockedLevelOrder;
  const status = !f.valid ? 'Reicht nicht' : rating.stable ? 'Planung stabil' : f.warnings.length ? 'Reicht · Hinweise' : 'Reicht';
  const notice = !level.playable ? 'Level-Vorschau'
    : !eligibleLevel ? `Spielbar nach Level ${level.order - 1}` : 'Wähle ein Auto beim Händler';
  const start = eligibleLevel && eligibleVehicle
    ? `<button type="button" id="btn-start-trip" class="er-primary-btn ${f.valid ? '' : 'warn'}">${f.valid ? 'Roadtrip starten' : 'Trotz Reichweiten-Warnung starten'}</button>`
    : `<span class="plan-start-locked">${notice}</span>`;
  return `
    <div class="plan-footer-cta">
      <div class="plan-start-forecast">
        <span class="plan-start-state ${rating.stable ? 'stable' : f.valid ? 'caution' : 'depleted'}">${status}</span>
        <strong>${htmlText(rating.target)}</strong>
        <div class="plan-start-puffer"><span>Puffer-Poker</span>${renderPufferBand(f.valid, f.exactFinalArrivalSocPct, true)}</div>
      </div>
      ${start}
    </div>`;
}

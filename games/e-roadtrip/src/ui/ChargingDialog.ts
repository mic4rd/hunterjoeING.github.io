import type { BreakActivityKind, ChargerStation, LevelConfig, RunState, VehicleSpec } from '../types';
import { getVehicleById } from '../data/vehicles';
import {
  CHARGE_SETUP_MINUTES, estimateChargeSession, getChargingPowerKw, isAcCharger, measureChargeStep
} from '../sim/EnergyModel';
import { applyPauseNeeds, type PauseEffects } from '../sim/PauseEffects';
import { predictLiveTripSoc, stopKey } from '../sim/RoutePlanner';
import { SoundFX } from '../phaser/SoundFX';
import { playBreakPixelAnimation } from './BreakPixelAnim';
import { formatClock } from './DrivingStatus';
import { displaySoc, htmlText, NETWORK_LABELS, shortfallText } from './TripDisplay';

export interface ChargingCompletePayload {
  addedKwh: number;
  minutesSpent: number;
  chargingCostEur: number;
  newSoc: number;
  activities: PauseEffects[];
  takenBreaks: string[];
}

const money = (amount: number) => amount.toFixed(2).replace('.', ',');

function chargingCurve(vehicle: VehicleSpec, station: ChargerStation): (soc: number) => string {
  const curve = Array.from({ length: 101 }, (_, soc) => getChargingPowerKw(vehicle, station, soc));
  const maxKw = Math.max(10, Math.ceil(Math.max(...curve) / 10) * 10);
  const x = (soc: number) => 32 + soc / 100 * 216;
  const y = (kw: number) => 60 - kw / maxKw * 38;
  const points = curve.map((kw, soc) => `${x(soc).toFixed(1)},${y(kw).toFixed(1)}`).join(' ');
  return soc => `
    <div class="charge-curve-box">
      <svg width="270" height="86" viewBox="0 0 270 86" role="img" aria-label="DC-Ladekurve: SoC in Prozent, Ladeleistung in Kilowatt">
        <path d="M32 22V60H248" fill="none" stroke="currentColor" opacity=".55" />
        <text x="32" y="13">kW</text><text x="27" y="25" text-anchor="end">${maxKw}</text>
        <text x="32" y="73" text-anchor="middle">0</text><text x="248" y="73" text-anchor="middle">100</text>
        <text x="140" y="80" text-anchor="middle">SoC %</text>
        <polyline fill="none" stroke="#2563eb" stroke-width="2.5" points="${points}" />
        <circle cx="${x(soc)}" cy="${y(getChargingPowerKw(vehicle, station, soc))}" r="4" fill="#22c55e" stroke="white" />
      </svg>
    </div>
  `;
}

export function renderChargingDialog(
  root: HTMLElement,
  station: ChargerStation,
  level: LevelConfig,
  run: RunState,
  targetSocPct: number,
  onComplete: (payload: ChargingCompletePayload) => void
): () => void {
  let chargeTimer: number | null = null;
  let stopBreakAnim: (() => void) | null = null;
  const vehicle = getVehicleById(run.plan.vehicleId);
  let currentSoc = run.socPct;
  let activeTarget = Math.min(100, Math.max(currentSoc, targetSocPct));
  const ac = isAcCharger(station);
  const stationName = htmlText(station.name);
  const stationLabel = ac ? 'AC-Laden' : 'DC-Schnellladen';
  const currentQuote = () => estimateChargeSession(vehicle, station, run.socPct, activeTarget, run.plan.subscriptionIds);
  let quote = currentQuote();
  const tariff = quote.tariff;
  const renderCurve = ac ? undefined : chargingCurve(vehicle, station);

  let addedKwh = 0;
  let chargeMinutes = CHARGE_SETUP_MINUTES;
  let chargingCostEur = 0;
  let activityEndMinute = 0;
  let pauseCostEur = 0;
  const sessionMinutes = () => Math.max(chargeMinutes, activityEndMinute);
  const activities: PauseEffects[] = [];
  const shownNeeds = { bladderNeed: run.bladderNeed, hungerNeed: run.hungerNeed, stress: run.stress };
  let finished = currentSoc >= activeTarget;
  let breakBusy = false;
  const usedBreaks = new Set<BreakActivityKind>();
  const takenBreakLabels: string[] = [];

  SoundFX.plugIn();

  // Keep the animation canvas and the action buttons mounted between charging ticks.
  root.classList.remove('hidden');
  root.setAttribute('aria-labelledby', 'er-charging-title');
  root.innerHTML = `
    <div class="er-modal-card charge-card">
      <div id="charge-dynamic-top"></div>
      <div id="break-stage-box" class="break-stage-box hidden">
        <canvas id="break-anim-canvas" class="break-anim-canvas"></canvas>
        <div id="break-stage-caption" class="break-stage-caption"></div>
      </div>
      <div id="break-buttons-box" class="break-buttons-box" class="break-buttons-box"></div>
      <div id="charge-dynamic-actions" class="charge-btn-row"></div>
    </div>
  `;

  const dynTop = root.querySelector('#charge-dynamic-top') as HTMLElement;
  const breakStageBox = root.querySelector('#break-stage-box') as HTMLElement;
  const breakCanvas = root.querySelector('#break-anim-canvas') as HTMLCanvasElement;
  const breakCaption = root.querySelector('#break-stage-caption') as HTMLElement;
  const breakButtonsBox = root.querySelector('#break-buttons-box') as HTMLElement;
  const dynActions = root.querySelector('#charge-dynamic-actions') as HTMLElement;

  const triggerBreak = (kind: BreakActivityKind) => {
    if (breakBusy || usedBreaks.has(kind)) return;
    usedBreaks.add(kind);
    breakBusy = true;
    SoundFX.click();

    const meta: Record<BreakActivityKind, PauseEffects & { label: string; minutes: number }> = {
      eat: { label: '🍔 Etwas gegessen', minutes: 20, costEur: 20, stressDelta: -10, hungerDelta: -60 },
      toilet: { label: '🚻 Toilettenpause', minutes: 5, stressDelta: -6, resetBladder: true },
      dog: { label: '🐕 Mit Hund Gassi gegangen', minutes: 8, stressDelta: -14 },
      children: { label: '🛝 Kinder auf dem Spielplatz', minutes: 10, stressDelta: -16 },
      shopping: { label: '🛍️ Shoppen', minutes: 10, costEur: 50, stressDelta: -18 }
    };

    const { label, minutes, ...effects } = meta[kind];
    const before = { ...shownNeeds };
    activityEndMinute = sessionMinutes() + minutes;
    pauseCostEur += effects.costEur ?? 0;
    activities.push(effects);
    applyPauseNeeds(shownNeeds, effects);
    const caption = `${label} (${minutes} Min). Toilettendrang ${Math.round(before.bladderNeed)} → ${Math.round(shownNeeds.bladderNeed)} %, Hunger ${Math.round(before.hungerNeed)} → ${Math.round(shownNeeds.hungerNeed)} %, Stress ${Math.round(before.stress)} → ${Math.round(shownNeeds.stress)} %.`;
    takenBreakLabels.push(label);
    renderChargeNumbers();

    breakStageBox.classList.remove('hidden');
    breakCaption.textContent = caption;
    renderActionsAndBreaks();

    if (stopBreakAnim) stopBreakAnim();
    stopBreakAnim = playBreakPixelAnimation(breakCanvas, kind, 2800, () => {
      while (!finished && chargeMinutes < activityEndMinute) {
        chargeOneStep(activityEndMinute);
      }
      breakBusy = false;
      breakStageBox.classList.add('hidden');
      renderChargeNumbers();
      renderActionsAndBreaks();
    });
  };

  const renderActionsAndBreaks = () => {
    const pax = level.passengers;
    const mkBtn = (kind: BreakActivityKind, text: string, show: boolean) => {
      if (!show) return '';
      const used = usedBreaks.has(kind);
      return `
        <button type="button" class="er-mini-btn break-btn ${used ? 'used' : ''}" data-break="${kind}" ${breakBusy || used ? 'disabled' : ''}>
          ${used ? '✓ ' : ''}${text}
        </button>
      `;
    };

    breakButtonsBox.innerHTML = `
      <div class="break-box-title">
        Pausen vor Ort ${breakBusy ? '<span class="break-lock-badge">🔒 Pause läuft – Laden nicht unterbrechbar</span>' : ''}
      </div>
      <div class="break-btn-grid">
        ${mkBtn('eat', '🍔 Etwas essen (20 Min · 20 €)', true)}
        ${mkBtn('toilet', '🚻 Toilette (5 Min)', true)}
        ${mkBtn('dog', '🐕 Hund Gassi (8 Min)', pax.hasDog)}
        ${mkBtn('children', '🛝 Kinder Spielplatz (10 Min)', pax.childrenCount > 0)}
        ${mkBtn('shopping', '🛍️ Shoppen · 10 Min · 50 €', pax.hasWife)}
      </div>
    `;

    breakButtonsBox.querySelectorAll('.break-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = (btn as HTMLElement).dataset.break as BreakActivityKind | undefined;
        if (k) triggerBreak(k);
      });
    });

    dynActions.innerHTML = `
      ${
        activeTarget < 100
          ? `<button type="button" class="er-mini-btn" id="btn-charge-more" ${breakBusy ? 'disabled' : ''}>Ladeziel auf ${displaySoc(Math.min(100, activeTarget + 10))} erhöhen</button>`
          : ''
      }
      <button type="button" class="er-primary-btn" id="btn-unplug" ${breakBusy ? 'disabled' : ''}>
        ${
          breakBusy
            ? '⏳ Pause aktiv – Abstecken gesperrt…'
            : finished
              ? addedKwh > 0 ? 'Ladeziel erreicht – weiterfahren' : 'Nicht laden – weiterfahren'
              : 'Jetzt abstecken und weiterfahren'
        }
      </button>
    `;

    dynActions.querySelector('#btn-charge-more')?.addEventListener('click', () => {
      if (breakBusy) return;
      SoundFX.click();
      if (finished) chargeMinutes = sessionMinutes();
      activeTarget = Math.min(100, activeTarget + 10);
      quote = currentQuote();
      finished = false;
      renderChargeNumbers();
      renderActionsAndBreaks();
      startTicker();
    });

    dynActions.querySelector('#btn-unplug')?.addEventListener('click', () => {
      if (breakBusy) return;
      SoundFX.click();
      onComplete({
        addedKwh,
        minutesSpent: sessionMinutes(),
        chargingCostEur: Number(chargingCostEur.toFixed(2)),
        newSoc: currentSoc,
        activities,
        takenBreaks: takenBreakLabels
      });
    });
  };

  const renderChargeNumbers = () => {
    const kwNow = getChargingPowerKw(vehicle, station, currentSoc);
    const pctProgress = Math.min(100, Math.round(currentSoc));
    const livePred = predictLiveTripSoc(level, run, {
      overrideSocPct: currentSoc,
      skipStopKey: stopKey(run.currentLegIndex, station.id)
    });
    const predClass =
      livePred.predictedArrivalNextSocPct <= 5
        ? 'danger'
        : livePred.predictedArrivalNextSocPct < 15
          ? 'warn'
          : 'ok';

    const targetText = activeTarget > run.socPct
      ? `Bis ${displaySoc(activeTarget)} dauert das ca. ${quote.durationMinutes} Min und kostet ca. ${money(quote.costEur)} €. Essen und Toilette laufen parallel zum Laden.`
      : `Der Akku hat ${displaySoc(currentSoc)}. Das Ladeziel ist bereits erreicht.`;
    dynTop.innerHTML = `
      <div class="er-modal-head">
        <span class="er-modal-icon">⚡</span>
        <div>
          <div class="er-modal-kicker">${stationLabel}</div>
          <h3 id="er-charging-title">Ladestopp</h3>
        </div>
      </div>
      <p class="er-modal-body">Du stehst am <strong class="station-name" title="${stationName}">${stationName}</strong>
        (${NETWORK_LABELS[station.network]}), ${Math.round(kwNow)} kW, ${money(tariff.pricePerKwh)} €/kWh.
        ${targetText}</p>
      <div class="charge-soc">
        <strong>Akku ${displaySoc(currentSoc)} · Ziel ${displaySoc(activeTarget)}</strong>
        <div class="charge-soc-bar-wrap" aria-hidden="true">
          <div class="charge-soc-bar" style="width:${pctProgress}%"></div>
        </div>
      </div>
      ${renderCurve?.(currentSoc) ?? ''}
      <p class="charge-tarif-note">
        ${addedKwh > 0.05 ? `Geladen ${addedKwh.toFixed(1).replace('.', ',')} kWh · ` : ''}
        Vor Ort ${Math.round(sessionMinutes())} Min · Bisher ${money(chargingCostEur + pauseCostEur)} € · ${htmlText(tariff.usedSubscriptionName)}
      </p>
      <div class="charge-arrival-pred ${predClass}">
        <div>
          <span class="cap-kicker">Bei Abfahrt jetzt</span>
          <strong>Ankunft ${htmlText(livePred.nextStopName)} (${livePred.distanceToNextKm} km): ${displaySoc(livePred.predictedArrivalNextSocPct)}</strong>
          ${livePred.shortfall ? `<span>${htmlText(shortfallText(livePred.shortfall, vehicle.batteryKwh))}</span>` : ''}
        </div>
        ${livePred.nextStopKind === 'destination' ? '' : `<div class="cap-final">Ziel ${displaySoc(livePred.predictedFinalSocPct)}</div>`}
      </div>
      <div class="er-modal-drive-status" aria-label="Aktueller Pausenbedarf">
        <span>Toilettendrang <b>${Math.round(shownNeeds.bladderNeed)} %</b></span>
        <span>Hunger <b>${Math.round(shownNeeds.hungerNeed)} %</b></span>
        <span>Stress <b>${Math.round(shownNeeds.stress)} %</b></span>
        <time>${formatClock(level, run.elapsedMinutes + sessionMinutes())}</time>
      </div>
      ${tariff.hasMcDonaldsBonus ? '<div class="mcd-bonus-banner">🍔 EWE Go @ McDonald’s Partner-Standort: Komfort-Bonus (−12 Stress)</div>' : ''}
    `;
  };

  const chargeOneStep = (untilMinute = Infinity) => {
    let nextSoc = Math.min(activeTarget, currentSoc + 1);
    let step = measureChargeStep(vehicle, station, currentSoc, nextSoc);
    const remainingMinutes = untilMinute - chargeMinutes;
    if (step.minutes > remainingMinutes) {
      // Ein Pausenende kann mitten in einen animierten Prozent-Schritt fallen.
      let low = currentSoc;
      let high = nextSoc;
      for (let i = 0; i < 24; i++) {
        const mid = (low + high) / 2;
        if (measureChargeStep(vehicle, station, currentSoc, mid).minutes > remainingMinutes) high = mid;
        else low = mid;
      }
      nextSoc = low;
      step = measureChargeStep(vehicle, station, currentSoc, nextSoc);
      chargeMinutes = untilMinute;
    } else {
      chargeMinutes += step.minutes;
    }
    currentSoc = nextSoc;
    addedKwh += step.billedKwh;
    chargingCostEur += step.billedKwh * tariff.pricePerKwh;
    if (currentSoc >= activeTarget) {
      finished = true;
      SoundFX.chargeDone();
      if (chargeTimer !== null) window.clearInterval(chargeTimer);
      chargeTimer = null;
    }
  };

  const startTicker = () => {
    if (finished || chargeTimer !== null) return;
    chargeTimer = window.setInterval(() => {
      if (breakBusy && chargeMinutes >= activityEndMinute) return;
      chargeOneStep(breakBusy ? activityEndMinute : Infinity);
      renderChargeNumbers();
      if (finished) renderActionsAndBreaks();
    }, 360);
  };

  renderChargeNumbers();
  renderActionsAndBreaks();
  startTicker();
  return () => {
    if (chargeTimer !== null) window.clearInterval(chargeTimer);
    stopBreakAnim?.();
  };

}

import {
  CampaignSave,
  ChargerNetwork,
  LevelConfig,
  ProviderFilterMap,
  RouteOption,
  TripPlan,
  VehicleSpec
} from '../types';
import { getVehicleById } from '../data/vehicles';
import { roamingPriceForProvider } from '../data/subscriptions';
import { CHARGERS, getCityById, getEdgeById } from '../data/europeMap';
import { LEVELS } from '../data/levels';
import { WINTER_LEVEL_ID } from '../sim/WinterDriving';
import { HOTEL_AC, REST_AREA_STAY_MINUTES } from '../data/events';
import {
  getActiveRouteLegs,
  getActiveRouteOption,
  getReturnRouteOption,
  isStationOnLeg,
  levelHasReturnRoutes,
  MESSE_CHARGE_MINUTES,
  PlanForecast,
  routeOutboundLegs,
  routeReturnLegs,
  activeSignKmh,
  snapSpeedKmh
} from '../sim/RoutePlanner';
import { speedSignHtml } from './speedSign';
import { formatConsumption } from './DrivingStatus';
import { getBestPriceForStation } from '../sim/EnergyModel';
import { isProviderSubscribed } from '../phaser/MapLayout';
import { SoundFX } from '../phaser/SoundFX';
import { suggestedLegs } from './PlanningStops';
import { displaySoc, htmlText, NETWORK_LABELS, wholeEuros } from './TripDisplay';
import { adviseSubscription, routeComparisonText, subscriptionsForLevel } from './PlanningAdvice';
import { renderPlanningForecast, renderPlanStart } from './PlanningForecast';
import { PLANNING_STEPS, readPlanningView, rememberPlanningView, type PlanningStep, type PlanningView } from './PlanningView';

/** Map filter "Alle Ladestationen" starts off so the planning map stays uncluttered. */
export const DEFAULT_SHOW_ALL_CHARGERS = false;

export interface PlanningCallbacks {
  onPlanChanged: () => void;
  onViewChanged: () => void;
  onStopsChanged: (legIndex?: number) => void;
  onSelectRoute: (routeId: string) => void;
  onSelectReturnRoute: (routeId: string) => void;
  onSelectLeg: (legIndex: number) => void;
  onToggleProviderFilter: (network: ChargerNetwork) => void;
  onToggleShowChargers: () => void;
  onResetProviderFilter: () => void;
  onStartTrip: () => void;
  onSelectLevel: (levelId: string) => void;
  onOpenWinterRules: () => void;
  onOpenDealer: () => void;
}

const NET_HEX: Record<ChargerNetwork, string> = {
  tesla: '#ef4444',
  enbw: '#f97316',
  ewego: '#22c55e',
  electra: '#a855f7',
  ionity: '#ec4899',
  ac_village: '#14b8a6',
  fastned: '#f5c400',
  totalenergies: '#e10600',
  ac_dorfladen: '#d97706',
  atlante: '#0f766e',
  vianeo: '#0284c7',
  a22: '#147d83',
  neogy: '#638a24'
};

const BASE_FILTER_NETWORKS: ChargerNetwork[] = ['tesla', 'enbw', 'ewego', 'electra', 'ionity', 'ac_village'];

export function filterNetworksForLevel(level: LevelConfig): ChargerNetwork[] {
  const edgeIds = new Set(level.routeOptions.flatMap(route => route.legs.map(leg => leg.edgeId)));
  const present = new Set(CHARGERS.filter(station => edgeIds.has(station.edgeId)).map(station => station.network));
  const extras = (['fastned', 'totalenergies', 'ac_dorfladen', 'a22', 'neogy'] as ChargerNetwork[]).filter(net => present.has(net));
  if (level.id === 'level_2_family_summer') {
    const french: ChargerNetwork[] = ['tesla', 'electra', 'ionity', 'atlante', 'vianeo'];
    if (present.has('ac_dorfladen')) french.push('ac_dorfladen');
    return french;
  }
  return [...BASE_FILTER_NETWORKS.filter(net => present.has(net)), ...extras];
}

function summarizeRouteStats(opt: RouteOption, direction: 'out' | 'ret') {
  let distKm = 0;
  let elevGainM = 0;
  const edgeIds = new Set<string>();
  const legs = direction === 'ret' ? routeReturnLegs(opt) : routeOutboundLegs(opt);
  legs.forEach(l => {
    const e = getEdgeById(l.edgeId);
    distKm += e.distanceKm;
    elevGainM += l.reverse ? e.elevationLossM : e.elevationGainM;
    edgeIds.add(l.edgeId);
  });
  const stations = CHARGERS.filter(c => edgeIds.has(c.edgeId));
  const nets = Array.from(new Set(stations.map(s => NETWORK_LABELS[s.network])));
  return {
    distKm: Math.round(distKm),
    elevGainM: Math.round(elevGainM),
    chargerCount: stations.length,
    networksLabel: nets.length > 0 ? nets.join(', ') : 'Keine DC-Parks'
  };
}

export class PlanningUI {
  private root: HTMLElement;
  private filterBarEl: HTMLElement | null;
  private view = readPlanningView();
  private cb: PlanningCallbacks;

  constructor(root: HTMLElement, cb: PlanningCallbacks, filterBarEl?: HTMLElement | null) {
    this.root = root;
    this.cb = cb;
    this.filterBarEl = filterBarEl || document.getElementById('er-map-filter-bar');
  }

  get mapFocus(): 'route' | 'stage' {
    return this.view.step === 'stops' ? 'stage' : 'route';
  }

  setView(view: PlanningView): void {
    this.view = view;
  }

  render(
    level: LevelConfig,
    plan: TripPlan,
    save: CampaignSave,
    forecast: PlanForecast,
    selectedLegIndex = 0,
    providerFilter?: ProviderFilterMap,
    showChargerStations = DEFAULT_SHOW_ALL_CHARGERS
  ): void {
    const selectedVehicle = getVehicleById(plan.vehicleId);
    const hasCar = save.ownedVehicleId === selectedVehicle.id;
    const clampedLegIdx = Math.max(0, Math.min(forecast.legForecasts.length - 1, selectedLegIndex));
    const previousScroll = this.root.querySelector<HTMLElement>('.plan-scroll')?.scrollTop ?? 0;
    const tariffsOpen = this.root.querySelector<HTMLDetailsElement>('.plan-other-tariffs')?.open ?? false;
    const focusId = this.root.contains?.(document.activeElement) ? document.activeElement?.id : undefined;

    if (this.filterBarEl && providerFilter) {
      this.renderMapFilterBar(level, plan, selectedVehicle, providerFilter, showChargerStations);
    }

    const { step, all } = this.view;
    const stepContent = (id: PlanningStep) => {
      switch (id) {
        case 'route':
          return this.renderRouteComparisonBar(level, plan);
        case 'car': {
          const advice = adviseSubscription(level, forecast, selectedVehicle);
          return `
            ${this.renderOwnedVehicle(hasCar ? selectedVehicle : undefined)}
            <h3>Reisetempo</h3>
            ${this.renderStageSelect(forecast, clampedLegIdx, 'tempo')}
            ${this.renderTravelSpeed(level, plan, forecast, clampedLegIdx)}
            <h3>Ladetarif</h3>
            <p class="plan-advice"><strong>Abo-Vorschlag</strong> ${htmlText(advice.text)}</p>
            ${this.renderSubsTab(level, plan, selectedVehicle, advice.id, tariffsOpen)}`;
        }
        case 'stops':
          return this.renderStopStep(level, plan, save, forecast, clampedLegIdx);
      }
    };

    this.root.innerHTML = `
      <div class="plan-scroll">
        <div class="plan-level-row">
          <select id="er-level-select" class="er-select" aria-label="Level auswählen">
            ${LEVELS.map(l => {
              const locked = !l.playable || l.order > save.unlockedLevelOrder;
              return `<option value="${l.id}" ${l.id === level.id ? 'selected' : ''}>${l.title}${locked ? ' 🔒' : ''}</option>`;
            }).join('')}
          </select>
          <div class="plan-level-meta">
            ${!level.playable ? '<p class="plan-briefing">Kuratiertes Level · Vorschau</p>'
              : level.order > save.unlockedLevelOrder ? `<p class="plan-briefing">Spielbar nach Abschluss von Level ${level.order - 1}.</p>` : ''}
            <div class="er-budget-pill" title="Aktuell verfügbares Geld">💶 Budget: <strong>${wholeEuros(save.cashEur)}</strong></div>
          </div>
        </div>

        <div class="plan-step-bar" id="plan-step-bar">
          <div class="plan-tabs" role="${all ? 'group' : 'tablist'}" aria-label="Planungsschritte">
            ${PLANNING_STEPS.map(({ id, label }, index) =>
              `<button type="button" id="plan-tab-${id}" class="plan-tab ${step === id ? 'active' : ''}"
                data-plan-step="${id}" aria-controls="plan-section-${id}"
                ${all ? (step === id ? 'aria-current="step"' : '') : `role="tab" aria-selected="${step === id}" tabindex="${step === id ? 0 : -1}"`}>
                <span aria-hidden="true">${index + 1}</span> ${htmlText(label)}
              </button>`
            ).join('')}
          </div>
          <button type="button" id="btn-plan-all" class="plan-text-btn" aria-pressed="${all}">${all ? 'Schrittweise zeigen' : 'Alles zeigen'}</button>
        </div>

        ${PLANNING_STEPS.map(({ id, label }, index) => {
          const visible = all || step === id;
          return `
            <section class="plan-section" id="plan-section-${id}" aria-labelledby="plan-tab-${id}" ${all ? '' : 'role="tabpanel"'} ${visible ? '' : 'hidden'}>
              ${visible ? `<h2 tabindex="-1">${htmlText(label)}</h2>${stepContent(id)}${this.renderStepNavigation(index)}` : ''}
            </section>`;
        }).join('')}
      </div>
      ${renderPlanStart(level, save, forecast, selectedVehicle)}
    `;

    const scroll = this.root.querySelector<HTMLElement>('.plan-scroll');
    if (scroll) scroll.scrollTop = previousScroll;
    if (focusId) this.root.querySelector<HTMLElement>(`#${focusId}`)?.focus({ preventScroll: true });
    this.bindEvents(level, plan, save, forecast, clampedLegIdx, providerFilter, showChargerStations);
  }

  private renderStepNavigation(index: number): string {
    const previous = PLANNING_STEPS[index - 1], next = PLANNING_STEPS[index + 1];
    return `
      <div class="plan-step-nav">
        ${previous ? `<button type="button" class="plan-step-btn" data-go-step="${previous.id}">← Zurück</button>` : ''}
        ${next ? `<button type="button" class="plan-step-btn next" data-go-step="${next.id}">Weiter zu ${htmlText(next.label)} →</button>` : ''}
      </div>`;
  }

  private renderMapFilterBar(
    level: LevelConfig,
    plan: TripPlan,
    car: VehicleSpec,
    filter: ProviderFilterMap,
    showChargerStations: boolean
  ): void {
    if (!this.filterBarEl) return;
    const networks = filterNetworksForLevel(level);
    const previousScroll = this.filterBarEl.querySelector<HTMLElement>('.mfb-row')?.scrollLeft ?? 0;
    this.filterBarEl.innerHTML = `
      <div class="mfb-row" role="group" aria-label="Ladeanbieter">
        <button type="button" class="mfb-mode-btn ${showChargerStations ? 'active' : ''}" id="btn-toggle-show-chargers" aria-pressed="${showChargerStations ? 'true' : 'false'}" title="An: alle Ladestationen entlang der gewählten Route, farbig mit Abo und grau bei Ad-hoc. Aus (Standard): nur die angehakten Anbieter auf der aktuellen Etappe und deine geplanten Stopps.">
          🔌 Alle Ladestationen
        </button>
        ${networks
          .map(net => {
            const on = filter[net] !== false;
            const sub = isProviderSubscribed(net, plan.subscriptionIds, car.isTesla);
            return `
              <button type="button" class="mfb-chip ${on ? 'on' : 'off'} ${sub ? 'sub' : 'nosub'}" data-filter-net="${net}" aria-pressed="${on}" title="${NETWORK_LABELS[net]}${sub ? ' (Abo aktiv)' : ' (kein Abo)'}">
                <span class="mfb-dot" style="background:${on ? NET_HEX[net] : '#475569'}"></span>
                <span>${NETWORK_LABELS[net]}</span>
              </button>
            `;
          })
          .join('')}
      </div>
      <div class="mfb-legend">
        <span>Reichweite:</span>
        <span class="lg-dot g">25–15</span>
        <span class="lg-dot y">15–10</span>
        <span class="lg-dot o">10–5</span>
        <span class="lg-dot r">5–0 %</span>
      </div>
    `;

    const row = this.filterBarEl.querySelector<HTMLElement>('.mfb-row');
    if (row) row.scrollLeft = previousScroll;
    this.filterBarEl.querySelector('#btn-toggle-show-chargers')?.addEventListener('click', () => {
      SoundFX.click();
      this.cb.onToggleShowChargers();
    });
    this.filterBarEl.querySelectorAll('[data-filter-net]').forEach(btn => {
      btn.addEventListener('click', () => {
        const net = (btn as HTMLElement).dataset.filterNet as ChargerNetwork | undefined;
        if (!net) return;
        SoundFX.click();
        this.cb.onToggleProviderFilter(net);
      });
    });
  }

  private renderRouteOptionCards(level: LevelConfig, direction: 'out' | 'ret', activeId: string): string {
    return level.routeOptions
      .map(opt => {
        const isSelected = opt.id === activeId;
        const stats = summarizeRouteStats(opt, direction);
        const colorCss = '#' + opt.colorHex.toString(16).padStart(6, '0');
        const trafficCls =
          opt.trafficRisk === 'Hoch' ? 'high' : opt.trafficRisk === 'Mittel' ? 'med' : 'low';
        return `
          <button type="button" class="route-opt-card ${isSelected ? 'selected' : ''}" data-route-id="${opt.id}" data-route-dir="${direction}" aria-pressed="${isSelected}" style="--rc-color:${colorCss}">
            <div class="roc-top">
              <span class="roc-dot" style="background:${colorCss}"></span>
              <strong>${opt.shortLabel}</strong>
              <span class="roc-km">${stats.distKm} km</span>
            </div>
            <div class="roc-hwy">${opt.highwaySummary}</div>
            ${level.id === WINTER_LEVEL_ID ? `<div class="roc-summary">${htmlText(opt.description)}</div>` : ''}
            <div class="roc-badges">
              <span class="roc-pill traffic-${trafficCls}">🚦 Stau: ${opt.trafficRisk}</span>
              <span class="roc-pill">⛰️ ${opt.elevationProfile} (+${stats.elevGainM}m)</span>
              <span class="roc-pill">⚡ ${opt.chargingDensity} (${stats.chargerCount})</span>
            </div>
            <div class="roc-nets">${stats.networksLabel}</div>
          </button>
        `;
      })
      .join('');
  }

  private renderRouteComparisonBar(level: LevelConfig, plan: TripPlan): string {
    const outbound = getActiveRouteOption(level, plan);
    const hasReturn = levelHasReturnRoutes(level);
    const inbound = hasReturn ? getReturnRouteOption(level, plan) : null;
    const briefing = level.briefingText.split(/(?<=[.!?])\s+/).slice(0, level.order === 1 ? 1 : 2).join(' ');
    return `
      <div class="route-compare-wrap">
        <p class="plan-briefing">${htmlText(briefing)}</p>
        <p class="plan-advice">${htmlText(routeComparisonText(level, plan))}</p>
        <div class="rc-header">
          <strong>${hasReturn ? '➡️ Hinweg' : '🛣️ Route'}</strong>
          <span>Aktiv: ${outbound.shortLabel}</span>
        </div>
        <div class="route-compare-grid">
          ${this.renderRouteOptionCards(level, 'out', outbound.id)}
        </div>
        ${level.id === WINTER_LEVEL_ID ? '<button type="button" id="btn-winter-rules" class="plan-text-btn">Winterregeln im Reiseplan</button>' : ''}
        ${
          hasReturn && inbound
            ? `
        <div class="rc-header rc-header-return">
          <strong>⬅️ Rückweg</strong>
          <span>Aktiv: ${inbound.shortLabel}</span>
        </div>
        <div class="route-compare-grid">
          ${this.renderRouteOptionCards(level, 'ret', inbound.id)}
        </div>`
            : ''
        }
      </div>
    `;
  }

  private renderOwnedVehicle(vehicle?: VehicleSpec): string {
    return `
      <div class="plan-current-car">
        ${vehicle ? `<strong>${htmlText(vehicle.name)}</strong>
          <span>${vehicle.batteryKwh.toLocaleString('de-DE')} kWh · ${formatConsumption(vehicle.baseConsumption100)}</span>`
          : '<span>Du hast noch kein eigenes Auto.</span>'}
        <button type="button" class="plan-text-btn" id="btn-plan-dealer">Zum Autohändler</button>
      </div>`;
  }

  private renderSubsTab(level: LevelConfig, plan: TripPlan, car: VehicleSpec, suggestedId = 'adhoc', open = false): string {
    const supercharger = CHARGERS.find(station => station.network === 'tesla');
    const options = subscriptionsForLevel(level);
    const renderOption = (sub: typeof options[number]) => {
          const isTeslaAuto = sub.id === 'tesla_suc' && !!car.isTesla;
          const isAdhocLocked = sub.id === 'adhoc';
          const checked = isAdhocLocked || isTeslaAuto || plan.subscriptionIds.includes(sub.id);
          const roaming = roamingPriceForProvider(sub.provider);
          const ownPrice = sub.id === 'tesla_suc' && supercharger
            ? getBestPriceForStation(supercharger, [sub.id], car).pricePerKwh
            : sub.pricePerKwhOwn;
          return `
            <label class="sub-card ${checked ? 'active' : ''} ${isAdhocLocked ? 'locked' : ''}">
              <input type="checkbox" id="plan-sub-${sub.id}" class="sub-toggle" data-sub-id="${sub.id}" ${checked ? 'checked' : ''} ${isTeslaAuto || isAdhocLocked ? 'disabled' : ''} />
              <div class="sub-info">
                <div class="sub-top">
                  <strong>${isTeslaAuto ? 'Tesla Supercharger Fahrzeugtarif' : sub.name}</strong>
                  <span class="sub-fee">${isTeslaAuto ? '0,00 € (Tesla inkl.)' : isAdhocLocked ? 'Immer aktiv' : `${sub.monthlyFeeEur.toFixed(2)} €/Mt · Trip-Anteil ${sub.tripShareFeeEur.toFixed(2)} €`}</span>
                </div>
                <div class="sub-prices">Eigenes Netz: <b>${ownPrice.toFixed(2)} €/kWh</b>${
                  roaming != null
                    ? ` · Roaming: <b>${roaming.toFixed(2)} €/kWh</b> <span class="sub-roam-note">(fest je Anbieter)</span>`
                    : ' · Ad-hoc immer möglich'
                }</div>
                <div class="sub-desc">${isAdhocLocked ? 'Immer angehakt und nicht abwählbar. ' : ''}${isTeslaAuto ? 'Für dieses Fahrzeug inklusive.' : sub.bestFor}</div>
              </div>
            </label>
          `;
    };
    const recommended = options.find(sub => sub.id === suggestedId);
    return `
      ${recommended ? renderOption(recommended) : ''}
      <details class="plan-other-tariffs"${open ? ' open' : ''}>
        <summary>Weitere Ladetarife</summary>
        <div class="subs-list">${options.filter(sub => sub.id !== suggestedId).map(renderOption).join('')}</div>
      </details>`;
  }

  private renderStageSelect(forecast: PlanForecast, selectedLegIndex: number, field: 'tempo' | 'stopps'): string {
    return `
      <label class="plan-stage-picker" for="plan-stage-${field}">Etappe wählen
        <select class="er-select" id="plan-stage-${field}" data-plan-leg>
          ${forecast.legForecasts.map(leg => `<option value="${leg.legIndex}"${selectedLegIndex === leg.legIndex ? ' selected' : ''}>
            ${leg.legIndex + 1} · ${htmlText(leg.label)}
          </option>`).join('')}
        </select>
      </label>`;
  }

  private renderTravelSpeed(level: LevelConfig, plan: TripPlan, forecast: PlanForecast, index: number): string {
    const lf = forecast.legForecasts[index];
    if (!lf) return '';
    const spec = getActiveRouteLegs(level, plan)[index];
    const edge = getEdgeById(spec.edgeId);
    const vehicle = getVehicleById(plan.vehicleId);
    const maximum = snapSpeedKmh(vehicle.maxSpeedKmh, vehicle.maxSpeedKmh);
    const speed = snapSpeedKmh(lf.targetSpeedKmh, maximum);
    const sign = activeSignKmh(edge, lf.weather);
    const over = sign > 0 && speed > sign;
    const risk = lf.policeRisk > 0.45 ? 'Hohes Blitzer-Risiko' : lf.policeRisk > 0.25 ? 'Erhöhtes Blitzer-Risiko' : 'Geringes Blitzer-Risiko';
    return `
      <div class="leg-card">
        <div class="leg-top">
          ${speedSignHtml(lf.speedLimitKmh)}
          <div class="leg-title-block"><strong>${htmlText(lf.highwayName)}</strong><span>${lf.distanceKm} km · Ø ${lf.cruiseKmh} km/h im Verkehr</span></div>
        </div>
        <div class="leg-controls">
          <label for="plan-speed-${index}">Zieltempo <strong class="${over ? 'speed-over-limit' : ''}" data-speed-readout="${index}">${speed} km/h</strong></label>
          <input type="range" id="plan-speed-${index}" class="leg-speed-slider${over ? ' over-limit' : ''}" data-leg="${index}" data-sign="${sign}" min="40" max="${maximum}" step="5" value="${speed}"${over ? ' title="über dem Temposchild"' : ''} />
          <span class="leg-meta">${risk} · Verbrauch ${formatConsumption(lf.consumptionKwh100)}${edge.speedLimitRainKmh ? ` · ${edge.speedLimitRainKmh} km/h bei Regen` : ''}</span>
        </div>
      </div>`;
  }

  private renderStopStep(level: LevelConfig, plan: TripPlan, save: CampaignSave, forecast: PlanForecast, selectedLegIndex: number): string {
    const vehicle = getVehicleById(plan.vehicleId);
    const activeLegs = getActiveRouteLegs(level, plan);
    const spec = activeLegs[selectedLegIndex];
    const lf = forecast.legForecasts[selectedLegIndex];
    if (!spec || !lf) return renderPlanningForecast(level, forecast, vehicle);
    const stageChargers = CHARGERS.filter(station => isStationOnLeg(station, spec));
    const proposedLegs = suggestedLegs(level, plan, save);
    const hasSuggestions = plan.plannedStops.some(stop => proposedLegs.has(stop.legIndex));
    const count = plan.plannedStops.length;
    const hotelAc = forecast.hotelAc;
    const overnightNote = spec.overnightAtEnd
      ? `<div class="leg-overnight">🏨 Abends Übernachtung. Hotel mit AC, Spa und Frühstücksbuffet: ${HOTEL_AC.lodgingEur}&nbsp;€.
        ${hotelAc?.legIndex === lf.legIndex
          ? `Akku ${displaySoc(hotelAc.arriveSoc)} → ${displaySoc(hotelAc.departSoc)} (${hotelAc.minutes} Min. Ladezeit). ${hotelAc.reachable ? `Am Reiseziel: ${displaySoc(hotelAc.finalSocPct)}.` : 'Die Reichweite reicht auch mit Hotel-AC nicht bis ans Ziel.'}`
          : 'Das Hotel ist mit dem aktuellen Ladeplan nicht erreichbar.'}
        Die Hauptprognose rechnet mit der Hotelnacht und der Akkuladung bei Ankunft, wie im Budgethotel ohne AC. Schlafen im Auto kostet 2&nbsp;% Akku und birgt ein Einbruchrisiko von 10&nbsp;%.</div>`
      : '';

    return `
      ${this.renderStageSelect(forecast, selectedLegIndex, 'stopps')}
      <div class="plan-stops-row">
        <span>${hasSuggestions ? 'Vorschlag · ' : ''}${count === 1 ? '1 geplanter Ladestopp' : `${count} geplante Ladestopps`} insgesamt</span>
        ${count ? '<button type="button" id="btn-clear-stops" class="plan-text-btn" title="Alle Ladestopps der Reise entfernen">Stopps leeren</button>' : ''}
      </div>
      <div class="leg-card active-stage" data-leg-card="${lf.legIndex}">
        <div class="leg-top">
          <div class="leg-title-block">
            <strong>Etappe ${lf.legIndex + 1} · ${htmlText(lf.label)}</strong>
            <span class="leg-meta">${htmlText(lf.highwayName)} · ${lf.distanceKm} km</span>
          </div>
          <div class="leg-soc ${lf.endSocPct < 10 ? 'danger' : ''}">${displaySoc(lf.startSocPct)} → <strong>${displaySoc(lf.endSocPct)}</strong></div>
        </div>
        ${overnightNote}
        ${
          lf.stopSummaries.length > 0
            ? `<div class="leg-stops">
                ${lf.stopSummaries
                  .map(
                    ss => `
                    <div class="planned-stop-pill">
                      <div class="psp-info">
                        <span>⚡ <b class="station-name" title="${htmlText(ss.station.name)}">${htmlText(ss.station.name)}</b>${proposedLegs.has(lf.legIndex) ? ' · Vorschlag' : ''} · Ankunft <strong class="${ss.arriveSoc <= 8 ? 'text-danger' : ''}">${displaySoc(ss.arriveSoc)}</strong>${ss.blockedDepartSoc === undefined
                          ? ` → Abfahrt <strong>${displaySoc(ss.departSoc)}</strong> (~${ss.minutes} Min · ${ss.costEur.toFixed(2)} €)`
                          : ` · Abfahrt bei freiem Platz (50&nbsp;%): <strong>${displaySoc(ss.departSoc)}</strong> (${ss.minutes} Min · ${ss.costEur.toFixed(2)} €) · bei Belegung: <strong>${displaySoc(ss.blockedDepartSoc)}</strong>`}</span>
                        <label class="psp-soc-ctl">
                          Ladeziel <strong data-soc-readout="${ss.station.id}-${lf.legIndex}">${Math.min(100, Math.max(Math.ceil(ss.arriveSoc), ss.targetSocPct))}%</strong>
                          <input type="range" id="plan-target-${ss.station.id}-${lf.legIndex}" class="stop-target-slider" data-chg-id="${ss.station.id}" data-leg-idx="${lf.legIndex}" min="${Math.min(99, Math.max(1, Math.ceil(ss.arriveSoc)))}" max="100" step="1" value="${Math.min(100, Math.max(Math.ceil(ss.arriveSoc), ss.targetSocPct))}" />
                        </label>
                      </div>
                      <button type="button" class="stop-rm-btn" data-rm-stop="${ss.station.id}" data-rm-leg="${lf.legIndex}" title="Stopp entfernen">✕</button>
                    </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>
      <h3>Reiseprognose</h3>
      ${renderPlanningForecast(level, forecast, vehicle)}
      <div class="charger-directory">
        <h4>⚡ Ladepunkte auf dieser Etappe (${stageChargers.length})</h4>
        <div class="charger-cards">
          ${
            stageChargers.length === 0
              ? '<div class="chg-empty">Auf dieser Etappe liegen keine Ladepunkte.</div>'
              : stageChargers
            .map(st => {
              const tariff = getBestPriceForStation(st, plan.subscriptionIds, vehicle);
              const subscribed = isProviderSubscribed(st.network, plan.subscriptionIds, vehicle.isTesla);
              const plannedHere = plan.plannedStops.some(
                s => s.chargerId === st.id && s.legIndex === selectedLegIndex
              );
              return `
              <div class="chg-card ${plannedHere ? 'selected' : ''} ${subscribed ? 'with-sub' : 'roaming'}">
                <div class="chg-top">
                  <strong class="station-name" title="${htmlText(st.name)}">[${NETWORK_LABELS[st.network]}] ${htmlText(st.name)}</strong>
                  <span class="chg-kw">${st.maxKw} kW · ${st.stalls} Stalls</span>
                </div>
                <div class="chg-meta">
                  ${st.cityHint} ·
                  <b class="${subscribed ? 'price-sub-ok' : 'price-roaming'}">${tariff.pricePerKwh.toFixed(2)} €/kWh</b>
                  ${
                    subscribed && tariff.hasSubscriptionDiscount
                      ? `<span class="price-nosub">(ohne Abo: <s>${tariff.pricePerKwhWithoutSub.toFixed(2)} €</s>)</span>`
                      : `<span class="${subscribed ? '' : 'price-roaming'}">(${tariff.usedSubscriptionName})</span>`
                  }
                  · Auslastung ${Math.round(st.occupancyRisk * 100)}%
                  ${st.hasMcDonalds ? '· 🍔 McDonald’s' : ''}
                  ${st.trailerFriendly ? '· 🚐 Durchfahrt' : ''}
                  ${st.isAcOnly ? '· AC langsam' : ''}
                </div>
                ${
                  st.fairStay
                    ? `<div class="chg-flavour">Optional beim Messebesuch. Bis zu ${MESSE_CHARGE_MINUTES} Min AC-Laden innerhalb des Besuchs.</div>`
                    : st.network === 'ac_dorfladen'
                    ? `<div class="chg-flavour">Dorfladen-AC, 0,29 €/kWh Ad-hoc. Langsam, dafür günstiger Atomstrom aus dem französischen Netz.</div>`
                    : ''
                }
                <div class="chg-actions">
                  <button type="button" class="er-mini-btn add-stop-btn" data-chg-id="${st.id}" data-leg-idx="${selectedLegIndex}" ${plannedHere ? 'disabled' : ''}>${plannedHere ? '✓ Eingeplant' : st.fairStay ? '+ Messe-AC einplanen' : '+ Stopp einplanen'}</button>
                </div>
              </div>
            `;
            })
            .join('')
          }
        </div>
      </div>
    `;
  }

  private bindEvents(
    level: LevelConfig,
    plan: TripPlan,
    save: CampaignSave,
    forecast: PlanForecast,
    selectedLegIndex: number,
    providerFilter?: ProviderFilterMap,
    showChargerStations = DEFAULT_SHOW_ALL_CHARGERS
  ): void {
    this.root.querySelector('#er-level-select')?.addEventListener('change', e => {
      SoundFX.click();
      this.cb.onSelectLevel((e.target as HTMLSelectElement).value);
    });

    this.root.querySelector('#btn-winter-rules')?.addEventListener('click', () => {
      SoundFX.click();
      this.cb.onOpenWinterRules();
    });

    this.root.querySelector('#btn-clear-stops')?.addEventListener('click', () => {
      SoundFX.click();
      plan.plannedStops = [];
      this.cb.onStopsChanged();
    });

    this.root.querySelectorAll('.route-opt-card').forEach(card => {
      card.addEventListener('click', () => {
        const routeId = (card as HTMLElement).dataset.routeId;
        const dir = (card as HTMLElement).dataset.routeDir;
        if (!routeId) return;
        if (dir === 'ret') {
          if (routeId === plan.returnRouteId) return;
          SoundFX.click();
          this.cb.onSelectReturnRoute(routeId);
          return;
        }
        if (routeId === plan.selectedRouteId) return;
        SoundFX.click();
        this.cb.onSelectRoute(routeId);
      });
    });

    this.root.querySelectorAll<HTMLSelectElement>('[data-plan-leg]').forEach(select => {
      select.addEventListener('change', () => {
        SoundFX.click();
        this.cb.onSelectLeg(Number(select.value));
      });
    });

    const changeView = (view: PlanningView, focusSection: boolean, reveal = true) => {
      SoundFX.click();
      this.setView(view);
      if (!new URLSearchParams(window.location.search).has('erpreview')) rememberPlanningView(view);
      this.render(level, plan, save, forecast, selectedLegIndex, providerFilter, showChargerStations);
      this.cb.onViewChanged?.();

      const stepPanel = this.root.querySelector<HTMLElement>(`#plan-section-${view.step}`);
      if (view.all && reveal) stepPanel?.scrollIntoView?.({ block: 'start' });
      else {
        const scroll = this.root.querySelector<HTMLElement>('.plan-scroll');
        if (scroll) scroll.scrollTop = 0;
        if (focusSection) this.root.querySelector('#plan-step-bar')?.scrollIntoView?.({ block: 'nearest' });
      }
      const focusTarget = focusSection ? stepPanel?.querySelector<HTMLElement>('h2')
        : this.root.querySelector<HTMLElement>(`#plan-tab-${view.step}`);
      focusTarget?.focus({ preventScroll: true });
    };

    this.root.querySelector('#btn-plan-all')?.addEventListener('click', () => {
      changeView({ ...this.view, all: !this.view.all }, false, false);
      this.root.querySelector<HTMLElement>('#btn-plan-all')?.focus({ preventScroll: true });
    });
    PLANNING_STEPS.forEach(({ id }, index) => {
      const step = this.root.querySelector(`#plan-tab-${id}`);
      step?.addEventListener('click', () => changeView({ ...this.view, step: id }, false));
      step?.addEventListener('keydown', event => {
        if (!(event instanceof KeyboardEvent) || this.view.all) return;
        const length = PLANNING_STEPS.length;
        const next = event.key === 'ArrowRight' ? (index + 1) % length
          : event.key === 'ArrowLeft' ? (index + length - 1) % length
          : event.key === 'Home' ? 0 : event.key === 'End' ? length - 1 : -1;
        if (next < 0) return;
        event.preventDefault();
        changeView({ ...this.view, step: PLANNING_STEPS[next].id }, false);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-go-step]').forEach(button => {
      button.addEventListener('click', () => changeView({ ...this.view, step: button.dataset.goStep as PlanningStep }, true));
    });

    this.root.querySelector('#btn-plan-dealer')?.addEventListener('click', () => {
      SoundFX.click();
      this.cb.onOpenDealer();
    });

    this.root.querySelectorAll('.sub-toggle').forEach(cbEl => {
      cbEl.addEventListener('change', () => {
        const id = (cbEl as HTMLElement).dataset.subId;
        if (!id || id === 'adhoc' || (id === 'tesla_suc' && getVehicleById(plan.vehicleId).isTesla)) return;
        SoundFX.click();
        const checked = (cbEl as HTMLInputElement).checked;
        if (checked && !plan.subscriptionIds.includes(id)) {
          plan.subscriptionIds.push(id);
        } else if (!checked) {
          plan.subscriptionIds = plan.subscriptionIds.filter(s => s !== id);
        }
        this.cb.onPlanChanged();
      });
    });

    this.root.querySelectorAll('.leg-speed-slider').forEach(slider => {
      const applySpeed = () => {
        const input = slider as HTMLInputElement;
        const legIndex = Number((slider as HTMLElement).dataset.leg);
        const val = snapSpeedKmh(Number(input.value), Number(input.max), Number(input.min));
        if (input.value !== String(val)) input.value = String(val);
        const sign = Number(input.dataset.sign || 0);
        const over = sign > 0 && val > sign;
        input.classList.toggle('over-limit', over);
        input.title = over ? 'über dem Temposchild' : '';
        const existing = plan.legPlans.find(l => l.legIndex === legIndex);
        if (existing) existing.targetSpeedKmh = val;
        else plan.legPlans.push({ legIndex, targetSpeedKmh: val });
        const readout = this.root.querySelector(`[data-speed-readout="${legIndex}"]`);
        if (readout) {
          readout.textContent = `${val} km/h`;
          readout.classList.toggle('speed-over-limit', over);
        }
      };
      slider.addEventListener('input', applySpeed);
      slider.addEventListener('change', () => {
        applySpeed();
        this.cb.onPlanChanged();
      });
    });

    this.root.querySelectorAll('.stop-target-slider').forEach(slider => {
      const applyTarget = () => {
        const chgId = (slider as HTMLElement).dataset.chgId;
        const legIdx = Number((slider as HTMLElement).dataset.legIdx);
        const val = Number((slider as HTMLInputElement).value);
        const stop = plan.plannedStops.find(s => s.chargerId === chgId && s.legIndex === legIdx);
        if (!stop) return false;
        stop.targetSocPct = val;
        const readout = this.root.querySelector(`[data-soc-readout="${chgId}-${legIdx}"]`);
        if (readout) readout.textContent = `${val}%`;
        return true;
      };
      slider.addEventListener('input', applyTarget);
      slider.addEventListener('change', () => {
        if (applyTarget()) this.cb.onStopsChanged(Number((slider as HTMLElement).dataset.legIdx));
      });
    });

    this.root.querySelectorAll('.stop-rm-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const chgId = (btn as HTMLElement).dataset.rmStop;
        const legIdx = Number((btn as HTMLElement).dataset.rmLeg);
        SoundFX.click();
        plan.plannedStops = plan.plannedStops.filter(
          s => !(s.chargerId === chgId && s.legIndex === legIdx)
        );
        this.cb.onStopsChanged(legIdx);
      });
    });

    this.root.querySelectorAll('.add-stop-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const chgId = (btn as HTMLElement).dataset.chgId;
        const targetLeg = Number((btn as HTMLElement).dataset.legIdx);
        if (!chgId || Number.isNaN(targetLeg)) return;
        SoundFX.click();
        const exists = plan.plannedStops.some(
          s => s.chargerId === chgId && s.legIndex === targetLeg
        );
        if (!exists) {
          plan.plannedStops.push({ chargerId: chgId, legIndex: targetLeg, targetSocPct: 80 });
          this.cb.onStopsChanged(targetLeg);
        }
      });
    });

    this.root.querySelector('#btn-start-trip')?.addEventListener('click', () => {
      SoundFX.click();
      this.cb.onStartTrip();
    });
  }
}

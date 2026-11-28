import {
  CampaignSave,
  ChargerNetwork,
  LevelConfig,
  ProviderFilterMap,
  RouteOption,
  TripPlan,
  VehicleSpec
} from '../types';
import { VEHICLES, getVehicleById } from '../data/vehicles';
import { SUBSCRIPTIONS, roamingPriceForProvider } from '../data/subscriptions';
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
  activeSignKmh,
  snapSpeedKmh
} from '../sim/RoutePlanner';
import { speedSignHtml } from './speedSign';
import { formatClock, formatConsumption } from './DrivingStatus';
import { getBestPriceForStation } from '../sim/EnergyModel';
import { isProviderSubscribed } from '../phaser/MapLayout';
import { SoundFX } from '../phaser/SoundFX';
import { suggestedLegs } from './PlanningStops';
import { displaySoc, forecastRating, htmlText, NETWORK_LABELS, shortfallText, tripStartDisplay, wholeEuros } from './TripDisplay';

/** Map filter "Alle Ladestationen" starts off so the planning map stays uncluttered. */
export const DEFAULT_SHOW_ALL_CHARGERS = false;

export interface PlanningCallbacks {
  onPlanChanged: () => void;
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

function subscriptionsForLevel(level: LevelConfig): typeof SUBSCRIPTIONS {
  const french = level.id === 'level_2_family_summer';
  return SUBSCRIPTIONS.filter(sub => {
    if (french && (sub.provider === 'enbw' || sub.provider === 'ewego')) return false;
    if (!french && (sub.provider === 'atlante' || sub.provider === 'vianeo')) return false;
    return true;
  });
}

function renderChargingCurveSvg(v: VehicleSpec): string {
  const w = 150;
  const h = 44;
  const maxKw = 330;
  const pts = v.chargingCurve
    .map(p => {
      const x = (p.soc / 100) * (w - 8) + 4;
      const y = h - 5 - (p.kw / maxKw) * (h - 10);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const peak = Math.max(...v.chargingCurve.map(c => c.kw));
  return `
    <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="curve-svg" aria-label="Ladekurve ${peak} kW">
      <polyline fill="none" stroke="rgba(56,189,248,0.28)" stroke-width="1" points="4,${h - 5} ${w - 4},${h - 5}" />
      <polyline fill="none" stroke="#2563eb" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${pts}" />
      <text x="${w - 4}" y="11" text-anchor="end" font-size="9" fill="currentColor" opacity="0.8">Peak ${peak} kW</text>
    </svg>
  `;
}

function summarizeRouteStats(opt: RouteOption): {
  distKm: number;
  elevGainM: number;
  chargerCount: number;
  networksLabel: string;
} {
  let distKm = 0;
  let elevGainM = 0;
  const edgeIds = new Set<string>();
  const directional = opt.legs.filter(l => !l.reverse);
  const legs = directional.length > 0 ? directional : opt.legs;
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
  private activeTab: 'car' | 'subs' | 'route' = 'car';
  private cb: PlanningCallbacks;

  constructor(root: HTMLElement, cb: PlanningCallbacks, filterBarEl?: HTMLElement | null) {
    this.root = root;
    this.cb = cb;
    this.filterBarEl = filterBarEl || document.getElementById('er-map-filter-bar');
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
    const winter = level.id === WINTER_LEVEL_ID;
    const start = tripStartDisplay(selectedVehicle, save, forecast.valid);
    const proposedLegs = suggestedLegs(level, plan, save);
    const hasSuggestions = plan.plannedStops.some(stop => proposedLegs.has(stop.legIndex));
    const clampedLegIdx = Math.max(0, Math.min(forecast.legForecasts.length - 1, selectedLegIndex));

    if (this.filterBarEl && providerFilter) {
      this.renderMapFilterBar(level, plan, selectedVehicle, providerFilter, showChargerStations);
    }

    this.root.innerHTML = `
      <div class="plan-header-card">
        <div class="plan-level-row">
          <select id="er-level-select" class="er-select" aria-label="Level auswählen">
            ${LEVELS.map(l => {
              const unlocked = l.order <= save.unlockedLevelOrder;
              const lockTag = !l.playable
                ? ' 🔒 (Kuratiert · Vorschau)'
                : !unlocked
                  ? ` 🔒 (nach Level ${l.order - 1})`
                  : '';
              return `<option value="${l.id}" ${l.id === level.id ? 'selected' : ''}>${l.title}${lockTag}</option>`;
            }).join('')}
          </select>
          <div class="er-budget-pill" title="Aktuell verfügbares Geld">
            💶 Budget: <strong>${wholeEuros(save.cashEur)}</strong>
          </div>
        </div>
        ${winter ? '' : `<p class="plan-briefing">${level.briefingText}</p>`}
        <p class="plan-briefing">Plane zuerst genug Reichweite bis zu jedem Halt ein. Mehr Restakku am Ziel kann Punkte kosten. Die Prognose zeigt den Abzug für deinen Plan.</p>
        ${winter ? '' : `<div class="plan-rules-chips">
          ${level.specialRulesSummary.map(r => `<span class="rule-chip">${r}</span>`).join('')}
        </div>`}
      </div>

      ${this.renderForecastBanner(level, forecast, selectedVehicle, start)}
      <div class="plan-stops-row">
        <span>${hasSuggestions ? 'Vorschlag · ' : ''}${plan.plannedStops.length === 1 ? '1 geplanter Ladestopp' : `${plan.plannedStops.length} geplante Ladestopps`}</span>
        ${plan.plannedStops.length ? '<button type="button" id="btn-clear-stops" class="plan-text-btn">Stopps leeren</button>' : ''}
      </div>
      ${this.renderRouteComparisonBar(level, plan)}

      <div class="stage-quick-bar" aria-label="Aktive Etappe wählen">
        <span class="sqb-label">📍 Etappe:</span>
        <div class="sqb-pills">
          ${forecast.legForecasts
            .map(
              lf => `
            <button type="button" class="sqb-pill ${lf.legIndex === clampedLegIdx ? 'active' : ''}" data-select-leg="${lf.legIndex}" title="${lf.label} (${lf.distanceKm} km)">
              E${lf.legIndex + 1}
            </button>`
            )
            .join('')}
        </div>
        <span class="sqb-active-name">${forecast.legForecasts[clampedLegIdx]?.label || ''}</span>
      </div>

      <div class="plan-tabs" role="tablist" aria-label="Planungsbereiche">
        ${(['car', 'subs', 'route'] as const).map((tab, index) =>
          `<button type="button" id="plan-tab-${tab}" class="plan-tab ${this.activeTab === tab ? 'active' : ''}" data-ptab="${tab}" role="tab" aria-controls="plan-tab-panel" aria-selected="${this.activeTab === tab}" tabindex="${this.activeTab === tab ? 0 : -1}">${['🚗 1. Fahrzeug', '💳 2. Lade-Abos', '🗺️ 3. Etappen &amp; Lader'][index]}</button>`
        ).join('')}
      </div>

      <div class="plan-tab-body" id="plan-tab-panel" role="tabpanel" aria-labelledby="plan-tab-${this.activeTab}">
        ${this.activeTab === 'car' ? this.renderVehiclesTab(plan, save) : ''}
        ${this.activeTab === 'subs' ? this.renderSubsTab(level, plan, selectedVehicle) : ''}
        ${this.activeTab === 'route' ? this.renderRouteTab(level, plan, forecast, clampedLegIdx, proposedLegs) : ''}
      </div>

      <div class="plan-footer-cta">
        ${
          level.playable && level.order <= save.unlockedLevelOrder
            ? `${start.purchaseNote ? `<p class="plan-briefing">${start.purchaseNote}</p>` : ''}
               <button type="button" id="btn-start-trip" class="er-primary-btn ${forecast.valid ? '' : 'warn'}" ${start.affordable ? '' : 'disabled'}>${start.label}</button>`
            : level.playable
              ? `<div class="er-locked-notice">Level ${level.order} wird freigeschaltet, sobald Level ${level.order - 1} abgeschlossen ist. Die Routen kannst du schon ansehen.</div>`
              : `<div class="er-locked-notice">Dieses kuratierte Szenario ist bereits datengetrieben inkl. 3 Routen-Alternativen vorbereitet. Level 1 ist sofort komplett spielbar!</div>`
        }
      </div>
    `;

    this.bindEvents(level, plan, save, forecast, clampedLegIdx, providerFilter, showChargerStations);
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

  private renderForecastBanner(
    level: LevelConfig, f: PlanForecast, vehicle: VehicleSpec, start: ReturnType<typeof tripStartDisplay>
  ): string {
    const hrs = Math.floor(f.totalMinutes / 60);
    const mins = f.totalMinutes % 60;
    const nextCrit = f.firstStopArrivalSocPct <= 5 ? 'danger' : f.firstStopArrivalSocPct < 15 ? 'warn' : 'ok';
    const rating = forecastRating(f);
    const firstStopName = htmlText(f.firstStopName);
    const summary = f.shortfall ? shortfallText(f.shortfall, vehicle.batteryKwh)
      : rating.stable ? `Planung stabil · Min. SoC ${displaySoc(f.minSocEncountered)} · Schnitt ${formatConsumption(f.avgConsumptionKwh100)}`
      : f.warnings.length ? 'Reichweite reicht laut Prognose · Hinweise beachten.'
      : 'Reichweite reicht laut Prognose · hoher Restakku-Abzug.';

    return `
      <div class="forecast-strip">
        <div class="fc-metric"><span>Distanz</span><strong>${f.totalDistanceKm} km</strong></div>
        <div class="fc-metric">
          <span>Dauer (Ziel ${Math.floor(level.targetArrivalMinutes / 60)}h${String(level.targetArrivalMinutes % 60).padStart(2, '0')})</span>
          <strong>${hrs}h ${String(mins).padStart(2, '0')}m</strong>
          ${level.id === 'level_2_family_summer'
            ? `<span>Abfahrt ${formatClock(level, 0)}${f.valid ? ` · Ankunft ca. ${formatClock(level, f.totalMinutes)}` : ''}</span>`
            : ''}
        </div>
        <div class="fc-metric">
          <span>Strom + Abos</span><strong>${(f.estimatedChargingCostEur + f.subscriptionCostEur).toFixed(2)} €</strong>
          ${f.tollsEur > 0 ? `<span>Maut ${f.tollsEur.toFixed(2)} €</span><span>Gesamt ${f.estimatedTotalCostEur.toFixed(2)} €</span>` : ''}
          ${f.withoutMesseCharge ? '<span>Bei freiem Messe-Ladepunkt</span>' : ''}
        </div>
        <div class="fc-metric ${nextCrit}" title="Prognostizierter Akkustand bei Ankunft am nächsten geplanten Ziel">
          <span class="station-name" title="${firstStopName}">Ankunft: ${firstStopName}</span>
          <strong>${displaySoc(f.firstStopArrivalSocPct)} SoC</strong>
        </div>
        <div class="fc-metric">
          <span>Restakku-Wertung</span>
          <strong>${rating.target}</strong>
          <span>${rating.detail}</span>
          ${f.withoutMesseCharge ? `<span>Ohne Messe-AC: ${f.withoutMesseCharge.reachable ? `${displaySoc(f.withoutMesseCharge.finalSocPct)} am Ziel` : 'Reichweite reicht nicht'}</span>` : ''}
        </div>
        <div class="fc-metric">
          <span>${start.buying ? 'Rest nach Autokauf' : 'Budget mit eigenem Auto'}</span>
          <strong>${start.affordable ? wholeEuros(start.balance) : 'Budget reicht nicht'}</strong>
        </div>
      </div>
      <div class="${rating.stable ? 'forecast-ok' : 'forecast-warnings'}">
        <div>${rating.stable ? '✓' : '⚠️'} ${htmlText(summary)}</div>
        ${f.warnings.map(warning => `<div>${htmlText(warning)}</div>`).join('')}
      </div>
    `;
  }

  private renderRouteOptionCards(level: LevelConfig, direction: 'out' | 'ret', activeId: string): string {
    return level.routeOptions
      .map(opt => {
        const isSelected = opt.id === activeId;
        const stats = summarizeRouteStats(opt);
        const colorCss = '#' + opt.colorHex.toString(16).padStart(6, '0');
        const trafficCls =
          opt.trafficRisk === 'Hoch' ? 'high' : opt.trafficRisk === 'Mittel' ? 'med' : 'low';
        return `
          <button type="button" class="route-opt-card ${isSelected ? 'selected' : ''}" data-route-id="${opt.id}" data-route-dir="${direction}" style="--rc-color:${colorCss}">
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
    return `
      <div class="route-compare-wrap">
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

  private renderVehiclesTab(plan: TripPlan, save: CampaignSave): string {
    return `
      <div class="vehicle-grid">
        ${VEHICLES.map(v => {
          const isOwned = save.ownedVehicleId === v.id;
          const isSelected = plan.vehicleId === v.id;
          const unlocked = v.unlockLevel <= save.unlockedLevelOrder;
          const affordable = isOwned || save.cashEur >= v.priceEur;
          const disabled = !unlocked || !affordable;
          const statusLabel = !unlocked
            ? `Ab Level ${v.unlockLevel}`
            : isOwned
              ? 'Im Besitz'
              : `${v.priceEur.toLocaleString('de-DE')} €`;
          return `
            <button type="button" class="vehicle-card ${isSelected ? 'selected' : ''} ${disabled ? 'locked' : ''}" data-car-id="${v.id}" ${!unlocked ? 'disabled' : ''}>
              <div class="vc-top">
                <div>
                  <div class="vc-name">${v.name}</div>
                  <div class="vc-sub">${v.batteryKwh} kWh ${v.chemistry} · max ${v.maxSpeedKmh} km/h · Komfort ${v.comfortRating}/10</div>
                </div>
                <span class="vc-price ${!affordable && unlocked ? 'over' : ''}">${statusLabel}</span>
              </div>
              <div class="vc-mid">
                <div class="vc-stats">
                  <span>⚡ ${formatConsumption(v.baseConsumption100, 'kWh/100')}</span>
                  <span>🔌 AC ${v.acMaxKw} kW</span>
                  <span>🪝 ${v.towingCapacityKg > 0 ? v.towingCapacityKg + ' kg' : 'Kein Haken'}</span>
                  ${
                    v.superchargerFree
                      ? '<span class="tesla-tag free">Supercharger gratis!</span>'
                      : v.isTesla
                        ? '<span class="tesla-tag abo">Supercharger Abo inkl.</span>'
                        : ''
                  }
                </div>
                ${renderChargingCurveSvg(v)}
              </div>
              <div class="vc-tagline">${v.tagline}</div>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  private renderSubsTab(level: LevelConfig, plan: TripPlan, car: VehicleSpec): string {
    const supercharger = CHARGERS.find(station => station.network === 'tesla');
    return `
      <div class="subs-list">
        ${subscriptionsForLevel(level).map(sub => {
          const isTeslaAuto = sub.id === 'tesla_suc' && !!car.isTesla;
          const isAdhocLocked = sub.id === 'adhoc';
          const checked = isAdhocLocked || isTeslaAuto || plan.subscriptionIds.includes(sub.id);
          const roaming = roamingPriceForProvider(sub.provider);
          const ownPrice = sub.id === 'tesla_suc' && supercharger
            ? getBestPriceForStation(supercharger, [sub.id], car).pricePerKwh
            : sub.pricePerKwhOwn;
          return `
            <label class="sub-card ${checked ? 'active' : ''} ${isAdhocLocked ? 'locked' : ''}">
              <input type="checkbox" class="sub-toggle" data-sub-id="${sub.id}" ${checked ? 'checked' : ''} ${isTeslaAuto || isAdhocLocked ? 'disabled' : ''} />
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
        }).join('')}
      </div>
    `;
  }

  private renderRouteTab(
    level: LevelConfig,
    plan: TripPlan,
    forecast: PlanForecast,
    selectedLegIndex: number,
    proposedLegs: ReadonlySet<number>
  ): string {
    const vehicle = getVehicleById(plan.vehicleId);
    const activeRoute = getActiveRouteOption(level, plan);
    const returnRoute = levelHasReturnRoutes(level) ? getReturnRouteOption(level, plan) : null;
    const activeLegs = getActiveRouteLegs(level, plan);
    const selectedSpec = activeLegs[selectedLegIndex];
    const stageChargers = CHARGERS.filter(station => isStationOnLeg(station, selectedSpec));
    const selectedForecast = forecast.legForecasts[selectedLegIndex];
    let previousReturn: boolean | null = null;
    const overnightIdx = activeLegs.findIndex(leg => leg.overnightAtEnd);
    const overnightCity =
      overnightIdx >= 0
        ? getCityById(
            activeLegs[overnightIdx].reverse
              ? getEdgeById(activeLegs[overnightIdx].edgeId).fromCityId
              : getEdgeById(activeLegs[overnightIdx].edgeId).toCityId
          ).name
        : '';

    return `
      <div class="route-active-summary">
        <strong>Hinweg: ${activeRoute.name}</strong>
        ${returnRoute ? `<strong class="route-return-name">Rückweg: ${returnRoute.name}</strong>` : ''}
        ${level.id === WINTER_LEVEL_ID ? '' : `<p>${activeRoute.description}</p>`}
        ${returnRoute && returnRoute.id !== activeRoute.id ? `<p>${returnRoute.description}</p>` : ''}
      </div>
      ${
        overnightCity
          ? `<div class="overnight-plan-note">🏨 Übernachtung in <b>${overnightCity}</b> nach Etappe ${overnightIdx + 1}. Im Hotel mit AC oder im Budgethotel bleibst du ${HOTEL_AC.stayMinutes / 60} Stunden, im Auto am Rastplatz ${REST_AREA_STAY_MINUTES / 60} Stunden. Kosten: 0–${HOTEL_AC.lodgingEur} €.</div>`
          : ''
      }

      <div class="route-legs-list">
        ${forecast.legForecasts
          .map(lf => {
            const spec = activeLegs[lf.legIndex];
            const isReturn = !!spec?.reverse;
            let directionHeader = '';
            if (returnRoute && previousReturn !== isReturn) {
              previousReturn = isReturn;
              const routeName = isReturn ? returnRoute.shortLabel : activeRoute.shortLabel;
              directionHeader = `<div class="leg-direction">${isReturn ? '⬅️ Rückweg' : '➡️ Hinweg'} · ${routeName}</div>`;
            }
            const isSelectedLeg = lf.legIndex === selectedLegIndex;
            const edgeForLeg = spec ? getEdgeById(spec.edgeId) : undefined;
            const sliderMax = snapSpeedKmh(vehicle.maxSpeedKmh, vehicle.maxSpeedKmh);
            const sliderMin = Math.min(40, sliderMax);
            const speedVal = snapSpeedKmh(lf.targetSpeedKmh, sliderMax, sliderMin);
            const riskBadge =
              lf.policeRisk > 0.45
                ? '<span class="risk-pill high">📸 Blitzer-Risiko!</span>'
                : lf.policeRisk > 0.25
                  ? '<span class="risk-pill med">⚠️ Erhöhtes Risiko</span>'
                  : '<span class="risk-pill low">🟢 Sicher</span>';
            const trafficPct = Math.round(lf.trafficRisk * 100);
            const rainCap = edgeForLeg?.speedLimitRainKmh;
            const posted = edgeForLeg && edgeForLeg.speedLimitKmh > 0 ? edgeForLeg.speedLimitKmh : 0;
            const rainActive = lf.weather === 'rain' || lf.weather === 'storm';
            const signKmh = edgeForLeg ? activeSignKmh(edgeForLeg, lf.weather) : 0;
            const overLimit = signKmh > 0 && speedVal > signKmh;
            const rainNote = rainCap
              ? `<div class="leg-rain-cap">🌧️ Frankreich: ${posted || 130} km/h, bei Regen ${rainCap} km/h.${rainActive ? ` Diese Etappe ist Regen, das Tempo startet bei ${rainCap}.` : ''}</div>`
              : '';
            const hotelAc = forecast.hotelAc;
            const overnightNote = spec?.overnightAtEnd
              ? `<div class="leg-overnight">🏨 Abends Übernachtung. Hotel mit AC, Spa und Frühstücksbuffet: ${HOTEL_AC.lodgingEur}&nbsp;€.
                ${hotelAc?.legIndex === lf.legIndex
                  ? `Akku ${displaySoc(hotelAc.arriveSoc)} → ${displaySoc(hotelAc.departSoc)} (${hotelAc.minutes} Min. Ladezeit). ${hotelAc.reachable ? `Am Reiseziel: ${displaySoc(hotelAc.finalSocPct)}.` : 'Die Reichweite reicht auch mit Hotel-AC nicht bis ans Ziel.'}`
                  : 'Das Hotel ist mit dem aktuellen Ladeplan nicht erreichbar.'}
                Die Hauptprognose rechnet mit der Hotelnacht und der Akkuladung bei Ankunft, wie im Budgethotel ohne AC. Schlafen im Auto kostet 2&nbsp;% Akku und birgt ein Einbruchrisiko von 10&nbsp;%.</div>`
              : '';
            return `
            ${directionHeader}
            <div class="leg-card ${isSelectedLeg ? 'active-stage' : ''}" data-leg-card="${lf.legIndex}">
              <div class="leg-top">
                ${speedSignHtml(lf.speedLimitKmh)}
                <div class="leg-title-block">
                  <strong>${isSelectedLeg ? '📍 ' : ''}Etappe ${lf.legIndex + 1}: ${lf.label}</strong>
                  <span class="leg-meta">${lf.highwayName} · ${lf.distanceKm} km · ⛰️ +${lf.elevationGainM}/-${lf.elevationLossM}m · 🚦 Stau ${trafficPct}% · ${lf.weather}${edgeForLeg?.tollEur ? ` · Maut ${edgeForLeg.tollEur.toFixed(2)} €` : ''}</span>
                </div>
                <div class="leg-soc ${lf.endSocPct < 10 ? 'danger' : ''}">
                  ${displaySoc(lf.startSocPct)} → <strong>${displaySoc(lf.endSocPct)}</strong>
                </div>
              </div>
              <div class="leg-controls">
                <label>Zieltempo: <strong class="${overLimit ? 'speed-over-limit' : ''}" data-speed-readout="${lf.legIndex}"${overLimit ? ' title="über dem Temposchild"' : ''}>${speedVal} km/h</strong> (max. ${sliderMax}) · Ø ${lf.cruiseKmh} km/h im Verkehr (${formatConsumption(lf.consumptionKwh100)})</label>
                <input type="range" class="leg-speed-slider${overLimit ? ' over-limit' : ''}" data-leg="${lf.legIndex}" data-sign="${signKmh}" min="${sliderMin}" max="${sliderMax}" step="5" value="${speedVal}"${overLimit ? ' title="über dem Temposchild"' : ''} />
                ${riskBadge}
              </div>
              ${rainNote}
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
                                <input type="range" class="stop-target-slider" data-chg-id="${ss.station.id}" data-leg-idx="${lf.legIndex}" min="${Math.min(99, Math.max(1, Math.ceil(ss.arriveSoc)))}" max="100" step="1" value="${Math.min(100, Math.max(Math.ceil(ss.arriveSoc), ss.targetSocPct))}" />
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
          `;
          })
          .join('')}
      </div>

      <div class="charger-directory">
        <h4>⚡ Ladepunkte Etappe ${selectedLegIndex + 1}${selectedForecast ? `: ${selectedForecast.label}` : ''} (${stageChargers.length})</h4>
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

    this.root.querySelectorAll('[data-select-leg]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number((btn as HTMLElement).dataset.selectLeg);
        SoundFX.click();
        this.cb.onSelectLeg(idx);
      });
    });

    this.root.querySelectorAll('[data-leg-card]').forEach(card => {
      card.addEventListener('click', e => {
        const target = e.target as HTMLElement;
        if (target.closest('input, button, label')) return;
        const idx = Number((card as HTMLElement).dataset.legCard);
        if (idx === selectedLegIndex) return;
        SoundFX.click();
        this.cb.onSelectLeg(idx);
      });
    });

    const tabs = ['car', 'subs', 'route'] as const;
    this.root.querySelectorAll<HTMLElement>('.plan-tab').forEach((btn, index) => {
      const activate = (tab: typeof tabs[number]) => {
        SoundFX.click();
        this.activeTab = tab;
        this.render(level, plan, save, forecast, selectedLegIndex, providerFilter, showChargerStations);
        this.root.querySelector<HTMLElement>(`#plan-tab-${tab}`)?.focus({ preventScroll: true });
      };
      btn.addEventListener('click', () => activate(tabs[index]));
      btn.addEventListener('keydown', event => {
        const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
          : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
          : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
        if (next < 0) return;
        event.preventDefault();
        activate(tabs[next]);
      });
    });

    this.root.querySelectorAll('.vehicle-card').forEach(card => {
      card.addEventListener('click', () => {
        const id = (card as HTMLElement).dataset.carId;
        if (!id) return;
        const v = getVehicleById(id);
        if (v.unlockLevel > save.unlockedLevelOrder) return;
        SoundFX.click();
        plan.vehicleId = id;
        this.cb.onPlanChanged();
      });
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

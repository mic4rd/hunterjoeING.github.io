import { SingleTrackScene } from './phaser/SingleTrackScene';
import { ScotlandDrive } from './ui/ScotlandDrive';
import { TOUR_SAVE_KEY, type TourSession } from './sim/TourSession';
import * as Phaser from 'phaser';
import {
  CampaignSave,
  ChargerNetwork,
  ChargerStation,
  CityDrivePreset,
  CityPoliceOffense,
  CollisionInfo,
  EventChoice,
  LevelConfig,
  ProviderFilterMap,
  type RegenMode,
  RunState,
  TripPlan,
  WeatherKind,
  WifeDialogueChoice
} from './types';
import { getLevelById } from './data/levels';
import { getVehicleById } from './data/vehicles';
import { getChargerById, getCityById, getEdgeById } from './data/europeMap';
import { buildSectionControlEvent, buildSpeedTrapEvent, buildTailgateEvent, getEventById, getWifeDialogueById, randomMesseReport } from './data/events';
import { BRAKE_OVERHEAT_EVENT, buildChainRequirement, CHAIN_CHECK_EVENT, chainFittingChoice, REGEN_EVENT } from './data/alpineEvents';
import { ALPINE_PASS_PRESET, chainCheckOccurs } from './sim/AlpineDriving';
import { buildWinterQueueEvent, WINTER_START_EVENT } from './data/winterEvents';
import { computeSubscriptionTripCost } from './sim/EnergyModel';
import { WINTER_LEVEL_ID, winterDetourEnergyKwh, winterQueueCars } from './sim/WinterDriving';
import { aachenCityDrive, isAachenCity } from './sim/AachenCity';
import { applyMontpellierWeather, MONTPELLIER_PREVIEW_HOUR } from './sim/CoastalLight';
import { isRegionalCity, koelnMotorway, regionalCityDrive } from './sim/RegionalCity';
import { isWinterCity, winterCityDrive, WINTER_CITY_MINUTES } from './sim/WinterCity';
import {
  SECTION_CONTROL_EVENT_ID, TUNNEL_CLOSURE_EVENT_ID, TUNNEL_DETOUR_CHOICE_ID, WINTER_TUNNEL
} from './sim/WinterTunnel';
import { findWinterQueueAlternative } from './sim/WinterCharging';
import { newRunId, submitRun } from './sim/Leaderboard';
import { applyPause, applyStress, applyUnplannedToiletStop, UNPLANNED_TOILET_STOP } from './sim/PauseEffects';
import {
  CITY_TRANSITION_MINUTES,
  estimateHotelCharge,
  estimateMesseCharge,
  evaluateStopSkip,
  evaluateTripPlan,
  findReachableAdditionalStop,
  getActiveRouteLegs,
  getRoadStopDecision,
  getMesseChargerForVisit,
  isPendingStop,
  isStationOnLeg,
  MESSE_VISIT_MINUTES,
  NO_REACHABLE_CHARGER,
  predictLiveTripSoc,
  snapSpeedKmh,
  stopKey,
  switchReturnRouteInPlan,
  switchRouteInPlan
} from './sim/RoutePlanner';
import { evaluateRun, hasRelaxedBeachFinale } from './sim/ScoringEngine';
import { propertyDamageMessage, propertyDamagePoints, PROPERTY_DAMAGE_COOLDOWN_MS, type PropertyDamage } from './sim/PropertyDamage';
import { loadCampaignSave, migrateCampaignSave, resetCampaignSave, saveCampaignState } from './sim/SaveState';
import { buyVehicle, creditTripPrize, recordVehicleTrip, vehicleAllowed } from './sim/VehicleOwnership';
import { ShowroomScene } from './phaser/ShowroomScene';
import { DealerUI } from './ui/DealerUI';
import { BootScene } from './phaser/BootScene';
import { EuropeMapScene } from './phaser/EuropeMapScene';
import { AutobahnScene } from './phaser/AutobahnScene';
import { CityDriveScene } from './phaser/CityDriveScene';
import { computeCityLightingProfile } from './phaser/CityTraffic';
import { MontpellierFinaleScene } from './phaser/MontpellierFinaleScene';
import { MontpellierBeachArrivalScene } from './phaser/MontpellierBeachArrivalScene';
import { SirmioneFinaleScene } from './phaser/SirmioneFinaleScene';
import { type AlpineEvent, ERoadtripBridge, TouchInput, resetTouchInput, touchPointerCount } from './phaser/GameBridge';
import { PlanningUI, DEFAULT_SHOW_ALL_CHARGERS } from './ui/PlanningUI';
import { DrivingHUD } from './ui/DrivingHUD';
import { drivingOverlayOpen } from './ui/HighwayDisplay';
import { formatClock, formatConsumption, renderDriveStatus } from './ui/DrivingStatus';
import { ChargingCompletePayload, EventModal } from './ui/EventModal';
import { ResultsUI } from './ui/ResultsUI';
import { createPlayerPlan, loadPlayerRoute, rememberPlanningStops } from './ui/PlanningStops';
import { planningPreviewView, STOPPS_PREVIEWS } from './ui/PlanningView';
import { displayLiveSoc, displaySoc, htmlText, renderWinterRules, shortfallText } from './ui/TripDisplay';
import { GameControls } from './ui/GameControls';
import { isScotlandPreview, ScotlandPlanner, type ScotlandPreview } from './ui/ScotlandPlanner';
import { SCOTLAND_LEVEL_ID } from './data/routes/scotlandTour';

function createDefaultProviderFilter(): ProviderFilterMap {
  return {
    tesla: true,
    enbw: true,
    ewego: true,
    electra: true,
    ionity: true,
    ac_village: true,
    fastned: true,
    totalenergies: true,
    ac_dorfladen: true,
    atlante: true,
    vianeo: true,
    a22: true,
    neogy: true
  };
}

const FIRST_LEVEL_ID = 'level_1_aachen_hannover';

class ERoadtripController {
  private save: CampaignSave;
  private level: LevelConfig;
  private plan: TripPlan;
  private game!: Phaser.Game;
  private bridge: ERoadtripBridge;

  private plannerEl: HTMLElement;
  private planningUI: PlanningUI;
  private tourDrive?: ScotlandDrive;
  private scotlandUI: ScotlandPlanner;
  private pendingFollowUp: { eventId: string; chance: number } | null = null;
  private drivingHUD: DrivingHUD;
  private eventModal: EventModal;
  private resultsUI: ResultsUI;
  private stageWrapEl: HTMLElement;
  private controls: GameControls;
  private dealer: DealerUI;
  private dealerLevel?: LevelConfig;
  private dealerReturnPlan?: TripPlan;
  private lastPropertyImpact?: { run: RunState; timeMs: number };

  constructor() {
    this.save = loadCampaignSave();
    this.level = getLevelById(FIRST_LEVEL_ID);
    const startCarId = this.save.ownedVehicleId || 'mg4_standard';
    this.plan = createPlayerPlan(this.level, startCarId, this.save);

    this.stageWrapEl = document.getElementById('er-workspace')!;
    this.plannerEl = document.getElementById('er-planner-panel')!;
    const hudEl = document.getElementById('er-driving-hud')!;
    const touchEl = document.getElementById('er-touch-controls')!;
    const modalEl = document.getElementById('er-modal-overlay')!;
    const resultsEl = document.getElementById('er-results-overlay')!;

    this.eventModal = new EventModal(modalEl, () => {
      const run = this.bridge.runState;
      return run ? renderDriveStatus(this.level, run) : '';
    });

    this.bridge = {
      level: this.level,
      plan: this.plan,
      runState: null,
      selectedLegIndex: 0,
      providerFilter: createDefaultProviderFilter(),
      showChargerStations: DEFAULT_SHOW_ALL_CHARGERS,
      timeScale: 5,
      paused: false,
      touch: TouchInput,
      isLightTheme: () => document.documentElement.getAttribute('data-theme') !== 'dark',

      onBootReady: () => this.openInitialScreen(),

      onMapSelectCharger: (station: ChargerStation, legIndex: number) => {
        if (this.bridge.planningMapFocus === 'stage' && this.bridge.selectedLegIndex !== legIndex) {
          this.selectLeg(legIndex);
          return;
        }
        this.toggleChargerInPlan(station, legIndex);
      },

      onMapSelectRoute: (routeId: string) => {
        this.selectRoute(routeId);
      },

      onMapSelectLeg: (legIndex: number) => {
        this.selectLeg(legIndex);
      },

      onAutobahnHudTick: (run: RunState) => {
        this.drivingHUD.update(this.level, run, this.bridge.timeScale);
      },
      onAutobahnCockpitLayout: layout => this.drivingHUD.setCockpitLayout(layout),
      onAutobahnCockpitAvailability: (paused, overlayOpen) => this.drivingHUD.setCockpitAvailability(paused, overlayOpen),

      onCityStressChanged: run => this.drivingHUD.update(this.level, run, this.bridge.timeScale),
      onCityGuidanceChanged: guidance => this.drivingHUD.updateCityGuidance(guidance),

      onTriggerChargerSegment: (station: ChargerStation) => {
        this.handleRoadChargerArrival(station);
      },

      onTriggerCitySegment: (preset: CityDrivePreset) => {
        this.enterCitySegment(preset);
      },

      onCitySegmentComplete: (preset, cleanArrival) => {
        this.handleCitySegmentComplete(preset, cleanArrival);
      },

      onAlpineEvent: event => this.handleAlpineEvent(event),

      onDynamicEventTrigger: (eventId: string) => {
        this.handleDynamicEvent(eventId);
      },

      onWifeDialogueTrigger: (dialogueId: string) => {
        this.handleWifeDialogue(dialogueId);
      },

      onCollisionEvent: (info: CollisionInfo) => {
        this.handleCollision(info);
      },

      onPropertyImpact: damage => this.recordPropertyImpact(damage),
      onDestinationArrival: () => this.handleDestinationArrival(),

      onCityPoliceActive: active => this.drivingHUD.setCityPoliceActive(active),
      onCityPoliceStop: (offense, onResolved) => this.handleCityPoliceStop(offense, onResolved),

      onBatteryDepleted: () => {
        this.handleBatteryDepleted();
      }
    };

    this.planningUI = new PlanningUI(this.plannerEl, {
      onPlanChanged: () => {
        this.renderPlanning();
      },
      onViewChanged: () => {
        this.bridge.planningMapFocus = this.planningUI.mapFocus;
        this.fitPlanningMap();
      },
      onStopsChanged: legIndex => this.saveStops(legIndex),
      onSelectRoute: (routeId: string) => {
        this.selectRoute(routeId);
      },
      onSelectReturnRoute: (routeId: string) => {
        this.selectReturnRoute(routeId);
      },
      onSelectLeg: (legIndex: number) => {
        this.selectLeg(legIndex);
      },
      onToggleProviderFilter: (network: ChargerNetwork) => {
        this.bridge.providerFilter[network] = !this.bridge.providerFilter[network];
        this.renderPlanning();
      },
      onToggleShowChargers: () => {
        this.bridge.showChargerStations = !this.bridge.showChargerStations;
        this.renderPlanning();
      },
      onResetProviderFilter: () => {
        this.bridge.providerFilter = createDefaultProviderFilter();
        this.renderPlanning();
      },
      onStartTrip: () => this.startTrip(),
      onOpenDealer: () => this.openDealer(),
      onOpenWinterRules: () => this.eventModal.showMapPeek(renderWinterRules(this.level), () => undefined, 'Reiseplan', 'Zurück zur Planung'),
      onSelectLevel: (levelId: string) => {
        this.returnToPlanning(levelId);
      }
    });

    this.scotlandUI = new ScotlandPlanner(this.plannerEl, {
      onLevel: id => this.returnToPlanning(id),
      onMap: legId => this.refreshScotlandMap(legId),
      onTour: session => this.startTour(session)
    });

    if (new URLSearchParams(window.location.search).has('erpreview')) {
      const debugWindow = window as Window & { __erRun?: () => RunState | null };
      debugWindow.__erRun = () => this.bridge.runState;
    }

    this.drivingHUD = new DrivingHUD(hudEl, touchEl, {
      onHighwayDisplay: display => { this.bridge.highwayDisplay = display; },
      isHighwayInputBlocked: () => this.bridge.paused || drivingOverlayOpen(),
      onSpeedChange: (spd: number) => {
        const run = this.bridge.runState;
        if (!run) return;
        const legs = getActiveRouteLegs(this.level, run.plan);
        if (!legs[run.currentLegIndex]) return;
        const vehicle = getVehicleById(run.plan.vehicleId);
        const next = snapSpeedKmh(spd, vehicle.maxSpeedKmh);
        const lp = run.plan.legPlans.find(x => x.legIndex === run.currentLegIndex);
        if (lp) lp.targetSpeedKmh = next;
        else run.plan.legPlans.push({ legIndex: run.currentLegIndex, targetSpeedKmh: next });
        this.drivingHUD.update(this.level, run, this.bridge.timeScale);
      },
      onTimeScaleChange: (scale: number) => {
        this.bridge.timeScale = scale;
        if (this.bridge.runState) {
          this.drivingHUD.update(this.level, this.bridge.runState, this.bridge.timeScale);
        }
      },
      onForceEarlierStop: () => {
        this.forceEarlierChargeStop();
      },
      onStopSkipDecision: (key, action) => this.changeRoadStopSkip(key, action),
      onUnplannedToiletStop: () => {
        const run = this.bridge.runState;
        if (!run) return;
        applyUnplannedToiletStop(run, getVehicleById(run.plan.vehicleId).batteryKwh);
        const { minutes, socCostPct, stressDelta } = UNPLANNED_TOILET_STOP;
        run.incidentLog.push({
          timeStr: formatClock(this.level, run.elapsedMinutes),
          title: 'Ungeplanter WC-Stopp',
          detail: `+${minutes} Min · −${socCostPct} % SoC · Harndrang 0 % · Stress ${stressDelta} %`,
          impact: 'positive'
        });
        this.drivingHUD.update(this.level, run, this.bridge.timeScale);
      },
      onToggleMapPreview: () => {
        this.openLiveMapPeek();
      },
      onTailgate: () => {
        const run = this.bridge.runState;
        if (run?.tailgateReady && !this.bridge.paused) run.tailgatePulse = true;
      }
    });

    this.resultsUI = new ResultsUI(resultsEl, {
      onKeepCarAndReplay: (nextLevelId: string) => {
        this.returnToPlanning(nextLevelId);
      },
      onOpenDealer: nextLevelId => this.openDealer(nextLevelId)
    });
    this.dealer = new DealerUI(
      document.getElementById('dealer-panel')!, document.getElementById('dealer-nav')!, {
        select: vehicle => (this.game.scene.getScene('ShowroomScene') as ShowroomScene).setVehicle(vehicle),
        buy: vehicleId => this.purchaseFromDealer(vehicleId),
        back: () => this.leaveDealer()
      }
    );

    this.controls = new GameControls({
      setPaused: paused => {
        if (this.tourDrive) {
          this.bridge.paused = paused;
          this.tourDrive.setPaused(paused);
          return true;
        }
        const run = this.bridge.runState;
        if (!run || run.completed || (paused && this.bridge.paused)) return false;
        this.bridge.paused = paused;
        this.drivingHUD.setPaused(paused);
        return true;
      },
      reset: () => this.resetCampaign(),
      openDealer: () => this.openDealer(),
      canOpenDealer: () => this.canOpenDealer(),
      boardId: () => this.level.tour ? undefined : this.level.boardId ?? 'eroadtrip_l1',
      openLocalLeaderboard: () => this.scotlandUI.showLeaderboard(),
      touchEnabled: () => this.drivingHUD.isTouchVisible(),
      toggleTouch: () => this.drivingHUD.toggleTouchOverlay(),
      map: action => {
        const map = this.game.scene.getScene('EuropeMapScene') as EuropeMapScene | undefined;
        if (action === 'in' || action === 'out') map?.zoomBy(action === 'in' ? 1.28 : 0.78);
        else if (action === 'fit') map?.fitCameraToRoute();
        else map?.zoomFullEurope();
      }
    });
    this.bootPhaser();
  }

  private bootPhaser(): void {
    const parent = document.getElementById('phaser-stage')!;
    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent,
      width: parent.clientWidth || 720,
      height: parent.clientHeight || 520,
      backgroundColor: '#0c1e38',
      pixelArt: false,
      antialias: true,
      roundPixels: false,
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 0 },
          debug: false
        }
      },
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH
      },
      scene: [BootScene, ShowroomScene, EuropeMapScene, AutobahnScene, SingleTrackScene, CityDriveScene, MontpellierBeachArrivalScene,
        MontpellierFinaleScene, SirmioneFinaleScene]
    };

    this.game = new Phaser.Game(config);
    if (typeof ResizeObserver !== 'undefined') {
      const stageObserver = new ResizeObserver(() => this.refreshStageSize());
      stageObserver.observe(parent);
      this.game.events.once(Phaser.Core.Events.DESTROY, () => stageObserver.disconnect());
    }
    this.game.scene.start('BootScene', { bridge: this.bridge });
  }

  private renderPlanning(previewOpenChargerLeg?: number): void {
    if (this.level.tour) {
      this.scotlandUI.render(this.save.unlockedLevelOrder);
      this.refreshScotlandMap();
      return;
    }
    this.bridge.planningMapFocus = this.planningUI.mapFocus;
    const forecast = evaluateTripPlan(this.level, this.plan);
    const mapScene = this.game.scene.getScene('EuropeMapScene') as EuropeMapScene | undefined;
    if (mapScene?.scene.isActive()) mapScene.refreshDynamicState(forecast);

    this.planningUI.render(
      this.level,
      this.plan,
      this.save,
      forecast,
      this.bridge.selectedLegIndex,
      this.bridge.providerFilter,
      this.bridge.showChargerStations,
      previewOpenChargerLeg
    );
  }

  private startTour(session: TourSession): void {
    this.stopAllGameplayScenes();
    this.stageWrapEl.classList.add('driving-active', 'l4-driving');
    this.plannerEl.classList.add('hidden');
    this.controls.setDriving(true);
    window.scrollTo(0, 0);
    this.tourDrive = new ScotlandDrive(session, this.stageWrapEl.querySelector('.er-stage-panel')!, {
      road: touring => {
        this.stopAllGameplayScenes();
        this.game.scene.start(touring.step.leg.roadType === 'single_track' ? 'SingleTrackScene' : 'AutobahnScene', { bridge: this.bridge, touring });
      },
      yard: rig => {
        this.stopAllGameplayScenes();
        this.game.scene.start(rig.traffic ? 'SingleTrackScene' : 'CityDriveScene', { bridge: this.bridge, rig });
      },
      exit: result => {
        this.endTour();
        this.returnToPlanning(SCOTLAND_LEVEL_ID);
        if (result) this.scotlandUI.finish(result);
      }
    });
    window.requestAnimationFrame(() => this.refreshStageSize());
  }

  private endTour(): void {
    this.tourDrive?.destroy();
    this.tourDrive = undefined;
    this.stageWrapEl.classList.remove('l4-driving');
  }

  private refreshScotlandMap(legId?: string): void {
    const scotland = this.plan.scotland;
    if (!scotland) return;
    this.plan.vehicleId = scotland.vehicleId;
    this.plan.selectedRouteId = scotland.outbound;
    this.plan.returnRouteId = scotland.inbound;
    this.bridge.planningMapFocus = 'route';
    const legs = getActiveRouteLegs(this.level, this.plan);
    if (legId) {
      const index = legs.findIndex(leg => leg.edgeId === legId);
      if (index >= 0) this.bridge.selectedLegIndex = index;
    }
    this.bridge.selectedLegIndex = Math.min(this.bridge.selectedLegIndex, legs.length - 1);
    const map = this.game.scene.getScene('EuropeMapScene') as EuropeMapScene | undefined;
    if (map?.scene.isActive()) map.refreshDynamicState();
  }

  private fitPlanningMap(): void {
    const map = this.game.scene.getScene('EuropeMapScene') as EuropeMapScene | undefined;
    if (map?.scene.isActive()) map.fitPlanningView();
  }

  private selectRoute(routeId: string): void {
    switchRouteInPlan(this.level, this.plan, routeId);
    loadPlayerRoute(this.level, this.plan, this.save);
    this.bridge.plan = this.plan;
    this.bridge.selectedLegIndex = 0;
    this.renderPlanning();
    this.fitPlanningMap();
  }

  private selectReturnRoute(routeId: string): void {
    switchReturnRouteInPlan(this.level, this.plan, routeId);
    loadPlayerRoute(this.level, this.plan, this.save);
    this.bridge.plan = this.plan;
    const legs = getActiveRouteLegs(this.level, this.plan);
    const firstReturn = legs.findIndex(leg => !!leg.reverse);
    this.bridge.selectedLegIndex = firstReturn >= 0 ? firstReturn : 0;
    this.renderPlanning();
    this.fitPlanningMap();
  }

  private selectLeg(legIndex: number): void {
    const activeLegs = getActiveRouteLegs(this.level, this.plan);
    const clamped = Math.max(0, Math.min(activeLegs.length - 1, legIndex));
    this.bridge.selectedLegIndex = clamped;
    if (this.level.tour) {
      this.refreshScotlandMap();
      return;
    }
    this.renderPlanning();
    if (this.bridge.planningMapFocus === 'stage') this.fitPlanningMap();
  }

  private toggleChargerInPlan(station: ChargerStation, legIndex: number): void {
    const leg = getActiveRouteLegs(this.level, this.plan)[legIndex];
    if (!isStationOnLeg(station, leg)) return;

    const existingStop = this.plan.plannedStops.findIndex(s => s.chargerId === station.id && s.legIndex === legIndex);
    if (existingStop >= 0) {
      this.plan.plannedStops.splice(existingStop, 1);
    } else {
      this.plan.plannedStops.push({ chargerId: station.id, legIndex, targetSocPct: 80 });
    }
    this.saveStops(legIndex);
  }

  private saveStops(legIndex?: number): void {
    rememberPlanningStops(this.level, this.plan, this.save, legIndex);
    this.persistCampaign();
    this.renderPlanning();
  }

  private startTrip(): void {
    const vehicle = getVehicleById(this.plan.vehicleId);
    if (this.save.ownedVehicleId !== vehicle.id || !this.level.playable ||
        this.level.order > this.save.unlockedLevelOrder || vehicle.unlockLevel > this.save.unlockedLevelOrder ||
        !vehicleAllowed(this.level, vehicle)) return;

    const subCost = computeSubscriptionTripCost(this.plan.subscriptionIds, vehicle);
    const clonedPlan: TripPlan = JSON.parse(JSON.stringify(this.plan));

    this.bridge.plan = clonedPlan;
    this.bridge.paused = false;
    resetTouchInput();
    this.bridge.runState = {
      levelId: this.level.id,
      leaderboardRunId: newRunId(this.level.boardId, window.ArcadeScores),
      plan: clonedPlan,
      currentLegIndex: 0,
      legProgressKm: 0,
      socPct: 96,
      elapsedMinutes: 0,
      stress: this.level.passengers.initialStress,
      peakStress: this.level.passengers.initialStress,
      bladderNeed: 10,
      hungerNeed: 22,
      energyUsedKwh: 0,
      distanceDrivenKm: 0,
      chargingCostEur: 0,
      subscriptionCostEur: subCost,
      tollsEur: 0,
      paidTollLegIndices: [],
      incidentalCostEur: 0,
      propertyDamageEur: 0,
      propertyDamagePenaltyPoints: 0,
      pauseCostEur: 0,
      lodgingCostEur: 0,
      decisionScoreAccum: 0,
      replanCount: 0,
      goodReplanCount: 0,
      chargingEfficiencyBonus: 0,
      collisionsCount: 0,
      completedStopKeys: [],
      skippedStopKeys: [],
      triggeredEventIds: [],
      wifeDialogueTriggered: false,
      incidentLog: [],
      activeWeather: 'clear',
      currentSpeedKmh: clonedPlan.legPlans[0]?.targetSpeedKmh || 130,
      isNight: false
    };

    this.stageWrapEl.classList.add('driving-active');
    this.plannerEl.classList.add('hidden');
    window.requestAnimationFrame(() => this.refreshStageSize());
    const startPreset = getActiveRouteLegs(this.level, clonedPlan)[0]?.citySegmentAtStart;
    if (this.level.id === WINTER_LEVEL_ID) {
      this.bridge.runState.activeWeather = 'snow';
      this.bridge.paused = true;
      this.eventModal.showDynamicEvent(
        WINTER_START_EVENT,
        choice => this.applyEventChoice(WINTER_START_EVENT.title, choice),
        () => this.enterCitySegment(startPreset ?? 'muenchen_start')
      );
      return;
    }
    if (startPreset) this.enterCitySegment(startPreset);
    else this.enterAutobahn();
  }

  /** Phaser's refresh() reuses the cached parent size and then silently re-reads it, so its own poll never sees the change. */
  private refreshStageSize(): void {
    const scale = this.game.scale;
    scale.getParentBounds?.();
    scale.refresh();
  }

  private stopAllGameplayScenes(): void {
    ['ShowroomScene', 'EuropeMapScene', 'AutobahnScene', 'SingleTrackScene', 'CityDriveScene', 'MontpellierBeachArrivalScene',
      'MontpellierFinaleScene', 'SirmioneFinaleScene'].forEach(k => {
      const sc = this.game.scene.getScene(k);
      if (
        sc &&
        (sc.scene.isActive() || sc.scene.isPaused() || sc.scene.isSleeping() || sc.scene.isVisible())
      ) {
        this.game.scene.stop(k);
      }
    });
  }

  private setDrivingMode(mode: 'city' | 'autobahn' | 'hidden'): void {
    this.stageWrapEl?.classList.toggle('highway-active', mode === 'autobahn');
    if (mode !== 'autobahn') this.bridge.highwayDisplay = undefined;
    this.drivingHUD.setMode(mode);
    this.controls?.setDriving(mode !== 'hidden');
  }

  private enterCitySegment(preset: CityDrivePreset, chargerId?: string, previewFx = false): void {
    this.stopAllGameplayScenes();
    resetTouchInput();
    this.bridge.paused = false;
    this.setDrivingMode('city');
    const titleMap = {
      charger_park: 'Ladepark → Freie Ladebucht',
      alpine_pass: this.bridge.runState?.alpinePass?.name ?? 'Alpenpass'
    };
    const run = this.bridge.runState;
    if (run) {
      if (preset === 'montpellier_finish') applyMontpellierWeather(run);
      if (preset === 'koeln_start' && this.level.id === 'level_2_family_summer') {
        run.isNight = computeCityLightingProfile(
          this.level.departureTimeHour, run.elapsedMinutes, preset, run.activeWeather
        ).isNight;
      }
      const routeId = preset === 'aachen_finish' ? run.plan.returnRouteId : run.plan.selectedRouteId;
      const title = isAachenCity(preset) ? aachenCityDrive(preset, this.level.order, routeId).title
        : isWinterCity(preset) ? winterCityDrive(preset, routeId).title
          : isRegionalCity(preset) ? regionalCityDrive(preset, routeId).title : titleMap[preset];
      this.drivingHUD.update(this.level, run, this.bridge.timeScale, title);
    }
    this.game.scene.start('CityDriveScene', {
      bridge: this.bridge,
      preset,
      chargerId,
      previewFx
    });
  }

  private handleAlpineEvent(event: AlpineEvent): void {
    const run = this.bridge.runState;
    if (!run) return;
    this.drivingHUD.clearTouchStates();
    if (event.kind === 'pass') {
      const requirement = buildChainRequirement(event.name);
      const fitting = chainFittingChoice();
      let fit = false;
      const enterPass = (chainsFitted: boolean) => {
        run.alpinePass = { legIndex: run.currentLegIndex, name: event.name, chainsFitted, complete: false };
        this.enterCitySegment(ALPINE_PASS_PRESET);
      };
      this.eventModal.showDynamicEvent(requirement, choice => {
        fit = choice.id === fitting.id;
        return fit ? choice.resultText : this.applyEventChoice(requirement.title, choice);
      }, () => {
        if (!fit) {
          enterPass(false);
          return;
        }
        this.eventModal.showChainFitting(fitting.timeDeltaMin, () => {
          this.applyEventChoice(requirement.title, fitting);
          enterPass(true);
        });
      });
      return;
    }

    const dialog = event.kind === 'descent' ? REGEN_EVENT : BRAKE_OVERHEAT_EVENT;
    this.eventModal.showDynamicEvent(dialog, choice => {
      if (event.kind === 'descent') {
        run.alpineDescent = { legIndex: run.currentLegIndex, mode: choice.id as RegenMode, recoveredKwh: 0, brakeHeatM: 0, overheated: false };
      }
      return this.applyEventChoice(dialog.title, choice);
    }, () => { this.bridge.paused = false; });
  }

  private enterChargerSegment(station: ChargerStation): void {
    const run = this.bridge.runState;
    if (!run) return;
    run.activeCityChargerId = station.id;
    this.enterCitySegment('charger_park', station.id);
  }

  private handleRoadChargerArrival(station: ChargerStation): void {
    const run = this.bridge.runState;
    if (!run) return;
    const stop = this.level.id === WINTER_LEVEL_ID && station.winterQueue
      ? run.plan.plannedStops.find(s => s.chargerId === station.id && s.legIndex === run.currentLegIndex)
      : undefined;
    if (!stop) {
      this.enterChargerSegment(station);
      return;
    }

    const key = stopKey(stop.legIndex, station.id);
    const cars = winterQueueCars(run.leaderboardRunId ?? run.levelId, key);
    const skip = evaluateStopSkip(this.level, run, stop);
    const alternative = findWinterQueueAlternative(this.level, run, stop, station);
    const event = buildWinterQueueEvent(station, cars, skip.allowed, alternative?.station);
    this.bridge.paused = true;
    this.drivingHUD.clearTouchStates();
    this.eventModal.showDynamicEvent(event, choice => {
      if (choice.id === 'winter_queue_skip') run.skippedStopKeys.push(key);
      if (choice.id === 'winter_queue_alternative' && alternative) {
        run.skippedStopKeys.push(key);
        if (!run.plan.plannedStops.includes(alternative.stop)) run.plan.plannedStops.push(alternative.stop);
      }
      return this.applyEventChoice(event.title, choice);
    }, () => {
      if (run.skippedStopKeys.includes(key)) this.enterAutobahn();
      else this.enterChargerSegment(station);
    });
  }

  private enterAutobahn(preview?: {
    previewWeather?: WeatherKind;
    previewRisk?: number;
    forceWorkZone?: boolean;
  }): void {
    this.stopAllGameplayScenes();
    resetTouchInput();
    this.bridge.paused = false;
    this.setDrivingMode('autobahn');
    if (this.bridge.runState) {
      this.bridge.runState.tailgateReady = false;
      this.bridge.runState.tailgatePulse = false;
      this.drivingHUD.update(this.level, this.bridge.runState, this.bridge.timeScale);
    }
    this.game.scene.start('AutobahnScene', { bridge: this.bridge, ...(preview || {}) });
  }

  private handleCitySegmentComplete(preset: CityDrivePreset, cleanArrival: boolean): void {
    const run = this.bridge.runState;
    if (!run) return;

    if (preset === 'montpellier_finish') {
      const city = regionalCityDrive(preset, run.plan.selectedRouteId);
      run.elapsedMinutes += CITY_TRANSITION_MINUTES[preset] ?? 0;
      run.incidentLog.push({
        timeStr: formatClock(this.level, run.elapsedMinutes),
        title: city.title,
        detail: cleanArrival ? city.completionLabel : 'Strandhotel nach einem Zwischenfall erreicht.',
        impact: cleanArrival ? 'positive' : 'negative'
      });
      this.handleDestinationArrival(cleanArrival, true);
      return;
    }

    if (isWinterCity(preset)) {
      const city = winterCityDrive(preset, run.plan.selectedRouteId);
      run.elapsedMinutes += WINTER_CITY_MINUTES[preset];
      run.incidentLog.push({
        timeStr: formatClock(this.level, run.elapsedMinutes),
        title: city.title,
        detail: cleanArrival ? 'Ziel ohne Zwischenfall erreicht.' : 'Ziel nach einem Zwischenfall erreicht.',
        impact: cleanArrival ? 'positive' : 'negative'
      });
      if (preset === 'muenchen_start') this.enterAutobahn();
      else this.handleDestinationArrival(cleanArrival);
      return;
    }

    if (preset === ALPINE_PASS_PRESET) {
      const pass = run.alpinePass;
      if (!pass || pass.complete) return;
      pass.complete = true;
      const landmark = pass.name === 'Jaufenpass' ? 'Passausgang' : 'Passhöhe';
      run.incidentLog.push({
        timeStr: formatClock(this.level, run.elapsedMinutes),
        title: `${pass.name} · ${landmark}`,
        detail: cleanArrival ? `${landmark} erreicht.` : `${landmark} nach einem Zwischenfall erreicht.`,
        impact: cleanArrival ? 'positive' : 'negative'
      });
      if (chainCheckOccurs(pass.chainsFitted, Math.random())) {
        this.bridge.paused = true;
        this.drivingHUD.clearTouchStates();
        this.eventModal.showDynamicEvent(CHAIN_CHECK_EVENT,
          choice => this.applyEventChoice(CHAIN_CHECK_EVENT.title, choice), () => this.enterAutobahn());
      } else {
        this.enterAutobahn();
      }
      return;
    }

    if (preset === 'aachen_start' || preset === 'koeln_start') {
      const routeId = run.plan.selectedRouteId;
      const drive = preset === 'aachen_start'
        ? aachenCityDrive(preset, this.level.order, routeId) : regionalCityDrive(preset, routeId);
      const motorway = 'motorway' in drive ? drive.motorway : drive.signLabel;
      run.elapsedMinutes += CITY_TRANSITION_MINUTES[preset] ?? 0;
      run.incidentLog.push({
        timeStr: formatClock(this.level, run.elapsedMinutes),
        title: drive.title,
        detail: cleanArrival ? drive.completionLabel : `${motorway} nach einem Zwischenfall erreicht.`,
        impact: cleanArrival ? 'positive' : 'negative'
      });
      this.enterAutobahn();
      return;
    }

    if (preset === 'charger_park') {
      const stationId = run.activeCityChargerId;
      const station = stationId ? getChargerById(stationId) : undefined;
      if (!station) {
        this.enterAutobahn();
        return;
      }

      const visitKey = stopKey(run.currentLegIndex, station.id);
      const startChargingFlow = () => {
        const stopPlan = run.plan.plannedStops.find(
          s => s.chargerId === station.id && s.legIndex === run.currentLegIndex
        );
        const targetSoc = stopPlan ? stopPlan.targetSocPct : 80;
        const arriveSoc = run.socPct;
        this.bridge.paused = true;
        this.drivingHUD.clearTouchStates();

        this.eventModal.showChargingSession(
          station,
          this.level,
          run,
          targetSoc,
          (payload: ChargingCompletePayload) => {
            run.completedStopKeys.push(visitKey);
            run.socPct = payload.newSoc;
            run.chargingCostEur += payload.chargingCostEur;
            for (const activity of payload.activities) applyPause(run, activity);
            const mcdRelief = station.hasMcDonalds && run.plan.subscriptionIds.includes('ewe_go') ? -12 : -4;
            applyPause(run, { minutes: payload.minutesSpent, stressDelta: payload.addedKwh > 0 ? mcdRelief : 0 });

            if (payload.addedKwh > 0 && arriveSoc <= 24 && payload.newSoc <= 82) {
              run.chargingEfficiencyBonus += 6;
            }

            const breakNote =
              payload.takenBreaks.length > 0 ? ` · Pausen: ${payload.takenBreaks.join(', ')}` : '';
            run.incidentLog.push({
              timeStr: formatClock(this.level, run.elapsedMinutes),
              title: `Laden: ${station.name}`,
              detail: `+${payload.addedKwh.toFixed(1)} kWh (${Math.round(arriveSoc)}% → ${Math.round(payload.newSoc)}%) in ${Math.round(payload.minutesSpent)} Min · ${payload.chargingCostEur.toFixed(2)} €${breakNote}`,
              impact: 'positive'
            });
            this.enterAutobahn();
          }
        );
      };

      if (!run.triggeredEventIds.includes(`def_${visitKey}`) && Math.random() < station.defectRisk) {
        run.triggeredEventIds.push(`def_${visitKey}`);
        const evt = getEventById('evt_charger_defect');
        if (evt) {
          this.bridge.paused = true;
          this.drivingHUD.clearTouchStates();
          this.eventModal.showDynamicEvent(
            evt,
            choice => {
              if (choice.insertNearestCharger) run.skippedStopKeys.push(visitKey);
              return this.applyEventChoice(evt.title, choice);
            },
            () => {
              if (run.skippedStopKeys.includes(visitKey)) {
                this.enterAutobahn();
              } else {
                startChargingFlow();
              }
            }
          );
          return;
        }
      }

      startChargingFlow();
      return;
    }

    if (preset === 'hannover_messe') {
      this.openHannoverMesse(run);
      return;
    }

    if (preset === 'koeln_ring') {
      const { title, road, direction } = koelnMotorway(run.plan.selectedRouteId);
      run.elapsedMinutes += CITY_TRANSITION_MINUTES.koeln_ring ?? 0;
      run.incidentLog.push({
        timeStr: formatClock(this.level, run.elapsedMinutes),
        title,
        detail: cleanArrival ? `Weiter auf der ${road} Richtung ${direction}.` : `Nach einem Zwischenfall weiter Richtung ${direction}.`,
        impact: cleanArrival ? 'positive' : 'negative'
      });
      run.currentLegIndex += 1;
      run.legProgressKm = 0;
      run.countryLimitKmh = undefined;
      this.enterAutobahn();
      return;
    }

    if (preset === 'ferry_denmark') {
      this.finishLevel(cleanArrival);
      return;
    }

    if (preset === 'aachen_finish') {
      this.finishLevel(cleanArrival);
    }
  }

  private maybeStartPreview(): void {
    const query = new URLSearchParams(window.location.search);
    const preview = query.get('erpreview');
    if (!preview) return;
    const stressedArrival = preview === 'level2arrival-stress';
    const kind = stressedArrival ? 'level2arrival' : preview;
    const highwayPreview = kind === 'autobahn' || kind === 'autobahn-needs';
    const busyCockpit = kind === 'autobahn-needs';
    const level2 = ['level2plan', 'level2hotel', 'level2arrival', 'level2rain', 'level2wc'].includes(kind);
    const winterPlanner = kind === 'level3plan' || kind === 'level3stopps';
    if (level2 || winterPlanner) {
      this.level = getLevelById(level2 ? 'level_2_family_summer' : WINTER_LEVEL_ID);
      this.bridge.level = this.level;
      if (level2) this.save.unlockedLevelOrder = Math.max(this.save.unlockedLevelOrder, this.level.order);
      this.plan = createPlayerPlan(this.level, this.save.ownedVehicleId || 'mg4_standard', this.save);
      this.bridge.plan = this.plan;
      if (kind === 'level3stopps') this.bridge.selectedLegIndex = this.plan.plannedStops[0]?.legIndex ?? 0;
      if (kind === 'level2plan' || winterPlanner) this.renderPlanning();
    }
    if (winterPlanner || STOPPS_PREVIEWS.includes(kind) || ['signs', 'plan', 'plan-auto', 'plan-alles', 'menu', 'level2plan'].includes(kind)) {
      if (kind === 'menu') {
        const map = this.game.scene.getScene('EuropeMapScene');
        map.events.once(Phaser.Scenes.Events.CREATE, () => {
          this.game.events.once(Phaser.Core.Events.POST_RENDER, () => this.controls.openMenu());
        });
      }
      this.game.scene.start('EuropeMapScene', { bridge: this.bridge });
      return;
    }
    const clonedPlan: TripPlan = JSON.parse(JSON.stringify(this.plan));
    this.bridge.plan = clonedPlan;
    this.bridge.paused = false;
    this.bridge.timeScale = 1;
    resetTouchInput();
    this.bridge.runState = {
      levelId: this.level.id,
      plan: clonedPlan,
      currentLegIndex: 0,
      legProgressKm: highwayPreview ? 13.2 : 0,
      socPct: 96,
      elapsedMinutes: 0,
      stress: busyCockpit ? 64 : this.level.passengers.initialStress,
      peakStress: busyCockpit ? 64 : this.level.passengers.initialStress,
      bladderNeed: busyCockpit ? 72 : 10,
      hungerNeed: busyCockpit ? 67 : 22,
      energyUsedKwh: 0,
      distanceDrivenKm: 0,
      chargingCostEur: 0,
      subscriptionCostEur: 0,
      tollsEur: 0,
      paidTollLegIndices: [],
      incidentalCostEur: 0,
      propertyDamageEur: 0,
      propertyDamagePenaltyPoints: 0,
      pauseCostEur: 0,
      lodgingCostEur: 0,
      decisionScoreAccum: 0,
      replanCount: 0,
      goodReplanCount: 0,
      chargingEfficiencyBonus: 0,
      collisionsCount: 0,
      completedStopKeys: [],
      skippedStopKeys: [],
      triggeredEventIds: [],
      wifeDialogueTriggered: busyCockpit,
      incidentLog: [],
      activeWeather: kind === 'tracks' || highwayPreview ? 'rain' : 'clear',
      currentSpeedKmh: clonedPlan.legPlans[0]?.targetSpeedKmh || 130,
      isNight: false
    };
    this.stageWrapEl.classList.add('driving-active');
    this.plannerEl.classList.add('hidden');
    window.requestAnimationFrame(() => this.refreshStageSize());

    if (kind === 'results') {
      const run = this.bridge.runState;
      const forecast = evaluateTripPlan(this.level, clonedPlan);
      const finalLeg = forecast.legForecasts[forecast.legForecasts.length - 1];
      run.currentLegIndex = finalLeg.legIndex;
      run.legProgressKm = finalLeg.distanceKm;
      run.socPct = Math.max(0, forecast.exactFinalArrivalSocPct);
      run.elapsedMinutes = forecast.totalMinutes;
      run.distanceDrivenKm = forecast.totalDistanceKm;
      run.energyUsedKwh = forecast.avgConsumptionKwh100 * forecast.totalDistanceKm / 100;
      run.chargingCostEur = forecast.estimatedChargingCostEur;
      run.subscriptionCostEur = forecast.subscriptionCostEur;
      run.tollsEur = forecast.tollsEur;
      this.finishLevel(true);
      return;
    }

    if (kind === 'level2hotel' || kind === 'level2arrival' || kind === 'level2rain' || kind === 'level2wc') {
      const run = this.bridge.runState;
      const legs = getActiveRouteLegs(this.level, clonedPlan);
      const idx =
        kind === 'level2hotel'
          ? legs.findIndex(leg => leg.overnightAtEnd)
          : kind === 'level2arrival'
            ? legs.findIndex(leg => leg.destinationAtEnd)
            : kind === 'level2wc'
              ? legs.findIndex(leg => !leg.reverse && !!getEdgeById(leg.edgeId).speedLimitRainKmh)
              : legs.findIndex(leg => !!getEdgeById(leg.edgeId).speedLimitRainKmh);
      const spec = legs[Math.max(0, idx)];
      const edge = getEdgeById(spec.edgeId);
      if (run && spec) {
        run.currentLegIndex = Math.max(0, idx);
        run.legProgressKm =
          kind === 'level2rain' ? 12 : kind === 'level2wc' ? edge.distanceKm * 0.55 : Math.max(0, edge.distanceKm - 1.1);
        if (kind === 'level2arrival') {
          run.elapsedMinutes = ((24 + MONTPELLIER_PREVIEW_HOUR - this.level.departureTimeHour) % 24) * 60;
          applyMontpellierWeather(run);
        } else {
          const forecast = evaluateTripPlan(this.level, clonedPlan);
          const leg = forecast.legForecasts[run.currentLegIndex];
          const elapsed = forecast.legForecasts.slice(0, run.currentLegIndex)
            .reduce((total, stage) => total + stage.driveMinutes + stage.chargeMinutes, 0);
          run.elapsedMinutes = elapsed + Math.round(leg.driveMinutes * run.legProgressKm / edge.distanceKm);
          run.isNight = computeCityLightingProfile(
            this.level.departureTimeHour, run.elapsedMinutes, 'charger_park', run.activeWeather
          ).isNight;
        }
        run.triggeredEventIds = kind === 'level2wc' ? [] : ['evt_dirty_toilets'];
        if (stressedArrival) {
          run.stress = 75;
          run.peakStress = 85;
          run.wifeDialogueTriggered = true;
        }
        if (kind === 'level2rain') {
          const legPlan = run.plan.legPlans.find(leg => leg.legIndex === run.currentLegIndex);
          if (legPlan) legPlan.targetSpeedKmh = 130;
          run.activeWeather = 'rain';
        }
      }
      this.bridge.timeScale = kind === 'level2rain' || kind === 'level2wc' ? 1 : 15;
      this.enterAutobahn(kind === 'level2rain' ? { previewWeather: 'rain' } : undefined);
      return;
    }

    if (kind === 'aachen') this.enterCitySegment('aachen_start');
    else if (kind === 'koeln') this.enterCitySegment('koeln_ring');
    else if (kind === 'hannover') this.enterCitySegment('hannover_messe');
    else if (['autohof', 'autohof-rural', 'autohof-urban', 'autohof-uk', 'tracks'].includes(kind)) {
      const defaultId = kind === 'autohof-rural' || kind === 'tracks' ? 'chg_aachener_land_ionity'
        : kind === 'autohof-uk' ? 'chg_cumbria_ac' : 'chg_frechen_ewego';
      const station = getChargerById(kind === 'autohof' ? query.get('chg') ?? '' : defaultId)
        ?? getChargerById(defaultId);
      const run = this.bridge.runState;
      if (!station || !run) return;
      const time = query.get('ertime');
      if (time === 'day' || time === 'night') {
        const hour = time === 'night' ? 22 : 12;
        run.elapsedMinutes = ((hour - this.level.departureTimeHour + 24) % 24) * 60;
        run.isNight = time === 'night';
      }
      run.activeCityChargerId = station.id;
      if (station.fairStay) this.enterCitySegment('hannover_messe');
      else this.enterCitySegment('charger_park', station.id, kind === 'tracks');
    } else if (highwayPreview) {
      this.enterAutobahn({ previewWeather: 'rain', previewRisk: 0.55, forceWorkZone: true });
    } else if (kind === 'traffic') {
      const run = this.bridge.runState;
      if (run) {
        const lp = run.plan.legPlans.find(leg => leg.legIndex === 0);
        // Aachen–Köln is unrestricted. The preview starts at the 130 km/h advisory.
        if (lp) lp.targetSpeedKmh = 130;
        run.currentSpeedKmh = 130;
        run.legProgressKm = 8;
      }
      this.enterAutobahn({ previewRisk: 0.55 });
    } else if (kind === 'country') {
      const run = this.bridge.runState;
      if (run) {
        run.countryLimitKmh = 70;
        const lp = run.plan.legPlans.find(leg => leg.legIndex === 0);
        if (lp) lp.targetSpeedKmh = 70;
        run.currentSpeedKmh = 70;
        run.legProgressKm = 8;
      }
      this.enterAutobahn({ previewRisk: 0.2 });
    } else if (kind === 'messe') {
      const run = this.bridge.runState;
      if (!run) return;
      const legs = getActiveRouteLegs(this.level, run.plan);
      const idx = legs.findIndex(leg => leg.citySegmentAtEnd === 'hannover_messe');
      run.currentLegIndex = Math.max(0, idx);
      run.socPct = 46;
      run.hungerNeed = 64;
      run.bladderNeed = 48;
      this.openHannoverMesse(run);
    } else if (kind === 'ac' || kind === 'ac-full' || kind === 'dc') {
      const run = this.bridge.runState;
      const station = getChargerById(kind === 'dc' ? 'chg_aachener_land_ionity' : 'chg_messe_ac_a2');
      if (!run || !station) return;
      const legs = getActiveRouteLegs(this.level, run.plan);
      run.currentLegIndex = Math.max(0, legs.findIndex(leg => isStationOnLeg(station, leg)));
      run.legProgressKm = station.edgeProgress * getEdgeById(station.edgeId).distanceKm;
      run.socPct = kind === 'ac-full' ? 96 : kind === 'ac' ? 57 : 34;
      this.bridge.paused = true;
      this.eventModal.showChargingSession(station, this.level, run, 80, () => undefined);
    }
  }

  private applyEventChoice(title: string, choice: EventChoice): string {
    const run = this.bridge.runState;
    if (!run) return choice.resultText;

    applyPause(run, {
      minutes: choice.timeDeltaMin, costEur: choice.pauseCostEur, stressDelta: choice.stressDelta,
      resetBladder: choice.resetBladder, hungerDelta: choice.hungerDelta
    });
    if (choice.socDeltaPct) {
      const previousSoc = run.socPct;
      run.socPct = Math.max(0, Math.min(100, previousSoc + choice.socDeltaPct));
      if (this.level.id === WINTER_LEVEL_ID && run.socPct < previousSoc) {
        run.energyUsedKwh += (previousSoc - run.socPct) / 100 * getVehicleById(run.plan.vehicleId).batteryKwh;
      }
    }
    if (choice.startsCold) run.coldStart = true;
    if (choice.winterDetourKm) {
      const vehicle = getVehicleById(run.plan.vehicleId);
      const kwh = winterDetourEnergyKwh(vehicle, choice.winterDetourKm, choice.timeDeltaMin, run);
      run.energyUsedKwh += kwh;
      run.socPct = Math.max(0, run.socPct - kwh / vehicle.batteryKwh * 100);
      run.distanceDrivenKm += choice.winterDetourKm;
    }
    if (choice.snowploughKm) run.snowploughUntilKm = run.distanceDrivenKm + choice.snowploughKm;
    if (this.level.id === WINTER_LEVEL_ID && choice.id === 'buy_vignette') run.tollsEur += choice.costDeltaEur;
    else run.incidentalCostEur += choice.costDeltaEur;
    if (choice.lodgingDeltaEur) run.lodgingCostEur += choice.lodgingDeltaEur;
    if (choice.fineDeltaEur) run.incidentalCostEur += choice.fineDeltaEur;
    run.decisionScoreAccum += choice.decisionPoints;

    if (choice.id === 'detour_country') run.countryLimitKmh = 70;
    if (choice.adjustSpeedKmh || choice.id === 'detour_country') {
      const vehicle = getVehicleById(run.plan.vehicleId);
      const speed = snapSpeedKmh(choice.adjustSpeedKmh || 70, vehicle.maxSpeedKmh);
      const lp = run.plan.legPlans.find(x => x.legIndex === run.currentLegIndex);
      if (lp) lp.targetSpeedKmh = speed;
    }

    if (choice.id === 'hotel_good' || choice.id === 'hotel_budget' || choice.id === 'sleep_car') {
      const bill = choice.lodgingDeltaEur ?? 0;
      run.overnightNote = `${choice.label} · ${bill.toFixed(0)} € · ${Math.round(choice.timeDeltaMin / 60)} h`;
    }
    if (choice.followUpEventId) {
      this.pendingFollowUp = {
        eventId: choice.followUpEventId,
        chance: choice.followUpChance ?? 1
      };
    }

    let finalText = choice.resultText;
    if (choice.insertNearestCharger) {
      const nearest = findReachableAdditionalStop(this.level, run);
      finalText = nearest ? `${finalText} ${this.insertAdditionalStop(run, nearest, 78)}` : NO_REACHABLE_CHARGER;
    }
    if (choice.id === 'hotel_good') {
      const arrivalSoc = run.socPct;
      const charge = estimateHotelCharge(getVehicleById(run.plan.vehicleId), arrivalSoc);
      run.socPct = charge.departSoc;
      const note = charge.billedKwh > 0
        ? `Hotel-AC ${Math.round(arrivalSoc)} → ${Math.round(run.socPct)} % in ${charge.durationMinutes} Min`
        : `Akku morgens unverändert bei ${Math.round(run.socPct)} %`;
      run.overnightNote += ` · ${note}`;
      finalText += ` ${note}.`;
    }
    if (choice.fineRisk && Math.random() < choice.fineRisk.probability) {
      run.incidentalCostEur += choice.fineRisk.amountEur;
      const extraStress = choice.fineRisk.stressDelta ?? 12;
      const extraTime = choice.fineRisk.timeDeltaMin ?? 0;
      applyPause(run, { minutes: extraTime, stressDelta: extraStress });
      finalText +=
        extraTime > 0
          ? ` ⚠️ ${choice.fineRisk.label}: −${choice.fineRisk.amountEur} €, +${extraTime} Min, +${extraStress} Stress.`
          : ` ⚠️ Pech gehabt: ${choice.fineRisk.label} (+${choice.fineRisk.amountEur} € Bußgeld)!`;
    }

    run.incidentLog.push({
      timeStr: formatClock(this.level, run.elapsedMinutes),
      title,
      detail: finalText,
      impact: choice.decisionPoints >= 10 ? 'positive' : choice.decisionPoints < 0 ? 'negative' : 'neutral'
    });
    return finalText;
  }

  private legArrivalCityName(): string {
    const run = this.bridge.runState;
    if (!run) return 'unterwegs';
    const legs = getActiveRouteLegs(this.level, run.plan);
    const spec = legs[run.currentLegIndex];
    if (!spec) return 'unterwegs';
    const edge = getEdgeById(spec.edgeId);
    return getCityById(spec.reverse ? edge.fromCityId : edge.toCityId).name;
  }

  private openHannoverMesse(run: RunState): void {
    const legs = getActiveRouteLegs(this.level, run.plan);
    const leg = legs[run.currentLegIndex];
    const fair = getMesseChargerForVisit(leg);
    const planned = fair && run.plan.plannedStops.find(
      stop => stop.chargerId === fair.id && stop.legIndex === run.currentLegIndex
    );
    const goOn = () => {
      run.currentLegIndex += 1;
      run.legProgressKm = 0;
      run.countryLimitKmh = undefined;
      this.enterAutobahn();
    };
    this.bridge.paused = true;
    this.drivingHUD.clearTouchStates();
    this.eventModal.showMesseVisit({ chargePlanned: !!planned, chargerAvailable: !!fair }, choice => {
      applyPause(run, {
        minutes: MESSE_VISIT_MINUTES, resetBladder: true, hungerDelta: choice.eat ? -55 : 8,
        costEur: choice.eat ? 50 : 0, stressDelta: choice.eat ? -8 : 0
      });
      const foodNote = choice.eat ? 'Essen in der Halle: −50 €, Hunger deutlich runter.' : 'Ohne Essen.';
      let chargeNote = 'AC am Parkplatz ausgelassen.';
      if (fair) {
        const visitKey = stopKey(run.currentLegIndex, fair.id);
        if (choice.charge && Math.random() < 1 - fair.occupancyRisk) {
          const vehicle = getVehicleById(run.plan.vehicleId);
          const session = estimateMesseCharge(vehicle, fair, run.socPct, planned?.targetSocPct ?? 80, run.plan.subscriptionIds);
          run.socPct = session.departSoc;
          run.chargingCostEur += session.costEur;
          chargeNote = `Einer von 6 AC-Punkten war frei: +${session.kwhAdded.toFixed(1)} kWh auf ${Math.round(session.departSoc)} % für ${session.costEur.toFixed(2)} € (Onboard-Lader ${vehicle.acMaxKw} kW).`;
          run.completedStopKeys.push(visitKey);
        } else {
          run.skippedStopKeys.push(visitKey);
          if (choice.charge) {
            applyPause(run, { stressDelta: 6 });
            chargeNote = 'Alle 6 AC-Punkte waren belegt. Geladen wurde nicht.';
          }
        }
      }
      const report = randomMesseReport();
      const detail = `Vier Stunden Messe. Toilette automatisch. ${foodNote} ${chargeNote} ${report}`;
      run.incidentLog.push({
        timeStr: formatClock(this.level, run.elapsedMinutes),
        title: 'Hannover Messe',
        detail,
        impact: choice.eat ? 'positive' : 'neutral'
      });
      return detail;
    }, goOn);
  }

  private handleDynamicEvent(eventId: string): void {
    const run = this.bridge.runState;
    const average = run?.winterTunnel?.averageKmh;
    const evt = eventId === SECTION_CONTROL_EVENT_ID && average !== undefined
      ? buildSectionControlEvent(average) : getEventById(eventId);
    if (!evt) {
      this.bridge.paused = false;
      return;
    }
    const trap = eventId === 'evt_speed_trap' ? this.bridge.runState?.speedTrap : undefined;
    const nudge = eventId === 'evt_tailgate' ? this.bridge.runState?.tailgateCase : undefined;
    const baseEvt = trap ? buildSpeedTrapEvent(trap) : nudge ? buildTailgateEvent(nudge.country, nudge.amountEur) : evt;
    const hotelCharge = eventId === 'evt_hotel_overnight' && run
      ? estimateHotelCharge(getVehicleById(run.plan.vehicleId), run.socPct) : undefined;
    const place = eventId === 'evt_hotel_overnight' ? this.legArrivalCityName() : '';
    const shown = this.level.id === WINTER_LEVEL_ID && eventId === 'evt_vignette_check'
        ? { ...baseEvt, title: 'Vignette vor Kufstein', description: 'Die österreichische Inntal-Autobahn beginnt gleich. Für die Weiterfahrt brauchst du eine Vignette.' }
        : eventId === 'evt_hotel_overnight'
        ? {
            ...baseEvt,
            title: baseEvt.title.split('{ORT}').join(place),
            description: baseEvt.description.split('{ORT}').join(place),
            choices: baseEvt.choices.map(choice => hotelCharge && choice.id === 'hotel_good'
              ? { ...choice, hint: `${choice.hint} · Akku morgens ${Math.round(hotelCharge.departSoc)} %` }
              : choice)
          }
        : baseEvt;
    this.drivingHUD.clearTouchStates();
    this.eventModal.showDynamicEvent(
      shown,
      choice => {
        const text = this.applyEventChoice(shown.title, choice);
        if (eventId === TUNNEL_CLOSURE_EVENT_ID && run && choice.id === TUNNEL_DETOUR_CHOICE_ID) {
          run.legProgressKm = WINTER_TUNNEL.endKm;
        }
        if (eventId === 'evt_rest_area_robbery' && choice.fineDeltaEur && run?.overnightNote) {
          run.overnightNote += ` · Einbruch −${choice.fineDeltaEur.toFixed(0)} €, +${choice.timeDeltaMin / 60} h Polizei`;
        }
        return text;
      },
      () => {
        const follow = this.pendingFollowUp;
        this.pendingFollowUp = null;
        if (follow && Math.random() < follow.chance) {
          this.handleDynamicEvent(follow.eventId);
          return;
        }
        this.bridge.paused = false;
      }
    );
  }

  private handleWifeDialogue(dialogueId: string): void {
    const dlg = getWifeDialogueById(dialogueId);
    const run = this.bridge.runState;
    if (!dlg || !run) {
      this.bridge.paused = false;
      return;
    }

    this.drivingHUD.clearTouchStates();
    this.eventModal.showWifeStressDialogue(
      dlg,
      this.level,
      run,
      (action, nearest) => {
        if (action === 'insert_stop') {
          return nearest ? this.insertAdditionalStop(run, nearest, 75) : NO_REACHABLE_CHARGER;
        } else {
          const lp = run.plan.legPlans.find(x => x.legIndex === run.currentLegIndex);
          const vehicleNow = getVehicleById(run.plan.vehicleId);
          const eco = snapSpeedKmh(115, vehicleNow.maxSpeedKmh);
          if (lp) lp.targetSpeedKmh = eco;
          run.replanCount += 1;
          run.goodReplanCount += 1;
          return `Zieltempo auf ${eco} km/h Eco-Modus gesenkt!`;
        }
      },
      (choice: WifeDialogueChoice, routeChanged: boolean) => {
        const extraCalm = routeChanged && choice.tone === 'calming' ? -6 : 0;
        run.stress = Phaser.Math.Clamp(run.stress + choice.stressDelta + extraCalm, 0, 100);
        run.peakStress = Math.max(run.peakStress, run.stress);
        run.decisionScoreAccum += choice.decisionPoints + (routeChanged ? 6 : 0);
        run.incidentLog.push({
          timeStr: formatClock(this.level, run.elapsedMinutes),
          title: 'Stress-Dialog Partnerin',
          detail: `${choice.text.slice(0, 65)}… → Stress jetzt ${Math.round(run.stress)}%`,
          impact: choice.stressDelta < 0 ? 'positive' : 'negative'
        });
      },
      () => {
        this.bridge.paused = false;
      }
    );
  }

  private handleCollision(info: CollisionInfo): void {
    const run = this.bridge.runState;
    if (!run) {
      this.bridge.paused = false;
      return;
    }
    this.drivingHUD.clearTouchStates();
    this.eventModal.showCollisionDialogue(
      info,
      (cost, mins, stressDelta, decisionPts, punishCollision, summary) => {
        run.incidentalCostEur += cost;
        run.elapsedMinutes += mins;
        run.stress = Math.min(100, run.stress + stressDelta);
        run.peakStress = Math.max(run.peakStress, run.stress);
        run.decisionScoreAccum += decisionPts;
        run.incidentLog.push({
          timeStr: formatClock(this.level, run.elapsedMinutes),
          title: punishCollision ? 'Stadtverkehr-Zwischenfall (Eigenverschulden)' : 'Unverschuldeter Kontakt',
          detail: summary,
          impact: punishCollision ? 'negative' : 'neutral'
        });
        this.bridge.paused = false;
      }
    );
  }

  private recordPropertyImpact(damage: PropertyDamage): void {
    const run = this.bridge.runState;
    if (!run || run.completed) return;
    const timeMs = performance.now();
    if (this.lastPropertyImpact?.run === run &&
        timeMs - this.lastPropertyImpact.timeMs < PROPERTY_DAMAGE_COOLDOWN_MS) return;
    const previous = propertyDamagePoints(run);
    const points = propertyDamagePoints({ propertyDamagePenaltyPoints: previous + damage.points });
    if (points === previous) return;
    this.lastPropertyImpact = { run, timeMs };
    run.propertyDamagePenaltyPoints = points;
    const detail = propertyDamageMessage(damage.points);
    run.incidentLog.push({
      timeStr: formatClock(this.level, run.elapsedMinutes), title: damage.title, detail, impact: 'negative'
    });
    this.drivingHUD.showPropertyDamageToast(detail);
  }

  private handleCityPoliceStop(offense: CityPoliceOffense, onResolved: () => void): void {
    const run = this.bridge.runState;
    if (!run) {
      onResolved();
      this.bridge.paused = false;
      return;
    }
    this.drivingHUD.clearTouchStates();
    this.eventModal.showCityPoliceDialogue(offense, (outcome, title) => {
      const { costEur, timeMin, stressDelta, decisionPts, summary } = outcome;
      run.incidentalCostEur += costEur;
      run.elapsedMinutes += timeMin;
      applyStress(run, stressDelta);
      run.decisionScoreAccum += decisionPts;
      run.incidentLog.push({
        timeStr: formatClock(this.level, run.elapsedMinutes),
        title: `Polizei · ${title}`,
        detail: summary,
        impact: 'playerAtFault' in offense && !offense.playerAtFault ? 'neutral' : 'negative'
      });
      onResolved();
      this.bridge.paused = false;
    });
  }

  private handleBatteryDepleted(): void {
    const run = this.bridge.runState;
    if (!run) return;
    run.incidentalCostEur += 145;
    run.elapsedMinutes += 45;
    run.socPct = 28;
    run.stress = Math.min(100, run.stress + 28);
    run.peakStress = Math.max(run.peakStress, run.stress);
    run.incidentLog.push({
      timeStr: formatClock(this.level, run.elapsedMinutes),
      title: 'Akku 0 % – Mobiler Pannenservice!',
      detail: 'ADAC Notladung bis 28 % (+45 Min, 145 € Servicegebühr).',
      impact: 'negative'
    });

    this.drivingHUD.clearTouchStates();
    this.eventModal.showMapPeek(
      `<p><strong>🪫 Batterie leer (0 %)!</strong></p>
       <p>Der mobile Pannenservice hat dich auf <b>28 % SoC</b> nachgeladen (+45 Min Zeitverlust, 145 € Gebühr). Plane am besten sofort einen Schnelllader ein!</p>`,
      () => {
        this.forceEarlierChargeStop();
        this.bridge.paused = false;
      }
    );
  }

  private insertAdditionalStop(run: RunState, candidate: { legIndex: number; station: ChargerStation }, targetSocPct: number): string {
    const { legIndex, station } = candidate;
    run.plan.plannedStops.push({ chargerId: station.id, legIndex, targetSocPct });
    run.replanCount += 1;
    run.goodReplanCount += 1;
    return `Zwischenstopp „${station.name}“ auf Etappe ${legIndex + 1} eingeplant.`;
  }

  private forceEarlierChargeStop(): void {
    const run = this.bridge.runState;
    if (!run) return;
    const nearest = findReachableAdditionalStop(this.level, run);
    const feedback = nearest ? this.insertAdditionalStop(run, nearest, 80) : NO_REACHABLE_CHARGER;
    if (nearest) {
      run.incidentLog.push({
        timeStr: formatClock(this.level, run.elapsedMinutes),
        title: 'Umplanung während Fahrt',
        detail: feedback,
        impact: 'positive'
      });
    }
    this.drivingHUD.showReplanFeedback(feedback);
    this.drivingHUD.update(this.level, run, this.bridge.timeScale);
  }

  private changeRoadStopSkip(key: string, action: 'skip' | 'undo'): void {
    const run = this.bridge.runState;
    if (!run || run.completed || this.bridge.paused) return;
    const approach = getRoadStopDecision(this.level, run, predictLiveTripSoc(this.level, run));
    if (!approach || approach.key !== key || approach.skipped !== (action === 'undo')) return;

    const name = approach.station.name;
    let title: string;
    let detail: string;
    if (action === 'undo') {
      run.skippedStopKeys.splice(run.skippedStopKeys.indexOf(key), 1);
      delete run.undoableRoadStopKey;
      title = `Ladestopp wieder eingeplant: ${name}`;
      detail = 'Stopp wieder auf der Route.';
    } else {
      const evaluation = evaluateStopSkip(this.level, run, approach.stop);
      if (!evaluation.allowed) return;
      run.skippedStopKeys.push(key);
      run.undoableRoadStopKey = key;
      title = `Ladestopp ausgelassen: ${name}`;
      detail = `Prognose ≈ ${Math.round(evaluation.projectedSocPct)} % am nächsten Ziel`;
    }
    run.incidentLog.push({ timeStr: formatClock(this.level, run.elapsedMinutes), title, detail, impact: 'neutral' });
    this.drivingHUD.showReplanFeedback(title);
    this.drivingHUD.update(this.level, run, this.bridge.timeScale);
  }

  private openLiveMapPeek(): void {
    const run = this.bridge.runState;
    if (!run) return;
    this.bridge.paused = true;
    this.drivingHUD.clearTouchStates();
    const legs = getActiveRouteLegs(this.level, run.plan);
    const forecast = evaluateTripPlan(this.level, run.plan);
    const livePred = predictLiveTripSoc(this.level, run);
    const finalSocWithoutMesse = livePred.predictedFinalSocWithoutMessePct;
    const upcoming = run.plan.plannedStops
      .filter(s => s.legIndex >= run.currentLegIndex && isPendingStop(run, s))
      .flatMap(s => {
        const station = getChargerById(s.chargerId);
        return station && isStationOnLeg(station, legs[s.legIndex]) ? [station.name] : [];
      });

    const html = `
      <p><b>Aktuelle Etappe:</b> ${run.currentLegIndex + 1} / ${legs.length} · <b>Akku:</b> ${displayLiveSoc(run.socPct)}</p>
      <p><b>🎯 Prognose nächstes Ziel (${livePred.nextStopName}, ${livePred.distanceToNextKm} km):</b> <strong>${displaySoc(livePred.predictedArrivalNextSocPct)} SoC</strong></p>
      ${livePred.shortfall ? `<p>${htmlText(shortfallText(livePred.shortfall, getVehicleById(run.plan.vehicleId).batteryKwh))}</p>` : ''}
      <p><b>🏁 Prognose Endziel:</b> <strong>${displaySoc(livePred.predictedFinalSocPct)} SoC</strong></p>
      ${finalSocWithoutMesse === undefined ? '' : `<p><b>Bei belegtem Messeparkplatz:</b> ${displaySoc(finalSocWithoutMesse)} SoC am Ziel.</p>`}
      <p><b>Geplante verbleibende Ladestopps:</b> ${upcoming.length > 0 ? upcoming.join(', ') : 'Keine mehr bis zum Ziel'}</p>
      <p><b>Prognose Schnittverbrauch:</b> ~${formatConsumption(forecast.avgConsumptionKwh100)}</p>
      ${this.level.id === WINTER_LEVEL_ID ? renderWinterRules(this.level) : ''}
    `;
    this.eventModal.showMapPeek(html, () => {
      this.bridge.paused = false;
    }, 'Reiseplan');
  }

  private handleDestinationArrival(cleanArrival = true, beachArrival = false): void {
    this.playDestinationFinale(cleanArrival, beachArrival);
  }

  private playDestinationFinale(cleanArrival = true, beachArrival = false): void {
    const run = this.bridge.runState;
    if (!run || run.completed) return;
    const winter = this.level.id === WINTER_LEVEL_ID;
    if (!winter) applyMontpellierWeather(run);
    this.setDrivingMode('hidden');
    resetTouchInput();
    this.stopAllGameplayScenes();
    this.stageWrapEl.classList.add('finale-active');
    const finale = {
      relaxed: hasRelaxedBeachFinale(run),
      isLightTheme: this.bridge.isLightTheme,
      onComplete: () => {
        if (this.bridge.runState === run) this.finishLevel(cleanArrival);
      }
    };
    if (beachArrival) {
      this.game.scene.start('MontpellierBeachArrivalScene', {
        carColor: getVehicleById(run.plan.vehicleId).primaryColor,
        onComplete: () => {
          if (this.bridge.runState !== run || run.completed) return;
          applyMontpellierWeather(run);
          this.game.scene.stop('MontpellierBeachArrivalScene');
          this.game.scene.start('MontpellierFinaleScene', finale);
        }
      });
    } else if (winter) {
      this.game.scene.start('SirmioneFinaleScene', {
        ...finale, carColor: getVehicleById(run.plan.vehicleId).primaryColor
      });
    } else {
      this.game.scene.start('MontpellierFinaleScene', finale);
    }
    window.requestAnimationFrame(() => this.refreshStageSize());
  }

  private finishLevel(cleanArrival: boolean, gameOver = false): void {
    const run = this.bridge.runState;
    if (!run || run.completed) return;
    run.completed = true;
    this.eventModal.close();
    this.setDrivingMode('hidden');
    resetTouchInput();
    this.stopAllGameplayScenes();

    this.stageWrapEl.classList.remove('finale-active');
    const result = evaluateRun(this.level, run, cleanArrival, gameOver);
    recordVehicleTrip(this.save, run.plan.vehicleId, run.distanceDrivenKm, gameOver ? undefined : this.level.id);
    if (gameOver) {
      this.persistCampaign();
      this.resultsUI.show(this.level, run, result, this.save);
      return;
    }
    creditTripPrize(this.save, this.level.order, run.plan.vehicleId, result.prizeMoneyEur);
    if (this.save.unlockedLevelOrder <= this.level.order) {
      this.save.unlockedLevelOrder = this.level.order + 1;
    }
    const prev = this.save.completedLevels[this.level.id];
    if (!prev || result.totalScore > prev.bestScore) {
      this.save.completedLevels[this.level.id] = {
        bestScore: result.totalScore,
        bestMinutes: result.totalMinutes
      };
    }
    this.persistCampaign();
    const submission = submitRun(this.level, run, result, window.location, window.ArcadeScores);
    this.resultsUI.show(this.level, run, result, this.save, submission);
  }

  private persistCampaign(): void {
    if (!new URLSearchParams(window.location.search).has('erpreview')) saveCampaignState(this.save);
  }

  private openInitialScreen(): void {
    const query = new URLSearchParams(window.location.search);
    const preview = query.get('erpreview');
    if (isScotlandPreview(preview)) {
      this.returnToPlanning(SCOTLAND_LEVEL_ID, undefined, preview);
      this.scotlandUI.showInitialCard();
    } else if (preview === 'dealer' || preview === 'dealer-tradein') {
      this.save = preview === 'dealer' ? migrateCampaignSave() : migrateCampaignSave({
        cashEur: 12800, ownedVehicleId: 'mg4_standard', unlockedLevelOrder: 2,
        completedLevels: { [FIRST_LEVEL_ID]: { bestScore: 700, bestMinutes: 789 } },
        vehicleHistory: [{
          vehicleId: 'mg4_standard', purchasePriceEur: getVehicleById('mg4_standard').priceEur,
          purchasedAtLevel: 1, distanceKm: 716, completedLevelIds: [FIRST_LEVEL_ID]
        }]
      });
      const yaw = query.get('yaw')?.trim();
      const degrees = yaw ? Number(yaw) : NaN;
      this.openDealer(preview === 'dealer' ? FIRST_LEVEL_ID : 'level_2_family_summer',
        query.get('car') ?? (preview === 'dealer-tradein' ? 'tesla_model_s_2015' : undefined),
        Number.isFinite(degrees) ? degrees % 360 * Math.PI / 180 : undefined);
    } else if (preview === 'results') {
      const fresh = migrateCampaignSave();
      this.save = buyVehicle(fresh, this.level, 'mg4_standard') ?? fresh;
      this.plan = createPlayerPlan(this.level, 'mg4_standard', this.save);
      this.maybeStartPreview();
    } else if (preview) {
      if (preview === 'plan-auto') {
        const car = getVehicleById('tesla_model_y_lr');
        this.save = migrateCampaignSave({ cashEur: 90468, ownedVehicleId: car.id, unlockedLevelOrder: car.unlockLevel });
        this.plan = createPlayerPlan(this.level, car.id, this.save);
        this.bridge.plan = this.plan;
      }
      if (STOPPS_PREVIEWS.includes(preview)) {
        const fresh = migrateCampaignSave();
        this.save = buyVehicle(fresh, this.level, 'mg4_standard') ?? fresh;
        this.plan = createPlayerPlan(this.level, 'mg4_standard', this.save);
        this.bridge.selectedLegIndex = this.plan.plannedStops[0]?.legIndex ?? 0;
        if (['plan-stopps-mix', 'plan-stopps-open', 'plan-stopps-planned'].includes(preview)) {
          this.plan.plannedStops = this.plan.plannedStops.filter(stop => stop.chargerId !== 'chg_bad_oeynhausen_ewego');
          const lowReserveLeg = 5;
          this.bridge.selectedLegIndex = lowReserveLeg;
          if (preview === 'plan-stopps-planned') {
            // Leave the stage's arrival SoC below 10% even after the planned charge.
            this.plan.plannedStops.push({ chargerId: 'chg_kamen_tesla', legIndex: lowReserveLeg, targetSocPct: 15 });
          }
        }
        if (preview === 'plan-stopps-short') {
          // Lower the final return charge to demonstrate a deficit on arrival in Aachen.
          const lastStop = this.plan.plannedStops[this.plan.plannedStops.length - 1];
          if (lastStop) lastStop.targetSocPct = 50;
          this.bridge.selectedLegIndex = getActiveRouteLegs(this.level, this.plan).length - 1;
        }
        this.bridge.plan = this.plan;
      }
      if (!this.save.ownedVehicleId) this.save = buyVehicle(this.save, this.level, this.plan.vehicleId) ?? this.save;
      this.planningUI.setView(planningPreviewView(preview));
      this.plannerEl.classList.remove('hidden');
      this.renderPlanning(preview === 'plan-stopps-open' ? this.bridge.selectedLegIndex : undefined);
      this.maybeStartPreview();
    } else if (hasTourSave()) {
      this.returnToPlanning(SCOTLAND_LEVEL_ID);
    } else if (this.save.ownedVehicleId) {
      this.returnToPlanning(this.level.id);
    } else {
      this.openDealer();
    }
  }

  private canOpenDealer(): boolean {
    return !this.tourDrive && !this.dealerLevel && (!this.bridge.runState || !!this.bridge.runState.completed);
  }

  private openDealer(levelId = this.level.id, selectedId?: string, fixedYaw?: number): void {
    if (!this.canOpenDealer()) return;
    const destination = getLevelById(levelId);
    this.dealerReturnPlan = this.save.ownedVehicleId && !this.bridge.runState && this.level.id === destination.id ? this.plan : undefined;
    this.dealerLevel = destination;
    this.bridge.runState = null;
    this.bridge.paused = false;
    this.eventModal.close();
    this.resultsUI.hide();
    this.setDrivingMode('hidden');
    this.stageWrapEl.classList.remove('driving-active', 'finale-active', 'l4-active');
    this.stageWrapEl.classList.add('dealer-active');
    this.plannerEl.classList.add('hidden');
    this.stopAllGameplayScenes();
    const vehicle = this.dealer.show(this.save, destination, selectedId);
    this.game.scene.start('ShowroomScene', { vehicle, isLight: this.bridge.isLightTheme, fixedYaw });
    window.requestAnimationFrame(() => this.refreshStageSize());
  }

  private purchaseFromDealer(vehicleId: string): void {
    if (!this.dealerLevel) return;
    const purchase = buyVehicle(this.save, this.dealerLevel, vehicleId);
    if (!purchase) return;
    this.save = purchase;
    this.persistCampaign();
    this.leaveDealer();
  }

  private leaveDealer(): void {
    if (!this.dealerLevel || !this.save.ownedVehicleId) return;
    this.returnToPlanning(this.dealerLevel.id, this.dealerReturnPlan);
  }

  private resetCampaign(): void {
    if (this.tourDrive) this.endTour();
    this.save = resetCampaignSave(!new URLSearchParams(window.location.search).has('erpreview'));
    this.bridge.runState = null;
    this.dealerLevel = undefined;
    this.openDealer(FIRST_LEVEL_ID);
    this.dealerReturnPlan = undefined;
  }

  private returnToPlanning(levelId: string, previousPlan?: TripPlan, preview?: ScotlandPreview): void {
    this.dealerLevel = undefined;
    this.dealerReturnPlan = undefined;
    this.dealer?.hide();
    this.level = getLevelById(levelId);
    this.bridge.level = this.level;
    this.bridge.runState = null;
    this.bridge.paused = false;
    this.bridge.selectedLegIndex = 0;
    resetTouchInput();

    const carId = this.save.ownedVehicleId || 'mg4_standard';
    const maxSpeed = getVehicleById(carId).maxSpeedKmh;
    this.plan = previousPlan ? {
      ...previousPlan, vehicleId: carId,
      legPlans: previousPlan.legPlans.map(leg => ({ ...leg, targetSpeedKmh: snapSpeedKmh(leg.targetSpeedKmh, maxSpeed) }))
    } : createPlayerPlan(this.level, carId, this.save);
    if (this.level.tour) {
      const scotland = this.scotlandUI.open(this.level, getVehicleById(carId), preview);
      this.plan.scotland = scotland;
      this.plan.vehicleId = scotland.vehicleId;
      this.plan.selectedRouteId = scotland.outbound;
      this.plan.returnRouteId = scotland.inbound;
      this.bridge.planningMapFocus = 'route';
    }
    this.bridge.plan = this.plan;

    this.eventModal.close();
    this.resultsUI.hide();
    this.setDrivingMode('hidden');
    this.stageWrapEl.classList.remove('driving-active', 'finale-active', 'dealer-active', 'l4-active');
    if (this.level.tour) this.stageWrapEl.classList.add('l4-active');
    this.plannerEl.classList.remove('hidden');

    this.stopAllGameplayScenes();
    this.game.scene.start('EuropeMapScene', { bridge: this.bridge });
    this.renderPlanning();
    window.requestAnimationFrame(() => {
      this.refreshStageSize();
    });
  }
}

function hasTourSave(): boolean {
  try { return !!window.localStorage.getItem(TOUR_SAVE_KEY); } catch { return false; }
}

// Direct Scotland fixtures opt out of the shared score-summary request at page boot.
if (isScotlandPreview(new URLSearchParams(window.location.search).get('erpreview')) || (!window.location.search && hasTourSave())) {
  document.body.dataset.noLeaderboard = '1';
}

window.addEventListener('DOMContentLoaded', () => {
  if (new URLSearchParams(window.location.search).has('erpreview')) {
    const debugWindow = window as Window & {
      __erTouch?: typeof TouchInput;
      __erTouchCount?: () => number;
    };
    debugWindow.__erTouch = TouchInput;
    debugWindow.__erTouchCount = touchPointerCount;
  }
  new ERoadtripController();
});

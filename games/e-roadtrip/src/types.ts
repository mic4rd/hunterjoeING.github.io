import type { RoadType, TourCountry } from './data/driveModes';
import type { ScotlandPlan, TourConfig } from './data/routes/scotlandTour';

export type BatteryChemistry = 'NMC' | 'LFP';

export type VehicleShape = 'hatchback' | 'sedan_aero' | 'suv' | 'touring' | 'sport';

export interface ChargingCurvePoint {
  soc: number; // 0..100
  kw: number;  // Charging power in kW
}

export interface VehicleSpec {
  shortName: string;
  id: string;
  name: string;
  brand: string;
  year: number;
  condition: 'new' | 'used';
  drivetrain: 'RWD' | 'FWD' | 'AWD' | '4WD';
  chemistry: BatteryChemistry;
  batteryKwh: number;
  /** Base consumption in kWh/100km at 100 km/h, 20°C, flat terrain */
  baseConsumption100: number;
  /** Aerodynamic drag factor affecting consumption above 100 km/h */
  aeroFactor: number;
  /** Extra consumption factor per °C below 15°C or rain/snow */
  weatherSensitivity: number;
  /** Charging curve sorted ascending by SoC */
  chargingCurve: ChargingCurvePoint[];
  /** On-board AC charger in kW. DC stalls ignore this; AC power is min(stall, this). */
  acMaxKw: number;
  maxSpeedKmh: number;
  towingCapacityKg: number;
  comfortRating: number; // 1..10
  priceEur: number;
  shape: VehicleShape;
  primaryColor: number;
  accentColor: number;
  isTesla?: boolean;
  /** Model S lifetime free Supercharging. Other Teslas keep the included subscription tariff. */
  superchargerFree?: boolean;
  /** 800 V packs are power-limited on 400 V Tesla stalls. */
  packVoltage?: 400 | 800;
  winterTiresIncluded?: boolean;
  unlockLevel: number;
  tagline: string;
}

export type ChargerNetwork =
  | 'tesla'
  | 'enbw'
  | 'ewego'
  | 'electra'
  | 'ionity'
  | 'ac_village'
  | 'fastned'
  | 'totalenergies'
  | 'ac_dorfladen'
  | 'atlante'
  | 'vianeo'
  | 'a22'
  | 'neogy';

export interface SubscriptionSpec {
  id: string;
  name: string;
  provider: ChargerNetwork | 'adhoc';
  monthlyFeeEur: number;
  tripShareFeeEur: number; // Proportional cost accounted in trip scoring
  pricePerKwhOwn: number;
  pricePerKwhRoaming: number;
  bestFor: string;
  /** Special bonus (e.g., McDonald's stress relief, Tesla native seamlessness) */
  specialPerk?: 'tesla_native' | 'mcdonalds_comfort' | 'fast_hubs' | 'ac_rural';
  teslaFreeIncluded?: boolean;
  description: string;
}

export type LandmarkKind =
  | 'aachen_dom'
  | 'koeln_dom'
  | 'hermesturm'
  | 'fernsehturm'
  | 'eiffel'
  | 'alps'
  | 'ferry'
  | 'nordkapp'
  | 'highlands'
  | 'colosseum'
  | 'frankfurt_skyline'
  | 'hamburger_michel'
  | 'munich_frauenkirche'
  | 'atomium'
  | 'windmills_nl'
  | 'big_ben';

export type CountryCode =
  | 'DE'
  | 'NL'
  | 'BE'
  | 'FR'
  | 'CH'
  | 'AT'
  | 'IT'
  | 'DK'
  | 'NO'
  | 'SE'
  | 'LU'
  | 'UK';

export interface CityNode {
  id: string;
  name: string;
  country: CountryCode;
  mapX: number; // projected Europe map pixels
  mapY: number;
  landmark?: LandmarkKind;
  isMajor?: boolean;
  isJunction?: boolean;
  hasLocalSegment?: boolean;
}

export type WeatherKind = 'clear' | 'rain' | 'storm' | 'snow' | 'fog';

export interface HighwayEdge {
  id: string;
  fromCityId: string;
  toCityId: string;
  highwayName: string; // e.g. "A4 / A1 / A2"
  distanceKm: number;
  speedLimitKmh: number; // 0 = unrestricted (end-of-limit sign). A positive value is the red-ring maximum.
  /** French autoroute rain/storm cap (110). Absent on German edges. */
  speedLimitRainKmh?: number;
  /** Abschnittsbeginn in Kilometern ab fromCityId, aufsteigend ab 0. */
  roadSections?: Array<{ fromKm: number; country: string; speedLimitKmh: number; speedLimitRainKmh?: number }>;
  elevationGainM: number;
  elevationLossM: number;
  baseTrafficRisk: number; // 0..1
  policeRiskBase: number;  // 0..1
  tollEur: number;
  vignetteRequired?: string;
  isTunnelOption?: boolean;
  isPassOption?: boolean;
  waypoints: Array<{ x: number; y: number }>;
  defaultWeather: WeatherKind;
}

export interface ChargerStation {
  id: string;
  name: string;
  cityHint: string;
  edgeId: string;
  /** Position along the edge (0.0 .. 1.0) */
  edgeProgress: number;
  mapX: number;
  mapY: number;
  network: ChargerNetwork;
  stalls: number;
  maxKw: number;
  baseAdhocEurPerKwh: number;
  occupancyRisk: number; // 0..1 chance stalls are busy
  defectRisk: number;    // 0..1 chance a stall is broken
  hasMcDonalds?: boolean;
  hasRestroom?: boolean;
  trailerFriendly?: boolean; // Drive-through bays without uncoupling
  isAcOnly?: boolean;
  /** Ski-holiday queue on arrival in the winter level. */
  winterQueue?: boolean;
  /** Charged during a fixed city stay (Hannover Messe), not as a motorway pull-in. */
  fairStay?: boolean;
}

export interface ScoringWeights {
  whisky?: number;
  time: number;       // default 0.30
  cost: number;       // default 0.25
  stress: number;     // default 0.20
  efficiency: number; // default 0.15
  decisions: number;  // default 0.10
}

export interface PassengerGroup {
  label: string;
  hasWife: boolean;
  childrenCount: number;
  hasDog: boolean;
  initialStress: number; // 0..100
  stressSensitivity: number; // multiplier
}

export interface EventChoice {
  id: string;
  label: string;
  hint: string;
  timeDeltaMin: number;
  socDeltaPct: number;
  costDeltaEur: number;
  stressDelta: number;
  decisionPoints: number;
  resultText: string;
  /** Optional: automatically insert an emergency charger stop */
  insertNearestCharger?: boolean;
  /** Optional: change target speed on current leg */
  adjustSpeedKmh?: number;
  /** Optional: trigger fine risk roll */
  fineRisk?: {
    probability: number;
    amountEur: number;
    label: string;
    timeDeltaMin?: number;
    stressDelta?: number;
  };
  /** Flat lodging bill (hotel). Separate from charging and fines. */
  lodgingDeltaEur?: number;
  /** Cash loss that is not a kWh charge (theft, deductible). */
  fineDeltaEur?: number;
  resetBladder?: boolean;
  hungerDelta?: number;
  pauseCostEur?: number;
  /** Optional second event. Rolled after the player continues. */
  followUpEventId?: string;
  followUpChance?: number;
  /** Start the trip with a cold battery and cabin. */
  startsCold?: boolean;
  /** Winter road event effects, measured independently of route progress. */
  winterDetourKm?: number;
  snowploughKm?: number;
}

export interface GameEventDef {
  id: string;
  title: string;
  category: 'accident' | 'traffic' | 'border' | 'toll' | 'charger' | 'family' | 'police' | 'ferry';
  icon: string;
  description: string;
  /** Optional trigger hints */
  requiresTrailer?: boolean;
  requiresSpeeding?: boolean;
  requiresFamily?: boolean;
  choices: EventChoice[];
}

export interface WifeDialogueChoice {
  id: string;
  text: string;
  tone: 'calming' | 'confident' | 'defensive' | 'risky';
  stressDelta: number;
  decisionPoints: number;
  replyText: string;
}

export interface WifeDialogueDef {
  id: string;
  speaker: string;
  quote: string;
  contextHint: string;
  suggestedQuickStopMinutes: number;
  choices: WifeDialogueChoice[];
}

export interface LevelRouteLegSpec {
  edgeId: string;
  roadType?: RoadType;
  country?: TourCountry;
  a9Section?: boolean;
  fixedMinutes?: number;
  drivesOnLeft?: boolean;
  reverse?: boolean;
  defaultTargetSpeedKmh: number;
  suggestedTargetSpeedKmh?: number;
  weatherOverride?: WeatherKind;
  isNightLeg?: boolean;
  /** Local city drive segment mode at start or end of leg */
  citySegmentAtStart?: CityDrivePreset;
  citySegmentAtEnd?: CityDrivePreset;
  /** Family overnight at the end of this leg. The player picks the stay on arrival. */
  overnightAtEnd?: boolean;
  /** End of the trip at the destination, with no onward drive. */
  destinationAtEnd?: boolean;
}

export type PassName = 'Fernpass' | 'Jaufenpass';
export type RegenMode = 'coast' | 'normal' | 'strong';

export type CityDrivePreset =
  | 'aachen_start'
  | 'koeln_start'
  | 'charger_park'
  | 'hannover_messe'
  | 'aachen_finish'
  | 'ferry_denmark'
  | 'koeln_ring'
  | 'montpellier_finish'
  | 'muenchen_start'
  | 'innsbruck_finish'
  | 'alpine_pass';

export type ElevationProfileKind = 'Flachland' | 'Hügelig' | 'Bergig / Pässe';
export type TrafficRiskKind = 'Niedrig' | 'Mittel' | 'Hoch';
export type ChargingDensityKind = 'Sehr dicht' | 'Ausgewogen' | 'Dünn / Anspruchsvoll';

export interface RouteOption {
  id: string;
  name: string;
  shortLabel: string;
  highwaySummary: string;
  description: string;
  elevationProfile: ElevationProfileKind;
  trafficRisk: TrafficRiskKind;
  chargingDensity: ChargingDensityKind;
  colorHex: number;
  legs: LevelRouteLegSpec[];
  /** Charging stops for internal benchmarks and the default player suggestion. */
  defaultPlannedStops?: PlannedStop[];
  /** An alternative player suggestion when the benchmark stops are too sparse. */
  suggestedPlannedStops?: PlannedStop[];
}

export interface LevelConfig {
  id: string;
  boardId?: string;
  order: number;
  title: string;
  subtitle: string;
  badge: string;
  playable: boolean;
  regionLabel: string;
  startBudgetEur: number;
  rewardBaseEur: number;
  departureTimeHour: number; // e.g. 7.0 = 07:00
  targetArrivalMinutes: number; // total trip target duration in minutes
  startCityId: string;
  destinationCityId: string;
  defaultRouteId: string;
  routeOptions: RouteOption[];
  returnRouteOptions?: RouteOption[];
  tour?: TourConfig;
  caravanIds?: string[];
  holidayDays?: 14;
  routeLegs: LevelRouteLegSpec[];
  passengers: PassengerGroup;
  scoringWeights: ScoringWeights;
  allowedVehicleIds?: string[];
  trailerWeightKg?: number;
  requiresWinterTires?: boolean;
  ferryDeadlineMinutes?: number;
  /** €/km baseline for the cost score. Level 1 keeps the default 0.082. */
  costBenchmarkEurPerKm?: number;
  specialRulesSummary: string[];
  briefingText: string;
  eventPoolIds: string[];
  wifeDialogueIds: string[];
}

export interface PlannedStop {
  chargerId: string;
  legIndex: number;
  targetSocPct: number; // e.g. 80
}

export interface LegPlan {
  legIndex: number;
  targetSpeedKmh: number;
  usePassInsteadOfTunnel?: boolean;
  buyVignette?: boolean;
}

export interface TripPlan {
  vehicleId: string;
  scotland?: ScotlandPlan;
  /** Outbound corridor. */
  selectedRouteId: string;
  /** Return corridor. Empty when the level has no return legs. Independent of the outbound choice. */
  returnRouteId: string;
  subscriptionIds: string[];
  legPlans: LegPlan[];
  plannedStops: PlannedStop[];
  nightDrivingMode?: boolean;
  behindTruckMode?: boolean;
}

export interface LiveSocPrediction {
  nextStopName: string;
  nextStopKind: 'charger' | 'turnaround' | 'destination';
  nextStopKey?: string;
  distanceToNextKm: number;
  driveMinutesToNext: number;
  predictedArrivalNextSocPct: number;
  exactArrivalNextSocPct: number;
  predictedFinalSocPct: number;
  predictedFinalSocWithoutMessePct?: number;
  isCriticalNext: boolean;
  isCriticalFinal: boolean;
  consumptionKwh100: number;
  shortfall?: SocShortfall;
}

export interface SocShortfall {
  targetName: string;
  missingSocPct: number;
}

export interface IncidentLogEntry {
  timeStr: string;
  title: string;
  detail: string;
  impact: 'positive' | 'neutral' | 'negative';
}

export interface RunState {
  levelId: string;
  leaderboardRunId?: string;
  completed?: boolean;
  plan: TripPlan;
  currentLegIndex: number;
  legProgressKm: number;
  socPct: number; // 0..100
  elapsedMinutes: number;
  stress: number; // 0..100
  peakStress: number;
  bladderNeed: number; // 0..100
  hungerNeed: number; // 0..100
  energyUsedKwh: number;
  distanceDrivenKm: number;
  coldStart?: boolean;
  snowploughUntilKm?: number;
  alpinePass?: { legIndex: number; name: PassName; chainsFitted: boolean; complete: boolean };
  alpineDescent?: { legIndex: number; mode: RegenMode; recoveredKwh: number; brakeHeatM: number; overheated: boolean };
  winterTunnel?: { legIndex: number; driveMinutes: number; averageKmh?: number };
  chargingCostEur: number;
  subscriptionCostEur: number;
  tollsEur: number;
  paidTollLegIndices: number[];
  incidentalCostEur: number;
  propertyDamageEur: number;
  propertyDamagePenaltyPoints?: number;
  pauseCostEur: number;
  /** Hotels and other stays. 0 when the night was free. */
  lodgingCostEur: number;
  /** Shown on the trip summary after the overnight choice. */
  overnightNote?: string;
  decisionScoreAccum: number;
  replanCount: number;
  goodReplanCount: number;
  chargingEfficiencyBonus: number;
  collisionsCount: number;
  aachenDepartureGraceUsed?: boolean;
  completedStopKeys: string[];
  skippedStopKeys: string[];
  /** Voluntary road skip that can be undone until its exit has been passed. */
  undoableRoadStopKey?: string;
  triggeredEventIds: string[];
  wifeDialogueTriggered: boolean;
  incidentLog: IncidentLogEntry[];
  activeWeather: WeatherKind;
  currentSpeedKmh: number;
  /** Landstraße detour. Replaces the section sign until the leg ends. */
  countryLimitKmh?: number;
  /** Aktuelles Autobahnschild für Bordcomputer und Radar (0 = unbeschränkt). */
  highwaySignKmh?: number;
  highwaySignLegIndex?: number;
  /** Filled when a speed trap flashes, so the fine matches that moment. */
  speedTrap?: { country: string; signKmh: number; actualKmh: number };
  /** Temporary limit (Baustelle or French rain). Chosen cruise stays on the leg plan. */
  speedCapKmh?: number;
  /** HUD notice for a temporary road restriction or an upcoming tunnel. */
  speedCapLabel?: string;
  /** Transient: ein Pkw bremst das eigene Fahrzeug auf derselben linken Spur aus. */
  tailgateReady?: boolean;
  /** Transient: HUD asked the motorway scene to flash and pressure the car ahead. */
  tailgatePulse?: boolean;
  /** Set when the tailgate roll produces a fine, consumed by the event modal. */
  tailgateCase?: { country: string; amountEur: number };
  isNight: boolean;
  /** Used to avoid repeating same-leg charger stop */
  activeCityChargerId?: string;
}

export interface EvaluationResult {
  totalScore: number; // 0..1000
  finalSocPct: number;
  gameOver: boolean;
  subScores: {
    time: number;       // 0..100
    cost: number;       // 0..100
    stress: number;     // 0..100
    efficiency: number; // 0..100
    decisions: number;  // 0..100
  };
  weights: ScoringWeights;
  totalMinutes: number;
  targetMinutes: number;
  totalCostEur: number;
  avgConsumptionKwh100: number;
  peakStress: number;
  prizeMoneyEur: number;
  cleanArrival: boolean;
  gradeLabel: string;
}

export interface CampaignSave {
  cashEur: number;
  ownedVehicleId: string | null;
  unlockedLevelOrder: number;
  completedLevels: Record<string, { bestScore: number; bestMinutes: number }>;
  /** Custom stops by level, direction and corridor. An empty list is a deliberate choice. */
  planningStops?: Record<string, PlannedStop[]>;
  vehicleHistory?: VehicleOwnership[];
  budgetHistory?: BudgetEntry[];
}

export interface VehicleOwnership {
  vehicleId: string;
  purchasePriceEur: number;
  purchasedAtLevel: number | null;
  distanceKm: number;
  completedLevelIds: string[];
}

export type BudgetEntryKind = 'opening' | 'purchase' | 'trade-in' | 'prize';

export interface BudgetEntry {
  kind: BudgetEntryKind;
  deltaEur: number;
  balanceEur: number;
  levelOrder?: number;
  vehicleId?: string;
}

export type BreakActivityKind = 'eat' | 'toilet' | 'dog' | 'children' | 'shopping';

export type PoliceViolationKind = 'red_light' | 'zebra_crossing';

export interface CollisionInfo {
  kind: 'car' | 'pedestrian' | 'cyclist' | 'obstacle';
  playerAtFault: boolean;
  reason: string;
}

export type CityPoliceOffense = { kind: PoliceViolationKind } |
  ({ kind: 'car' | 'pedestrian' | 'cyclist' } & Omit<CollisionInfo, 'kind'>);

export type ProviderFilterMap = Record<ChargerNetwork, boolean>;


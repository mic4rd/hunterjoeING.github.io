import type { LevelRouteLegSpec, RouteOption, ScoringWeights } from '../../types';
import { CROSSINGS, type CrossingChoice, type CrossingId } from '../crossings';
import type { DriveMode, RoadModeContext, RoadType, TourCountry } from '../driveModes';
import type { GeoCoordinate } from '../europeProjection';

export const SCOTLAND_LEVEL_ID = 'level_4_scotland_highlands';
export const HOLIDAY_DAYS = 14;
export const FIRST_JUNE_DAY = 6; // Saturday, 6 June in the fixed game calendar.
export const HOME_DEADLINE_MINUTES = 22 * 60;
export const SCOTLAND_WEIGHTS = { whisky: 0.30, stress: 0.20, cost: 0.20, efficiency: 0.10, time: 0.10, decisions: 0.10 } satisfies ScoringWeights;

export type TourNode = readonly [name: string, country: TourCountry, lat: number, lon: number];
export const SCOTLAND_NODES = {
  aachen: ['Aachen', 'DE', 50.775, 6.084],
  lichtenbusch: ['Lichtenbusch', 'BE', 50.712, 6.118],
  bocholtz: ['Bocholtz', 'NL', 50.819, 5.991],
  ijmuiden: ['IJmuiden', 'NL', 52.464, 4.586],
  north_shields: ['North Shields', 'UK', 54.994, -1.454],
  hazeldonk: ['Hazeldonk', 'BE', 51.49, 4.74],
  adinkerke: ['Adinkerke', 'FR', 51.076, 2.599],
  calais_terminal: ['Calais', 'FR', 50.935, 1.813],
  folkestone: ['Folkestone', 'UK', 51.096, 1.114],
  cambridge: ['Cambridge', 'UK', 52.206, 0.122],
  nottingham: ['Nottingham', 'UK', 52.954, -1.159],
  edinburgh: ['Edinburgh', 'UK', 55.953, -3.189],
  perth: ['Perth', 'UK', 56.395, -3.452],
  aviemore: ['Aviemore', 'UK', 57.195, -3.824],
  dufftown: ['Dufftown', 'UK', 57.446, -3.128],
  inverness: ['Inverness', 'UK', 57.478, -4.225],
  tain: ['Tain', 'UK', 57.813, -4.055],
  wick: ['Wick', 'UK', 58.439, -3.093],
  john_o_groats: ['John o’ Groats', 'UK', 58.637, -3.073],
  thurso: ['Thurso', 'UK', 58.594, -3.525],
  dounreay: ['Dounreay', 'UK', 58.574, -3.737],
  durness: ['Durness', 'UK', 58.568, -4.747],
  ullapool: ['Ullapool', 'UK', 57.898, -5.154],
  torridon: ['Torridon', 'UK', 57.547, -5.510],
  kyle: ['Kyle of Lochalsh', 'UK', 57.282, -5.711],
  skye: ['Skye · Sligachan', 'UK', 57.291, -6.177],
  carbost: ['Carbost', 'UK', 57.302, -6.351],
  fort_william: ['Fort William', 'UK', 56.819, -5.105],
  glencoe: ['Glencoe', 'UK', 56.682, -5.102],
  glasgow: ['Glasgow', 'UK', 55.864, -4.252]
} as const satisfies Record<string, TourNode>;

export type TourNodeId = keyof typeof SCOTLAND_NODES;

export interface TourChargeSite {
  km: number;
  name: string;
  maxKw: number;
  pullThrough?: boolean;
  fictional?: boolean;
  legend?: string;
}

export interface TourLeg extends RoadModeContext {
  id: string;
  from: TourNodeId;
  to: TourNodeId;
  distanceKm: number;
  roadName: string;
  via: readonly GeoCoordinate[];
  sites: readonly TourChargeSite[];
  crossingId?: CrossingId;
}

// Rounded route distances and charger capacities are game values. The Dounreay site is a legend.
export const DOUNREAY_CHARGER: TourChargeSite = {
  km: 16, name: 'Die vergessene Säule von Dounreay', maxKw: 120, pullThrough: true, fictional: true,
  legend: 'In Thurso erzählt man sich, dass die Ingenieure in Dounreay in den 60ern eine kleine grüne Säule für ihren elektrischen Werkswagen aufstellten. Beim Rückbau stand alles auf den Listen, bis auf diese eine Säule. Sie summt noch immer im Wind und will kein Geld.'
};

const site = (km: number, name: string, maxKw = 150, pullThrough = false): TourChargeSite => ({ km, name, maxKw, pullThrough });
const road = (from: TourNodeId, to: TourNodeId, distanceKm: number, roadName: string, roadType: RoadType,
  country: TourCountry, sites: readonly TourChargeSite[] = [], via: readonly GeoCoordinate[] = [], a9Section = false): TourLeg =>
  ({ id: `l4_${from}_${to}`, from, to, country, distanceKm, roadName, roadType, sites, via, a9Section });
const reverse = (leg: TourLeg, country = leg.country): TourLeg =>
  road(leg.to, leg.from, leg.distanceKm, leg.roadName, leg.roadType, country,
    leg.sites.map(s => ({ ...s, km: leg.distanceKm - s.km })).reverse(), [...leg.via].reverse(), leg.a9Section);
const crossing = (from: TourNodeId, to: TourNodeId, crossingId: CrossingId): TourLeg => {
  const spec = CROSSINGS[crossingId];
  return { ...road(from, to, 0, spec.kind === 'ferry' ? 'DFDS' : 'LeShuttle', spec.kind, SCOTLAND_NODES[from][1]), crossingId };
};

const aachenIj = [
  road('aachen', 'bocholtz', 17, 'A4', 'motorway', 'DE'),
  road('bocholtz', 'ijmuiden', 253, 'A76 / A2 / A9', 'motorway', 'NL',
    [site(75, 'Eindhoven'), site(160, 'Utrecht', 175, true), site(226, 'Schiphol')],
    [[50.90, 5.85], [51.25, 5.72], [51.42, 5.47], [51.68, 5.31], [52.08, 5.10], [52.30, 4.78]])
];
const continentalTunnel = [
  road('aachen', 'lichtenbusch', 12, 'A44', 'motorway', 'DE'),
  road('lichtenbusch', 'adinkerke', 260, 'E40', 'motorway', 'BE',
    [site(54, 'Liège'), site(130, 'Leuven', 175, true), site(201, 'Gent'), site(250, 'Veurne')],
    [[50.64, 5.59], [50.81, 5.08], [50.83, 4.42], [50.91, 4.07], [51.02, 3.68], [51.16, 3.22]]),
  road('adinkerke', 'calais_terminal', 58, 'A16', 'motorway', 'FR', [site(30, 'Dunkerque')], [[51.01, 2.35], [50.95, 2.04]])
];
const northEdinburgh = road('north_shields', 'edinburgh', 190, 'A1', 'dual_carriageway', 'UK',
  [site(10, 'North Shields'), site(60, 'Alnwick', 100), site(119, 'Berwick-upon-Tweed'), site(175, 'Dunbar')],
  [[55.11, -1.67], [55.42, -1.72], [55.77, -2.02], [55.95, -2.60]]);
const englishSouth = road('folkestone', 'cambridge', 164, 'M20 / M25 / M11', 'motorway', 'UK',
  [site(24, 'Ashford'), site(90, 'Dartford', 175, true), site(156, 'Cambridge')],
  [[51.16, 0.92], [51.30, 0.43], [51.45, 0.25], [51.70, 0.12]]);
const cambridgeNottingham = road('cambridge', 'nottingham', 156, 'A14 / A1 / A46', 'motorway', 'UK',
  [site(58, 'Peterborough'), site(138, 'Newark')], [[52.32, -0.19], [52.62, -0.31], [53.05, -0.83]]);
const englishNorth = road('cambridge', 'edinburgh', 586, 'A1 / A1(M)', 'motorway', 'UK',
  [site(60, 'Peterborough'), site(146, 'Newark'), site(225, 'Doncaster', 175, true), site(315, 'Leeming Bar'),
    site(421, 'Washington', 175, true), site(505, 'Alnwick'), site(554, 'Dunbar')],
  [[52.60, -0.34], [53.06, -0.81], [53.55, -1.19], [54.21, -1.51], [54.91, -1.54], [55.42, -1.72], [55.77, -2.02]]);
const glasgowNottingham = road('glasgow', 'nottingham', 427, 'M74 / M6 / A50', 'motorway', 'UK',
  [site(68, 'Abington'), site(153, 'Gretna', 175, true), site(223, 'Tebay'), site(314, 'Lancaster'), site(378, 'Stoke')],
  [[55.55, -3.72], [55.00, -3.06], [54.43, -2.62], [54.00, -2.74], [53.03, -2.17]]);
const glasgowNorthShields = road('glasgow', 'north_shields', 250, 'M74 / A69', 'dual_carriageway', 'UK',
  [site(69, 'Abington'), site(146, 'Gretna', 175, true), site(211, 'Hexham')],
  [[55.52, -3.74], [55.01, -3.07], [54.98, -2.94], [54.97, -2.10]]);
const perthAviemore = road('perth', 'aviemore', 130, 'A9', 'single_carriageway', 'UK',
  [site(49, 'Pitlochry', 50), site(91, 'Dalwhinnie', 100)], [[56.70, -3.75], [56.94, -4.23], [57.09, -4.06]], true);
const aviemoreInverness = road('aviemore', 'inverness', 50, 'A9', 'single_carriageway', 'UK',
  [site(48, 'Inverness')], [[57.34, -3.98], [57.44, -4.17]], true);
const skyeLegs = [
  road('ullapool', 'torridon', 125, 'A835 / A832', 'single_carriageway', 'UK',
    [site(55, 'Achnasheen', 50), site(96, 'Kinlochewe', 50)], [[57.73, -4.79], [57.58, -5.07], [57.60, -5.30]]),
  road('torridon', 'kyle', 65, 'A896 / A890', 'single_track', 'UK',
    [site(23, 'Lochcarron', 50)], [[57.48, -5.58], [57.41, -5.50], [57.38, -5.53], [57.33, -5.63]]),
  road('kyle', 'skye', 40, 'A87 · Skye Bridge', 'single_carriageway', 'UK',
    [site(1, 'Kyle of Lochalsh', 50)], [[57.276, -5.736], [57.239, -5.91], [57.236, -6.02]])
];
const acrossSkye = road('skye', 'carbost', 30, 'A863 / B8009', 'single_carriageway', 'UK', [], [[57.301, -6.271]]);

export interface TourDay {
  title: string;
  legs: readonly TourLeg[];
  distilleryIds: readonly string[];
}

const day = (title: string, legs: readonly TourLeg[], ...distilleryIds: string[]): TourDay => ({ title, legs, distilleryIds });
export const ARRIVAL_DAYS: Record<CrossingChoice, readonly [TourDay, TourDay]> = {
  dfds: [day('Aachen → IJmuiden', [...aachenIj, crossing('ijmuiden', 'north_shields', 'dfds_ijm_ncl')]),
    day('North Shields → Edinburgh', [northEdinburgh], 'glenkinchie')],
  leshuttle: [day('Aachen → England', [...continentalTunnel, crossing('calais_terminal', 'folkestone', 'leshuttle_fr_uk'), englishSouth]),
    day('England → Edinburgh', [englishNorth], 'glenkinchie')]
};
export const RETURN_DAYS: Record<CrossingChoice, readonly [TourDay, TourDay]> = {
  dfds: [day('Glasgow → North Shields', [glasgowNorthShields, crossing('north_shields', 'ijmuiden', 'dfds_ncl_ijm')]),
    day('IJmuiden → Aachen', aachenIj.map(leg => reverse(leg)).reverse())],
  leshuttle: [day('Glasgow → England', [glasgowNottingham]),
    day('England → Aachen', [reverse(cambridgeNottingham), reverse(englishSouth),
      crossing('folkestone', 'calais_terminal', 'leshuttle_uk_fr'), ...continentalTunnel.map(leg => reverse(leg)).reverse()])]
};

export const TOUR_DAYS = [
  day('Edinburgh → A9', [
    road('edinburgh', 'perth', 70, 'M90', 'motorway', 'UK', [site(48, 'Kinross')], [[56.003, -3.406], [56.13, -3.42], [56.33, -3.43]]),
    perthAviemore], 'dalwhinnie', 'tomatin'),
  day('Aviemore → Inverness', [aviemoreInverness], 'glen_ord'),
  day('Inverness → Tain', [
    road('inverness', 'tain', 60, 'A9 · Black Isle', 'single_carriageway', 'UK',
      [site(34, 'Alness', 75)], [[57.492, -4.220], [57.53, -4.25], [57.57, -4.32], [57.67, -4.34]])],
  'glenmorangie', 'balblair', 'dalmore'),
  day('Tain → Wick', [
    road('tain', 'wick', 130, 'A9 / A99 · Brora', 'single_carriageway', 'UK',
      [site(48, 'Brora', 50), site(75, 'Helmsdale', 50), site(130, 'Wick', 75)],
      [[57.859, -4.151], [57.97, -3.98], [58.011, -3.852], [58.12, -3.66], [58.25, -3.43], [58.39, -3.15]])],
  'old_pulteney'),
  day('Wick → John o’ Groats → Thurso → Dounreay', [
    road('wick', 'john_o_groats', 26, 'A99', 'single_carriageway', 'UK', [], [[58.58, -3.081]]),
    road('john_o_groats', 'thurso', 28, 'A836', 'single_carriageway', 'UK', [site(28, 'Thurso', 75)], [[58.61, -3.37]]),
    road('thurso', 'dounreay', 16, 'A836', 'single_carriageway', 'UK', [DOUNREAY_CHARGER])], 'wolfburn', 'eight_doors'),
  day('Dounreay → Tongue → Durness → Ullapool', [
    road('dounreay', 'durness', 112, 'A836 / A838 · Nordküste', 'single_track', 'UK',
      [site(31, 'Melvich', 50), site(58, 'Bettyhill', 50), site(111, 'Durness', 50)],
      [[58.56, -3.78], [58.55, -4.03], [58.53, -4.24], [58.48, -4.42], [58.46, -4.65], [58.54, -4.68]]),
    road('durness', 'ullapool', 108, 'A838 / A894 / A835 · Assynt', 'single_track', 'UK',
      [site(54, 'Scourie', 50), site(108, 'Ullapool', 75)],
      [[58.45, -4.79], [58.36, -4.90], [58.35, -5.15], [58.25, -5.03], [58.12, -4.98]])]),
  day('Ullapool → Torridon → Skye', skyeLegs, 'torabhaig'),
  day('Skye', [acrossSkye, reverse(acrossSkye)], 'talisker'),
  day('Skye → Fort William / Ben Nevis', [
    road('skye', 'fort_william', 190, 'A87 / A82', 'single_carriageway', 'UK',
      [site(39, 'Kyleakin', 50), site(85, 'Cluanie', 50), site(132, 'Invergarry', 75), site(181, 'Fort William')],
      [[57.24, -6.02], [57.28, -5.73], [57.27, -5.51], [57.16, -5.09], [57.07, -4.80], [56.93, -4.93]])], 'ben_nevis'),
  day('Fort William → Glencoe → Glasgow', [
    road('fort_william', 'glencoe', 29, 'A82', 'single_carriageway', 'UK', [], [[56.72, -5.21]]),
    road('glencoe', 'glasgow', 141, 'A82 · Loch Lomond', 'single_carriageway', 'UK',
      [site(31, 'Bridge of Orchy', 50), site(74, 'Crianlarich', 75), site(119, 'Balloch')],
      [[56.64, -4.88], [56.54, -4.77], [56.39, -4.62], [56.20, -4.71], [56.00, -4.59]])], 'glengoyne', 'auchentoshan')
] as const;

const speyside = day('Aviemore → Dufftown → Inverness', [
  road('aviemore', 'dufftown', 65, 'A95 · Speyside', 'single_carriageway', 'UK', [site(48, 'Aberlour', 50)], [[57.34, -3.61], [57.41, -3.33]]),
  road('dufftown', 'inverness', 75, 'A941 / A96', 'single_carriageway', 'UK', [site(34, 'Forres', 50)], [[57.55, -3.31], [57.61, -3.61], [57.57, -4.03]])
], 'glenfiddich', 'glenlivet', 'cardhu', 'strathisla', 'glen_grant');

export interface TourDayPlan {
  departureMinute: number;
  distilleryId?: string;
  powered: boolean;
}

export interface ScotlandPlan {
  vehicleId: string;
  caravanId: string;
  itemLocations: Record<string, 'car' | 'trailer' | 'home'>;
  outbound: CrossingChoice;
  inbound: CrossingChoice;
  speyside: boolean;
  longCoastDay: boolean;
  tapewormHoursBeforeArrival: number;
  days: TourDayPlan[];
  driveModes: Record<string, DriveMode>;
  buyBottle: boolean;
  shipExcess: boolean;
}

export type TourConfig = { holidayDays: 14; month: 'june' };
export const SCOTLAND_CONFIG = { holidayDays: HOLIDAY_DAYS, month: 'june' } satisfies TourConfig;

export function scotlandDays(plan: Pick<ScotlandPlan, 'outbound' | 'inbound' | 'speyside' | 'longCoastDay'> &
  Partial<Pick<ScotlandPlan, 'days'>>): TourDay[] {
  const tour: TourDay[] = [...TOUR_DAYS];
  if (plan.speyside) {
    tour[0] = { ...tour[0], distilleryIds: [...tour[0].distilleryIds, 'glenfiddich'] };
    tour[1] = speyside;
    if (plan.days?.[2]?.distilleryId === 'glenfiddich') {
      tour[0] = { ...tour[0], title: 'Edinburgh → Dufftown', legs: [...tour[0].legs, speyside.legs[0]] };
      tour[1] = { ...speyside, title: 'Dufftown → Inverness', legs: speyside.legs.slice(1),
        distilleryIds: speyside.distilleryIds.filter(id => id !== 'glenfiddich') };
    }
  }
  const northDistillery = plan.days?.[6]?.distilleryId;
  if (northDistillery === 'wolfburn' || northDistillery === 'eight_doors') {
    const [daySeven, dayEight] = [tour[4], tour[5]];
    const split = northDistillery === 'wolfburn' ? 2 : 1;
    const destination = SCOTLAND_NODES[daySeven.legs[split - 1].to][0];
    tour[4] = { ...daySeven, title: `Wick → ${destination}`, legs: daySeven.legs.slice(0, split) };
    tour[5] = { ...dayEight, title: `${destination} → Dounreay → Ullapool`,
      legs: [...daySeven.legs.slice(split), ...dayEight.legs] };
  }
  if (plan.longCoastDay) {
    const origin = SCOTLAND_NODES[tour[5].legs[0].from][0];
    tour[5] = day(`${origin} → Ullapool → Skye`, [...tour[5].legs, ...skyeLegs], 'talisker');
    tour[6] = day('Skye · Sleat', [road('skye', 'skye', 60, 'A87 / A851', 'single_carriageway', 'UK', [],
      [[57.236, -6.02], [57.163, -5.90], [57.11, -5.89], [57.236, -6.02]])], 'torabhaig');
    tour[7] = { ...tour[7], distilleryIds: ['talisker', 'raasay'] };
  }
  return [...ARRIVAL_DAYS[plan.outbound], ...tour, ...RETURN_DAYS[plan.inbound]];
}

export function asLevelLeg(leg: TourLeg): LevelRouteLegSpec {
  return { edgeId: leg.id, defaultTargetSpeedKmh: leg.roadType === 'single_track' ? 45 : 88,
    roadType: leg.roadType, country: leg.country, a9Section: leg.a9Section,
    fixedMinutes: leg.crossingId ? CROSSINGS[leg.crossingId].fixedMinutes : undefined,
    drivesOnLeft: leg.country === 'UK' && !leg.crossingId };
}

function options(routes: Record<CrossingChoice, readonly TourDay[]>, tour: readonly TourDay[] = []): RouteOption[] {
  return (['dfds', 'leshuttle'] as const).map(id => ({
    id, name: id === 'dfds' ? 'DFDS-Nachtfähre' : 'Eurotunnel', shortLabel: id === 'dfds' ? 'DFDS' : 'Eurotunnel',
    highwaySummary: id === 'dfds' ? 'IJmuiden ↔ North Shields' : 'Calais ↔ Folkestone',
    description: id === 'dfds' ? 'Nachtfahrt mit Hundekabine' : 'Autozug durch den Ärmelkanal',
    elevationProfile: 'Hügelig', trafficRisk: id === 'dfds' ? 'Mittel' : 'Hoch', chargingDensity: 'Ausgewogen',
    colorHex: id === 'dfds' ? 0x10b981 : 0x3b82f6,
    legs: [...routes[id], ...tour].flatMap(d => d.legs.map(asLevelLeg))
  }));
}

export const SCOTLAND_OUTBOUND = options(ARRIVAL_DAYS, TOUR_DAYS);
export const SCOTLAND_RETURN = options(RETURN_DAYS);
export const SCOTLAND_LEGS = [...new Map(
  [...Object.values(ARRIVAL_DAYS).flat(), ...Object.values(RETURN_DAYS).flat(),
    ...scotlandDays({ outbound: 'dfds', inbound: 'leshuttle', speyside: true, longCoastDay: true }), ...TOUR_DAYS]
    .flatMap(d => d.legs).map(leg => [leg.id, leg])
).values()];

// Late DFDS fallback, with an overnight stop before the next day's shuttle.
export const IJMUIDEN_CALAIS = [
  road('ijmuiden', 'hazeldonk', 135, 'A4 / A16', 'motorway', 'NL', [site(65, 'Rotterdam')]),
  road('hazeldonk', 'adinkerke', 157, 'E19 / E40', 'motorway', 'BE',
    [site(20, 'Antwerpen', 175, true), site(111, 'Gent')]),
  continentalTunnel[2]
];

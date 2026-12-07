export interface CrossingSpec {
  id: 'dfds_ijm_ncl' | 'dfds_ncl_ijm' | 'leshuttle_fr_uk' | 'leshuttle_uk_fr';
  kind: 'ferry' | 'shuttle';
  from: string;
  to: string;
  departureLocal: number;
  arrivalOffsetMinutes: number;
  fixedMinutes: number;
  checkInCloseMin: number;
  flexAfterMin?: number;
  weatherDelay?: { chance: number; minutes: readonly [number, number] };
  missCost: readonly [number, number];
  missCostCurrency: 'EUR' | 'GBP';
  missStress: number;
  sourceUrl: string;
  checkedAt: string;
}

const ferry = {
  kind: 'ferry', checkInCloseMin: 45, missCost: [900, 1200], missCostCurrency: 'EUR', missStress: 25,
  sourceUrl: 'https://www.dfds.com/en-gb/passenger-ferries/passenger-information/check-in-and-boarding',
  checkedAt: '2026-12-07'
} as const;

const shuttle = {
  kind: 'shuttle', fixedMinutes: 35, checkInCloseMin: 60, flexAfterMin: 60,
  missCost: [250, 400], missCostCurrency: 'GBP', missStress: 10,
  sourceUrl: 'https://www.leshuttle.com/uk-en/travelling-with-us/before-you-go/on-the-day',
  checkedAt: '2026-12-07'
} as const;

// Schedule is in terminal time. All prices and event effects are June game values.
export const CROSSINGS = {
  dfds_ijm_ncl: { ...ferry, id: 'dfds_ijm_ncl', from: 'IJmuiden', to: 'North Shields',
    departureLocal: 17 * 60 + 30, fixedMinutes: 1005, arrivalOffsetMinutes: -60,
    weatherDelay: { chance: 0.02, minutes: [60, 180] } },
  dfds_ncl_ijm: { ...ferry, id: 'dfds_ncl_ijm', from: 'North Shields', to: 'IJmuiden',
    departureLocal: 17 * 60, fixedMinutes: 945, arrivalOffsetMinutes: 60 },
  leshuttle_fr_uk: { ...shuttle, id: 'leshuttle_fr_uk', from: 'Calais', to: 'Folkestone',
    departureLocal: 16 * 60, arrivalOffsetMinutes: -60 },
  leshuttle_uk_fr: { ...shuttle, id: 'leshuttle_uk_fr', from: 'Folkestone', to: 'Calais',
    departureLocal: 15 * 60, arrivalOffsetMinutes: 60 }
} as const satisfies Record<string, CrossingSpec>;

export type CrossingId = keyof typeof CROSSINGS;
export type CrossingChoice = 'dfds' | 'leshuttle';
export const CROSSING_NAMES = { dfds: 'DFDS-Nachtfähre', leshuttle: 'Eurotunnel' } as const;
export const GBP_TO_EUR = 1.18; // Fixed game conversion, not a live exchange rate.
export const CROSSING_FLEX_WAIT = [30, 90] as const;
export const CROSSING_EXPIRED_WAIT = [45, 120] as const;
export const CROSSING_FERRY_NIGHT_EUR = 45;

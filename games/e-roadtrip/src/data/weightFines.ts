export const WEIGHT_CHECK_SOURCE = {
  DE: 'https://www.gesetze-im-internet.de/bkatv_2013/anhang_2.html',
  UK: 'https://www.gov.uk/government/publications/guide-to-graduated-fixed-penalties-financial-deposits/dvsa-roadside-checks-fines-and-financial-deposits'
} as const;

// Upper limits are inclusive up to 25%; from 30% the top German rate or UK court referral applies.
export const WEIGHT_CHECK_FINE = {
  DE: [0, 10, 30, 35, 95, 140, 235],
  UK: [0, 100, 200, 300, 300, 300, 0]
} as const;

// Game values. The harbour scale is a fictional event.
export const WEIGHT_CHECK_CHANCE = { aachen: 0.03, ukRoad: 0.02, northShields: 0.10 } as const;
export const WEIGHT_CHECK_DELAY_MIN = 90;
export const WEIGHT_CHECK_STRESS = 15;
export const EXCESS_SHIPPING_EUR = 120;

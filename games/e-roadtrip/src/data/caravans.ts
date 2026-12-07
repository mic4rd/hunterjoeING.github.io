export interface CaravanSpec {
  id: 'kip_shelter' | 'eriba_touring_530' | 'fendt_tendenza_550';
  name: string;
  brand: string;
  massReadyKg: number;
  maxMassKg: number;
  lengthM: number;
  widthM: number;
  noseLoadMaxKg?: number;
  deltaCdA: number;
  comfort: number;
  wishPayloadKg: number;
  rentPerDayEur: number;
  listPriceEur: number;
  ferryLengthClass: 'upTo5m' | 'upTo8m';
  lengthFactor: number;
  hitchToAxleM: number;
  jackknifeDeg: number;
}

// The series masses are manufacturer figures. Rent, comfort, drag and handling are game values.
// The hitch-to-axle dimensions are estimates for the standalone kinematics model.
export const CARAVANS: readonly CaravanSpec[] = [
  {
    id: 'kip_shelter', name: 'Kip Shelter', brand: 'Kip',
    massReadyKg: 560, maxMassKg: 750, lengthM: 4.60, widthM: 1.84,
    deltaCdA: 0.61, comfort: 2, wishPayloadKg: 120, rentPerDayEur: 60, listPriceEur: 18850,
    ferryLengthClass: 'upTo5m', lengthFactor: 0.6, hitchToAxleM: 2.9, jackknifeDeg: 70
  },
  {
    id: 'eriba_touring_530', name: 'Eriba Touring 530', brand: 'Eriba',
    massReadyKg: 1010, maxMassKg: 1300, lengthM: 5.99, widthM: 2.10, noseLoadMaxKg: 100,
    // Keep the 100 km/h calibration before rounding the published drag area to 0.57 m².
    deltaCdA: 0.573, comfort: 3.5, wishPayloadKg: 150, rentPerDayEur: 90, listPriceEur: 28990,
    ferryLengthClass: 'upTo8m', lengthFactor: 1, hitchToAxleM: 3.9, jackknifeDeg: 70
  },
  {
    id: 'fendt_tendenza_550', name: 'Fendt Tendenza 550 SG', brand: 'Fendt',
    massReadyKg: 1441, maxMassKg: 1700, lengthM: 7.72, widthM: 2.32,
    deltaCdA: 1.04, comfort: 4.5, wishPayloadKg: 190, rentPerDayEur: 125, listPriceEur: 37140,
    ferryLengthClass: 'upTo8m', lengthFactor: 1.6, hitchToAxleM: 5, jackknifeDeg: 70
  }
];

export const EMPTY_ONLY_COMBOS = [
  { vehicleId: 'mg4_standard', caravanId: 'kip_shelter', realOverweightEmptyKg: 60, carLuggageMaxKg: 80 },
  { vehicleId: 'tesla_model_3_highland', caravanId: 'eriba_touring_530', realOverweightEmptyKg: 10, carLuggageMaxKg: 100 }
] as const;

// Permitted vehicle mass, used only in Level 4. The 52 kWh Polo is 2,020 kg:
// https://www.volkswagen.de/de/modelle/id-polo.html/__ui/technische-daten.app
export const TOW_CAR_MASS_KG: Readonly<Record<string, number>> = {
  mg4_standard: 2083, vw_id3_pro: 2020, tesla_model_3_highland: 2189, tesla_model_y_lr: 2517,
  xpeng_g6_lr: 2590, kia_ev6_gtline: 2425, vw_id7_tourer: 2800
};

// Item groups and weights are game values. The first six groups total 120 kg.
export const PACK_ITEMS = [
  { id: 'clothes', label: 'Kleidung und Schuhe', kg: 22 },
  { id: 'kitchen', label: 'Küche und Vorräte', kg: 28 },
  { id: 'dog', label: 'Hundekorb und Futter', kg: 15 },
  { id: 'bedding', label: 'Bettzeug und Handtücher', kg: 20 },
  { id: 'water', label: 'Frischwasser', kg: 34 },
  { id: 'midge', label: 'Mückennetz und Mückenschutz', kg: 1 },
  { id: 'awning', label: 'Vorzelt', kg: 20 },
  { id: 'grill', label: 'Grill', kg: 10 },
  { id: 'gas', label: 'Zweite Gasflasche', kg: 15 },
  { id: 'camp', label: 'Campingtisch und Stühle', kg: 25 }
] as const;

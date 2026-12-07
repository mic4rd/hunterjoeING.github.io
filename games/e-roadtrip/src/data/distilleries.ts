export type WhiskyRegion = 'lowlands' | 'highlands' | 'speyside' | 'skye';

export interface DistillerySpec {
  id: string;
  name: string;
  region: WhiskyRegion;
  place: string;
  detourKm: number;
  tourMinutes: number;
  lastTourHour: number;
  closedWeekdays: readonly number[]; // Sunday = 0.
  feeGbp: number; // Per person, fixed June game value.
  card: string;
  sourceUrl: string;
  visitorCentre: boolean;
  privateTour?: boolean;
  scoreBonus?: number;
  footFerryMinutes?: number;
}

export const LAST_TOUR_HOUR = 16;

function distillery(id: string, name: string, region: WhiskyRegion, place: string, detourKm: number,
  tourMinutes: number, feeGbp: number, card: string, sourceUrl: string, extra: Partial<DistillerySpec> = {}): DistillerySpec {
  return { id, name, region, place, detourKm, tourMinutes, feeGbp, card, sourceUrl,
    lastTourHour: LAST_TOUR_HOUR, closedWeekdays: [], visitorCentre: true, ...extra };
}

export const DISTILLERIES = [
  distillery('glenkinchie', 'Glenkinchie', 'lowlands', 'Pencaitland', 20, 90, 21,
    'In den Feldern östlich von Edinburgh liegt die Lowland-Heimat von Johnnie Walker. Die große Wash Still aus Kupfer übernimmt den ersten Brenngang.',
    'https://www.malts.com/en/glenkinchie/visit'),
  distillery('dalwhinnie', 'Dalwhinnie', 'highlands', 'A9 bei Dalwhinnie', 3, 45, 19,
    'Hoch oben in den Cairngorms gehört Dalwhinnie zu den am höchsten gelegenen Brennereien Schottlands. Die Wetterstation auf dem Gelände hat einige der kältesten Nächte Großbritanniens registriert.',
    'https://www.malts.com/en/dalwhinnie/visit'),
  distillery('tomatin', 'Tomatin', 'highlands', 'A9 südlich von Inverness', 6, 60, 20,
    '23 Brennblasen und Platz für 12,5 Millionen Liter Alkohol im Jahr machten Tomatin 1974 zur größten Malt-Brennerei der Welt. Angefangen hatte die Brennerei hier 1897.',
    'https://tomatin.com/'),
  distillery('glenfiddich', 'Glenfiddich', 'speyside', 'Dufftown', 0, 90, 25,
    'Von der Gründung in Dufftown 1886 bis zum ersten Brand verging gut ein Jahr. Ausgerechnet am Weihnachtstag 1887 lief das erste Destillat aus den Brennblasen.',
    'https://her.aberdeenshire.gov.uk/Monument/MAB8582'),
  distillery('glenlivet', 'The Glenlivet', 'speyside', 'Ballindalloch', 16, 75, 20,
    'Im Tal wurde lange heimlich gebrannt. Eine frühe legale Brennlizenz von 1824 machte Glenlivet zur Pionierin des lizenzierten Whiskys im Tal.',
    'https://www.theglenlivet.com/en/our-history/'),
  distillery('cardhu', 'Cardhu', 'speyside', 'Knockando', 24, 75, 22,
    'Wenn die Steuerbeamten kamen, soll hier eine rote Fahne aufgegangen sein. Für die damaligen Schwarzbrennereien in der Nachbarschaft hieß das, die Feuer unter den Kesseln zu löschen.',
    'https://www.diageorareandexceptional.com/us/cardhu-distillery'),
  distillery('strathisla', 'Strathisla', 'speyside', 'Keith', 34, 80, 22,
    'Seit 1786 steht die Brennerei am Fluss Isla. Hinter den beiden Pagodendächern entsteht der Single Malt, der das Herzstück von Chivas Regal bildet.',
    'https://www.chivasbrothers.com/our-brands/brand-homes/'),
  distillery('glen_grant', 'Glen Grant', 'speyside', 'Rothes', 20, 60, 20,
    'Hohe, schlanke Brennblasen und zusätzliche Reiniger lassen schwerere Dämpfe in den Kessel zurücklaufen. Gleich dahinter liegt der viktorianische Garten der Brennerei.',
    'https://www.glengrant.com/'),
  distillery('glen_ord', 'Glen Ord', 'highlands', 'Muir of Ord', 34, 75, 24,
    'Am Rand der Black Isle entsteht The Singleton of Glen Ord. Aus der Brennerei von 1838 ist ein großer Malt-Standort geworden.',
    'https://www.malts.com/en/the-singleton/visit'),
  // US Navy archive, Northern Barrage and Other Mining Activities, p. 65 (Base 17).
  distillery('dalmore', 'Dalmore', 'highlands', 'Alness', 4, 180, 250,
    'Der Hirschkopf auf der Flasche stammt aus dem Wappen der Mackenzies, denen Dalmore früher gehörte. Der Legende nach rettete ein Vorfahr des Clans 1263 König Alexander III. vor einem angreifenden Hirsch. Im Ersten Weltkrieg montierte die US Navy auf dem Gelände Seeminen.',
    'https://www.thedalmore.com/en-gb/our-story/', { privateTour: true, scoreBonus: 30 }),
  distillery('glenmorangie', 'Glenmorangie', 'highlands', 'Tain', 0, 60, 27,
    'Die hohen Kupferhälse ragen rund fünf Meter auf. Die Brennerei vergleicht ihre Höhe mit einer Giraffe. Auf dem langen Weg nach oben kondensieren schwerere Dämpfe und fließen zurück.',
    'https://www.glenmorangie.com/pages/distillery-tours'),
  distillery('balblair', 'Balblair', 'highlands', 'Edderton', 12, 60, 20,
    'Die Brennerei stammt von 1790. Ihr Lagerhaus war Drehort für „The Angels’ Share“. Der Titel meint den Anteil Whisky, der beim Reifen aus dem Fass verdunstet.',
    'https://www.balblair.com/timeline-our-story'),
  distillery('old_pulteney', 'Old Pulteney', 'highlands', 'Wick', 0, 75, 25,
    'Wick lebte vom Hering, während Pulteney seinen „Maritime Malt“ brannte. Die erste Brennblase hat einen kugeligen Ansatz und einen flachen Kopf. Ihre ungewöhnliche Form findet sich in der Whiskyflasche wieder.',
    'https://oldpulteney.com/pages/our-craft', { closedWeekdays: [0] }),
  distillery('eight_doors', '8 Doors', 'highlands', "John o’ Groats", 0, 60, 20,
    'Der Legende nach bekam ein achteckiges Haus hier acht Türen. Am achteckigen Tisch hatten der Hausherr und seine sieben Söhne jeder seinen eigenen Platz. Einen Ehrenplatz am Kopf gab es nicht.',
    'https://8doorsdistillery.com/blog/the-story-behind-the-name'),
  distillery('wolfburn', 'Wolfburn', 'highlands', 'Thurso', 0, 60, 25,
    'Die erste Wolfburn brannte ab 1821 und hieß wie der Bach in der Nähe. In der neuen Brennerei lief das erste Destillat 2013, ausgerechnet zur Burns Night.',
    'https://wolfburn.com/pages/story', { closedWeekdays: [0] }),
  distillery('torabhaig', 'Torabhaig', 'skye', 'Sleat', 16, 45, 17,
    'Skyes zweite Brennerei nahm 2017 in einem restaurierten Bauernhof ihren Betrieb auf. Wo früher Landwirtschaft betrieben wurde, stehen heute die Kupferbrennblasen.',
    'https://torabhaig.com/'),
  distillery('talisker', 'Talisker', 'skye', 'Carbost', 6, 60, 20,
    'Talisker brennt seit 1830 am Loch Harport. Das Wasser zur Kühlung des Destillats läuft durch traditionelle Kühlspiralen, die sogenannten Worm Tubs.',
    'https://www.malts.com/en/talisker/visit'),
  distillery('ben_nevis', 'Ben Nevis', 'highlands', 'Fort William', 4, 60, 15,
    'Unter dem höchsten Berg Großbritanniens steht die Brennerei seit 1825. Seit 1989 gehört sie zum japanischen Whisky-Hersteller Nikka.',
    'https://www.bennevisdistillery.com/visitor-centre/'),
  distillery('glengoyne', 'Glengoyne', 'highlands', 'Dumgoyne', 10, 75, 25,
    'Die A81 trennt hier zwei Whisky-Regionen. Gebrannt wird auf der Highland-Seite, die Fässer ruhen auf der anderen Straßenseite in den Lowlands.',
    'https://www.glengoyne.com/glengoyne-frequently-asked-questions-faq'),
  distillery('auchentoshan', 'Auchentoshan', 'lowlands', 'Clydebank', 5, 60, 22,
    'Bei Auchentoshan durchläuft jeder Tropfen drei Brenngänge. Beim Clydebank Blitz von 1941 gingen Lagerhäuser verloren.',
    'https://www.auchentoshan.com/our-process', { closedWeekdays: [1] }),
  distillery('clynelish', 'Clynelish', 'highlands', 'Brora', 0, 0, 0,
    'Brora hat zwei Brennereien dicht beieinander. Clynelish produziert weiter, das Besucherzentrum ist geschlossen.',
    'https://discoverbrora.com/app/uploads/2026/02/BCC-Minutes-January-2026-1.pdf', { visitorCentre: false }),
  distillery('raasay', 'Isle of Raasay', 'skye', 'Inverarish', 0, 60, 20,
    'In der Brennerei auf Raasay entstehen getorfte und ungetorfte Destillate. Unterschiedliche Fassarten bringen weitere Varianten hervor.',
    'https://raasaydistillery.com/book-whisky-tours/', { footFerryMinutes: 45 })
];

export function getDistillery(id: string | undefined): DistillerySpec | undefined {
  return DISTILLERIES.find(distillery => distillery.id === id);
}

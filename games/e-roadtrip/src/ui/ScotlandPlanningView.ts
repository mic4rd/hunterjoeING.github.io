import { CARAVANS, PACK_ITEMS, type CaravanSpec } from '../data/caravans';
import { CROSSING_NAMES, type CrossingChoice } from '../data/crossings';
import { getDistillery, type DistillerySpec } from '../data/distilleries';
import { DRIVE_MODES, driveModeName } from '../data/driveModes';
import { HOLIDAY_DAYS, scotlandDays, type ScotlandPlan } from '../data/routes/scotlandTour';
import { VEHICLES } from '../data/vehicles';
import { crossingProbability, crossingSignal, DAY_MINUTES } from '../sim/CrossingRisk';
import type { ScotlandResult, TourCrossingResult, TourLegResult } from '../sim/ScotlandTour';
import { comboStatus, EMPTY_ONLY_MORNING_STRESS, modeConsumption, towingRangeKm } from '../sim/Towing';
import { CAMPSITE, isDistilleryOpen, packingTotals, tourClock, tourDateLabel } from '../sim/TourDays';
import { overloadPct } from '../sim/WeightCheck';
import type { VehicleSpec } from '../types';
import { htmlText } from './TripDisplay';
import { crossingConsequence, decimal, duration, legLabel, scotlandMoney } from './ScotlandSummary';

const UK_MOTORWAY = { roadType: 'motorway', country: 'UK' } as const;
const selected = (value: boolean) => value ? ' selected' : '';
const checked = (value: boolean) => value ? ' checked' : '';
const REGION_NAMES = { lowlands: 'Lowlands', highlands: 'Highlands', speyside: 'Speyside', skye: 'Skye & Inseln' };
const RISK_LABEL = { red: 'Rot', yellow: 'Gelb', green: 'Grün' };

function comboReason(vehicle: VehicleSpec, caravan: CaravanSpec): string {
  if (!vehicle.towingCapacityKg) return 'Keine Anhängelast ab Werk.';
  if (vehicle.towingCapacityKg < caravan.massReadyKg) {
    return `Dein Auto darf ${decimal(vehicle.towingCapacityKg, 0)} kg ziehen. Der Wohnwagen wiegt leer ${decimal(caravan.massReadyKg, 0)} kg.`;
  }
  return 'Weniger als 50 kg freie Zuladung.';
}

export function renderCombo(plan: ScotlandPlan, vehicle: VehicleSpec, caravan: CaravanSpec): string {
  const combo = comboStatus(vehicle, caravan);
  const packing = packingTotals(vehicle, caravan, plan.itemLocations);
  const empty = combo.status === 'emptyOnly';
  const excess = overloadPct(vehicle, caravan, packing.trailerKg);
  const carOver = empty && packing.carKg > combo.carLuggageMaxKg;
  return `<label class="l4-field" for="l4-car">Zugauto für den Test</label>
    <select class="er-select" id="l4-car">${VEHICLES.map(item => `<option value="${item.id}"${selected(item.id === plan.vehicleId)}>${htmlText(item.name)}</option>`).join('')}</select>
    <p>${decimal(vehicle.towingCapacityKg, 0)} kg Anhängelast · ${decimal(vehicle.batteryKwh)} kWh Akku</p>
    <div class="l4-grid l4-caravans">${CARAVANS.map(item => {
      const match = comboStatus(vehicle, item);
      const isSelected = caravan.id === item.id;
      const isBlocked = match.status === 'blocked';
      const load = isSelected ? packing.trailerKg : Math.min(match.payloadKg, item.wishPayloadKg);
      const calm = modeConsumption(vehicle, item, load, UK_MOTORWAY, 'calm');
      const fast = modeConsumption(vehicle, item, load, UK_MOTORWAY, 'fast');
      return `<article class="l4-card${isSelected && !isBlocked ? ' l4-selected' : ''}">
        <h3>${htmlText(item.name)}</h3>
        <p>${decimal(item.massReadyKg, 0)} kg leer · ${decimal(item.maxMassKg, 0)} kg zGM</p>
        <p><strong>${scotlandMoney(item.rentPerDayEur * HOLIDAY_DAYS)}</strong> für 14 Tage · ${scotlandMoney(item.rentPerDayEur)}/Tag</p>
        <p>Komfort ${decimal(item.comfort, item.comfort % 1 ? 1 : 0)} / 5 · ${match.payloadKg} kg Zuladung</p>
        ${match.status === 'emptyOnly' ? '<p class="l4-badge l4-yellow">Nur leer: alles ins Auto</p>'
          : match.status === 'tight' && match.payloadKg < item.wishPayloadKg ? '<p class="l4-badge l4-yellow">Knappe Zuladung</p>' : ''}
        ${isBlocked ? `<p class="l4-red">${comboReason(vehicle, item)}</p>` :
          `<p><strong>${decimal(calm)} / ${decimal(fast)} kWh/100 km</strong><br>UK-Autobahn, Lkw / schnell ·
          ${Math.round(towingRangeKm(vehicle, calm))} / ${Math.round(towingRangeKm(vehicle, fast))} km (80–10 %)</p>`}
        <button type="button" class="plan-tab" data-l4-caravan="${item.id}" ${isBlocked || isSelected ? 'disabled' : ''}>
          ${isBlocked ? 'Gesperrt' : isSelected ? 'Gewählt' : 'Wählen'}</button>
      </article>`;
    }).join('')}</div>
    ${combo.status === 'blocked' ? '' : `<h3>Packliste</h3>
      <p>Packkomfort ${Math.round(packing.comfort * 100)} % · Wunschgepäck ${caravan.wishPayloadKg} kg</p>
      ${empty ? `<p class="l4-yellow"><strong>Nur leer: alles ins Auto</strong> · ${packing.carKg} von ${combo.carLuggageMaxKg} kg im Auto ·
        +${EMPTY_ONLY_MORNING_STRESS} Stress pro Morgen. Im Spiel wird das Leergewicht geduldet. Real liegt es ${combo.realOverweightEmptyKg} kg über der Anhängelast.</p>` : ''}
      <div class="l4-load ${excess ? 'l4-red' : ''}" role="group" aria-label="Wohnwagen-Zuladung">
        <p><strong>${packing.trailerKg} / ${combo.payloadKg} kg im Wohnwagen</strong>${empty ? ' · 0 kg freigegeben' : ''}</p>
        <meter aria-label="Packbalken Wohnwagen" min="0" max="${Math.max(1, combo.payloadKg, packing.trailerKg)}"
          value="${packing.trailerKg}"></meter>
      </div>
      ${excess ? `<p class="l4-red" role="status">Überladen: ${decimal(excess)} % über dem zulässigen Gewicht. Bei Kontrollen drohen Bußgeld und Weiterfahrtverbot.</p>
        <label><input id="l4-ship" type="checkbox"${checked(plan.shipExcess)}> Überschuss bei Kontrolle für 120 € nach Hause schicken</label>` : ''}
      ${carOver ? '<p class="l4-red" role="status">Zu viel Gepäck im Auto. Lass Gepäck zu Hause, um loszufahren.</p>' : ''}
      <div class="l4-pack">${PACK_ITEMS.map(item => `<label for="l4-pack-${item.id}">${item.label} · ${item.kg} kg</label>
        <select class="er-select" id="l4-pack-${item.id}" data-l4-pack="${item.id}">
          <option value="home"${selected(plan.itemLocations[item.id] === 'home')}>Zu Hause</option>
          ${empty ? `<option value="car"${selected(plan.itemLocations[item.id] === 'car')}>Im Auto</option>` : ''}
          <option value="trailer"${selected(plan.itemLocations[item.id] === 'trailer')}>${empty ? 'Wohnwagen · überladen' : 'Wohnwagen'}</option>
        </select>`).join('')}</div>`}`;
}

export function crossingDayIndex(choice: CrossingChoice, inbound: boolean): number {
  return inbound ? (choice === 'dfds' ? 12 : 13) : 0;
}

export function renderCrossingRisk(crossing: TourCrossingResult): string {
  const { buffer, spec } = crossing;
  const { late, expired } = crossingProbability(spec, buffer);
  const color = crossingSignal(buffer);
  return `<p class="l4-badge l4-${color}"><span class="l4-dot" aria-hidden="true"></span>
    ${RISK_LABEL[color]} · ${buffer >= 0 ? `${duration(buffer)} Puffer` : `${duration(-buffer)} zu spät`}</p>
    <p>Ankunft ${tourClock(crossing.plannedArrival)} · Check-in bis ${tourClock(crossing.checkIn)} · Abfahrt ${tourClock(crossing.checkIn + spec.checkInCloseMin)}</p>
    <p><strong>${decimal(late * 100, late < 0.01 ? 1 : 0)} % verpassen den Check-in</strong>
    ${spec.kind === 'shuttle' ? ` · ${decimal(expired * 100)} % Ticketverlust` : ''}</p>
    <p>${crossingConsequence(crossing)}</p>`;
}

export function renderCrossings(plan: ScotlandPlan, forecast: ScotlandResult, inbound: boolean, selectedLegId?: string): string {
  const direction = inbound ? 'inbound' : 'outbound';
  const chosen = plan[direction];
  const index = crossingDayIndex(chosen, inbound);
  const stageDay = forecast.days[index];
  const crossing = stageDay.legs.find(leg => leg.crossing)?.crossing;
  const roadLegs = stageDay.legs.filter(leg => leg.comparison && !leg.leg.id.startsWith('l4_detour_'));
  const stage = roadLegs.find(leg => leg.leg.id === selectedLegId)
    ?? roadLegs.reduce<TourLegResult | undefined>((saved, leg) => !saved || leg.leg.distanceKm > saved.leg.distanceKm ? leg : saved, undefined);
  const departure = plan.days[index].departureMinute;
  return `<div class="l4-grid l4-directions">${(['outbound', 'inbound'] as const).map(key =>
    `<label class="l4-field" for="l4-${key}">${key === 'outbound' ? 'Anreise' : 'Abreise'}
      <select class="er-select" id="l4-${key}">${(Object.keys(CROSSING_NAMES) as CrossingChoice[]).map(id => `<option value="${id}"${selected(plan[key] === id)}>${CROSSING_NAMES[id]}</option>`).join('')}</select>
    </label>`).join('')}</div>
    <div class="l4-segmented" role="group" aria-label="Überfahrt anzeigen">
      <button type="button" class="plan-tab" data-l4-direction="outbound" aria-pressed="${!inbound}">Anreise ansehen</button>
      <button type="button" class="plan-tab" data-l4-direction="inbound" aria-pressed="${inbound}">Abreise ansehen</button>
    </div>
    ${crossing ? `<article class="l4-card l4-crossing">
      <h3>${CROSSING_NAMES[chosen]} <small>${htmlText(crossing.spec.from)} → ${htmlText(crossing.spec.to)}</small></h3>
      <p>${scotlandMoney(crossing.ticketCostEur)} · ${duration(crossing.spec.fixedMinutes)} Überfahrt · ${chosen === 'dfds' ? 'Hundekabine' : 'Hund bleibt im Auto'}</p>
      <div id="l4-risk" aria-live="polite">${renderCrossingRisk(crossing)}</div>
      <label class="l4-field" for="l4-cross-depart">Abfahrt am Tag ${index + 1} · <output id="l4-depart-output">${tourClock(departure)}</output></label>
      <input id="l4-cross-depart" type="range" min="300" max="900" step="5" value="${departure}">
    </article>` : ''}
    ${stage ? `<h3>Fahrmodi · ${htmlText(legLabel(stage))}</h3>
      ${renderRoadModes(stage)}
      <select class="er-select" aria-label="Etappe für den Fahrmodus-Vergleich" id="l4-cross-stage">
        ${roadLegs.map(leg => `<option value="${leg.leg.id}"${selected(stage === leg)}>${htmlText(legLabel(leg))}</option>`).join('')}
      </select>` : ''}
    <details class="l4-card"><summary>Checkliste Großbritannien</summary>
      <p>UK-ETA für dich und die Frau · je 20 £ im Spiel. Ab Folkestone oder North Shields gilt Linksverkehr.</p>
      <p>Für den Hund sind Heimtierausweis, Chip, gültige Tollwutimpfung und Bandwurmbehandlung eingeplant.
        Die Behandlung muss bei Ankunft 24–120 Stunden zurückliegen. Sonst braucht es einen Tierarzttermin.</p>
      <label class="l4-field" for="l4-pet">Bandwurmbehandlung vor der gebuchten Ankunft</label>
      <select id="l4-pet" class="er-select">${[20, 24, 48, 96, 120, 124].map(hours =>
        `<option value="${hours}"${selected(plan.tapewormHoursBeforeArrival === hours)}>${hours} Stunden vorher</option>`).join('')}</select>
      <p>Gasflaschen vor der Überfahrt schließen. Im Eurotunnel Flaschen anmelden.</p>
    </details>`;
}

export function renderRoadModes(stage: TourLegResult): string {
  if (!stage.comparison) return '';
  return `<div class="l4-grid l4-mode-grid" role="group" aria-label="Fahrmodus ${htmlText(legLabel(stage))}">
    ${DRIVE_MODES.map(mode => {
      const preview = stage.comparison![mode];
      const arrival = stage.departure + preview.totalMinutes;
      const nextDay = Math.floor(arrival / DAY_MINUTES) > Math.floor(stage.departure / DAY_MINUTES);
      return `<button type="button" class="l4-card l4-mode" data-l4-leg="${stage.leg.id}" data-l4-mode="${mode}"
        aria-pressed="${stage.mode === mode}">
        <strong>${driveModeName(stage.leg, mode)}</strong>
        <span class="l4-mode-metrics"><span>${preview.speedKmh} km/h</span> <span>${decimal(preview.consumption)} kWh/100 km</span></span>
        <span>Ankunft <b>${tourClock(arrival)}${nextDay ? ' (+1 Tag)' : ''}</b></span>
        <span>${preview.charges.length} ${preview.charges.length === 1 ? 'Ladestopp' : 'Ladestopps'} · ${duration(preview.totalMinutes)}</span>
        <small>${preview.cameraChance ? `${Math.round(preview.cameraChance * 100)} % Blitzer-Risiko` : 'Kein Blitzer-Risiko'}</small>
      </button>`;
    }).join('')}</div>`;
}

export function renderTourDays(plan: ScotlandPlan, forecast: ScotlandResult, dayIndex: number): string {
  const days = scotlandDays(plan);
  const day = days[dayIndex];
  const planDay = plan.days[dayIndex];
  const result = forecast.days[dayIndex];
  const distillery = getDistillery(planDay.distilleryId);
  const singleKm = day.legs.reduce((sum, leg) => sum + (leg.roadType === 'single_track' ? leg.distanceKm : 0), 0);
  return `<div class="l4-day-strip" role="group" aria-label="Tourtag auswählen">
    ${days.map((_, index) => `<button type="button" class="plan-tab" data-l4-day="${index}" aria-pressed="${index === dayIndex}">
      ${index + 1}<small>${tourDateLabel(index).split(',')[0]}</small></button>`).join('')}</div>
    <div class="l4-toggles">
      <label><input type="checkbox" id="l4-speyside"${checked(plan.speyside)}> Abstecher nach Speyside</label>
      <label><input type="checkbox" id="l4-long-coast"${checked(plan.longCoastDay)}> Nord- und Westküste an einem Tag</label>
    </div>
    <h3>${tourDateLabel(dayIndex)} · ${htmlText(day.title)}</h3>
    <p>${day.legs.reduce((sum, leg) => sum + leg.distanceKm, 0)} km Straße${singleKm ? ` · davon ${singleKm} km Single-Track` : ''}</p>
    <div class="l4-grid l4-directions">
      <label class="l4-field" for="l4-day-depart">Abfahrt
        <input id="l4-day-depart" type="time" min="04:30" max="15:00" step="300" value="${tourClock(planDay.departureMinute)}" required></label>
      ${result.night?.label.startsWith('Wohnwagen') ? `<label class="l4-field" for="l4-camp">Übernachtung im Wohnwagen
        <select id="l4-camp" class="er-select">
          <option value="powered"${selected(planDay.powered)}>Mit Strom · ${scotlandMoney(CAMPSITE.poweredEur)} + ${scotlandMoney(CAMPSITE.hookupGbp, 'GBP')}</option>
          <option value="unpowered"${selected(!planDay.powered)}>Ohne Strom · ${scotlandMoney(CAMPSITE.unpoweredEur)}</option>
        </select></label>` : result.night ? `<p>${htmlText(result.night.label)}</p>` : ''}
    </div>
    ${day.distilleryIds.length ? `<label class="l4-field" for="l4-visit">Destillerie · letzte Tour um 16:00</label>
      <select class="er-select" id="l4-visit"><option value="">Ohne Besichtigung</option>${day.distilleryIds.map(id => {
        const option = getDistillery(id)!;
        const open = isDistilleryOpen(option, dayIndex);
        return `<option value="${id}"${selected(id === planDay.distilleryId)}${open ? '' : ' disabled'}>${htmlText(option.name)}${open ? '' : ' · geschlossen'}</option>`;
      }).join('')}</select>
      ${distillery ? `<article class="l4-card l4-visit">
        <strong>${htmlText(distillery.name)}</strong>
        <p>${REGION_NAMES[distillery.region]} · ${htmlText(distillery.place)} · ${distillery.tourMinutes} min · ${scotlandMoney(distillery.feeGbp, 'GBP')} pro Person
          ${distillery.privateTour ? ' · Privatführung' : ''}${distillery.scoreBonus ? ` · +${distillery.scoreBonus} Punkte` : ''}</p>
        ${result.visit?.status === 'late' ? '<p class="l4-red">Die letzte Tour ist mit diesem Zeitplan nicht erreichbar.</p>' :
          result.visit?.status === 'budget' ? '<p class="l4-red">Die Reisekasse reicht für diese Tour nicht.</p>' : ''}
        <button type="button" id="l4-show-visit" class="plan-tab">Destillerie kennenlernen</button>
      </article>` : ''}` : '<p>Für diesen Tag ist keine Destillerie eingeplant.</p>'}
    <label class="l4-field"><input type="checkbox" id="l4-bottle"${checked(plan.buyBottle)}> Bei der ersten bezahlbaren Tour eine Flasche kaufen</label>
    <h3>Etappen und Ladestopps</h3>
    ${result.legs.map(stage => `<article class="l4-card l4-stage">
      <h4>${htmlText(legLabel(stage))} <small>· ${stage.leg.distanceKm ? `${stage.leg.distanceKm} km · ` : ''}${htmlText(stage.leg.roadName)}</small></h4>
      ${stage.comparison ? renderRoadModes(stage) : `<p>${stage.crossing ? `${tourClock(stage.crossing.actualDeparture)} ab · ${tourClock(stage.arrival)} an`
        : `Single-Track · ca. ${stage.road?.speedKmh} km/h · Ankunft ${tourClock(stage.arrival)}`}</p>`}
      ${stage.road?.charges.length ? `<p>${stage.road.charges.map(charge => htmlText(charge.name)).join(' · ')}</p>` : ''}
    </article>`).join('')}`;
}

export function renderDistilleryCard(distillery: DistillerySpec): string {
  return `<p>${REGION_NAMES[distillery.region]} · ${htmlText(distillery.place)}</p>
    <p>${htmlText(distillery.card)}</p>
    <p>${distillery.privateTour ? 'Privatführung' : 'Besichtigung'} · ${distillery.tourMinutes} min ·
      ${scotlandMoney(distillery.feeGbp, 'GBP')} pro Person · letzte Tour ${distillery.lastTourHour}:00 Uhr</p>
    ${distillery.scoreBonus ? `<p>+ ${distillery.scoreBonus} Punkte für den Whisky-Pass</p>` : ''}
    ${distillery.footFerryMinutes ? '<p>Zu Fuß auf die Insel und zurück. Der Wohnwagen bleibt am Stellplatz.</p>' : ''}
    <a href="${htmlText(distillery.sourceUrl)}" target="_blank" rel="noopener noreferrer">Quelle zur Destillerie ↗</a>`;
}

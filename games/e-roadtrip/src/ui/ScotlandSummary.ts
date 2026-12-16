import { CROSSING_FERRY_NIGHT_EUR, CROSSING_FLEX_WAIT } from '../data/crossings';
import { SCOTLAND_NODES, HOLIDAY_DAYS } from '../data/routes/scotlandTour';
import type { Fine } from '../data/driveModes';
import { DAY_MINUTES } from '../sim/CrossingRisk';
import type { ScotlandResult, TourCrossingResult, TourDayResult, TourLegResult } from '../sim/ScotlandTour';
import type { ScotlandScoreEntry } from '../sim/ScotlandLeaderboard';
import { tourClock, tourDateLabel } from '../sim/TourDays';
import { htmlText } from './TripDisplay';

export const SCOTLAND_SCORE_LABELS = {
  whisky: 'Whisky', stress: 'Stress', cost: 'Kosten', efficiency: 'Effizienz', time: 'Zeit', decisions: 'Entscheidungen'
};

export const VISIT_STATUS = {
  visited: 'Besichtigt', closed: 'Geschlossen', late: 'Letzte Tour verpasst', budget: 'Reisekasse reicht nicht',
  lost: 'Tourtag ausgefallen', already: 'Stempel schon im Pass'
};

const CROSSING_STATUS = {
  booked: 'Gebuchte Überfahrt', 'missed-ferry': 'Fähre verpasst · neues Ticket',
  expired: 'Ticket verfallen · neues Ticket', flex: 'Kostenlos auf den nächsten Zug umgebucht'
};

export function decimal(value: number, digits = 1): string {
  return value.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function scotlandMoney(amount: number, currency: Fine['currency'] = 'EUR'): string {
  return `${decimal(amount, 0)} ${currency === 'GBP' ? '£' : '€'}`;
}

export function duration(minutes: number): string {
  const rounded = Math.round(minutes);
  return rounded >= 60 ? `${Math.floor(rounded / 60)} h ${rounded % 60} min` : `${rounded} min`;
}

export function legLabel({ leg }: TourLegResult): string {
  return leg.from === leg.to ? leg.roadName : `${SCOTLAND_NODES[leg.from][0]} → ${SCOTLAND_NODES[leg.to][0]}`;
}

export function crossingResultText(result: TourCrossingResult): string {
  const offset = Math.floor(result.arrivalLocal / DAY_MINUTES) - Math.floor(result.checkIn / DAY_MINUTES);
  return `${CROSSING_STATUS[result.status]} · ${tourClock(result.actualDeparture)} ab, ${tourClock(result.arrivalLocal)} an`
    + (offset > 0 ? ` (+${offset} ${offset === 1 ? 'Tag' : 'Tage'})` : '')
    + (result.status !== 'booked' ? ` · ${duration(result.waitMinutes)} Wartezeit` : '')
    + (result.addedCostEur ? ` · ${scotlandMoney(result.addedCostEur)} zusätzlich` : '')
    + (result.stress ? ` · +${result.stress} Stress` : '')
    + (result.delayMinutes ? ` · ${duration(result.delayMinutes)} Verzögerung auf der Anfahrt` : '')
    + (result.weatherDelayMinutes ? ` · Seegang: +${duration(result.weatherDelayMinutes)}` : '');
}

export function crossingConsequence(crossing: TourCrossingResult): string {
  return crossing.spec.kind === 'ferry'
    ? `Verpasst: nächste Fähre in 24 h, neues Ticket (900–1.200 €), Stellplatz ca. ${scotlandMoney(CROSSING_FERRY_NIGHT_EUR)}, +25 Stress und ein Tourtag weniger.`
    : `Flex-Fenster bis 60 min nach Abfahrt. Nächster Zug ohne Aufpreis, ${CROSSING_FLEX_WAIT.join('–')} min Wartezeit und +3 Stress. Bei Ticketverfall 250–400 £ und +10 Stress.`;
}

function dayResult(day: TourDayResult): string {
  const visit = day.visit;
  return `<h4>${htmlText(day.title)} <small>· ab ${tourClock(day.departure)} · an ${tourClock(day.arrival)}</small></h4>
    <ul class="l4-timeline">${day.legs.map(entry => `<li>
      <strong>${htmlText(legLabel(entry))}</strong> · ${htmlText(entry.modeName)}
      ${entry.road ? ` · ${entry.leg.distanceKm} km · ${tourClock(entry.arrival)} · ${Math.round(entry.road.endSocPct)} % Akku` : ''}
      ${entry.road?.breaks ? `<div>${entry.road.breaks} × Gassipause</div>` : ''}
      ${entry.road?.charges.map(charge => `<div>${htmlText(charge.name)} · ${decimal(charge.kwh)} kWh · ${duration(charge.minutes)}
        · ${scotlandMoney(charge.costEur)}${charge.uncouple ? ' · abkuppeln' : ''}</div>
        ${charge.legend ? `<p class="l4-legend">${htmlText(charge.legend)}</p>` : ''}`).join('') ?? ''}
      ${entry.crossing ? `<div>${htmlText(crossingResultText(entry.crossing))}</div>` : ''}
      ${entry.fine ? `<div class="l4-red">Blitzer ${entry.leg.country} · ${scotlandMoney(entry.fine.amount, entry.fine.currency)}
        · +6 Stress. Die Frau ist sauer.</div>` : ''}
    </li>`).join('')}</ul>
    ${day.events.map(event => `<p>${htmlText(event)}</p>`).join('')}
    ${visit ? `<p><strong>${htmlText(visit.distillery.name)}</strong> · ${VISIT_STATUS[visit.status]}
      ${visit.costEur ? ` · ${scotlandMoney(visit.costEur)} Eintritt` : ''}</p>
      ${visit.status === 'visited' ? `<button type="button" class="plan-tab" data-l4-distillery-card="${visit.distillery.id}">Destillerie kennenlernen</button>` : ''}` : ''}
    ${day.night ? `<p>${htmlText(day.night.label)}${day.night.kwh > 0 ? ` · ${decimal(day.night.kwh)} kWh über Nacht` : ''}</p>` : ''}
    ${day.manoeuvres ? `<p>Saubere Manöver: ${day.manoeuvres.clean} von ${day.manoeuvres.total}</p>` : ''}
    <p>Stress am Abend ${Math.round(day.stress)} / 100</p>`;
}

export function renderScotlandScoreList(entries: ScotlandScoreEntry[]): string {
  if (!entries.length) return '<p>Auf diesem Gerät sind noch keine Touren gespeichert.</p>';
  return `<ol class="l4-scores">${entries.map(entry =>
    `<li><strong>${entry.score} Punkte</strong> · ${entry.visits} Stempel <span>${htmlText(entry.vehicle)} + ${htmlText(entry.caravan)}</span></li>`).join('')}</ol>`;
}

export function renderScotlandSummary(result: ScotlandResult, scores: ScotlandScoreEntry[], preview: boolean): string {
  const { score } = result;
  const total = result.days.reduce((sum, day) => sum + (day.manoeuvres?.total ?? 0), 0);
  const clean = result.days.reduce((sum, day) => sum + (day.manoeuvres?.clean ?? 0), 0);
  const keys = Object.keys(score.weights) as (keyof typeof score.weights)[];
  const homeDay = Math.floor(result.homeMinute / DAY_MINUTES);
  return `<section class="plan-section l4-summary">
    <h2 tabindex="-1">Tourzusammenfassung</h2>
    <div class="l4-hero"><strong>${score.total}<small> / 1.000 Punkte</small></strong>
      <p>${decimal(result.distanceKm, 0)} km · ${result.visits.length} Stempel · ${scotlandMoney(result.prizeEur)} Preisgeld im Testlauf</p>
      <p>${homeDay < HOLIDAY_DAYS ? 'Zurück in Aachen' : 'Verspätet in Aachen'} · ${tourDateLabel(homeDay)}, ${tourClock(result.homeMinute)}
        ${score.lateMinutes ? ` · ${duration(score.lateMinutes)} nach dem Zieltermin` : ''}</p>
    </div>
    <div class="l4-grid l4-score-breakdown">${keys.map(key =>
      `<div class="l4-card"><strong>${SCOTLAND_SCORE_LABELS[key]} <small>${score.weights[key] * 100} %</small></strong>
        <meter min="0" max="100" value="${score.values[key]}">${Math.round(score.values[key])}</meter>
        <span>${Math.round(score.values[key])} / 100</span></div>`).join('')}</div>
    ${score.dalmoreBonus ? `<p>Dalmore-Privatführung · +${score.dalmoreBonus} Punkte</p>` : ''}
    <p>Reisekosten ${scotlandMoney(result.ledger.travelEur)} · Eintritte ${scotlandMoney(result.ledger.visitsEur)} ·
      Extras ${scotlandMoney(result.ledger.extrasEur)} · Restbudget ${scotlandMoney(result.budgetLeftEur)}</p>
    ${total ? `<h3>Gespann-Fazit</h3><p>${clean} von ${total} Manövern sauber · ${scotlandMoney(result.depositPaid)} Kaution einbehalten · ${result.damagePoints} Schadenspunkte am Auto</p>` : ''}
    <h3>Whisky-Pass</h3>
    ${result.visits.length ? `<ul class="l4-stamps">${result.visits.map(visit => `<li>${htmlText(visit.name)}</li>`).join('')}</ul>`
      : '<p>Der Pass hat noch keinen Stempel.</p>'}
    <h3>Tagesprotokoll</h3>
    ${Array.from({ length: HOLIDAY_DAYS }, (_, index) => {
      const days = result.days.filter(day => day.calendarIndex === index);
      return `<details class="l4-card"${index === 0 ? ' open' : ''}>
        <summary>Tag ${index + 1} · ${tourDateLabel(index)}${days[0] ? ` · ${htmlText(days[0].title)}` : ''}</summary>
        ${days.map(dayResult).join('') || '<p>Wartezeit oder Überfahrt.</p>'}</details>`;
    }).join('')}
    ${homeDay >= HOLIDAY_DAYS ? `<details class="l4-card" open><summary>Verspätete Rückfahrt</summary>
      ${result.days.filter(day => day.calendarIndex >= HOLIDAY_DAYS)
        .map(day => `<p>${tourDateLabel(day.calendarIndex)}</p>${dayResult(day)}`).join('')}</details>` : ''}
    <h3>Lokale Bestenliste</h3>
    ${preview ? '<p>Dieser Vorschau-Lauf dient als Beispiel.</p>' : ''}
    ${renderScotlandScoreList(scores)}
  </section>`;
}

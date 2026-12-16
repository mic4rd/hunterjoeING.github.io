import { driveModeName, DRIVE_MODES } from '../data/driveModes';
import { SCOTLAND_NODES } from '../data/routes/scotlandTour';
import type { RoadStep } from '../phaser/ScotlandRoad';
import type { Manoeuvre } from '../sim/Manoeuvres';
import { tourClock, tourDateLabel } from '../sim/TourDays';
import type { TourStep } from '../sim/TourDrive';
import { renderDistilleryCard } from './ScotlandPlanningView';
import { crossingResultText, decimal, duration, scotlandMoney, VISIT_STATUS } from './ScotlandSummary';
import { htmlText } from './TripDisplay';

export const YARDS: Record<Manoeuvre, [string, string]> = {
  gate: ['DFDS · Check-in', 'Am Fenster halten. Dann in die Wartespur B.'],
  kiosk: ['LeShuttle · Kiosk', 'Vorwärts zum Fenster. Gas aus, der Hund bleibt im Auto.'],
  deck: ['DFDS · Fahrzeugdeck', 'Spur B über die Heckrampe folgen. Kurz vor dem Auto halten.'],
  shuttle: ['LeShuttle · Large', 'Nur vorwärts durch die einstöckigen Wagen.'],
  exit: ['DFDS · Hafenausfahrt', 'Gerade vorwärts von Bord fahren.'],
  pitch: ['Camping · Parzelle 07', 'Den Wohnwagen rückwärts im grünen Feld abstellen.'],
  hedge: ['Camping · Heckenplatz', 'Rückwärts zwischen die Hecken. Auf die Ecken achten!'],
  through: ['Camping · Durchfahrt', 'Vorwärts ziehen, bis der Wohnwagen im Feld steht.'],
  passing: ['Single-Track · Gegenverkehr', 'Links in die Bucht fahren und mit dem ganzen Gespann warten.'],
  backtrack: ['Single-Track · Zurücksetzen', '60 m rückwärts zur letzten linken Bucht. Dort warten.'],
  wait: ['Single-Track · Bucht rechts', 'Links gegenüber der Bucht halten und den Gegenverkehr durchlassen.'],
  visitor: ['Destillerie · Parkplatz', 'Vorwärts auf den Gespannplatz. Der Wohnwagen gehört ins Feld.'],
  charger: ['Ladepark · Durchfahrtsbucht', 'Mit dem Wohnwagen vorwärts ins grüne Feld.'],
  couple: ['Ladepark · Ankuppeln', 'Gerade rückwärts zur Deichsel. Toleranz 6 px und 10°.']
};

export function cardContent(s: Exclude<TourStep, { type: 'drive' | 'yard' }>) {
  let title = s.title, body = '', next = 'Weiter', option = '';
  switch (s.type) {
    case 'notice': body = '<p>' + htmlText(s.text) + '</p>'; break;
    case 'crossing': {
      const c = s.crossing;
      title = c.status === 'missed-ferry' ? 'Fähre verpasst' : c.status === 'booked' ? 'Check-in geschafft' : 'Nächster Zug';
      body = '<p>' + htmlText(c.spec.from + ' → ' + c.spec.to) + ' · Check-in bis ' + tourClock(c.checkIn) +
        ' · Ankunft ' + tourClock(c.actualArrival) + '</p><p>' + htmlText(crossingResultText(c)) + '</p>';
      if (c.status === 'missed-ferry') body += '<p>Ein Urlaubstag geht verloren. Die Frau ist sauer, der Hund unruhig.</p>';
      if (s.reroute) option = '<button data-action="reroute">350 km nach Calais · neues Zugticket</button>';
      next = c.spec.kind === 'shuttle' ? 'Zur Spur Large' : c.lostDays ? 'Bis morgen warten · neu buchen' : 'Über Spur B an Bord';
      break;
    }
    case 'charge': {
      const c = s.charge;
      title = c.name;
      body = (c.legend ? '<p class="l4-legend">Legende · ' + htmlText(c.legend) + '</p>' : '') +
        '<p>' + decimal(c.kwh) + ' kWh · ' + duration(c.minutes) + ' · ' + scotlandMoney(c.costEur) +
        '</p><p>Akku ' + Math.round(s.soc) + ' → ' + Math.round(c.target) + ' %</p>';
      if (c.uncouple) body += '<p>Keine Durchfahrt. 15 Minuten fürs Abkuppeln sind eingerechnet. Nach dem Laden rückwärts ankuppeln.</p>';
      next = c.recovery ? 'Ladehilfe annehmen · +12 Stress' : c.uncouple ? 'Abkuppeln und laden' : 'Zur Durchfahrtsbucht';
      break;
    }
    case 'visit':
      title = s.visit.distillery.name;
      body = '<strong>' + VISIT_STATUS[s.visit.status] + '</strong>';
      if (s.visit.status === 'visited') body += renderDistilleryCard(s.visit.distillery) +
        '<p>Ein neuer Stempel im Whisky-Pass · ' + scotlandMoney(s.visit.costEur) + ' für zwei.</p>';
      next = 'Zum Stellplatz';
      break;
    case 'night':
      title = s.night.label;
      body = '<p>' + htmlText(s.title) + ' · ' + scotlandMoney(s.night.costEur) + '</p><p>Saubere Manöver: ' +
        s.clean + ' von ' + s.total + '</p>' + s.events.map(event => '<p>' + htmlText(event) + '</p>').join('') +
        '<p>Am Morgen · ' + Math.round(s.morningSoc) + ' % Akku (+' + decimal(s.night.kwh) + ' kWh) · ' +
        Math.round(s.morningStress) + ' Stress</p>';
      next = 'Schlafen und weiter';
  }
  return '<article class="l4-event"><small>TAG ' + (s.day + 1) + ' · ' + tourDateLabel(s.day) + '</small><h2>' + htmlText(title) +
    '</h2>' + body + '<button class="l4-primary" data-action="next">' + next + '</button>' + option + '</article>';
}

export function roadTitle(s: RoadStep) {
  const { leg } = s;
  return htmlText(leg.roadName + ' → ' + SCOTLAND_NODES[leg.to][0]);
}

export function roadControls(s: RoadStep) {
  return s.comparison ? '<div class="l4-choices">' + DRIVE_MODES.map(mode => {
    const entry = s.comparison![mode];
    return `<button data-action="${mode}" aria-pressed="${s.mode === mode}"><b>${driveModeName(s.leg, mode)}</b>
      <span>${entry.speedKmh} km/h · ${decimal(entry.consumption)} kWh/100</span>
      <span>${tourClock(s.time + entry.totalMinutes)} · ${entry.charges.length}× Laden · ${Math.round(entry.cameraChance * 100)} % Blitzer</span></button>`;
  }).join('') + '</div>' : '<b>Single-Track · 45 km/h · Auf Gegenverkehr achten</b>';
}

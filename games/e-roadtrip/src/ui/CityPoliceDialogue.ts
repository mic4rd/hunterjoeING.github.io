import type { CityPoliceOffense } from '../types';
import { htmlText } from './TripDisplay';

export interface CityPoliceOutcome {
  costEur: number;
  timeMin: number;
  stressDelta: number;
  decisionPts: number;
  summary: string;
}

type ChoiceId = 'pol-admit' | 'pol-plead' | 'pol-argue';
type Choice = { id: ChoiceId; label: string; hint: string; resolve: () => CityPoliceOutcome };

const TITLES: Record<CityPoliceOffense['kind'], string> = {
  red_light: 'Rote Ampel überfahren',
  zebra_crossing: 'Zebrastreifen missachtet',
  car: 'Kollision mit einem Auto',
  pedestrian: 'Unfall mit einem Fußgänger',
  cyclist: 'Unfall mit einem Radfahrer'
};

export function cityPoliceDialogue(offense: CityPoliceOffense) {
  const title = TITLES[offense.kind];
  const accident = 'playerAtFault' in offense;
  const noFault = accident && !offense.playerAtFault;
  const reason = accident ? offense.reason
    : offense.kind === 'red_light' ? 'Die Streife hat gesehen, wie du bei Rot in die Kreuzung gefahren bist.'
      : 'Die Streife hat gesehen, dass am Zebrastreifen gerade jemand die Straße überquert hat.';
  const outcome = (costEur: number, timeMin: number, stressDelta: number, decisionPts: number, result: string): CityPoliceOutcome => ({
    costEur, timeMin, stressDelta, decisionPts, summary: `${result} · ${costEur} € · +${timeMin} Min`
  });
  const noFaultOutcome = () => outcome(0, 1, 2, 4, 'Die Polizei stellt fest, dass du den Unfall nicht verursacht hast.');
  const standardCost = offense.kind === 'red_light' ? 90 : offense.kind === 'zebra_crossing' ? 80 : 45;
  const choices: Choice[] = [
    {
      id: 'pol-admit',
      label: noFault ? 'Ruhig bleiben und bei der Klärung helfen' : 'Freundlich entschuldigen und zahlen',
      hint: noFault ? '0 € · +1 Min · +2 Stress · +4 Punkte'
        : `${standardCost} € · +${accident ? '10 Min · +5 Stress · +6' : '8 Min · +8 Stress · +4'} Punkte`,
      resolve: noFault ? noFaultOutcome : () => outcome(standardCost, accident ? 10 : 8,
        accident ? 5 : 8, accident ? 6 : 4, 'Vor Ort kooperativ geklärt.')
    },
    {
      id: 'pol-plead',
      label: noFault ? 'Erklären, wie es zum Unfall kam' : accident ? 'Mit der Bordkamera auf Teilschuld hoffen'
        : 'Auf Ortsfremdheit berufen und um Nachsicht bitten',
      hint: noFault ? '0 € · +1 Min · +2 Stress · +4 Punkte'
        : accident ? '50 %: 20 € und +8 Punkte. Sonst 95 € und +2 Punkte · +7 Min · +8 Stress'
          : '45 %: 35 € und +8 Punkte. Sonst 110 € und 0 Punkte · +10 Min · +10 Stress',
      resolve: noFault ? noFaultOutcome : () => {
        const reduced = Math.random() < (accident ? 0.5 : 0.45);
        return accident
          ? outcome(reduced ? 20 : 95, 7, 8, reduced ? 8 : 2, reduced ? 'Teilschuld anerkannt.' : 'Die Polizei bleibt bei ihrer Einschätzung.')
          : outcome(reduced ? 35 : 110, 10, 10, reduced ? 8 : 0, reduced ? 'Die Streife belässt es bei einer Verwarnung.' : 'Die Streife bleibt beim Bußgeld.');
      }
    },
    {
      id: 'pol-argue',
      label: noFault ? 'Der Darstellung widersprechen' : offense.kind === 'red_light'
        ? 'Diskutieren („Die Ampel war doch noch gelb!“)' : offense.kind === 'zebra_crossing'
          ? 'Diskutieren („Da war doch noch genug Platz!“)' : 'Diskutieren und die Schuld bestreiten',
      hint: noFault ? '0 € · +1 Min · +2 Stress · +4 Punkte'
        : '75 %: 165 €. Sonst 55 € · +14 Min · +18 Stress · −8 Punkte',
      resolve: noFault ? noFaultOutcome : () => {
        const escalated = Math.random() < 0.75;
        return outcome(escalated ? 165 : 55, 14, 18, -8,
          escalated ? 'Die Diskussion führt zu einer längeren Kontrolle.' : 'Nach der Diskussion bleibt es bei einer Verwarnung.');
      }
    }
  ];
  return { title, reason, choices };
}

export function renderCityPoliceDialogue(dialogue: ReturnType<typeof cityPoliceDialogue>, driveStatus: string): string {
  return `
    <div class="er-modal-card">
      <div class="er-modal-head">
        <span class="er-modal-icon" aria-hidden="true">🚓</span>
        <div>
          <div class="er-modal-kicker">Polizeikontrolle</div>
          <h3 id="er-city-police-title">${dialogue.title}</h3>
        </div>
      </div>
      ${driveStatus}
      <p class="er-modal-body">${htmlText(dialogue.reason)}</p>
      <div class="er-modal-choices">
        ${dialogue.choices.map(({ id, label, hint }) => `
          <button type="button" class="er-choice-btn" id="${id}">
            <strong>${htmlText(label)}</strong>
            <span>${htmlText(hint)}</span>
          </button>`).join('')}
      </div>
    </div>`;
}

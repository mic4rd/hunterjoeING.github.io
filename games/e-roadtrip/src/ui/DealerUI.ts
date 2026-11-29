import type { BudgetEntryKind, CampaignSave, LevelConfig, VehicleSpec } from '../types';
import { VEHICLES, getVehicleById } from '../data/vehicles';
import { CHARGE_SETUP_MINUTES, dcChargeMinutes } from '../sim/EnergyModel';
import { vehicleOffer } from '../sim/VehicleOwnership';
import { chargingCurveChart } from './ChargingCurve';
import { formatConsumption } from './DrivingStatus';
import { htmlText, vehicleConditionBadge, wholeEuros } from './TripDisplay';
import { SoundFX } from '../phaser/SoundFX';

const budgetLabels: Record<BudgetEntryKind, string> = {
  opening: 'Startsaldo', purchase: 'Kauf', 'trade-in': 'Inzahlungnahme', prize: 'Fahrtprämie'
};

export function dealerVehicleHtml(vehicle: VehicleSpec, save: CampaignSave, level: LevelConfig, openTradeDetails = true): string {
  const { owned, trade, balanceEur, restriction } = vehicleOffer(save, level, vehicle);
  const maxDcKw = Math.max(...vehicle.chargingCurve.map(point => point.kw));
  const chargeMinutes = Math.round(dcChargeMinutes(vehicle) + CHARGE_SETUP_MINUTES);
  const distance = Math.round(vehicle.batteryKwh / vehicle.baseConsumption100 * 100);
  const tradeCar = owned && getVehicleById(owned.vehicleId);
  return `
    <div class="dealer-heading">
      <h3>${htmlText(vehicle.name)} ${vehicleConditionBadge(vehicle.condition)}</h3>
      <strong>${wholeEuros(vehicle.priceEur)}</strong>
    </div>
    ${restriction ? `<p class="dealer-restriction">${htmlText(restriction)}</p>` : ''}
    ${vehicle.condition === 'used' ? `<p class="dealer-tagline">${htmlText(vehicle.tagline)}</p>` : ''}
    <dl class="dealer-specs">
      <div><dt>Akku</dt><dd>${vehicle.batteryKwh.toLocaleString('de-DE')} kWh · ${vehicle.chemistry}</dd></div>
      <div><dt>Basisreichweite im Spiel</dt><dd>${distance} km</dd></div>
      <div><dt>Basisverbrauch</dt><dd>${formatConsumption(vehicle.baseConsumption100)}</dd></div>
      <div><dt>Ladeleistung</dt><dd>DC bis ${maxDcKw} kW · AC ${vehicle.acMaxKw} kW</dd></div>
      <div><dt>Ladezeit DC 10–80 %</dt><dd title="An einer idealen Schnellladesäule inklusive Anschlusszeit">${chargeMinutes} min</dd></div>
      <div><dt>Vmax</dt><dd>${vehicle.maxSpeedKmh} km/h</dd></div>
      <div><dt>Anhängelast</dt><dd>${vehicle.towingCapacityKg.toLocaleString('de-DE')} kg</dd></div>
      <div><dt>Antrieb</dt><dd>${vehicle.drivetrain}</dd></div>
      <div><dt>Komfort</dt><dd title="Mehr Komfort bremst den Stressaufbau.">${vehicle.comfortRating}/10</dd></div>
      ${vehicle.packVoltage ? `<div><dt>Packspannung</dt><dd>${vehicle.packVoltage} V</dd></div>` : ''}
      ${vehicle.superchargerFree ? '<div><dt>Supercharging</dt><dd>Kostenlos</dd></div>' : ''}
    </dl>
    <figure class="dealer-curve">
      <figcaption>DC-Ladekurve</figcaption>
      ${chargingCurveChart(vehicle.chargingCurve, 'DC-Ladekurve des Fahrzeugs in SoC-Prozent und Kilowatt')()}
    </figure>
    <div class="dealer-budget dealer-cash"><span>Budget</span><strong>${wholeEuros(save.cashEur)}</strong></div>
    ${owned && trade && tradeCar ? `
      <div class="dealer-trade-group">
        ${owned.vehicleId !== vehicle.id ? `<div class="dealer-budget">
          <span>Gutschrift für ${htmlText(tradeCar.shortName)}</span><strong>+${wholeEuros(trade.valueEur)}</strong>
        </div>` : ''}
        <details class="dealer-trade"${openTradeDetails ? ' open' : ''}>
          <summary>So rechnet der Händler</summary>
          <div class="dealer-trade-calculation">
            <h4>Inzahlungnahme · ${htmlText(tradeCar.shortName)}</h4>
            <p>${owned.purchasedAtLevel ? `Gekauft in Level ${owned.purchasedAtLevel}` : 'Kauflevel unbekannt'}</p>
            <dl>
              <div><dt>Kaufpreis</dt><dd>${wholeEuros(trade.price)}</dd></div>
              <div><dt>Händlerabschlag</dt><dd>−${wholeEuros(trade.dealerDeduction)}</dd></div>
              <div><dt>Für ${trade.km.toLocaleString('de-DE')} km</dt><dd>−${wholeEuros(trade.mileageDeduction)}</dd></div>
              <div><dt>Restwert ${trade.calculated < trade.floor ? '(Mindestwert)' : '(auf 50 € gerundet)'}</dt><dd>${wholeEuros(trade.valueEur)}</dd></div>
            </dl>
          </div>
        </details>
      </div>` : ''}
    ${owned?.vehicleId === vehicle.id ? '' : `<div class="dealer-budget dealer-balance">
      <span>${balanceEur < 0 ? 'Fehlbetrag' : 'Bleiben nach dem Kauf'}</span><strong>${wholeEuros(Math.abs(balanceEur))}</strong>
    </div>`}
    <div class="dealer-actions">
      <button type="button" class="er-primary-btn" id="dealer-buy" ${restriction ? 'disabled' : ''}>${owned ? 'Eintauschen und ' : ''}${htmlText(vehicle.shortName)} kaufen</button>
      ${owned ? '<button type="button" class="plan-text-btn" id="dealer-back">Zum Planer</button>' : ''}
    </div>
    ${save.budgetHistory?.length ? `<details class="dealer-history">
      <summary>Budget-Historie</summary>
      <ul>${[...save.budgetHistory].reverse().map(entry => `<li>
        <span>${budgetLabels[entry.kind]}${entry.vehicleId ? ` · ${htmlText(getVehicleById(entry.vehicleId).shortName)}` : ''}</span>
        <span>${entry.deltaEur ? `${entry.deltaEur > 0 ? '+' : '−'}${wholeEuros(Math.abs(entry.deltaEur))} → ` : ''}${wholeEuros(entry.balanceEur)}</span>
      </li>`).join('')}</ul>
    </details>` : ''}
  `;
}

interface DealerCallbacks {
  select: (vehicle: VehicleSpec) => void;
  buy: (vehicleId: string) => void;
  back: () => void;
}

export class DealerUI {
  private readonly compact = window.matchMedia('(max-width: 920px)');
  private selected = 0;
  private save?: CampaignSave;
  private level?: LevelConfig;
  private swipe?: { id: number; x: number; y: number };

  constructor(
    private readonly card: HTMLElement,
    private readonly nav: HTMLElement,
    stage: HTMLElement,
    private readonly actions: DealerCallbacks
  ) {
    nav.querySelector('#dealer-prev')?.addEventListener('click', () => this.move(-1));
    nav.querySelector('#dealer-next')?.addEventListener('click', () => this.move(1));
    this.compact.addEventListener('change', () => {
      const trade = this.card.querySelector<HTMLDetailsElement>('.dealer-trade');
      if (trade) trade.open = !this.compact.matches;
    });
    document.addEventListener('keydown', event => {
      if (!this.save || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          document.querySelector('dialog[open], #arcade-modal-root, #arcade-auth-modal-root')) return;
      const key = event.key.toLowerCase();
      if (key !== 'arrowleft' && key !== 'arrowright' && key !== 'a' && key !== 'd') return;
      event.preventDefault();
      this.move(key === 'arrowleft' || key === 'a' ? -1 : 1);
    });
    stage.addEventListener('pointerdown', event => {
      if (!this.save || event.pointerType === 'mouse' || !event.isPrimary) return;
      this.swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointerup', event => {
      if (this.swipe?.id !== event.pointerId) return;
      const dx = event.clientX - this.swipe.x;
      const dy = event.clientY - this.swipe.y;
      this.swipe = undefined;
      if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) this.move(dx < 0 ? 1 : -1);
    });
    stage.addEventListener('pointercancel', () => { this.swipe = undefined; });
  }

  public show(save: CampaignSave, level: LevelConfig, selectedId = save.ownedVehicleId): VehicleSpec {
    this.save = save;
    this.level = level;
    this.selected = Math.max(0, VEHICLES.findIndex(vehicle => vehicle.id === selectedId));
    this.card.classList.remove('hidden');
    this.nav.classList.remove('hidden');
    this.card.scrollTop = 0;
    this.render();
    this.card.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    return VEHICLES[this.selected];
  }

  public hide(): void {
    this.save = undefined;
    this.level = undefined;
    this.swipe = undefined;
    this.card.classList.add('hidden');
    this.nav.classList.add('hidden');
  }

  private move(by: number): void {
    if (!this.save) return;
    SoundFX.click();
    this.selected = (this.selected + by + VEHICLES.length) % VEHICLES.length;
    this.render();
    this.actions.select(VEHICLES[this.selected]);
  }

  private render(): void {
    if (!this.save || !this.level) return;
    const vehicle = VEHICLES[this.selected];
    const index = this.nav.querySelector('output');
    if (index) index.textContent = `${this.selected + 1} / ${VEHICLES.length}`;
    this.card.innerHTML = `
      <div class="dealer-title">
        <h2 tabindex="-1">Autohändler</h2>
        ${this.save.ownedVehicleId ? '' : '<p>Wähle dein erstes Auto.</p>'}
      </div>
      ${dealerVehicleHtml(vehicle, this.save, this.level, !this.compact.matches)}
    `;
    this.card.querySelector('#dealer-buy')?.addEventListener('click', () => {
      SoundFX.click();
      this.actions.buy(vehicle.id);
    });
    this.card.querySelector('#dealer-back')?.addEventListener('click', () => this.actions.back());
  }
}

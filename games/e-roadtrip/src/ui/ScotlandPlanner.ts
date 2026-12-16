import { TourSession } from '../sim/TourSession';
import { CARAVANS } from '../data/caravans';
import type { CrossingChoice } from '../data/crossings';
import { getDistillery } from '../data/distilleries';
import type { DriveMode } from '../data/driveModes';
import { LEVELS } from '../data/levels';
import { passingKind, type Encounter } from '../sim/SingleTrack';
import { HOLIDAY_DAYS, scotlandDays, type ScotlandPlan } from '../data/routes/scotlandTour';
import { getVehicleById } from '../data/vehicles';
import { readScotlandScores, recordScotlandScore, type ScotlandScoreEntry } from '../sim/ScotlandLeaderboard';
import { SCOTLAND_PREVIEW_SEED, simulateScotland, type ScotlandResult } from '../sim/ScotlandTour';
import { comboStatus } from '../sim/Towing';
import { createScotlandPlan, crossingMorning, defaultPacking, packingTotals, reconcileTourVisits, tourClock } from '../sim/TourDays';
import { overloadPct } from '../sim/WeightCheck';
import type { LevelConfig, VehicleSpec } from '../types';
import {
  crossingDayIndex, renderCombo, renderCrossingRisk, renderCrossings, renderDistilleryCard, renderTourDays
} from './ScotlandPlanningView';
import { renderScotlandScoreList, renderScotlandSummary, scotlandMoney } from './ScotlandSummary';
import { htmlText } from './TripDisplay';

const SECTIONS = { combo: 'Gespann', crossing: 'Überfahrten', days: 'Tourtage' };
type Section = keyof typeof SECTIONS;
export const SCOTLAND_PREVIEWS = ['l4-combo', 'l4-crossing', 'l4-distillery', 'l4-summary',
  'l4-campsite', 'l4-distillery-arrival', 'l4-motorway', 'l4-aroad', 'l4-highlands', 'l4-coast', 'l4-dounreay',
  'l4-sheep', 'l4-cattle', 'l4-following', 'l4-reverse-ai', 'l4-assynt', 'l4-drive', 'l4-ferry-deck', 'l4-pitch', 'l4-passing', 'l4-shuttle', 'l4-couple', 'l4-visitor',
  'l4-backtrack', 'l4-hedge', 'l4-through', 'l4-charger', 'l4-gate', 'l4-kiosk', 'l4-exit', 'l4-wait'] as const;
export type ScotlandPreview = typeof SCOTLAND_PREVIEWS[number];

export function isScotlandPreview(value: string | null): value is ScotlandPreview {
  return SCOTLAND_PREVIEWS.some(preview => preview === value);
}

function localStorageIfAvailable(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

export function completeScotlandPreview(level: LevelConfig, plan: ScotlandPlan, seed: number, storage?: Storage) {
  const result = simulateScotland(level, plan, seed);
  return { result, entries: saveTourResult(plan, result, storage) };
}

export function saveTourResult(plan: ScotlandPlan, result: ScotlandResult, storage?: Storage) {
  const entry: ScotlandScoreEntry = {
    score: result.score.total, visits: result.visits.length,
    vehicle: getVehicleById(plan.vehicleId).shortName,
    caravan: CARAVANS.find(caravan => caravan.id === plan.caravanId)!.name
  };
  return storage ? recordScotlandScore(entry, storage) : [entry];
}

interface ScotlandPlannerCallbacks {
  onLevel: (id: string) => void;
  onTour: (tour: TourSession) => void;
  onMap: (legId?: string) => void;
}

export class ScotlandPlanner {
  private plan?: ScotlandPlan;
  private level!: LevelConfig;
  private section: Section = 'combo';
  private activeDay = 0;
  private inbound = false;
  private crossLegId?: string;
  private preview?: ScotlandPreview;
  private saved?: TourSession;
  private summary?: ScotlandResult;
  private scores: ScotlandScoreEntry[] = [];

  constructor(private readonly root: HTMLElement, private readonly callbacks: ScotlandPlannerCallbacks) {}

  open(level: LevelConfig, vehicle: VehicleSpec, preview?: ScotlandPreview) {
    this.level = level;
    this.preview = preview;
    this.saved = this.isFixturePage() ? undefined : TourSession.restore(level, localStorageIfAvailable());
    this.summary = undefined;
    if (!this.plan || preview) {
      this.plan = createScotlandPlan(preview || !vehicle.towingCapacityKg ? getVehicleById('tesla_model_y_lr') : vehicle);
      this.section = preview === 'l4-crossing' ? 'crossing' : preview === 'l4-distillery' ? 'days' : 'combo';
      this.activeDay = preview === 'l4-distillery' ? 4 : 0;
    }
    if (preview === 'l4-distillery') this.plan.days[this.activeDay].distilleryId = 'dalmore';
    if (preview === 'l4-summary') {
      this.plan.days[4].distilleryId = 'dalmore';
      this.plan.driveModes.l4_bocholtz_ijmuiden = 'fast';
      const run = completeScotlandPreview(level, this.plan, SCOTLAND_PREVIEW_SEED);
      this.summary = run.result;
      this.scores = run.entries;
    }
    return this.plan;
  }

  showInitialCard() {
    if (this.preview === 'l4-distillery') this.openDistillery();
    if (!this.preview || ['l4-combo', 'l4-crossing', 'l4-distillery', 'l4-summary'].includes(this.preview)) return;
    const plan = this.plan!;
    const aliases: Record<string, string> = { 'ferry-deck': 'deck', campsite: 'pitch' };
    const key = this.preview.slice(3);
    const target = aliases[key] ?? key;
    const roads: Record<string, string> = { motorway: 'edinburgh', aroad: 'perth', highlands: 'dounreay', coast: 'kyle', assynt: 'durness' };
    const fixtures: Record<string, Partial<Encounter>> = {
      passing: { traffic: 'motorhome' }, backtrack: { traffic: 'tractor', reverse: 'rig', metres: 60 },
      wait: { traffic: 'post', side: 'right' }, following: { following: true }, 'reverse-ai': { reverse: 'traffic', side: 'right', metres: 60 },
      sheep: { traffic: 'sheep' }, cattle: { traffic: 'cattle' }
    };
    if (target === 'distillery-arrival') plan.days[2].distilleryId = 'dalwhinnie';
    if (target === 'shuttle' || target === 'kiosk') plan.outbound = 'leshuttle';
    if (target === 'hedge') plan.days[1].powered = false;
    const tour = new TourSession(this.level, plan, SCOTLAND_PREVIEW_SEED);
    while (tour.step) {
      const step = tour.step;
      if (step.type === 'yard' && step.encounter && fixtures[target]) {
        Object.assign(step.encounter, { traffic: 'car', side: 'left', reverse: 'neither', following: false, metres: 19 }, fixtures[target]);
        step.kind = passingKind(step.encounter);
        this.callbacks.onTour(tour);
        break;
      }
      if (step.type === 'yard' && (step.kind === target || target === 'dounreay' && step.legend ||
          target === 'distillery-arrival' && step.distillery?.id === 'dalwhinnie') ||
          step.type === 'drive' && (target === 'drive' && step.leg.country === 'NL' || roads[target] === step.leg.from && step.leg.from !== step.leg.to)) {
        this.callbacks.onTour(tour);
        break;
      }
      tour.advance();
    }
  }

  render(unlockedLevel: number): void {
    this.unlockedLevel = unlockedLevel;
    const plan = this.plan!;
    const vehicle = getVehicleById(plan.vehicleId);
    const caravan = CARAVANS.find(item => item.id === plan.caravanId)!;
    const packing = packingTotals(vehicle, caravan, plan.itemLocations);
    const combo = comboStatus(vehicle, caravan);
    const blocked = combo.status === 'blocked' || (combo.status === 'emptyOnly' && packing.carKg > combo.carLuggageMaxKg);
    const focus = this.root.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    const focusId = focus?.id;
    const focusData = focus?.dataset;
    const tabScroll = this.root.querySelector('.l4-day-strip')?.scrollLeft ?? 0;
    const previousScroll = this.root.querySelector('.plan-scroll')?.scrollTop ?? 0;
    if (blocked) this.section = 'combo';
    const forecast = !blocked && !this.summary && this.section !== 'combo' ? simulateScotland(this.level, plan) : undefined;
    const content = this.summary ? renderScotlandSummary(this.summary, this.scores, this.isFixturePage())
      : this.section === 'combo' ? renderCombo(plan, vehicle, caravan)
      : this.section === 'crossing' ? renderCrossings(plan, forecast!, this.inbound, this.crossLegId)
      : renderTourDays(plan, forecast!, this.activeDay);
    const practice = this.section === 'combo' && !blocked ? `<aside class="l4-card">
      <strong>Rangieren üben</strong>
      <p>Pfeile oder WASD zum Fahren. Rückwärts lenkt der Wohnwagen gegenläufig. Kurz gegenlenken, dann gerade ziehen.</p>
      <p>Mit dem Assistenten steuerst du den Wohnwagen direkt. Einweisen halbiert den zusätzlichen Stress. Beide Hilfen kosten das Lob.</p>
      <button type="button" id="l4-practice" class="plan-tab">Parzelle ausprobieren</button></aside>` : '';
    this.root.innerHTML = `<div class="plan-scroll l4-scroll">
      <div class="plan-level-row"><select id="er-level-select" class="er-select" aria-label="Level auswählen">
      ${LEVELS.map(level => `<option value="${level.id}"${level.id === this.level.id ? ' selected' : ''}>
        ${htmlText(level.title)}${level.tour ? ' · Testvorschau' : !level.playable || level.order > unlockedLevel ? ' 🔒' : ''}</option>`).join('')}
      </select>
      <div class="plan-level-meta"><p class="plan-briefing">Testvorschau · 14 Tage im Juni</p>
        <div class="er-budget-pill">Reisekasse <strong>${scotlandMoney(this.level.startBudgetEur)}</strong></div></div></div>
      ${this.summary ? content : `<div class="plan-step-bar"><div class="plan-tabs" role="group" aria-label="Planungsschritte">
        ${(Object.keys(SECTIONS) as Section[]).map(section => `<button class="plan-tab" type="button" data-l4-section="${section}"
          aria-pressed="${this.section === section}" ${blocked && section !== 'combo' ? 'disabled' : ''}>${SECTIONS[section]}</button>`).join('')}
        </div></div><section class="plan-section"><h2 tabindex="-1">${SECTIONS[this.section]}</h2>${content}${practice}</section>`}
      </div>
      <div class="plan-footer-cta l4-footer">
        ${this.summary ? '<button type="button" id="l4-back" class="plan-tab">Zurück zum Planer</button>' :
          `${this.saved ? `<button type="button" id="l4-resume" class="plan-tab">Weiterspielen · Tag ${this.saved.step!.day + 1}</button>` : '<p>14 Tage · Juni</p>'}<button type="button" id="l4-start" class="plan-tab l4-primary"
          ${blocked ? 'disabled' : ''}>Losfahren</button>`}
      </div>
      <dialog class="er-control-dialog l4-dialog" id="l4-dialog" aria-labelledby="l4-dialog-title">
        <div class="er-menu-head"><h2 id="l4-dialog-title"></h2>
          <form method="dialog"><button type="submit" class="plan-tab" aria-label="Dialog schließen">✕</button></form></div>
        <div id="l4-dialog-content"></div>
      </dialog>`;
    this.root.querySelector('.plan-scroll')!.scrollTop = previousScroll;
    const strip = this.root.querySelector('.l4-day-strip');
    if (strip) {
      strip.scrollLeft = tabScroll;
      const active = strip.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (active && (active.offsetLeft < strip.scrollLeft || active.offsetLeft + active.offsetWidth > strip.scrollLeft + strip.clientWidth)) {
        strip.scrollLeft = Math.max(0, active.offsetLeft - strip.clientWidth / 2);
      }
    }
    const focusSelector = focusId ? `#${focusId}` : focusData?.l4Mode ? `[data-l4-leg="${focusData.l4Leg}"][data-l4-mode="${focusData.l4Mode}"]`
      : focusData?.l4Section ? `[data-l4-section="${focusData.l4Section}"]`
      : focusData?.l4Day ? `[data-l4-day="${focusData.l4Day}"]`
      : focusData?.l4Direction ? `[data-l4-direction="${focusData.l4Direction}"]` : undefined;
    if (focusSelector) this.root.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
    this.bind(plan, forecast);
  }

  private unlockedLevel = 1;

  private bind(plan: ScotlandPlan, forecast?: ScotlandResult) {
    const byId = <T extends HTMLElement>(id: string) => this.root.querySelector<T>(`#${id}`);
    const changed = (id: string, apply: (input: HTMLInputElement) => void) => {
      byId(id)?.addEventListener('change', event => {
        apply(event.target as HTMLInputElement);
        this.render(this.unlockedLevel);
        this.callbacks.onMap();
      });
    };
    const clickAll = (selector: string, handler: (data: DOMStringMap) => void, scroll = false) => {
      this.root.querySelectorAll<HTMLButtonElement>(selector).forEach(button => button.addEventListener('click', () => {
        handler(button.dataset);
        this.render(this.unlockedLevel);
        if (scroll) this.root.querySelector('.plan-scroll')!.scrollTop = 0;
      }));
    };
    byId('er-level-select')?.addEventListener('change', event => this.callbacks.onLevel((event.target as HTMLSelectElement).value));
    byId('l4-practice')?.addEventListener('click', () => {
      const session = new TourSession(this.level, plan, SCOTLAND_PREVIEW_SEED);
      session.practice = true;
      this.callbacks.onTour(session);
    });
    byId('l4-resume')?.addEventListener('click', () => {
      if (!this.saved) return;
      Object.assign(plan, this.saved.plan);
      this.callbacks.onMap();
      this.callbacks.onTour(this.saved);
    });
    byId('l4-start')?.addEventListener('click', () => this.confirmStart());
    byId('l4-back')?.addEventListener('click', () => {
      this.summary = undefined;
      this.render(this.unlockedLevel);
      this.focusHeading();
    });
    clickAll('[data-l4-section]', data => { this.section = data.l4Section as Section; }, true);
    clickAll('[data-l4-day]', data => {
      this.activeDay = Number(data.l4Day);
      this.callbacks.onMap(scotlandDays(plan)[this.activeDay].legs[0]?.id);
    });
    clickAll('[data-l4-direction]', data => {
      this.inbound = data.l4Direction === 'inbound';
      this.crossLegId = undefined;
    });
    clickAll('[data-l4-mode]', data => {
      plan.driveModes[data.l4Leg!] = data.l4Mode as DriveMode;
      this.callbacks.onMap(data.l4Leg);
    });
    clickAll('[data-l4-caravan]', data => {
      plan.caravanId = data.l4Caravan!;
      const caravan = CARAVANS.find(candidate => candidate.id === plan.caravanId)!;
      plan.itemLocations = defaultPacking(getVehicleById(plan.vehicleId), caravan);
    });
    changed('l4-car', input => {
      const match = createScotlandPlan(getVehicleById(input.value), CARAVANS.find(item => item.id === plan.caravanId));
      Object.assign(plan, { vehicleId: match.vehicleId, caravanId: match.caravanId, itemLocations: match.itemLocations });
    });
    this.root.querySelectorAll<HTMLSelectElement>('[data-l4-pack]').forEach(input => changed(input.id, field => {
      plan.itemLocations[input.dataset.l4Pack!] = field.value as ScotlandPlan['itemLocations'][string];
    }));
    for (const direction of ['outbound', 'inbound'] as const) {
      changed(`l4-${direction}`, input => {
        const inbound = direction === 'inbound';
        const choice = input.value as CrossingChoice;
        const previousIndex = crossingDayIndex(plan[direction], inbound);
        const nextIndex = crossingDayIndex(choice, inbound);
        if (previousIndex !== nextIndex) plan.days[previousIndex].departureMinute = 9 * 60;
        plan[direction] = choice;
        plan.days[nextIndex].departureMinute = crossingMorning(choice, inbound);
        this.inbound = inbound;
        this.crossLegId = undefined;
      });
    }
    changed('l4-cross-stage', input => { this.crossLegId = input.value; });
    changed('l4-pet', input => { plan.tapewormHoursBeforeArrival = Number(input.value); });
    changed('l4-camp', input => { plan.days[this.activeDay].powered = input.value === 'powered'; });
    changed('l4-day-depart', input => {
      if (!input.validity.valid) return;
      const [hours, minutes] = input.value.split(':').map(Number);
      plan.days[this.activeDay].departureMinute = 60 * hours + minutes;
    });
    changed('l4-visit', input => { plan.days[this.activeDay].distilleryId = input.value || undefined; });
    changed('l4-speyside', input => { plan.speyside = input.checked; reconcileTourVisits(plan); });
    changed('l4-long-coast', input => {
      plan.longCoastDay = input.checked;
      if (input.checked && plan.days[9].distilleryId === 'talisker') {
        plan.days[7].distilleryId = 'talisker';
        plan.days[9].distilleryId = 'raasay';
      }
      reconcileTourVisits(plan);
    });
    changed('l4-bottle', input => { plan.buyBottle = input.checked; });
    changed('l4-ship', input => { plan.shipExcess = input.checked; });
    byId('l4-show-visit')?.addEventListener('click', () => this.openDistillery());
    this.root.querySelectorAll<HTMLButtonElement>('[data-l4-distillery-card]').forEach(button => {
      button.addEventListener('click', () => this.openDistillery(button.dataset.l4DistilleryCard));
    });

    const slider = byId<HTMLInputElement>('l4-cross-depart');
    if (slider && forecast) {
      const index = crossingDayIndex(this.inbound ? plan.inbound : plan.outbound, this.inbound);
      slider.addEventListener('input', () => {
        plan.days[index].departureMinute = Number(slider.value);
        const newForecast = simulateScotland(this.level, plan);
        const crossing = newForecast.days[index].legs.find(leg => leg.crossing)?.crossing;
        byId('l4-depart-output')!.textContent = tourClock(Number(slider.value));
        if (crossing) byId('l4-risk')!.innerHTML = renderCrossingRisk(crossing);
      });
      slider.addEventListener('change', () => this.render(this.unlockedLevel));
    }
  }

  private openDialog(title: string, html: string) {
    const dialog = this.root.querySelector<HTMLDialogElement>('#l4-dialog');
    if (!dialog) return undefined;
    dialog.querySelector('#l4-dialog-title')!.textContent = title;
    dialog.querySelector('#l4-dialog-content')!.innerHTML = html;
    dialog.showModal();
    return dialog;
  }

  private openDistillery(id = this.plan!.days[this.activeDay].distilleryId) {
    const distillery = getDistillery(id);
    if (distillery) this.openDialog(distillery.name, renderDistilleryCard(distillery));
  }

  showLeaderboard() {
    const storage = localStorageIfAvailable();
    this.openDialog('Lokale Bestenliste · Schottland', renderScotlandScoreList(storage ? readScotlandScores(storage) : []));
  }

  private confirmStart() {
    const plan = this.plan!;
    const caravan = CARAVANS.find(item => item.id === plan.caravanId)!;
    const vehicle = getVehicleById(plan.vehicleId);
    const { carKg, trailerKg } = packingTotals(vehicle, caravan, plan.itemLocations);
    const combo = comboStatus(vehicle, caravan);
    if (combo.status === 'blocked' || (combo.status === 'emptyOnly' && carKg > combo.carLuggageMaxKg)) return;
    const overloaded = overloadPct(vehicle, caravan, trailerKg) > 0;
    if (!overloaded && !this.saved) {
      this.start();
      return;
    }
    this.openDialog(overloaded ? 'Überladen losfahren?' : 'Neue Tour starten?', `
      ${overloaded ? '<p>Bei einer Kontrolle drohen Bußgeld, Umladen und Weiterfahrtverbot.</p>' : ''}
      ${this.saved ? '<p>Losfahren ersetzt die gespeicherte Tour auf diesem Gerät.</p>' : ''}
      <form method="dialog" class="l4-segmented"><button type="submit" class="plan-tab" autofocus>Weiter packen</button>
      <button type="button" class="plan-tab l4-primary" id="l4-confirm-start">Trotzdem losfahren</button></form>`)
      ?.querySelector('#l4-confirm-start')?.addEventListener('click', () => this.start(), { once: true });
  }

  private start() {
    this.root.querySelector<HTMLDialogElement>('#l4-dialog')?.close();
    const fixture = this.isFixturePage();
    const seed = fixture ? SCOTLAND_PREVIEW_SEED : Math.floor(Math.random() * 0x100000000);
    const session = new TourSession(this.level, this.plan!, seed, fixture ? undefined : localStorageIfAvailable());
    session.save();
    this.callbacks.onTour(session);
  }

  finish(result: ScotlandResult) {
    this.summary = result;
    this.scores = saveTourResult(this.plan!, result, this.isFixturePage() ? undefined : localStorageIfAvailable());
    this.render(this.unlockedLevel);
    this.focusHeading();
  }

  private isFixturePage(): boolean {
    return new URLSearchParams(window.location.search).has('erpreview');
  }

  private focusHeading() {
    const scroll = this.root.querySelector('.plan-scroll');
    if (scroll) scroll.scrollTop = 0;
    this.root.querySelector<HTMLElement>('.plan-section h2')?.focus({ preventScroll: true });
    if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  }
}

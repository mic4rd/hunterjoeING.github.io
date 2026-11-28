import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    CHARGERS, DrivingHUD, EventModal, GameControls, NETWORK_LABELS, PlanningUI,
    QUIET_SOC_PENALTY_POINTS, createPlayerPlan, evaluateTripPlan, finalSocPenalty, forecastRating,
    getChargerById, getLevelById, getVehicleById, isStationOnLeg, getActiveRouteLegs,
    loadCampaignSave, loadPlanningStops, predictLiveTripSoc, rememberPlanningStops, resetCampaignSave,
    saveCampaignState, shortfallText, suggestedLegs, switchReturnRouteInPlan, switchRouteInPlan, tripStartDisplay
  } = game;
  const { route1, route2, mkRun } = createFixtures(game);
  const winter = getLevelById('level_3_alps_winter');
  const car = getVehicleById('mg4_standard');
  const negativePercent = /[−-]\d+(?:[.,]\d+)?\s*%/;
  const fresh = () => ({ cashEur: 26000, ownedVehicleId: null, unlockedLevelOrder: 3, completedLevels: {} });

  function render(level, plan, save = fresh(), callbacks = {}) {
    const root = new DomStub();
    const planner = new PlanningUI(root, callbacks, new DomStub());
    planner.activeTab = 'route';
    const forecast = evaluateTripPlan(level, plan);
    planner.render(level, plan, save, forecast);
    return { root, forecast };
  }

  test('Player route selection loads reachable MG4 suggestions on Levels 1–3', () => {
    for (const level of [route1, route2, winter]) {
      const save = fresh();
      const plan = createPlayerPlan(level, car.id, save);
      for (const route of level.routeOptions) {
        switchRouteInPlan(level, plan, route.id);
        switchReturnRouteInPlan(level, plan, route.id);
        loadPlanningStops(level, plan, save);
        const suggestions = route.suggestedPlannedStops ?? route.defaultPlannedStops;
        assert.deepEqual(plan.plannedStops, suggestions, route.id);
        assert.notEqual(plan.plannedStops[0], suggestions[0]);
        assert.equal(suggestedLegs(level, plan, save).size, new Set(plan.plannedStops.map(stop => stop.legIndex)).size);
        assert.ok(evaluateTripPlan(level, plan).valid, route.id);
      }
    }
  });

  test('Custom and deliberately empty plans survive direction changes and loading a legacy campaign', t => {
    const data = new Map([['eroadtrip_campaign_v1', JSON.stringify({
      cashEur: 19000, ownedVehicleId: car.id, unlockedLevelOrder: 3,
      completedLevels: { [route1.id]: { bestScore: 700, bestMinutes: 790 } }
    })]]);
    const oldStorage = globalThis.localStorage;
    globalThis.localStorage = { getItem: key => data.get(key), setItem: (key, val) => data.set(key, val) };
    t.after(() => { globalThis.localStorage = oldStorage; });

    let save = loadCampaignSave();
    assert.equal(save.cashEur, 19000);
    assert.equal(save.completedLevels[route1.id].bestScore, 700);
    const plan = createPlayerPlan(route1, car.id, save);
    plan.plannedStops[0].targetSocPct = 83;
    rememberPlanningStops(route1, plan, save, plan.plannedStops[0].legIndex);
    saveCampaignState(save);

    const [, alt] = route1.routeOptions;
    switchReturnRouteInPlan(route1, plan, alt.id);
    loadPlanningStops(route1, plan, save);
    assert.equal(plan.plannedStops[0].targetSocPct, 83);
    assert.ok(plan.plannedStops.every(stop =>
      isStationOnLeg(getChargerById(stop.chargerId), getActiveRouteLegs(route1, plan)[stop.legIndex])));
    assert.ok(suggestedLegs(route1, plan, save).has(plan.plannedStops.at(-1).legIndex));

    save = loadCampaignSave();
    const original = createPlayerPlan(route1, car.id, save);
    assert.equal(original.plannedStops[0].targetSocPct, 83);
    const { root } = render(route1, original, save, {
      onStopsChanged() {
        rememberPlanningStops(route1, original, save);
        saveCampaignState(save);
      }
    });
    assert.match(root.innerHTML, /Vorschlag.*geplante Ladestopps/);
    root.querySelector('#btn-clear-stops').click();
    assert.deepEqual(original.plannedStops, []);
    assert.deepEqual(createPlayerPlan(route1, car.id, loadCampaignSave()).plannedStops, []);
    assert.equal(createPlayerPlan(route1, car.id, resetCampaignSave()).plannedStops.length, 4);
  });

  test('Planner labels purchase, range risk and an owned car, with full station names and budget', () => {
    const save = fresh();
    const plan = createPlayerPlan(route1, car.id, save);
    const { root, forecast } = render(route1, plan, save);
    assert.ok(forecast.valid);
    assert.match(root.innerHTML, /MG4 kaufen und losfahren · bleiben 6\.500 €/);
    assert.match(root.innerHTML, /Budget: <strong>26\.000 €<\/strong>/);
    assert.match(root.innerHTML, /Rest nach Autokauf/);
    assert.match(root.innerHTML, /title="Tesla Supercharger Kamen V4">Ankunft: Tesla Supercharger Kamen V4/);
    assert.match(root.innerHTML, /Ziel 19,8 % · −100 Pkt/);
    assert.match(root.innerHTML, /class="forecast-warnings"/);
    assert.match(root.innerHTML, /role="tab"[^>]*aria-selected="true"/);
    assert.doesNotMatch(root.innerHTML, /btn-zoom|Startbudget|\dk€/);
    assert.equal(tripStartDisplay(car, { ...save, ownedVehicleId: car.id }, true).label, 'Roadtrip starten');
    assert.equal(tripStartDisplay(car, save, false).label, 'Trotz Reichweiten-Warnung starten');
    assert.equal(tripStartDisplay(car, { ...save, cashEur: 1 }, true).affordable, false);

    plan.plannedStops.at(-1).targetSocPct = 64;
    const owned = render(route1, plan, { ...save, ownedVehicleId: car.id }).root.innerHTML;
    assert.match(owned, /class="forecast-ok"/);
    assert.match(owned, />Roadtrip starten<\/button>/);

    plan.plannedStops = [];
    const warning = render(route1, plan, save);
    assert.match(warning.root.innerHTML, /Trotz Reichweiten-Warnung starten/);
    assert.match(warning.root.innerHTML, /MG4 kaufen · bleiben 6\.500 €/);
    assert.equal(warning.forecast.shortfall.targetName, 'Hannover Messe');
    assert.match(warning.root.innerHTML, /dir fehlen ca\. \d+ kWh vor Hannover Messe/);
    assert.doesNotMatch(warning.root.innerHTML, negativePercent);
    assert.match(warning.root.innerHTML, /Ziel 0 %/);
  });

  test('Projection uses the exact final SoC and green requires reachability plus a quiet deduction', () => {
    const forecast = evaluateTripPlan(route1, createPlayerPlan(route1, car.id, fresh()));
    for (const soc of [4.99, 5, 9.99, 10, 14.99, 15, 19.99, 20, 25]) {
      const rating = forecastRating({ ...forecast, warnings: [], exactFinalArrivalSocPct: soc });
      const penalty = finalSocPenalty(soc);
      assert.ok(rating.target.endsWith(penalty ? `−${penalty} Pkt` : '0 Pkt'));
      assert.equal(rating.stable, penalty <= QUIET_SOC_PENALTY_POINTS);
    }
    assert.match(forecastRating({ ...forecast, exactFinalArrivalSocPct: 9.99 }).target, /Ziel 9,9 %/);
    assert.equal(forecastRating({ ...forecast, valid: false, exactFinalArrivalSocPct: 2 }).stable, false);
    assert.equal(forecastRating({ ...forecast, warnings: ['Zeit'], exactFinalArrivalSocPct: 2 }).stable, false);
    assert.equal(shortfallText({ targetName: 'Hannover', missingSocPct: 140 }, 50),
      'Schaffst du so nicht – dir fehlen ca. 70 kWh vor Hannover.');
  });

  test('City and highway suppress negative SoC strings and only the highway shows the route warning', () => {
    const run = mkRun(route1);
    const root = new DomStub();
    const hud = new DrivingHUD(root, new DomStub(), {});
    hud.setMode('city');
    hud.update(route1, run, 1, 'Aachen');
    hud.updateCityGuidance('Zur A544 · 420 m');
    assert.equal(root.querySelector('[data-field="route"]').textContent, 'Zur A544 · 420 m');
    assert.doesNotMatch(root.innerHTML, /data-field="pred"|data-field="shortfall"/);
    hud.setMode('autobahn');
    hud.update(route1, run, 1);
    const prediction = predictLiveTripSoc(route1, run);
    assert.equal(prediction.shortfall.targetName, 'Hannover Messe');
    assert.ok(prediction.predictedArrivalNextSocPct < 0);
    assert.match(root.querySelector('[data-field="pred"]').innerHTML, /Ankunft 0 %/);
    assert.doesNotMatch(root.querySelector('[data-field="pred"]').innerHTML, negativePercent);
    assert.equal(root.querySelector('[data-field="shortfall"]').textContent, shortfallText(prediction.shortfall, car.batteryKwh));
  });

  test('The charging dialog shows display names and shopping copy', t => {
    const station = getChargerById('chg_messe_ac_a2');
    const root = new DomStub();
    const modal = new EventModal(root);
    t.after(() => modal.close());
    modal.showChargingSession(station, route1, mkRun(route1), 80, () => assert.fail('unexpected charging completion'));
    const details = ['#charge-dynamic-top', '#break-buttons-box', '#vts-mount']
      .map(selector => root.querySelector(selector).innerHTML).join('');
    assert.match(details, /AC-Laden · AC Dorf/);
    assert.match(details, /Shoppen · 10 Min · 50 €/);
    assert.doesNotMatch(details, /AC_VILLAGE|Frau shoppen/);
    assert.doesNotMatch(details, negativePercent);
    assert.ok(CHARGERS.every(site => NETWORK_LABELS[site.network] && NETWORK_LABELS[site.network] !== site.network));
  });

  test('Neu confirms before resetting and Escape reserves open dialogs before toggling pause', t => {
    const root = new DomStub();
    const get = id => root.querySelector('#' + id);
    const menu = get('er-game-menu');
    const reset = get('er-reset-dialog');
    for (const dialog of [menu, reset]) {
      dialog.open = false;
      dialog.showModal = () => { dialog.open = true; };
      dialog.close = () => { dialog.open = false; };
    }
    const pause = new DomStub();
    pause.classList.contains = () => false;
    let modal = null;
    let resets = 0;
    const pauseChanges = [];
    t.mock.method(document, 'addEventListener', (...args) => root.addEventListener(...args));
    const originalDocument = {
      getElementById: document.getElementById, querySelector: document.querySelector, querySelectorAll: document.querySelectorAll
    };
    Object.assign(document, {
      getElementById: get,
      querySelector: selector => selector === '#er-game-menu' ? menu : selector === '#er-reset-dialog' ? reset : modal,
      querySelectorAll: () => [pause]
    });
    t.after(() => Object.assign(document, originalDocument));

    const controls = new GameControls({
      setPaused: value => { pauseChanges.push(value); return true; },
      reset: () => { resets += 1; },
      touchEnabled: () => false
    });
    controls.setDriving(true);
    get('btn-er-menu').click();
    get('btn-reset-campaign').click();
    assert.ok(reset.open);
    assert.equal(resets, 0);
    get('btn-cancel-reset').click();
    assert.equal(resets, 0);
    get('btn-er-menu').click();
    get('btn-reset-campaign').click();
    get('btn-confirm-reset').click();
    assert.equal(resets, 1);

    const escape = () => root.listeners.get('keydown').callback({ key: 'Escape', preventDefault() {} });
    modal = new DomStub();
    escape();
    assert.deepEqual(pauseChanges, [true]);
    modal = null;
    get('btn-er-menu').click();
    escape();
    assert.deepEqual(pauseChanges, [true]);
    menu.close();
    escape();
    assert.deepEqual(pauseChanges, [true, false]);
    assert.equal(pause.textContent, 'Pause');
  });
}

import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    CHARGERS, DrivingHUD, ERoadtripController, EventModal, GameControls, NETWORK_LABELS, PlanningUI,
    createPlayerPlan, displaySoc, evaluateTripPlan, forecastRating,
    estimateChargeSession, getChargerById, getLevelById, getVehicleById, isStationOnLeg, getActiveRouteLegs,
    loadCampaignSave, loadPlanningStops, loadPlayerRoute, predictLiveTripSoc, rememberPlanningStops, resetCampaignSave,
    renderPlanningForecast, renderPlanStart, saveCampaignState, shortfallText, suggestedLegs, switchReturnRouteInPlan, switchRouteInPlan
  } = game;
  const { route1, route2, mkRun } = createFixtures(game);
  const winter = getLevelById('level_3_alps_winter');
  const car = getVehicleById('mg4_standard');
  const fresh = () => ({ cashEur: 26000, ownedVehicleId: null, unlockedLevelOrder: 3, completedLevels: {} });

  function render(level, plan, save = fresh(), callbacks = {}, step = 'stops') {
    const root = new DomStub();
    const planner = new PlanningUI(root, callbacks, new DomStub());
    planner.setView({ step, all: false });
    const forecast = evaluateTripPlan(level, plan);
    planner.render(level, plan, save, forecast);
    return { root, forecast };
  }

  test('All MG4 route suggestions on Levels 1–3 meet range and time targets', () => {
    for (const level of [route1, route2, winter]) {
      const save = fresh();
      const plan = createPlayerPlan(level, car.id, save);
      for (const route of level.routeOptions) {
        switchRouteInPlan(level, plan, route.id);
        switchReturnRouteInPlan(level, plan, route.id);
        loadPlayerRoute(level, plan, save);
        const suggestions = route.suggestedPlannedStops ?? route.defaultPlannedStops;
        assert.deepEqual(plan.plannedStops, suggestions, route.id);
        assert.notEqual(plan.plannedStops[0], suggestions[0]);
        assert.equal(suggestedLegs(level, plan, save).size, new Set(plan.plannedStops.map(stop => stop.legIndex)).size);
        const forecast = evaluateTripPlan(level, plan);
        assert.ok(forecast.valid, route.id);
        assert.ok(forecast.totalMinutes <= level.targetArrivalMinutes,
          `${route.id}: ${forecast.totalMinutes} > ${level.targetArrivalMinutes}`);
        if (route.id === 'l2_route_mid_reims') {
          assert.equal(plan.legPlans.at(-1).targetSpeedKmh, 115);
          assert.ok(!plan.plannedStops.some(stop => stop.chargerId === 'chg_entraygues_dorfladen'));
        }
      }
    }
  });

  test('Saved Level 2 stops follow the prepended Köln–Aachen stage and can be saved again', () => {
    const save = fresh();
    const plan = createPlayerPlan(route2, car.id, save);
    for (const [route, chargerId] of [[route2.routeOptions[0], 'chg_lux_ionity'], [route2.routeOptions[1], 'chg_charleville_atlante']]) {
      const key = `${route2.id}:out:${route.id}`;
      const oldStop = { chargerId, legIndex: 0, targetSocPct: 72 };
      save.planningStops = { [key]: [oldStop] };
      switchRouteInPlan(route2, plan, route.id);
      loadPlayerRoute(route2, plan, save);
      const shiftedStop = { ...oldStop, legIndex: 1 };
      assert.deepEqual(plan.plannedStops, [shiftedStop]);
      assert.equal(oldStop.legIndex, 0);

      const newStop = { chargerId: 'chg_eschweiler_tesla', legIndex: 0, targetSocPct: 85 };
      plan.plannedStops.unshift(newStop);
      rememberPlanningStops(route2, plan, save);
      loadPlayerRoute(route2, plan, save);
      assert.deepEqual(plan.plannedStops, [newStop, shiftedStop]);

      save.planningStops[key] = [];
      loadPlayerRoute(route2, plan, save);
      assert.deepEqual(plan.plannedStops, []);
    }
  });

  test('MG4 suggestions also meet the Level 1 target for mixed outward and return corridors', () => {
    for (const outbound of route1.routeOptions) {
      for (const inbound of route1.routeOptions) {
        if (inbound.id === outbound.id) continue;
        const save = fresh();
        const plan = createPlayerPlan(route1, car.id, save);
        switchRouteInPlan(route1, plan, outbound.id);
        switchReturnRouteInPlan(route1, plan, inbound.id);
        loadPlayerRoute(route1, plan, save);
        const forecast = evaluateTripPlan(route1, plan);
        const label = `${outbound.id} / ${inbound.id}`;
        assert.ok(forecast.valid, label);
        assert.ok(forecast.totalMinutes <= route1.targetArrivalMinutes,
          `${label}: ${forecast.totalMinutes} > ${route1.targetArrivalMinutes}`);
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

  test('Planner starts only with the owned car and retains range warnings, station names and budget', () => {
    const save = fresh();
    const plan = createPlayerPlan(route1, car.id, save);
    const { root, forecast } = render(route1, plan, save);
    assert.ok(forecast.valid);
    assert.doesNotMatch(root.innerHTML, /btn-start-trip|kaufen und losfahren|Rest nach Autokauf/);
    assert.match(root.innerHTML, /Budget: <strong>26\.000 €<\/strong>/);
    assert.match(root.innerHTML, /title="Tesla Supercharger Kamen V4">Ankunft: Tesla Supercharger Kamen V4/);
    assert.match(root.innerHTML, /Ziel 20 %/);
    assert.match(root.innerHTML, /class="forecast-ok stable"/);
    assert.match(root.innerHTML, /role="tab"[^>]*aria-selected="true"/);
    assert.doesNotMatch(root.innerHTML, /btn-zoom|Startbudget|\dk€/);

    plan.plannedStops.at(-1).targetSocPct = 66;
    const withCar = { ...save, ownedVehicleId: car.id };
    const owned = render(route1, plan, withCar).root.innerHTML;
    assert.match(owned, /class="forecast-ok stable"/);
    assert.match(owned, />Roadtrip starten<\/button>/);

    plan.plannedStops.at(-1).targetSocPct = 60;
    const tight = render(route1, plan, withCar).root.innerHTML;
    assert.match(tight, /class="forecast-warnings caution"/);
    assert.match(tight, /Sehr knappe Restreichweite am Ziel/);

    plan.plannedStops = [];
    const warning = render(route1, plan, withCar);
    assert.match(warning.root.innerHTML, /Trotz Reichweiten-Warnung starten/);
    assert.equal(warning.forecast.shortfall.targetName, 'Hannover Messe');
    assert.match(warning.root.innerHTML, /dir fehlen ca\. \d+ kWh vor Hannover Messe/);
    assert.match(warning.root.innerHTML, /Min\. SoC −\d+ %/);
    assert.match(warning.root.innerHTML, /Ziel −\d+ %/);
    assert.doesNotMatch(warning.root.innerHTML, /Sehr knappe Restreichweite/);
  });

  test('Both forecast statuses use exact reserve bands and give SoC priority over other warnings', () => {
    const save = { ...fresh(), ownedVehicleId: car.id };
    const plan = createPlayerPlan(route1, car.id, save);
    const forecast = evaluateTripPlan(route1, plan);
    for (const [minSocRaw, valid, band, label, warnings] of [
      [10, true, 'stable', 'Planung stabil', []],
      [10, true, 'caution', 'Reicht · Hinweise', ['Blitzer']],
      [9.6, true, 'caution', 'Planung ist knapp', []],
      [9, true, 'caution', 'Planung ist knapp', ['Blitzer']],
      [1, true, 'caution', 'Planung ist knapp', []],
      [0.9, false, 'depleted', 'Reicht nicht', []],
      [0.4, false, 'depleted', 'Reicht nicht', ['Blitzer']],
      [0, false, 'depleted', 'Reicht nicht', []],
      [-3, false, 'depleted', 'Reicht nicht', ['Blitzer']]
    ]) {
      const sample = { ...forecast, minSocRaw, minSocEncountered: Math.round(minSocRaw), valid, warnings };
      const target = `Ziel ${forecast.finalArrivalSocPct} %`;
      assert.deepEqual(forecastRating(sample), { band, label, target });
      const start = renderPlanStart(route1, save, sample, car);
      const details = renderPlanningForecast(route1, sample, car);
      assert.ok(start.includes(`class="plan-start-state ${band}">${label}</span>`));
      assert.match(start, valid ? />Roadtrip starten</ : />Trotz Reichweiten-Warnung starten</);
      assert.match(details, new RegExp(`class="forecast-state ${band}">[^<]*${label}<`));
      assert.ok(details.includes(`Min. SoC ${displaySoc(minSocRaw)}`));
      assert.ok(details.includes(`<div>${target}</div>`));
    }

    const lastCharge = plan.plannedStops.at(-1);
    const goalConsumption = lastCharge.targetSocPct - forecast.exactFinalArrivalSocPct;
    for (const [arrival, expected, valid] of [[1.001, '1 %', true], [0.999, '1 %', false],
      [0.4, '0 %', false], [0, '0 %', false], [-0.4, '0 %', false], [-5, '−5 %', false]]) {
      lastCharge.targetSocPct = goalConsumption + arrival;
      const sample = evaluateTripPlan(route1, plan);
      assert.ok(Math.abs(sample.minSocRaw - arrival) < 1e-9);
      assert.equal(sample.valid, valid);
      assert.equal(displaySoc(arrival), expected);
      assert.equal(forecastRating(sample).target, `Ziel ${expected}`);
    }
    assert.equal(shortfallText({ targetName: 'Hannover', missingSocPct: 140 }, 50),
      'Schaffst du so nicht – dir fehlen ca. 70 kWh vor Hannover.');
    assert.equal(shortfallText({ targetName: 'Hannover', missingSocPct: 0 }, 50),
      'Schaffst du so nicht – vor Hannover ist der Akku leer.');
  });

  test('The city keeps guidance and the highway marks an unreachable arrival in the cockpit', t => {
    const run = mkRun(route1);
    const root = new DomStub();
    const cockpit = new DomStub();
    const hud = new DrivingHUD(root, new DomStub(), {}, cockpit);
    hud.setMode('city');
    hud.update(route1, run, 1, 'Aachen');
    hud.updateCityGuidance('Zur A544 · 420 m');
    assert.equal(root.querySelector('[data-field="route"]').textContent, 'Zur A544 · 420 m');
    assert.doesNotMatch(root.innerHTML, /data-field="pred"|data-field="shortfall"/);
    hud.setMode('autobahn');
    const status = cockpit.querySelector('[data-field="next-status"]');
    const toggle = t.mock.method(status.classList, 'toggle');
    hud.update(route1, run, 1);
    const prediction = predictLiveTripSoc(route1, run);
    assert.equal(prediction.shortfall.targetName, 'Hannover Messe');
    assert.ok(prediction.predictedArrivalNextSocPct < 0);
    const reading = cockpit.querySelector('[data-field="cockpit-a11y"]').textContent;
    assert.match(reading, /Akku 80 %\..*Nächster Halt: Hannover Messe, Ankunft mit −\d+%, \d+ Kilometer, (?:1\d|2[0-3]|\d):[0-5]\d Uhr/);
    assert.match(status.textContent, /^Ankunft mit −\d+%$/);
    assert.deepEqual(toggle.mock.calls.map(call => call.arguments), [['unreachable', true]]);
    assert.doesNotMatch(reading, /reicht/i);
    assert.doesNotMatch(root.innerHTML, /data-field="pred"|data-field="shortfall"/);
  });

  test('AC and DC charging dialogs show charge estimates, shop copy and a DC-only chart', t => {
    const root = new DomStub();
    const modal = new EventModal(root);
    t.after(() => modal.close());
    const run = mkRun(route1);
    run.socPct = 43;
    for (const [id, type, target] of [['chg_messe_ac_a2', 'AC-Laden', 80], ['chg_aachener_land_ionity', 'DC-Schnellladen', 72]]) {
      const station = getChargerById(id);
      modal.showChargingSession(station, route1, run, target, () => assert.fail('unexpected charging completion'));
      const details = root.querySelector('#charge-dynamic-top').innerHTML.replace(/\s+/g, ' ');
      const expected = estimateChargeSession(car, station, run.socPct, target, []);
      assert.ok(details.includes(type));
      assert.ok(details.includes(`Bis ${target} % dauert das ca. ${expected.durationMinutes} Min und kostet ca. ${expected.costEur.toFixed(2).replace('.', ',')} €`));
      assert.ok(details.includes('Essen und Toilette laufen parallel'));
      assert.ok(details.includes(`Akku 43 % · Ladeziel ${target} %`));
      assert.match(details, /Ankunft am Ziel Aachen/);
      if (target === 80) {
        assert.match(details, /AC Dorf.*7 kW, 0,49 €\/kWh/);
        assert.doesNotMatch(details, /charge-curve-box|<svg/);
      } else {
        assert.match(details, /charge-curve-box/);
        assert.match(details, />kW<.*>SoC %</);
      }
      assert.doesNotMatch(details, /AC_VILLAGE/);
      const pred = predictLiveTripSoc(route1, run);
      assert.ok(pred.predictedArrivalNextSocPct < 0 && pred.predictedFinalSocPct < 0);
      assert.ok(details.includes(`: ${displaySoc(pred.predictedArrivalNextSocPct)}</strong>`));
      assert.ok(details.includes(`Ankunft am Ziel Aachen: ${displaySoc(pred.predictedFinalSocPct)}</div>`));
      assert.doesNotMatch(root.innerHTML, /vts-mount|er-vts-corner/);
    }
    assert.match(root.querySelector('#break-buttons-box').innerHTML, /Shoppen · 10 Min · 50 €/);
    assert.ok(CHARGERS.every(site => NETWORK_LABELS[site.network] && NETWORK_LABELS[site.network] !== site.network));
  });

  test('An already reached target offers skipping or raising it with a new quote', t => {
    const root = new DomStub();
    const modal = new EventModal(root);
    t.after(() => modal.close());
    const run = mkRun(route1);
    run.socPct = 96;
    const station = getChargerById('chg_messe_ac_a2');
    const top = root.querySelector('#charge-dynamic-top');
    const actions = root.querySelector('#charge-dynamic-actions');
    let result;
    const open = () => modal.showChargingSession(station, route1, run, 80, value => { result = value; });
    open();
    assert.match(top.innerHTML, /Ladeziel ist bereits erreicht/);
    assert.doesNotMatch(top.innerHTML, /Geladen 0,0 kWh/);
    assert.match(actions.innerHTML, /Nicht laden – weiterfahren/);
    assert.doesNotMatch(actions.innerHTML, /komplett/i);
    actions.querySelector('#btn-unplug').click();
    assert.equal(result.addedKwh, 0);
    assert.equal(result.minutesSpent, game.CHARGE_SETUP_MINUTES);
    assert.equal(result.chargingCostEur, 0);
    assert.equal(result.newSoc, 96);
    open();
    actions.querySelector('#btn-charge-more').click();
    assert.match(top.innerHTML, /Bis 100 % dauert das/);
    assert.match(actions.innerHTML, /Jetzt abstecken und weiterfahren/);
  });

  test('Level 3 shows one sentence for each route and includes all rules in the trip plan', () => {
    const save = fresh();
    const plan = createPlayerPlan(winter, car.id, save);
    let opened = 0;
    const { root } = render(winter, plan, save, { onOpenWinterRules() { opened += 1; } }, 'route');
    assert.equal((root.innerHTML.match(/class="roc-summary"/g) ?? []).length, 3);
    for (const route of winter.routeOptions) assert.equal(root.innerHTML.split(route.description).length, 2);
    for (const rule of winter.specialRulesSummary) assert.ok(!root.innerHTML.includes(rule));
    root.querySelector('#btn-winter-rules').click();
    assert.equal(opened, 1);
    assert.doesNotMatch(root.innerHTML, /nach Level 2<\/option>/);

    const run = mkRun(winter);
    const modalRoot = new DomStub();
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level: winter, bridge: { runState: run }, drivingHUD: { clearTouchStates() {} }, eventModal: new EventModal(modalRoot)
    });
    controller.openLiveMapPeek();
    assert.match(modalRoot.innerHTML, /Reiseplan/);
    for (const rule of winter.specialRulesSummary) assert.ok(modalRoot.innerHTML.includes(rule));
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

    let muted = true;
    const audio = window.ArcadeAudio;
    window.ArcadeAudio = { ...audio, isMuted: () => muted, toggleMute: () => { muted = !muted; } };
    t.after(() => { window.ArcadeAudio = audio; });
    const controls = new GameControls({
      setPaused: value => { pauseChanges.push(value); return true; },
      reset: () => { resets += 1; },
      boardId: () => 'eroadtrip_l1',
      touchEnabled: () => false,
      canOpenDealer: () => true
    });
    controls.setDriving(true);
    get('btn-er-menu').click();
    assert.equal(get('btn-mute').textContent, 'Ton aus');
    get('btn-mute').click();
    assert.equal(get('btn-mute').textContent, 'Ton an');
    get('btn-mute').click();
    assert.equal(get('btn-mute').textContent, 'Ton aus');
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

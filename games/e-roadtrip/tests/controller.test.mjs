import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    ERoadtripController, DrivingHUD, EventModal, PlanningUI, evaluatePropertyDamage, getVehicleById, createDefaultPlan,
    getActiveRouteLegs, getChargerById, getEdgeById, getLevelById, stopKey, getRoadStopDecision, buildRemainingRoute, predictLiveTripSoc,
    DEFAULT_SHOW_ALL_CHARGERS, WINTER_LEVEL_ID, buyVehicle, evaluateTripPlan, migrateCampaignSave
  } = game;
  const { route1: level, route2: l2, mkRun, mkScene } = createFixtures(game);
  const roadStopDecision = run => getRoadStopDecision(level, run, predictLiveTripSoc(level, run));

  test('City damage shows a buttonless toast, leaves driving active and clears itself', t => {
    const run = mkRun(level);
    const hudRoot = new DomStub();
    const modalRoot = new DomStub();
    const toast = new DomStub();
    const hud = new DrivingHUD(hudRoot, new DomStub(), {});
    hud.propertyDamageToast = toast;
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level, bridge: { runState: run, paused: false }, drivingHUD: hud, eventModal: new EventModal(modalRoot)
    });
    hud.setMode('city');
    hud.update(level, run, 1, 'Stadtfahrt Aachen');
    assert.doesNotMatch(hudRoot.innerHTML, /data-field="stress"|data-field="pred"/);
    let dismiss;
    t.mock.method(window, 'setTimeout', (callback, delay) => {
      assert.equal(delay, 1800);
      dismiss = callback;
      return 42;
    });
    t.mock.method(window, 'clearTimeout');
    t.mock.method(hud, 'clearTouchStates', assert.fail);
    controller.recordPropertyImpact(evaluatePropertyDamage(60));

    assert.equal(run.stress, 20);
    assert.equal(run.peakStress, 20);
    assert.equal(hudRoot.querySelector('[data-field="route"]').textContent, 'Stadtfahrt Aachen');
    assert.match(hudRoot.innerHTML, /<b>H<\/b>&nbsp;hupen/);
    assert.equal(modalRoot.innerHTML, '');
    assert.equal(toast.innerHTML, '');
    assert.equal(toast.textContent, 'Schäden am Fahrzeug −8');
    assert.equal(controller.bridge.paused, false);
    dismiss();
    assert.equal(toast.textContent, '');
  });

  test('Property damage cooldown is global within the level and only booked hits reach the log', t => {
    let now = 0;
    t.mock.method(performance, 'now', () => now);
    const run = mkRun(level);
    const messages = [];
    const bridge = { runState: run, paused: false };
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level, bridge, drivingHUD: { showPropertyDamageToast: message => messages.push(message) }
    });
    const hit = (speed, time) => {
      now = time;
      controller.recordPropertyImpact(evaluatePropertyDamage(speed));
    };
    hit(60, 0);
    hit(200, 1199);
    assert.equal(run.propertyDamagePenaltyPoints, 8);
    hit(110, 1200);
    hit(200, 2400);
    hit(200, 3600);
    hit(200, 4800);
    assert.equal(run.propertyDamagePenaltyPoints, 80);
    assert.deepEqual(messages, [8, 18, 30, 30].map(points => `Schäden am Fahrzeug −${points}`));
    assert.deepEqual(run.incidentLog.map(entry => [entry.title, entry.detail, entry.impact]), [
      ['Kratzer am Auto', messages[0], 'negative'], ['Beule am Auto', messages[1], 'negative'],
      ['Harter Stoß am Auto', messages[2], 'negative'], ['Harter Stoß am Auto', messages[3], 'negative']
    ]);
    assert.equal(run.propertyDamageEur, 0);
    assert.equal(run.elapsedMinutes, 0);
    assert.equal(run.stress, 20);
    assert.equal(run.collisionsCount, 0);
    assert.equal(run.completed, undefined);
    bridge.runState = mkRun(level);
    hit(60, 3700);
    assert.equal(bridge.runState.propertyDamagePenaltyPoints, 8);
  });

  test('The Messe dialog respects the plan, opt-in, and occupancy and settles once', (t) => {
    for (const [planned, optIn, occupancyRoll, expectedSoc, expectedCost, expectedDone] of [
      [true, undefined, 0, '68.2', 12.49, true],
      [true, undefined, 0.99, '20.0', 0, false],
      [true, false, 0, '20.0', 0, false],
      [false, true, 0, '68.2', 12.49, true]
    ]) {
      const modal = new DomStub();
      const charge = modal.querySelector('#messe-charge');
      const confirm = modal.querySelector('#messe-go');
      modal.querySelector('#messe-outcome').querySelector = () => null;
      const controller = Object.assign(Object.create(ERoadtripController.prototype), {
        level, bridge: { paused: false }, eventModal: new EventModal(modal),
        drivingHUD: { clearTouchStates() {} }
      });
      const run = mkRun(level);
      const chargerId = 'chg_messe_ac_a2';
      run.currentLegIndex = 3;
      run.socPct = 20;
      if (planned) run.plan.plannedStops.push({ legIndex: run.currentLegIndex, chargerId, targetSocPct: 100 });
      controller.openHannoverMesse(run);
      const defaultChecked = modal.innerHTML.match(/id="messe-charge"([^>]*?)>/)[1].includes('checked');
      assert.equal(defaultChecked, planned);
      charge.checked = optIn ?? defaultChecked;
      const random = t.mock.method(Math, 'random', () => occupancyRoll);
      confirm.click();
      confirm.click();
      random.mock.restore();
      assert.equal(run.elapsedMinutes, 240);
      assert.equal(run.socPct.toFixed(1), expectedSoc);
      assert.equal(run.chargingCostEur, expectedCost);
      const visitKey = stopKey(run.currentLegIndex, chargerId);
      assert.equal(run.completedStopKeys.includes(visitKey), expectedDone);
      assert.equal(run.skippedStopKeys.includes(visitKey), !expectedDone);
    }
  });

  test('Dealer exchanges preserve the paid pass only after booking and show the free Model S tariff', () => {
    const ui = Object.create(PlanningUI.prototype);
    const root = new DomStub();
    const modelS = getVehicleById('tesla_model_s_2015');
    const mg4 = getVehicleById('mg4_standard');
    const save = buyVehicle(migrateCampaignSave({ cashEur: 40000 }), level, mg4.id);
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level, save, plan: createDefaultPlan(level, mg4.id), bridge: {},
      eventModal: { close() {} }, resultsUI: { hide() {} }, game: { scene: { start() {} } },
      stageWrapEl: new DomStub(), plannerEl: new DomStub(),
      setDrivingMode() {}, stopAllGameplayScenes() {}, renderPlanning() {}, persistCampaign() {}
    });
    const exchange = vehicle => {
      controller.dealerLevel = level;
      controller.dealerReturnPlan = controller.plan;
      controller.purchaseFromDealer(vehicle.id);
      return controller.plan;
    };
    const paidPass = Object.assign(new DomStub(), { dataset: { subId: 'tesla_suc' }, checked: true });
    root.querySelector = () => null;
    root.querySelectorAll = selector => selector === '.sub-toggle' ? [paidPass] : [];
    Object.assign(ui, { root, cb: { onPlanChanged() {} } });

    let plan = exchange(modelS);
    assert.equal(plan.vehicleId, modelS.id);
    assert.deepEqual(plan.subscriptionIds, []);
    assert.match(ui.renderSubsTab(level, plan, modelS), /Eigenes Netz: <b>0\.00 €\/kWh/);
    plan = exchange(mg4);
    assert.equal(plan.vehicleId, mg4.id);
    assert.deepEqual(plan.subscriptionIds, []);
    ui.bindEvents(level, plan, controller.save, evaluateTripPlan(level, plan), 0);
    paidPass.dispatch('change');
    assert.deepEqual(plan.subscriptionIds, ['tesla_suc']);
    assert.equal(exchange(modelS).vehicleId, modelS.id);
    plan = exchange(mg4);
    assert.equal(plan.vehicleId, mg4.id);
    assert.deepEqual(plan.subscriptionIds, ['tesla_suc']);
  });

  test('Level 2 charges each toll once and hands the final stage to the Montpellier drive', t => {
    t.mock.method(Math, 'random', () => 0.5);
    const run = mkRun(l2);
    const legs = getActiveRouteLegs(l2, run.plan);
    const overnight = legs.findIndex(leg => leg.overnightAtEnd);
    const overnightEdge = getEdgeById(legs[overnight].edgeId);
    run.currentLegIndex = overnight;
    run.legProgressKm = overnightEdge.distanceKm - 0.01;
    const { scene, fired } = mkScene(l2, run);
    scene.update(1000, 16);
    assert.deepEqual(fired, ['evt_hotel_overnight']);
    assert.equal(run.currentLegIndex, overnight);
    assert.equal(run.tollsEur, 18);
    scene.bridge.paused = false;
    scene.update(1016, 16);
    assert.equal(run.currentLegIndex, overnight + 1);
    assert.equal(run.tollsEur, 18);
    assert.deepEqual(run.paidTollLegIndices, [overnight]);
    const lastStage = legs.at(-1);
    const destination = getEdgeById(lastStage.edgeId);
    run.legProgressKm = destination.distanceKm - 0.01;
    scene.update(1032, 16);
    assert.deepEqual(fired, ['evt_hotel_overnight', 'montpellier_finish']);
    assert.equal(run.currentLegIndex, legs.length - 1);
    assert.equal(run.legProgressKm, destination.distanceKm);
    assert.equal(run.tollsEur, 18 + destination.tollEur);
    assert.deepEqual(run.paidTollLegIndices, [overnight, legs.length - 1]);
    assert.equal(scene.bridge.paused, true);
    scene.update(1048, 16);
    assert.deepEqual(fired, ['evt_hotel_overnight', 'montpellier_finish']);
  });

  test('The highway triggers the return Eschweiler stop despite the outbound status', t => {
    t.mock.method(Math, 'random', () => 0.5);
    const run = mkRun(level);
    const chargerId = 'chg_eschweiler_tesla';
    run.plan.plannedStops = [0, 7].map(legIndex => ({ legIndex, chargerId, targetSocPct: 80 }));
    run.currentLegIndex = 7;
    run.legProgressKm = getEdgeById('edge_aachen_koeln').distanceKm - 0.1;
    const { scene, fired } = mkScene(level, run);
    run.completedStopKeys.push(stopKey(0, chargerId));
    run.skippedStopKeys.push(stopKey(0, chargerId));
    scene.update(1000, 16);
    assert.deepEqual(fired, [chargerId]);
  });

  test('Skipping an earlier-charge insertion updates the Navi and the highway, and undo restores it before the exit', t => {
    t.mock.method(Math, 'random', () => 0.5);
    const station = getChargerById('chg_eschweiler_tesla');
    const next = getChargerById('chg_aachener_land_ionity');
    const exitKm = station.edgeProgress * getEdgeById(station.edgeId).distanceKm;
    const key = stopKey(0, station.id);

    for (const undoBeforeExit of [true, false]) {
      const run = mkRun(level);
      run.legProgressKm = exitKm - 0.02;
      run.plan.plannedStops.push({ legIndex: 0, chargerId: next.id, targetSocPct: 80 });
      const { scene, fired } = mkScene(level, run);
      const feedback = [];
      const controller = Object.assign(Object.create(ERoadtripController.prototype), {
        level, bridge: scene.bridge,
        drivingHUD: { showReplanFeedback: message => feedback.push(message), update() {} }
      });
      controller.forceEarlierChargeStop();
      assert.equal(buildRemainingRoute(level, run).destination, station.name);
      assert.deepEqual([run.replanCount, run.goodReplanCount], [1, 1]);

      run.socPct = 10;
      controller.changeRoadStopSkip(key, 'skip');
      assert.deepEqual(run.skippedStopKeys, [], 'a stale enabled button cannot skip below reserve');
      run.socPct = 80;
      controller.changeRoadStopSkip(key, 'skip');
      assert.deepEqual(run.skippedStopKeys, [key]);
      assert.equal(roadStopDecision(run).skipped, true);
      assert.equal(buildRemainingRoute(level, run).destination, next.name);
      assert.ok(buildRemainingRoute(level, run).segments.every(segment => segment.to !== station.name));
      assert.match(feedback.at(-1), /^Ladestopp ausgelassen:/);
      assert.match(run.incidentLog.at(-1).detail, /Prognose ≈ \d+ % am nächsten Ziel/);
      assert.equal(run.incidentLog.at(-1).impact, 'neutral');

      if (undoBeforeExit) {
        run.legProgressKm = exitKm - 0.01;
        controller.changeRoadStopSkip(key, 'undo');
        assert.deepEqual(run.skippedStopKeys, []);
        assert.equal(buildRemainingRoute(level, run).destination, station.name);
        assert.match(run.incidentLog.at(-1).title, /wieder eingeplant/);
        scene.update(1000, 16);
        assert.deepEqual(fired, [station.id]);
      } else {
        scene.update(1000, 16);
        assert.ok(run.legProgressKm > exitKm);
        assert.deepEqual(fired, []);
        controller.changeRoadStopSkip(key, 'undo');
        assert.deepEqual(run.skippedStopKeys, [key]);
        assert.equal(roadStopDecision(run).key, stopKey(0, next.id));
        assert.match(run.incidentLog.at(-1).title, /^Ladestopp ausgelassen:/);
      }
      assert.deepEqual([run.replanCount, run.goodReplanCount], [1, 1]);
    }
  });

  test('A defect skip resumes with a replacement charger and cannot be undone from the HUD', t => {
    t.mock.method(Math, 'random', () => 0);
    const run = mkRun(level);
    const station = getChargerById('chg_eschweiler_tesla');
    const key = stopKey(0, station.id);
    run.plan.plannedStops.push({ legIndex: 0, chargerId: station.id, targetSocPct: 80 });
    run.legProgressKm = station.edgeProgress * getEdgeById(station.edgeId).distanceKm;
    run.activeCityChargerId = station.id;
    let resumed = false;
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level, bridge: { runState: run, paused: false },
      drivingHUD: { clearTouchStates() {} },
      enterAutobahn() { this.bridge.paused = false; resumed = true; },
      eventModal: {
        showDynamicEvent(event, choose, close) {
          choose(event.choices.find(choice => choice.insertNearestCharger));
          close();
        }
      }
    });
    controller.handleCitySegmentComplete('charger_park', true);
    assert.ok(resumed);
    assert.deepEqual(run.skippedStopKeys, [key]);
    assert.equal(roadStopDecision(run).skipped, false);
    assert.match(buildRemainingRoute(level, run).destination, /Aachener Land/);
    controller.changeRoadStopSkip(key, 'undo');
    assert.deepEqual(run.skippedStopKeys, [key]);
  });

  test('Map filter "Alle Ladestationen" is off by default and keeps its label in both states', () => {
    assert.equal(DEFAULT_SHOW_ALL_CHARGERS, false);
    const plan = createDefaultPlan(level, 'mg4_standard');
    const car = getVehicleById('mg4_standard');
    for (const on of [false, true]) {
      const ui = Object.create(PlanningUI.prototype);
      const bar = new DomStub();
      bar.querySelector = () => null;
      bar.querySelectorAll = () => [];
      Object.assign(ui, { filterBarEl: bar, cb: {} });
      ui.renderMapFilterBar(level, plan, car, {}, on);
      assert.match(bar.innerHTML, /🔌 Alle Ladestationen/);
      assert.doesNotMatch(bar.innerHTML, /Ladestationen (ein|aus)blenden|anzeigen/);
      assert.match(bar.innerHTML, new RegExp(`aria-pressed="${on}"`));
    }
  });
}

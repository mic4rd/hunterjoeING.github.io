import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    EuropeMapScene, PlanningUI, PUFFER_ZONES, adviseSubscription, createPlayerPlan, evaluateTripPlan, finalSocPenalty,
    forecastRating, getActiveRouteLegs, getVehicleById, migrateCampaignSave, planningPreviewView,
    pufferForecast, readPlanningView, renderPufferBand, routeComparisonText
  } = game;
  const { route1, route2 } = createFixtures(game);
  const car = getVehicleById('mg4_standard');
  const save = migrateCampaignSave({ ownedVehicleId: car.id });
  const plan = createPlayerPlan(route1, car.id, save);
  const forecast = evaluateTripPlan(route1, plan);

  function fixture(callbacks = {}) {
    const root = new DomStub();
    const originalQuery = root.querySelectorAll.bind(root);
    root.querySelectorAll = selector => {
      if (selector === '[data-go-step]') {
        return [...root.innerHTML.matchAll(/data-go-step="(\w+)"/g)].map(([, step]) =>
          Object.assign(root.querySelector(`go-${step}`), { dataset: { goStep: step } }));
      }
      if (selector === '[data-plan-leg]') {
        return [...root.innerHTML.matchAll(/id="(plan-stage-[\w-]+)" data-plan-leg/g)].map(([, id]) =>
          root.querySelector(`#${id}`));
      }
      return originalQuery(selector);
    };
    const ui = new PlanningUI(root, callbacks, new DomStub());
    return { root, ui };
  }

  test('steps open in route order, the back button works and the start bar stays available', () => {
    const chosen = [];
    const { root, ui } = fixture({ onViewChanged: () => chosen.push(ui.mapFocus) });
    ui.setView({ step: 'route', all: false });
    ui.render(route1, plan, save, forecast);
    for (const [step, expected] of [
      ['route', /route-compare-grid/], ['car', /Abo-Vorschlag/], ['stops', /Reiseprognose/]
    ]) {
      assert.match(root.innerHTML, new RegExp(`id="plan-tab-${step}"[^>]*aria-selected="true"`));
      assert.match(root.innerHTML, expected);
      assert.match(root.innerHTML, /id="btn-start-trip"/);
      assert.match(root.innerHTML, /class="puffer-band compact"/);
      assert.equal((root.innerHTML.match(/class="forecast-strip"/g) ?? []).length, step === 'stops' ? 1 : 0);
      if (step === 'route') root.querySelector('go-car').click();
      if (step === 'car') root.querySelector('go-stops').click();
    }
    root.querySelector('go-car').click();
    root.querySelector('#plan-tab-route').click();
    assert.deepEqual(chosen, ['route', 'stage', 'route', 'route']);
  });

  test('Alles zeigen renders all three sections, remembers the chosen view and respects preview isolation', t => {
    const data = new Map();
    const oldStorage = globalThis.localStorage;
    const oldLocation = window.location;
    globalThis.localStorage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    t.after(() => { globalThis.localStorage = oldStorage; window.location = oldLocation; });

    const { root, ui } = fixture();
    ui.render(route1, plan, save, forecast);
    root.querySelector('#plan-tab-car').click();
    root.querySelector('#btn-plan-all').click();
    assert.match(root.innerHTML, /Schrittweise zeigen/);
    assert.match(root.innerHTML, /route-compare-grid[\s\S]*Abo-Vorschlag[\s\S]*Reiseprognose/);
    assert.equal((root.innerHTML.match(/id="btn-start-trip"/g) ?? []).length, 1);
    assert.deepEqual(readPlanningView(), { step: 'car', all: true });
    const reloaded = fixture();
    reloaded.ui.render(route1, plan, save, forecast);
    assert.match(reloaded.root.innerHTML, /id="plan-tab-car"[^>]*aria-current="step"/);
    reloaded.root.querySelector('#btn-plan-all').click();
    assert.doesNotMatch(reloaded.root.innerHTML, /route-compare-grid|Reiseprognose/);

    window.location = { ...window.location, search: '?erpreview=plan-stopps' };
    reloaded.ui.setView(planningPreviewView('plan-stopps'));
    reloaded.ui.render(route1, plan, save, forecast);
    reloaded.root.querySelector('#btn-plan-all').click();
    assert.deepEqual(readPlanningView(), { step: 'car', all: false });

    for (const raw of ['{', '{"step":0,"all":"true"}', 'null']) {
      assert.deepEqual(readPlanningView({ getItem: () => raw }), { step: 'route', all: false });
    }
  });

  test('the stops step edits only chargers and targets from the selected stage', () => {
    const selections = [];
    const { root, ui } = fixture({ onSelectLeg: index => selections.push(index) });
    ui.setView({ step: 'stops', all: false });
    const routeLegs = getActiveRouteLegs(route1, plan);
    for (const index of [plan.plannedStops[0].legIndex, plan.plannedStops.at(-1).legIndex]) {
      ui.render(route1, plan, save, forecast, index);
      const stopEditors = [...root.innerHTML.matchAll(/class="stop-target-slider" data-chg-id="([^"]+)" data-leg-idx="(\d+)"/g)];
      assert.deepEqual(stopEditors.map(([, charger]) => charger),
        forecast.legForecasts[index].stopSummaries.map(stop => stop.station.id));
      assert.ok(stopEditors.every(([, , leg]) => Number(leg) === index));
      assert.ok([...root.innerHTML.matchAll(/class="er-mini-btn add-stop-btn" data-chg-id="([^"]+)" data-leg-idx="(\d+)"/g)]
        .every(([, charger, leg]) => Number(leg) === index && game.getChargerById(charger).edgeId === routeLegs[index].edgeId));
      assert.doesNotMatch(root.innerHTML, /leg-speed-slider/);
      assert.match(root.innerHTML, /Stopps leeren/);
    }
    const picker = root.querySelector('#plan-stage-stopps');
    picker.value = '3';
    picker.dispatch('change');
    assert.deepEqual(selections, [3]);
    assert.equal(ui.mapFocus, 'stage');
  });

  test('route comparison uses the selected model and tariff advice follows the route deterministically', () => {
    const comparison = routeComparisonText(route1, plan);
    assert.match(comparison, /Hinweg.*Ruhr-Klassik.*\d+ km.*Höhenmeter.*kWh/);
    const initial = adviseSubscription(route1, forecast, car);
    assert.ok(initial.savingsEur > 0 && initial.id !== 'adhoc');
    assert.deepEqual(adviseSubscription(route1, forecast, car), initial);
    assert.match(initial.text, /spart an deinen Stopps.*€ inklusive Grundgebühr-Anteil/);

    const france = createPlayerPlan(route2, car.id, save);
    const french = adviseSubscription(route2, evaluateTripPlan(route2, france), car);
    assert.notEqual(french.id, initial.id);
    assert.ok(french.savingsEur > 0);
    assert.deepEqual(plan.subscriptionIds, []);
    assert.deepEqual(france.subscriptionIds, []);
    assert.equal(adviseSubscription(route2, evaluateTripPlan(route2, { ...france, plannedStops: [] }), car).id, 'adhoc');
  });

  test('the planning map fits the whole route and follows the stage only when the stops step requests it', () => {
    const scene = new EuropeMapScene();
    scene.bridge = { level: route1, plan, selectedLegIndex: 1, planningMapFocus: 'route', runState: null };
    scene.cameras = { main: { width: 390, height: 385 } };
    const legs = getActiveRouteLegs(route1, plan);
    const routeView = game.routeMapView(legs.flatMap(leg => game.getEdgeById(leg.edgeId).waypoints), 390, 385);
    scene.fitPlanningView();
    assert.equal(scene.targetZoom, routeView.zoom);
    scene.bridge.planningMapFocus = 'stage';
    for (const index of [1, 0]) {
      scene.bridge.selectedLegIndex = index;
      scene.fitPlanningView();
      const stageView = game.routeMapView(game.getEdgeById(legs[index].edgeId).waypoints, 390, 385);
      assert.equal(scene.cameraView, 'stage');
      assert.equal(scene.targetZoom, stageView.zoom);
      assert.equal(scene.targetScrollX, stageView.x - 195);
      assert.ok(scene.targetZoom > routeView.zoom);
    }
    scene.bridge.runState = {};
    scene.fitPlanningView();
    assert.equal(scene.cameraView, 'route');
    assert.equal(scene.targetZoom, routeView.zoom);
  });

  test('puffer zones match the unchanged scoring snapshots at every threshold', () => {
    assert.deepEqual(PUFFER_ZONES.map(({ from, to, points }) => [from, to, points]), [
      [0, 5, 0], [5, 10, 50], [10, 15, 75], [15, 20, 100], [20, 100, 150]
    ]);
    const snapshot = [[-1, 0], [0, 0], [4.999, 0], [5, 50], [9.999, 50], [10, 75],
      [14.999, 75], [15, 100], [19.999, 100], [20, 150], [100, 150]];
    for (const [soc, points] of snapshot) assert.equal(finalSocPenalty(soc), points, `SoC ${soc}`);
    for (const { from, to, points } of PUFFER_ZONES) {
      assert.equal(finalSocPenalty(from), points);
      assert.equal(finalSocPenalty((from + to) / 2), points);
      assert.equal(finalSocPenalty(to - 0.00001), points);
      assert.equal(pufferForecast(true, Math.max(from, 0.001)).zone.points, points);
    }
    assert.equal(pufferForecast(true, 0).zone, undefined);
    assert.equal(pufferForecast(false, 25).zone, undefined);
    assert.match(renderPufferBand(false, -30), /0 % · Liegenbleiber/);
  });

  test('the marker advances within and across tiers and the status uses exact deductions', () => {
    for (const [soc, position] of [[0, 0], [2.5, 10], [5, 20], [10, 40], [15, 60], [19.8, 79.2], [20, 80], [60, 90], [100, 100]]) {
      assert.ok(Math.abs(pufferForecast(true, soc).position - position) < 1e-9);
    }
    const withSoc = (soc, warnings = []) => ({ ...forecast, valid: true, warnings, exactFinalArrivalSocPct: soc });
    assert.equal(forecastRating(withSoc(9.9)).stable, true);
    assert.equal(forecastRating(withSoc(10)).stable, false);
    assert.equal(forecastRating(withSoc(2.5, ['Warnung'])).stable, false);
    assert.equal(forecastRating(withSoc(0)).stable, false);
    assert.match(renderPufferBand(true, 19.8, true), /--arrival:79\.2%/);
    assert.match(renderPufferBand(false, 31, true), /puffer-marker depleted" style="--arrival:0%/);
  });
}

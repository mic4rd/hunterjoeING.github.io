import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    ERoadtripController, EuropeMapScene, PlanningUI, adviseSubscription, createPlayerPlan, evaluateTripPlan,
    getActiveRouteLegs, getVehicleById, migrateCampaignSave, planningPreviewView, readPlanningView, routeComparisonText
  } = game;
  const { route1, route2 } = createFixtures(game);
  const car = getVehicleById('mg4_standard');
  const save = migrateCampaignSave({ ownedVehicleId: car.id });
  const plan = createPlayerPlan(route1, car.id, save);
  const forecast = evaluateTripPlan(route1, plan);
  const stageDropdown = /plan-stage|data-plan-leg|Etappe wählen/;
  const speedLegs = html => [...html.matchAll(/class="leg-speed-slider[^"]*" data-leg="(\d+)"/g)]
    .map(([, index]) => Number(index));
  const chargerDetails = html => [...html.matchAll(/<details class="leg-chargers" data-leg-chargers="(\d+)"( open)?>([\s\S]*?)<\/details>/g)]
    .map(([, index, open, body]) => {
      const summary = body.match(/<summary[^>]*>(.*?)<\/summary>/)[1];
      return { index: Number(index), open: !!open, body, summary, recommended: summary.includes('Ladestopp empfohlen') };
    });
  const chargeWarning = /<strong class="leg-charge-recommendation"><span aria-hidden="true">⚠️<\/span> Ladestopp empfohlen<\/strong>/;

  function fixture(callbacks = {}) {
    const root = new DomStub();
    let html = '', disclosures = [];
    Object.defineProperty(root, 'innerHTML', {
      get: () => html,
      set: value => {
        html = value;
        for (const details of disclosures) details.isConnected = false;
        disclosures = chargerDetails(html).map(({ index, open }) =>
          Object.assign(new DomStub(), { dataset: { legChargers: index }, open, isConnected: true }));
      }
    });
    const originalQuery = root.querySelectorAll.bind(root);
    root.querySelectorAll = selector => {
      if (selector === '[data-leg-chargers]') return disclosures;
      if (selector === '[data-go-step]') {
        return [...root.innerHTML.matchAll(/data-go-step="(\w+)"/g)].map(([, step]) =>
          Object.assign(root.querySelector(`go-${step}`), { dataset: { goStep: step } }));
      }
      if (selector === '[data-leg-card]') {
        return [...root.innerHTML.matchAll(/data-leg-card="(\d+)"/g)].map(([, index]) =>
          Object.assign(root.querySelector(`card-${index}`), { dataset: { legCard: index } }));
      }
      if (selector === '.leg-speed-slider') {
        return [...root.innerHTML.matchAll(/id="(plan-speed-(\d+))" class="leg-speed-slider[^"]*" data-leg="\d+" data-sign="(\d+)" min="(\d+)" max="(\d+)" step="5" value="(\d+)"/g)]
          .map(([, id, leg, sign, min, max, value]) =>
            Object.assign(root.querySelector(`#${id}`), { dataset: { leg, sign }, min, max, value }));
      }
      if (selector === '.stop-rm-btn') {
        return [...root.innerHTML.matchAll(/data-rm-stop="([^"]+)" data-rm-leg="(\d+)"/g)].map(([, rmStop, rmLeg]) =>
          Object.assign(root.querySelector(`remove-${rmStop}-${rmLeg}`), { dataset: { rmStop, rmLeg } }));
      }
      if (selector === '.add-stop-btn') {
        return [...root.innerHTML.matchAll(/class="er-mini-btn add-stop-btn" data-chg-id="([^"]+)" data-leg-idx="(\d+)"/g)]
          .map(([, chgId, legIdx]) => Object.assign(root.querySelector(`add-${chgId}-${legIdx}`), {
            dataset: { chgId, legIdx },
            closest: selector => selector === '.leg-chargers'
              ? disclosures.find(details => details.dataset.legChargers === Number(legIdx)) : null
          }));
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
      assert.match(root.innerHTML, /role="tablist"/);
      assert.equal((root.innerHTML.match(/role="tab"/g) ?? []).length, 3);
      assert.match(root.innerHTML, new RegExp(`id="plan-tab-${step}"[^>]*role="tab" aria-selected="true" tabindex="0"`));
      const panels = [...root.innerHTML.matchAll(/id="plan-section-(\w+)"[^>]*role="tabpanel"( hidden)?>/g)];
      assert.equal(panels.length, 3);
      assert.deepEqual(panels.filter(([, , hidden]) => !hidden).map(([, id]) => id), [step]);
      assert.match(root.innerHTML, expected);
      assert.match(root.innerHTML, /id="btn-start-trip"/);
      assert.match(root.innerHTML, /class="plan-start-forecast"[\s\S]*?<strong>Ziel \d+ %<\/strong>/);
      assert.equal((root.innerHTML.match(/class="forecast-strip"/g) ?? []).length, step === 'stops' ? 1 : 0);
      assert.doesNotMatch(root.innerHTML, stageDropdown);
      if (step === 'car') {
        assert.match(root.innerHTML, /Zum Autohändler[\s\S]*Ladetarif/);
        assert.match(root.innerHTML, /class="plan-current-car">\s*<strong>MG4 Electric Standard <small class="vehicle-condition" data-condition="new">Neu<\/small>/);
        assert.doesNotMatch(root.innerHTML, /Reisetempo|Zieltempo|leg-speed-slider|leg-chargers/);
      }
      if (step === 'route') root.querySelector('go-car').click();
      if (step === 'car') root.querySelector('go-stops').click();
    }
    root.querySelector('go-car').click();
    root.querySelector('#plan-tab-route').click();
    assert.deepEqual(chosen, ['route', 'stage', 'route', 'route']);
  });

  test('legacy expanded preferences keep only the saved step and previews do not change storage', t => {
    const key = 'eroadtrip_planner_view_v1';
    const legacy = '{"step":"car","all":true}';
    const data = new Map([[key, legacy]]);
    const oldStorage = globalThis.localStorage;
    const oldLocation = window.location;
    globalThis.localStorage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    t.after(() => { globalThis.localStorage = oldStorage; window.location = oldLocation; });

    window.location = { ...window.location, search: '' };
    const { root, ui } = fixture();
    ui.render(route1, plan, save, forecast);
    assert.deepEqual(readPlanningView(), { step: 'car', all: false });
    assert.match(root.innerHTML, /id="plan-tab-car"[^>]*aria-selected="true"/);
    assert.match(root.innerHTML, /Abo-Vorschlag/);
    assert.doesNotMatch(root.innerHTML, /route-compare-grid|Reiseprognose/);
    assert.doesNotMatch(root.innerHTML, /btn-plan-all|Alles zeigen|Schrittweise zeigen/);

    window.location = { ...window.location, search: '?erpreview=plan-stopps' };
    ui.setView(planningPreviewView('plan-stopps'));
    ui.render(route1, plan, save, forecast);
    assert.match(root.innerHTML, /Reiseprognose/);
    assert.doesNotMatch(root.innerHTML, /route-compare-grid|Abo-Vorschlag/);
    root.querySelector('#plan-tab-route').click();
    assert.match(root.innerHTML, /route-compare-grid/);
    assert.equal(data.get(key), legacy);
    assert.deepEqual(planningPreviewView('plan-alles'), { step: 'route', all: false });

    window.location = { ...window.location, search: '' };
    root.querySelector('#plan-tab-stops').click();
    assert.deepEqual(JSON.parse(data.get(key)), { step: 'stops', all: false });
    assert.deepEqual(readPlanningView(), { step: 'stops', all: false });

    for (const raw of ['{', '{"step":0,"all":"true"}', '{"step":"unknown","all":true}', 'null']) {
      assert.deepEqual(readPlanningView({ getItem: () => raw }), { step: 'route', all: false });
    }
  });

  test('the stops step lists both directions with stage-local chargers, editors, and card selection', () => {
    const selections = [];
    const { root, ui } = fixture({ onSelectLeg: index => {
      selections.push(index);
      ui.render(route1, plan, save, forecast, index);
    } });
    ui.setView({ step: 'stops', all: false });
    const routeLegs = getActiveRouteLegs(route1, plan);
    const indexes = forecast.legForecasts.map(leg => leg.legIndex);
    const first = plan.plannedStops[0].legIndex;
    const last = plan.plannedStops.at(-1).legIndex;
    ui.render(route1, plan, save, forecast, first);
    for (const index of [first, last]) {
      assert.doesNotMatch(root.innerHTML, stageDropdown);
      assert.doesNotMatch(root.innerHTML, /charger-directory/);
      assert.match(root.innerHTML, /Stopps leeren[\s\S]*route-legs-list[\s\S]*Hinweg[\s\S]*Rückweg[\s\S]*<\/details>[\s\S]*Reiseprognose/);
      assert.deepEqual([...root.innerHTML.matchAll(/data-leg-card="(\d+)"/g)].map(([, leg]) => Number(leg)), indexes);
      assert.deepEqual(speedLegs(root.innerHTML), indexes);
      const stopEditors = [...root.innerHTML.matchAll(/class="stop-target-slider" data-chg-id="([^"]+)" data-leg-idx="(\d+)"/g)]
        .map(([, charger, leg]) => [Number(leg), charger]);
      assert.deepEqual(stopEditors, forecast.legForecasts.flatMap(leg => leg.stopSummaries.map(stop => [leg.legIndex, stop.station.id])));
      assert.match(root.innerHTML, new RegExp(`class="leg-card active-stage" data-leg-card="${index}"`));
      const details = chargerDetails(root.innerHTML);
      assert.deepEqual(details.map(entry => entry.index), indexes);
      for (const { index: leg, body } of details) {
        const buttons = [...body.matchAll(/class="er-mini-btn add-stop-btn" data-chg-id="([^"]+)" data-leg-idx="(\d+)"/g)]
          .map(([, charger, targetLeg]) => [charger, Number(targetLeg)]);
        const stations = game.CHARGERS.filter(station => game.isStationOnLeg(station, routeLegs[leg]));
        assert.deepEqual(buttons, stations.map(station => [station.id, leg]));
        assert.match(body, new RegExp(`Ladepunkte \\(${stations.length}\\)`));
      }
      if (index === first) root.querySelector(`card-${last}`).dispatch('click', { target: { closest: () => null } });
    }
    root.querySelector(`card-${last}`).dispatch('click', { target: { closest: () => null } });
    assert.deepEqual(selections, [last]);
    root.querySelector(`card-${first}`).querySelector('.leg-select').click();
    assert.deepEqual(selections, [last, first]);
    assert.equal(ui.mapFocus, 'stage');
  });

  test('opening a charger list selects and fits that stage, and closing it keeps the selection', () => {
    const fits = [];
    const { root, ui } = fixture({ onSelectLeg: index => controller.selectLeg(index) });
    const map = {
      scene: { isActive: () => true },
      refreshDynamicState() {},
      fitPlanningView: () => fits.push([controller.bridge.selectedLegIndex, controller.bridge.planningMapFocus])
    };
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level: route1, plan, save, planningUI: ui, bridge: { selectedLegIndex: 0 },
      game: { scene: { getScene: () => map } }
    });
    const disclosure = index => root.querySelectorAll('[data-leg-chargers]')[index];
    const toggle = (index, open) => {
      const details = disclosure(index);
      details.open = open;
      details.dispatch('toggle');
    };
    const assertSelected = (index, open) => {
      assert.equal(controller.bridge.selectedLegIndex, index);
      assert.match(root.innerHTML, new RegExp(`class="leg-card active-stage" data-leg-card="${index}"`));
      assert.match(root.innerHTML, new RegExp(`id="plan-leg-${index}" aria-pressed="true"`));
      assert.equal(disclosure(index).open, open);
    };

    ui.setView({ step: 'stops', all: false });
    controller.renderPlanning();
    assert.equal(controller.bridge.planningMapFocus, 'stage');
    toggle(0, true);
    assertSelected(0, true);
    assert.doesNotMatch(root.innerHTML, /class="route-compare-grid"/);
    toggle(5, true);
    assertSelected(5, true);
    assert.equal(disclosure(0).open, true);
    disclosure(0).dispatch('toggle'); // Restored open markup must not reselect an older stage.
    assertSelected(5, true);
    toggle(5, false);
    assertSelected(5, false);
    toggle(5, true); // Opening the already selected stage refocuses a manually moved map.
    assertSelected(5, true);
    root.querySelector('card-2').querySelector('.leg-select').click();
    assertSelected(2, false);
    assert.deepEqual(fits, [[0, 'stage'], [5, 'stage'], [5, 'stage'], [2, 'stage']]);
  });

  test('charger lists start closed with low or negative SoC and with planned stops', () => {
    const { root, ui } = fixture();
    ui.setView({ step: 'stops', all: false });
    const sample = structuredClone(forecast);
    const legs = sample.legForecasts;
    legs[0].endSocPct = 10;
    legs[1].endSocPct = 9.9;
    legs[3].socSections[0].endSocPct = 9;
    legs[3].stopSummaries[0].arriveSoc = 9;
    legs[5].startSocPct = 9;
    // A depleted driving interval can precede a later recovery on the same stage.
    legs[7].socSections[0].endSocPct = -1;
    ui.render(route1, plan, save, sample);
    const entries = chargerDetails(root.innerHTML);
    assert.ok(entries.every(details => !details.open));
    assert.deepEqual(entries.filter(details => details.recommended).map(({ index }) => index), [1, 5, 7]);
    for (const { summary } of entries.filter(details => details.recommended)) assert.match(summary, chargeWarning);
    assert.equal(legs[1].stopSummaries.length, 0);
    assert.match(entries[2].body, /✓ Eingeplant/);
    assert.doesNotMatch(entries[2].summary, /⚠️|Ladestopp empfohlen/);
    assert.match(entries[3].body, /✓ Eingeplant/);
    assert.doesNotMatch(entries[3].summary, /⚠️|Ladestopp empfohlen/);
  });

  test('manual disclosure choices survive speed and map stop changes and reset with the itinerary', () => {
    const localPlan = createPlayerPlan(route1, car.id, save);
    localPlan.plannedStops = localPlan.plannedStops.filter(stop => stop.legIndex !== 4);
    const selections = [];
    const { root, ui } = fixture({
      onSelectLeg: index => selections.push(index),
      onPlanChanged: () => render(),
      onStopsChanged: () => render()
    });
    const render = () => ui.render(route1, localPlan, save, evaluateTripPlan(route1, localPlan));
    const rendered = () => chargerDetails(root.innerHTML);
    const nodes = () => root.querySelectorAll('[data-leg-chargers]');
    ui.setView({ step: 'stops', all: false });
    render();
    assert.equal(rendered()[1].open, false);
    assert.deepEqual([rendered()[5].open, rendered()[5].recommended], [false, true]);
    nodes()[1].open = true;
    nodes()[5].open = true;
    render();
    assert.equal(rendered()[5].open, true);
    nodes()[5].open = false;
    root.querySelector('card-5').dispatch('click', { target: { closest: selectors => selectors.includes('details') } });
    render();
    assert.equal(rendered()[1].open, true);
    assert.deepEqual([rendered()[5].open, rendered()[5].recommended], [false, true]);

    root.querySelector('#plan-tab-car').click();
    root.querySelector('#plan-tab-stops').click();
    assert.equal(rendered()[1].open, true);
    assert.equal(rendered()[5].open, false);

    const slider = root.querySelector('#plan-speed-5');
    const defaultSpeed = slider.value;
    slider.value = slider.min;
    slider.dispatch('change');
    assert.deepEqual([rendered()[5].open, rendered()[5].recommended], [false, false]);
    slider.value = defaultSpeed;
    slider.dispatch('change');
    assert.deepEqual([rendered()[5].open, rendered()[5].recommended], [false, true]);
    assert.equal(rendered()[1].open, true);

    const charger = rendered()[5].body.match(/data-chg-id="([^"]+)"/)[1];
    // A map edit can add a stop while the disclosure is closed.
    localPlan.plannedStops.push({ chargerId: charger, legIndex: 5, targetSocPct: 15 });
    render();
    assert.ok(evaluateTripPlan(route1, localPlan).legForecasts[5].endSocPct < 10);
    assert.deepEqual([rendered()[5].open, rendered()[5].recommended], [false, false]);
    root.querySelector(`remove-${charger}-5`).click();
    assert.deepEqual([rendered()[5].open, rendered()[5].recommended], [false, true]);
    assert.match(rendered()[5].summary, chargeWarning);

    assert.equal(rendered()[1].open, true);
    assert.deepEqual(selections, []);

    localPlan.returnRouteId = route1.routeOptions.find(route => route.id !== localPlan.returnRouteId).id;
    render();
    assert.ok(rendered().every(details => !details.open));
  });

  test('adding a stop from a charger list closes that list, selects and updates the stage, and keeps the list reopenable', () => {
    const stage = 5;
    const charger = 'chg_kamen_tesla';
    const localSave = migrateCampaignSave({ ownedVehicleId: car.id });
    const localPlan = createPlayerPlan(route1, car.id, localSave);
    localPlan.plannedStops = localPlan.plannedStops.filter(stop => stop.chargerId !== 'chg_bad_oeynhausen_ewego');
    const mapUpdates = [];
    const map = {
      scene: { isActive: () => true },
      refreshDynamicState: forecast => {
        const { selectedLegIndex, planningMapFocus } = controller.bridge;
        mapUpdates.push([selectedLegIndex, planningMapFocus,
          forecast.legForecasts[selectedLegIndex].stopSummaries.map(stop => stop.station.id)]);
      },
      fitPlanningView() {}
    };
    const { root, ui } = fixture({
      onSelectLeg: index => controller.selectLeg(index),
      onStopsChanged: index => controller.saveStops(index)
    });
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level: route1, plan: localPlan, save: localSave, planningUI: ui, bridge: { selectedLegIndex: 0 },
      game: { scene: { getScene: () => map } }, persistCampaign() {}
    });
    const rendered = index => chargerDetails(root.innerHTML)[index];
    const toggle = (index, open) => {
      const details = root.querySelectorAll('[data-leg-chargers]')[index];
      details.open = open;
      details.dispatch('toggle');
    };

    ui.setView({ step: 'stops', all: false });
    controller.renderPlanning();
    assert.equal(rendered(stage).open, false);
    assert.match(rendered(stage).summary, chargeWarning);
    toggle(stage, true);
    assert.equal(rendered(stage).open, true);
    assert.equal(controller.bridge.selectedLegIndex, stage);
    toggle(1, true); // An earlier open list can still be used after another stage is selected.
    assert.equal(controller.bridge.selectedLegIndex, 1);

    root.querySelector(`add-${charger}-${stage}`).click();
    assert.match(root.innerHTML, /class="leg-card active-stage" data-leg-card="5"/);
    assert.deepEqual(mapUpdates.at(-1), [stage, 'stage', [charger]]);
    assert.ok(localPlan.plannedStops.some(stop => stop.legIndex === stage && stop.chargerId === charger));
    assert.ok(createPlayerPlan(route1, car.id, localSave)
      .plannedStops.some(stop => stop.legIndex === stage && stop.chargerId === charger));
    assert.deepEqual([rendered(stage).open, rendered(stage).recommended], [false, false]);
    assert.equal(rendered(1).open, true);

    toggle(stage, true);
    assert.equal(rendered(stage).open, true);
    assert.match(rendered(stage).body, /disabled>✓ Eingeplant/);
    toggle(stage, false);
    root.querySelector(`remove-${charger}-${stage}`).click();
    assert.deepEqual(mapUpdates.at(-1), [stage, 'stage', []]);
    assert.deepEqual([rendered(stage).open, rendered(stage).recommended], [false, true]);
    assert.match(rendered(stage).summary, chargeWarning);
    assert.equal(rendered(1).open, true);
  });

  test('the Stopps previews isolate their green, yellow and red plans from saved campaign stops', t => {
    const oldLocation = window.location;
    t.after(() => { window.location = oldLocation; });
    for (const [preview, band, label] of [
      ['plan-stopps', 'stable', 'Planung stabil'],
      ['plan-stopps-mix', 'caution', 'Planung ist knapp'],
      ['plan-stopps-short', 'depleted', 'Reicht nicht'],
      ['plan-stopps-open', 'caution', 'Planung ist knapp'],
      ['plan-stopps-planned', 'caution', 'Planung ist knapp']
    ]) {
      window.location = { ...oldLocation, search: '?erpreview=' + preview };
      const { root, ui } = fixture();
      const controller = Object.assign(Object.create(ERoadtripController.prototype), {
        level: route1,
        save: { ownedVehicleId: 'tesla_model_s_2015', planningStops: {} },
        bridge: {}, planningUI: ui, plannerEl: root,
        renderPlanning(previewOpenChargerLeg) {
          const forecast = evaluateTripPlan(route1, this.plan);
          ui.render(route1, this.plan, this.save, forecast, this.bridge.selectedLegIndex, undefined, undefined, previewOpenChargerLeg);
        },
        maybeStartPreview() {}
      });
      controller.openInitialScreen();
      assert.equal(controller.plan.vehicleId, car.id);
      assert.match(root.innerHTML, /id="plan-tab-stops"[^>]*aria-selected="true"/);
      assert.ok(root.innerHTML.includes('class="plan-start-state ' + band + '">' + label + '</span>'));
      assert.match(root.innerHTML, new RegExp('class="forecast-state ' + band + '">[^<]*' + label + '<'));
      const openStages = preview === 'plan-stopps-open' ? [5] : [];
      assert.deepEqual(root.querySelectorAll('[data-leg-chargers]').filter(details => details.open).map(details => details.dataset.legChargers), openStages);
      controller.renderPlanning();
      const entries = chargerDetails(root.innerHTML);
      assert.deepEqual(entries.filter(details => details.open).map(({ index }) => index), openStages);
      if (band === 'caution') {
        assert.equal(controller.bridge.selectedLegIndex, 5);
        assert.match(root.innerHTML, /class="leg-card active-stage" data-leg-card="5"[\s\S]*?40 % → <strong>9 %<\/strong>/);
        if (preview === 'plan-stopps-planned') {
          assert.doesNotMatch(entries[5].summary, /⚠️|Ladestopp empfohlen/);
          assert.match(entries[5].body, /✓ Eingeplant/);
        } else {
          assert.match(entries[5].summary, chargeWarning);
          assert.doesNotMatch(entries[5].body, /✓ Eingeplant/);
        }
        assert.ok(entries.some(details => !details.recommended && /✓ Eingeplant/.test(details.body)));
      }
      if (band === 'depleted') {
        for (const expected of [/active-stage[^>]*>[\s\S]*?→ <strong>−5 %<\/strong>/, /Min\. SoC −5 %/,
          /<div>Ziel −5 %<\/div>/, /<strong>Ziel −5 %<\/strong>/, /Trotz Reichweiten-Warnung starten/]) {
          assert.match(root.innerHTML, expected);
        }
        assert.equal(controller.bridge.selectedLegIndex, forecast.legForecasts.at(-1).legIndex);
        assert.match(entries.at(-1).summary, chargeWarning);
      }
    }
  });

  test('editing speed or removing a stop from another card leaves the selected stage in place', () => {
    const localPlan = createPlayerPlan(route1, car.id, save);
    const selections = [], stopChanges = [];
    let planChanges = 0;
    const { root, ui } = fixture({
      onSelectLeg: index => selections.push(index),
      onPlanChanged: () => planChanges++,
      onStopsChanged: index => stopChanges.push(index)
    });
    ui.setView({ step: 'stops', all: false });
    const startForecast = evaluateTripPlan(route1, localPlan);
    const stop = localPlan.plannedStops.at(-1);
    const index = stop.legIndex;
    assert.notEqual(index, 0);
    ui.render(route1, localPlan, save, startForecast, 0);

    const card = root.querySelector(`card-${index}`);
    const slider = root.querySelector(`#plan-speed-${index}`);
    const before = startForecast.legForecasts.map(leg => leg.targetSpeedKmh);
    const speed = Number(slider.min) === before[index] ? Number(slider.min) + 5 : Number(slider.min);
    const nestedControl = { closest: selectors => selectors.includes('input, button, label') };
    card.dispatch('click', { target: nestedControl });
    slider.value = String(speed);
    slider.dispatch('input');
    assert.equal(root.querySelector(`[data-speed-readout="${index}"]`).textContent, `${speed} km/h`);
    slider.dispatch('change');
    assert.equal(planChanges, 1);
    assert.deepEqual(evaluateTripPlan(route1, localPlan).legForecasts.map(leg => leg.targetSpeedKmh),
      before.map((value, leg) => leg === index ? speed : value));

    const remainingStops = localPlan.plannedStops.filter(entry => entry !== stop);
    root.querySelector(`remove-${stop.chargerId}-${index}`).click();
    card.dispatch('click', { target: nestedControl });
    assert.deepEqual(localPlan.plannedStops, remainingStops);
    assert.deepEqual(stopChanges, [index]);
    assert.deepEqual(selections, []);
  });

  test('Level 2 shows the rain and hotel notes on their cards and Level 3 lists all winter stages', () => {
    const { root, ui } = fixture();
    ui.setView({ step: 'stops', all: false });
    const rainyRoute = structuredClone(route2);
    const rainyLegs = rainyRoute.routeOptions.find(route => route.id === rainyRoute.defaultRouteId).legs;
    const rainIndex = rainyLegs.findIndex(leg => game.getEdgeById(leg.edgeId).speedLimitRainKmh);
    rainyLegs[rainIndex].weatherOverride = 'rain';
    for (const level of [rainyRoute, game.getLevelById(game.WINTER_LEVEL_ID)]) {
      const localPlan = createPlayerPlan(level, car.id, save);
      const localForecast = evaluateTripPlan(level, localPlan);
      ui.render(level, localPlan, save, localForecast);
      assert.deepEqual(speedLegs(root.innerHTML), localForecast.legForecasts.map(leg => leg.legIndex));
      assert.match(root.innerHTML, /Hinweg/);
      assert.doesNotMatch(root.innerHTML, /Rückweg/);
      if (level === rainyRoute) {
        const overnightIndex = getActiveRouteLegs(level, localPlan).findIndex(leg => leg.overnightAtEnd);
        const cards = root.innerHTML.split('data-leg-card="').slice(1);
        assert.match(cards[overnightIndex], /leg-overnight[\s\S]*Hotel mit AC/);
        assert.equal(cards.filter(html => html.includes('leg-overnight')).length, 1);
        assert.match(cards[rainIndex], /bei Regen 110 km\/h\. Auf dieser Etappe gilt das Regenlimit/);
        assert.match(cards[rainIndex], /data-sign="110"/);
        assert.match(cards[rainIndex], /Stau \d+ % · Regen/);
      } else {
        assert.match(root.innerHTML, /Stau \d+ % · Schnee/);
        assert.ok(chargerDetails(root.innerHTML).every(details => !details.open));
      }
    }
  });

  test('the stops step renders all five weather labels in German', () => {
    const { root, ui } = fixture();
    const level = structuredClone(route1);
    const route = level.routeOptions.find(route => route.id === level.defaultRouteId);
    const labels = { clear: 'klar', rain: 'Regen', storm: 'Sturm', snow: 'Schnee', fog: 'Nebel' };
    Object.keys(labels).forEach((weather, index) => { route.legs[index].weatherOverride = weather; });
    const localPlan = createPlayerPlan(level, car.id, save);
    ui.setView({ step: 'stops', all: false });
    ui.render(level, localPlan, save, evaluateTripPlan(level, localPlan));
    const visibleText = root.innerHTML.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(visibleText, /\b(?:clear|rain|storm|snow|fog)\b/i);
    for (const label of Object.values(labels)) assert.match(visibleText, new RegExp('Stau \\d+ % · ' + label + '\\b'));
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

  test('the start bar and detailed forecast show arrival SoC without points', () => {
    const { root, ui } = fixture();
    ui.setView({ step: 'stops', all: false });
    ui.render(route1, plan, save, forecast);
    const arrival = `Ziel ${forecast.finalArrivalSocPct} %`;
    assert.ok(root.innerHTML.includes(`<div>${arrival}</div>`));
    assert.ok(root.innerHTML.includes(`<strong>${arrival}</strong>`));
    assert.doesNotMatch(root.innerHTML, /\bPkt\b|Puffer-Poker|Abzug/);
  });
}

import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    CHARGE_SETUP_MINUTES, ERoadtripController, EventModal, ResultsUI, VEHICLES, buyVehicle, createPlayerPlan, creditTripPrize,
    currentOwnership, dcChargeMinutes, dealerVehicleHtml, evaluateRun, getChargerById, getVehicleById, loadCampaignSave,
    migrateCampaignSave, recordVehicleTrip, saveCampaignState, tradeInValue, vehicleOffer
  } = game;
  const { route1, route2, mkRun } = createFixtures(game);
  const mg4 = getVehicleById('mg4_standard');
  const modelS = getVehicleById('tesla_model_s_2015');
  const id3 = getVehicleById('vw_id3_pro');
  const firstPurchase = () => buyVehicle(migrateCampaignSave(), route1, mg4.id);
  const usedCar = {
    vehicleId: mg4.id, purchasePriceEur: 19500, purchasedAtLevel: 1,
    distanceKm: 716, completedLevelIds: [route1.id]
  };
  const secondLevel = () => ({
    ...firstPurchase(), cashEur: 12800, unlockedLevelOrder: 2, vehicleHistory: [usedCar],
    budgetHistory: [
      ...firstPurchase().budgetHistory, { kind: 'prize', deltaEur: 6300, balanceEur: 12800, levelOrder: 1, vehicleId: mg4.id }
    ]
  });

  test('the catalog records the drivetrain for all nine vehicles', () => {
    assert.deepEqual(Object.fromEntries(VEHICLES.map(vehicle => [vehicle.id, vehicle.drivetrain])), {
      mg4_standard: 'RWD', tesla_model_s_2015: 'RWD', vw_id3_pro: 'RWD', tesla_model_3_highland: 'RWD',
      tesla_model_y_lr: 'AWD', xpeng_g6_lr: 'RWD', kia_ev6_gtline: 'RWD', vw_id7_tourer: 'RWD', porsche_taycan: 'RWD'
    });
  });

  test('DC charge time integrates exact catalog points and interpolated SoC boundaries', () => {
    const exactMinutes = modelS.batteryKwh * 0.10 * 60 * Math.log(38 / 20) / (38 - 20);
    assert.ok(Math.abs(dcChargeMinutes(modelS, 70, 80) - exactMinutes) < 1e-9);

    // The MG4 curve brackets both 10% and 80%, with three catalog points strictly inside the interval.
    const interpolatedMinutes = dcChargeMinutes(mg4);
    assert.ok(Math.abs(interpolatedMinutes - 26.979180790) < 1e-8);
    assert.equal(dcChargeMinutes(mg4, 80, 10), 0);

    const constantPower = { ...mg4, chargingCurve: [{ soc: 10, kw: 80 }, { soc: 80, kw: 80 }] };
    assert.ok(Math.abs(dcChargeMinutes(constantPower) - mg4.batteryKwh * 0.70 / 80 * 60) < 1e-9);
  });

  test('the dealer 10–80% estimate matches the live DC dialog at an ideal station', t => {
    const setInterval = window.setInterval;
    const clearInterval = window.clearInterval;
    let tick;
    window.setInterval = callback => { tick = callback; return 1; };
    window.clearInterval = () => { tick = undefined; };
    const root = new DomStub();
    const modal = new EventModal(root);
    t.after(() => {
      modal.close();
      window.setInterval = setInterval;
      window.clearInterval = clearInterval;
    });
    const station = { ...getChargerById('chg_aachener_land_ionity'), maxKw: 400 };
    for (const vehicle of VEHICLES) {
      const run = mkRun(route1, vehicle.id);
      run.socPct = 10;
      let charged;
      modal.showChargingSession(station, route1, run, 80, payload => { charged = payload; });
      const quote = root.querySelector('#charge-dynamic-top').innerHTML.match(/Bis 80 % dauert das ca\. (\d+) Min/);
      assert.ok(quote, vehicle.id);
      for (let i = 0; i < 70; i++) tick();
      assert.equal(tick, undefined, vehicle.id);
      root.querySelector('#charge-dynamic-actions').querySelector('#btn-unplug').click();
      assert.equal(charged.newSoc, 80, vehicle.id);

      const html = dealerVehicleHtml(vehicle, migrateCampaignSave(), route1);
      const displayed = html.match(/Ladezeit DC 10–80 %<\/dt><dd[^>]*>(\d+) min/);
      assert.ok(displayed, vehicle.id);
      assert.ok(Math.abs(Number(displayed[1]) - Number(quote[1])) <= 1, vehicle.id);
      assert.ok(Math.abs(Number(displayed[1]) - charged.minutesSpent) <= 1, vehicle.id);
      assert.ok(Math.abs(dcChargeMinutes(vehicle) - (charged.minutesSpent - CHARGE_SETUP_MINUTES)) < 0.05, vehicle.id);
    }
  });

  test('trade-in deducts from the recorded purchase price and rounds the value in €50 steps with a floor', () => {
    assert.equal(tradeInValue(currentOwnership(firstPurchase())).valueEur, 17550);
    assert.deepEqual(tradeInValue(usedCar), {
      price: 19500, km: 716, dealerDeduction: 1950, mileageDeduction: 430,
      calculated: 17120, floor: 4900, valueEur: 17100
    });
    assert.deepEqual(tradeInValue({ ...usedCar, completedLevelIds: [] }), tradeInValue(usedCar));
    assert.deepEqual(tradeInValue({ ...usedCar, completedLevelIds: [route1.id, route2.id] }), tradeInValue(usedCar));
    assert.equal(tradeInValue({ ...usedCar, distanceKm: 730.4 }).valueEur, 17100);
    assert.equal(tradeInValue({ ...usedCar, distanceKm: 810 }).valueEur, 17050);
    assert.equal(tradeInValue({ ...usedCar, purchasePriceEur: 20000 }).valueEur, 17550);
    assert.equal(tradeInValue({ ...usedCar, distanceKm: 50000 }).valueEur, 4900);
  });

  test('the dealer debits a first purchase and records its price, level and opening balance', () => {
    const fresh = migrateCampaignSave();
    const purchase = buyVehicle(fresh, route1, mg4.id);
    assert.equal(fresh.cashEur, 26000);
    assert.equal(fresh.ownedVehicleId, null);
    assert.equal(purchase.cashEur, 6500);
    assert.equal(purchase.ownedVehicleId, mg4.id);
    assert.deepEqual(currentOwnership(purchase), { ...usedCar, distanceKm: 0, completedLevelIds: [] });
    assert.deepEqual(purchase.budgetHistory, [
      { kind: 'opening', deltaEur: 0, balanceEur: 26000 },
      { kind: 'purchase', deltaEur: -19500, balanceEur: 6500, vehicleId: mg4.id, levelOrder: 1 }
    ]);
  });

  test('an exchange credits the quoted rest value, debits the new car and preserves earlier ownership', () => {
    const save = secondLevel();
    const exchange = buyVehicle(save, route2, modelS.id);
    assert.ok(save.cashEur < modelS.priceEur);
    assert.equal(save.cashEur, 12800);
    assert.equal(save.ownedVehicleId, mg4.id);
    assert.equal(exchange.cashEur, 5400);
    assert.equal(exchange.ownedVehicleId, modelS.id);
    assert.deepEqual(exchange.vehicleHistory, [usedCar, {
      vehicleId: modelS.id, purchasePriceEur: 24500, purchasedAtLevel: 2, distanceKm: 0, completedLevelIds: []
    }]);
    assert.deepEqual(exchange.budgetHistory.slice(-2), [
      { kind: 'trade-in', levelOrder: 2, vehicleId: mg4.id, deltaEur: 17100, balanceEur: 29900 },
      { kind: 'purchase', levelOrder: 2, vehicleId: modelS.id, deltaEur: -24500, balanceEur: 5400 }
    ]);
  });

  test('purchase rejects insufficient budget, unlock and level restrictions, invalid IDs and the owned car', () => {
    const save = firstPurchase();
    assert.equal(vehicleOffer(save, route1, modelS).restriction, 'Budget reicht nicht');
    assert.equal(buyVehicle(save, route1, modelS.id), undefined);
    assert.equal(vehicleOffer(save, route2, id3).restriction, 'Freigeschaltet ab Level 2');
    assert.equal(buyVehicle(save, route2, id3.id), undefined);
    const restricted = { ...route1, allowedVehicleIds: [mg4.id, modelS.id] };
    assert.equal(vehicleOffer(secondLevel(), restricted, id3).restriction, 'Für dieses Level gesperrt');
    assert.equal(buyVehicle(secondLevel(), restricted, id3.id), undefined);
    assert.equal(buyVehicle(save, route1, mg4.id), undefined);
    assert.equal(buyVehicle(save, route1, 'missing-car'), undefined);
    assert.equal(save.budgetHistory.length, 2);
  });

  test('a legacy save retains its car, routes, progression and cash and remains loadable after an update', t => {
    const legacy = {
      cashEur: 8725, ownedVehicleId: mg4.id, unlockedLevelOrder: 2,
      completedLevels: { [route1.id]: { bestScore: 710, bestMinutes: 700 } },
      planningStops: { [route1.id]: { [route1.routeOptions[0].id]: { outbound: [] } } }
    };
    const key = 'eroadtrip_campaign_v1';
    const data = new Map([[key, JSON.stringify(legacy)]]);
    const oldStorage = globalThis.localStorage;
    globalThis.localStorage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    t.after(() => { globalThis.localStorage = oldStorage; });

    const save = loadCampaignSave();
    for (const key of Object.keys(legacy)) assert.deepEqual(save[key], legacy[key]);
    assert.deepEqual(currentOwnership(save), { ...usedCar, purchasedAtLevel: null, distanceKm: 0, completedLevelIds: [] });
    assert.deepEqual(save.budgetHistory, [{ kind: 'opening', deltaEur: 0, balanceEur: 8725 }]);
    recordVehicleTrip(save, mg4.id, 716, route1.id);
    saveCampaignState(save);
    assert.deepEqual(currentOwnership(loadCampaignSave()), { ...usedCar, purchasedAtLevel: null });
    data.set(key, '{"cashEur":"broken","ownedVehicleId":"unknown","vehicleHistory":[null],"budgetHistory":[{}]}');
    assert.deepEqual(loadCampaignSave(), migrateCampaignSave());
  });

  test('ownership tracks distance on aborted and finished trips and records each finished level once', () => {
    const save = firstPurchase();
    recordVehicleTrip(save, mg4.id, 400.5);
    recordVehicleTrip(save, mg4.id, 672.4, route1.id);
    recordVehicleTrip(save, mg4.id, 689, route1.id);
    recordVehicleTrip(save, modelS.id, 700, route2.id);
    recordVehicleTrip(save, mg4.id, NaN);
    creditTripPrize(save, route1.order, mg4.id, 6300);
    assert.ok(Math.abs(currentOwnership(save).distanceKm - 1761.9) < 0.001);
    assert.deepEqual(currentOwnership(save).completedLevelIds, [route1.id]);
    assert.deepEqual(save.budgetHistory.at(-1), {
      kind: 'prize', levelOrder: 1, vehicleId: mg4.id, deltaEur: 6300, balanceEur: 12800
    });
  });

  test('the campaign reset opens Level 1 in the dealer with a fresh save', t => {
    const oldStorage = globalThis.localStorage;
    const data = new Map();
    globalThis.localStorage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
    t.after(() => { globalThis.localStorage = oldStorage; });
    const visits = [];
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level: route2, bridge: { runState: {} }, dealerLevel: route2, save: secondLevel(),
      openDealer(levelId) { visits.push(levelId); }
    });
    saveCampaignState(controller.save);
    controller.resetCampaign();
    assert.deepEqual(visits, [route1.id]);
    assert.equal(controller.bridge.runState, null);
    assert.deepEqual(controller.save, migrateCampaignSave());
    assert.deepEqual(loadCampaignSave(), controller.save);
  });

  test('the planner starts only with the owned car and never debits a purchase', t => {
    const oldFrame = window.requestAnimationFrame;
    window.requestAnimationFrame = () => {};
    t.after(() => { window.requestAnimationFrame = oldFrame; });
    const cities = [];
    const save = firstPurchase();
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level: route1, save, bridge: {},
      stageWrapEl: new DomStub(), plannerEl: new DomStub(),
      enterCitySegment: city => cities.push(city)
    });
    controller.plan = createPlayerPlan(route1, modelS.id, save);
    controller.startTrip();
    assert.equal(controller.bridge.runState, undefined);
    controller.plan = createPlayerPlan(route1, mg4.id, save);
    controller.startTrip();
    assert.deepEqual(cities, ['aachen_start']);
    assert.equal(controller.bridge.runState.plan.vehicleId, mg4.id);
    assert.equal(save.cashEur, 6500);
    assert.equal(save.budgetHistory.length, 2);
  });

  test('the dealer shows a single technical list directly above the DC chart and the finances', () => {
    const html = dealerVehicleHtml(modelS, secondLevel(), route2);
    const specs = html.match(/<dl class="dealer-specs">([\s\S]*?)<\/dl>\s*<figure class="dealer-curve">[\s\S]*?<\/figure>\s*<div class="dealer-budget dealer-cash">/);
    assert.ok(specs);
    for (const row of [
      /Akku<\/dt><dd>71,3 kWh · NMC/, /Basisreichweite im Spiel<\/dt><dd>371 km/,
      /Basisverbrauch<\/dt><dd>19\.2 kWh\/100km/, /Ladeleistung<\/dt><dd>DC bis 108 kW · AC 22 kW/,
      /Ladezeit DC 10–80 %<\/dt><dd[^>]*>55 min/, /Vmax<\/dt><dd>225 km\/h/, /Anhängelast<\/dt><dd>0 kg/,
      /Antrieb<\/dt><dd>RWD/, /Komfort<\/dt><dd title="Mehr Komfort bremst den Stressaufbau\.">8\/10/,
      /Supercharging<\/dt><dd>Kostenlos/
    ]) assert.match(specs[1], row);
    assert.doesNotMatch(html, /dealer-details/);
    const modelY = dealerVehicleHtml(getVehicleById('tesla_model_y_lr'), secondLevel(), route2);
    assert.match(modelY, /Antrieb<\/dt><dd>AWD/);
    assert.match(modelY, /Anhängelast<\/dt><dd>1\.600 kg/);
    assert.match(dealerVehicleHtml(getVehicleById('porsche_taycan'), secondLevel(), route2), /Packspannung<\/dt><dd>800 V/);
  });

  test('the trade-in calculation is beside the credit and before the purchase in both layouts', () => {
    const save = secondLevel();
    const desktop = dealerVehicleHtml(modelS, save, route2);
    const mobile = dealerVehicleHtml(modelS, save, route2, false);
    assert.match(desktop, /<details class="dealer-trade" open>/);
    assert.match(mobile, /<details class="dealer-trade">/);
    for (const html of [desktop, mobile]) {
      assert.match(html, /class="dealer-trade-group"[\s\S]*Gutschrift für MG4[\s\S]*\+17\.100 €[\s\S]*<summary>So rechnet der Händler<\/summary>/);
      const calculation = html.match(/<details class="dealer-trade"[^>]*>([\s\S]*?)<\/details>/);
      assert.ok(calculation);
      for (const row of [
        /Neupreis beim Kauf<\/dt><dd>19\.500 €/,
        /Händlerabschlag<\/dt><dd>−1\.950 €/,
        /Für 716 km<\/dt><dd>−430 €/,
        /Restwert \(auf 50 € gerundet\)<\/dt><dd>17\.100 €/
      ]) assert.match(calculation[1], row);
      assert.doesNotMatch(calculation[1], /<dt>Für [^<]*Level/);
      assert.ok(calculation.index + calculation[0].length < html.indexOf('id="dealer-buy"'));
    }
    assert.doesNotMatch(dealerVehicleHtml(mg4, migrateCampaignSave(), route1, false), /dealer-trade|Gutschrift/);
  });

  test('dealer and results show the same trade credit, dealer data and visible lock reason', () => {
    const save = secondLevel();
    const html = dealerVehicleHtml(modelS, save, route2);
    for (const expected of [/Budget/, /12\.800/, /17\.100/, /5\.400/, /Händlerabschlag/,
      /716 km/, /SoC %/, /kW/, /Eintauschen und Model S kaufen/]) {
      assert.match(html, expected);
    }
    assert.doesNotMatch(html, /Sitzplätze/);
    assert.match(dealerVehicleHtml(id3, migrateCampaignSave(), route1), /Freigeschaltet ab Level 2[\s\S]*id="dealer-buy" disabled/);

    const root = new DomStub();
    const opened = [];
    const run = mkRun(route1, mg4.id);
    new ResultsUI(root, { onOpenDealer: levelId => opened.push(levelId) })
      .show({ ...route1, boardId: undefined }, run, evaluateRun(route1, run, true), save);
    assert.match(root.innerHTML, /17\.100/);
    assert.match(root.innerHTML, /Zum Autohändler/);
    root.querySelector('#btn-result-dealer').click();
    assert.deepEqual(opened, [route2.id]);
  });
}

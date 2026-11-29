import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    ERoadtripController, ResultsUI, buyVehicle, createPlayerPlan, creditTripPrize, currentOwnership,
    dealerVehicleHtml, evaluateRun, getVehicleById, loadCampaignSave, migrateCampaignSave,
    recordVehicleTrip, saveCampaignState, tradeInValue, vehicleOffer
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

  test('trade-in deducts from the recorded purchase price and rounds the value in €50 steps with a floor', () => {
    assert.equal(tradeInValue(currentOwnership(firstPurchase())).valueEur, 17550);
    assert.deepEqual(tradeInValue(usedCar), {
      price: 19500, km: 716, levels: 1, dealerDeduction: 1950, mileageDeduction: 430,
      levelDeduction: 975, calculated: 16145, floor: 4900, valueEur: 16150
    });
    assert.equal(tradeInValue({ ...usedCar, distanceKm: 730.4 }).valueEur, 16150);
    assert.equal(tradeInValue({ ...usedCar, distanceKm: 760 }).valueEur, 16100);
    assert.equal(tradeInValue({ ...usedCar, purchasePriceEur: 20000 }).valueEur, 16550);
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
    assert.equal(exchange.cashEur, 4450);
    assert.equal(exchange.ownedVehicleId, modelS.id);
    assert.deepEqual(exchange.vehicleHistory, [usedCar, {
      vehicleId: modelS.id, purchasePriceEur: 24500, purchasedAtLevel: 2, distanceKm: 0, completedLevelIds: []
    }]);
    assert.deepEqual(exchange.budgetHistory.slice(-2), [
      { kind: 'trade-in', levelOrder: 2, vehicleId: mg4.id, deltaEur: 16150, balanceEur: 28950 },
      { kind: 'purchase', levelOrder: 2, vehicleId: modelS.id, deltaEur: -24500, balanceEur: 4450 }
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

  test('ownership tracks distance on aborted and finished trips and ages once per completed level', () => {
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

  test('the trade-in calculation is beside the credit and before the purchase in both layouts', () => {
    const save = secondLevel();
    const desktop = dealerVehicleHtml(modelS, save, route2);
    const mobile = dealerVehicleHtml(modelS, save, route2, false);
    assert.match(desktop, /<details class="dealer-trade" open>/);
    assert.match(mobile, /<details class="dealer-trade">/);
    for (const html of [desktop, mobile]) {
      assert.match(html, /class="dealer-trade-group"[\s\S]*Gutschrift für MG4[\s\S]*\+16\.150 €[\s\S]*<summary>So rechnet der Händler<\/summary>/);
      const calculation = html.match(/<details class="dealer-trade"[^>]*>([\s\S]*?)<\/details>/);
      assert.ok(calculation);
      for (const row of [
        /Neupreis beim Kauf<\/dt><dd>19\.500 €/,
        /Händlerabschlag<\/dt><dd>−1\.950 €/,
        /Für 716 km<\/dt><dd>−430 €/,
        /Für 1 abgeschlossenes Level<\/dt><dd>−975 €/,
        /Restwert \(auf 50 € gerundet\)<\/dt><dd>16\.150 €/
      ]) assert.match(calculation[1], row);
      assert.ok(calculation.index + calculation[0].length < html.indexOf('id="dealer-buy"'));
    }
    assert.doesNotMatch(dealerVehicleHtml(mg4, migrateCampaignSave(), route1, false), /dealer-trade|Gutschrift/);
  });

  test('dealer and results show the same trade credit, dealer data and visible lock reason', () => {
    const save = secondLevel();
    const html = dealerVehicleHtml(modelS, save, route2);
    for (const expected of [/Budget/, /12\.800/, /16\.150/, /4\.450/, /Händlerabschlag/,
      /716 km/, /SoC %/, /kW/, /Eintauschen und Model S kaufen/, /Kostenloses Supercharging/]) {
      assert.match(html, expected);
    }
    assert.doesNotMatch(html, /Sitzplätze/);
    assert.match(dealerVehicleHtml(id3, migrateCampaignSave(), route1), /Freigeschaltet ab Level 2[\s\S]*id="dealer-buy" disabled/);

    const root = new DomStub();
    const opened = [];
    const run = mkRun(route1, mg4.id);
    new ResultsUI(root, { onOpenDealer: levelId => opened.push(levelId) })
      .show({ ...route1, boardId: undefined }, run, evaluateRun(route1, run, true), save);
    assert.match(root.innerHTML, /16\.150/);
    assert.match(root.innerHTML, /Zum Autohändler/);
    root.querySelector('#btn-result-dealer').click();
    assert.deepEqual(opened, [route2.id]);
  });
}

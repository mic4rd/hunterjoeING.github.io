import assert from 'node:assert/strict';
import { createFixtures } from './fixtures.mjs';

export default function register(test, g) {
  const {
    CARAVANS: [kip, eriba, fendt], CROSSINGS, DISTILLERIES, DOUNREAY_CHARGER, HOLIDAY_DAYS, PACK_ITEMS, SCOTLAND_LEVEL_ID,
    TOUR_HOME_DEADLINE, VEHICLES, approachDelay, asLevelLeg, bufferMinutes, checkWeight, comboStatus, completeScotlandPreview,
    createDefaultPlan, createScotlandPlan, criticalTrailerAngle, crossingMorning, crossingProbability, crossingSignal,
    driveModeProfile, forecastTourRoad, getActiveRouteLegs, getDistillery, getEdgeById, getLevelById, getVehicleById,
    hasDriveModes, isDistilleryOpen, modeConsumption, nightRecovery, overloadPct, packComfort, packingTotals,
    petTreatmentValid, readScotlandScores, renderRoadModes, resolveArrival, scotlandDays, scoreScotlandTour, simulateScotland,
    stepTrailerAngle, submitRun, tourBudgetLeft, tourRandom, tourWeekday, towingConsumption, towingRangeKm,
    trailerOffTrackM, visitStatus, weightFine
  } = g;
  const level = getLevelById(SCOTLAND_LEVEL_ID);
  const mg = getVehicleById('mg4_standard');
  const model3 = getVehicleById('tesla_model_3_highland');
  const modelY = getVehicleById('tesla_model_y_lr');
  const motorway = { roadType: 'motorway', country: 'UK' };
  const land = { roadType: 'single_carriageway', country: 'UK' };
  const { near, mkRun } = createFixtures(g);

  test('Scotland: the nine-car towing matrix has exactly two empty-only exceptions', () => {
    const expected = [
      ['empty', null, null], [null, null, null], [190, 190, null], [190, 'empty', null],
      [190, 290, 159], [190, 290, 59], [190, 290, 159], [190, 290, 259], [null, null, null]
    ];
    assert.equal(VEHICLES.length, 9);
    assert.deepEqual(g.CARAVANS.map(c => [c.massReadyKg, c.maxMassKg, c.rentPerDayEur * HOLIDAY_DAYS]),
      [[560, 750, 840], [1010, 1300, 1260], [1441, 1700, 1750]]);
    for (const [i, vehicle] of VEHICLES.entries()) {
      for (const [j, caravan] of g.CARAVANS.entries()) {
        const combo = comboStatus(vehicle, caravan);
        const value = expected[i][j];
        const description = vehicle.name + ' + ' + caravan.name;
        if (value === 'empty') {
          assert.equal(combo.status, 'emptyOnly', description);
          assert.equal(combo.payloadKg, 0, description);
        } else if (value === null) {
          assert.equal(combo.status, 'blocked', description);
        } else {
          assert.ok(combo.status === 'ok' || combo.status === 'tight', description);
          assert.equal(combo.payloadKg, value, description);
        }
      }
    }
    assert.equal(comboStatus(getVehicleById('xpeng_g6_lr'), fendt).status, 'tight');
    assert.equal(comboStatus(getVehicleById('vw_id3_pro'), eriba).trainMassKg, 3320);
    assert.equal(comboStatus(modelY, eriba).trainMassKg, 3817);
    assert.equal(comboStatus({ ...modelY, towingCapacityKg: fendt.massReadyKg + 49 }, fendt).status, 'blocked');
    assert.equal(comboStatus({ ...modelY, towingCapacityKg: fendt.massReadyKg + 50 }, fendt).status, 'tight');
  });

  test('Scotland: packing, morning stress and recovery use the intended comfort and car capacities', () => {
    assert.equal(packComfort(modelY, eriba, 120), 0.8);
    assert.equal(packComfort(modelY, eriba, 150), 1);
    assert.equal(packComfort(mg, kip, 120), 0.4);
    assert.equal(packComfort(model3, eriba, 100), 0.4);
    assert.equal(g.EMPTY_ONLY_MORNING_STRESS, 1);
    near(nightRecovery(80, eriba, 0.8, true), 44.8);
    near(nightRecovery(80, eriba, 0.8, false), 48.8);
    for (const [vehicle, caravan, carKg, overweight, combined] of [
      [mg, kip, 80, 60, 2833], [model3, eriba, 100, 10, 3489]
    ]) {
      const match = comboStatus(vehicle, caravan);
      assert.equal(match.carLuggageMaxKg, carKg);
      assert.equal(match.realOverweightEmptyKg, overweight);
      assert.equal(match.trainMassKg, combined);
      const plan = createScotlandPlan(vehicle, caravan);
      const packing = packingTotals(vehicle, caravan, plan.itemLocations);
      assert.ok(packing.carKg > 0 && packing.carKg <= carKg);
      assert.equal(packing.trailerKg, 0);
      assert.equal(packing.comfort, 0.4);
      plan.itemLocations = Object.fromEntries(PACK_ITEMS.map(item => [item.id, 'car']));
      assert.throws(() => simulateScotland(level, plan), /Gepäck im Auto/);
    }
  });

  test('Scotland: overload fines, cargo prohibition and three check chances', () => {
    for (const [kg, pct, eur, gbp] of [[0, 0, 0, 0], [25, 5, 0, 0], [50, 10, 10, 100], [100, 20, 35, 300]]) {
      const percent = overloadPct(mg, kip, kg);
      assert.equal(percent, pct);
      assert.equal(weightFine('DE', percent).amount, eur);
      assert.equal(weightFine('UK', percent).amount, gbp);
      assert.equal(overloadPct(model3, eriba, kg * 2), pct);
    }
    assert.equal(weightFine('DE', 10.1).amount, 30);
    assert.equal(weightFine('DE', 20.1).amount, 95);
    assert.equal(weightFine('DE', 29.9).amount, 140);
    assert.equal(weightFine('DE', 30).amount, 235);
    assert.equal(weightFine('UK', 30).court, true);
    for (const [point, chance] of Object.entries(g.WEIGHT_CHECK_CHANCE)) {
      assert.equal(checkWeight(point, 0, () => 0), null);
      assert.equal(checkWeight(point, 10, () => chance), null);
      const check = checkWeight(point, 5, () => chance - 0.0001);
      assert.equal(check.prohibition, true);
      assert.equal(check.delayMinutes, 90);
      assert.equal(check.stress, 15);
      assert.equal(check.fine.amount, 0);
    }
    const sample = seed => {
      const random = tourRandom(seed);
      return Array.from({ length: 300 }, () => checkWeight('northShields', 10, random));
    };
    assert.deepEqual(sample(42), sample(42));
    assert.notDeepEqual(sample(42), sample(43));
  });

  test('Scotland: the measured calibration, wind shadow, range and two empty rigs match the plan', () => {
    near(towingConsumption(modelY, eriba, 150, 100), 27.5, 0.3);
    const calm = modeConsumption(modelY, eriba, 150, motorway, 'calm');
    const withoutDraft = towingConsumption(modelY, eriba, 150, 88);
    near(1 - calm / withoutDraft, 0.08, 0.01);
    near(calm, 21.8, 0.1);
    near(modeConsumption(modelY, eriba, 150, motorway, 'fast'), 28.9, 0.1);
    near(towingRangeKm(modelY, calm), 241, 1);
    for (const [vehicle, caravan, expected] of [
      [mg, kip, [20.7, 28.1, 16.3, 22.7]],
      [model3, eriba, [19.9, 26.7, 16.0, 21.8]]
    ]) {
      [motorway, land].flatMap(road => ['calm', 'fast'].map(mode => modeConsumption(vehicle, caravan, 0, road, mode)))
        .forEach((value, i) => near(value, expected[i], 0.2));
    }
    assert.ok(towingConsumption(modelY, eriba, 150, 100, { headwindKmh: 10, weather: 'rain' }) > 30);
  });

  test('Scotland: both drive modes obey the country, mass threshold, road and camera tables', () => {
    for (const [country, mass, speed, limit, chance, fine] of [
      ['UK', 4200, 100, 96, 0.02, 100], ['NL', 2800, 95, 90, 0.03, 43],
      ['BE', 3501, 95, 90, 0.03, 68.67], ['FR', 3501, 95, 90, 0.02, 68],
      ['BE', 3500, 115, 120, 0, undefined], ['FR', 3500, 115, 130, 0, undefined],
      ['DE', 4200, 107, 100, 0.02, 30]
    ]) {
      const context = { ...motorway, country };
      const fast = driveModeProfile(context, 'fast', mass);
      const calm = driveModeProfile(context, 'calm', mass);
      assert.deepEqual([fast.speedKmh, fast.limitKmh, fast.cameraChance, fast.fine?.amount], [speed, limit, chance, fine]);
      assert.ok(fast.speedKmh <= 115 && fast.speedKmh - fast.limitKmh <= 7);
      assert.equal(calm.speedKmh, 88);
      assert.equal(calm.fine, null);
      assert.equal(calm.cameraChance, 0);
    }
    for (const [road, speed, chance] of [[land, 64, 0.02], [{ ...land, a9Section: true }, 80, 0.04]]) {
      assert.equal(driveModeProfile(road, 'calm', 3817).speedKmh, speed);
      assert.deepEqual(driveModeProfile(road, 'fast', 3817),
        { speedKmh: 85, limitKmh: 80, cameraChance: chance, fine: { amount: 100, currency: 'GBP' } });
    }
    for (const [vehicle, caravan] of [[mg, kip], [model3, eriba]]) {
      for (const country of ['BE', 'FR']) {
        const fast = driveModeProfile({ ...motorway, country }, 'fast', comboStatus(vehicle, caravan).trainMassKg);
        assert.equal(fast.speedKmh, 115);
        assert.equal(fast.cameraChance, 0);
        assert.equal(fast.fine, null);
      }
    }
    const single = { roadType: 'single_track', country: 'UK' };
    assert.equal(hasDriveModes(single), false);
    assert.equal(driveModeProfile(single, 'fast', 3817).speedKmh, 45);
  });

  test('Scotland: speed-camera events are seeded, apply to fast legs and affect the travel ledger', () => {
    const plan = createScotlandPlan(modelY);
    const id = 'l4_bocholtz_ijmuiden';
    plan.driveModes[id] = 'fast';
    const seeded = Array.from({ length: 200 }, (_, seed) => (seed * 2654435761) >>> 0);
    const caught = seeded.find(seed => simulateScotland(level, plan, seed).days[0].legs.some(leg => leg.fine));
    assert.notEqual(caught, undefined);
    const run = simulateScotland(level, plan, caught);
    assert.deepEqual(run, simulateScotland(level, plan, caught));
    assert.deepEqual(run.days[0].legs.find(leg => leg.leg.id === id).fine, { amount: 43, currency: 'EUR' });
    const calm = simulateScotland(level, createScotlandPlan(modelY), caught);
    assert.ok(calm.days.every(day => day.legs.every(leg => !leg.fine)));
    assert.ok(run.ledger.travelEur > calm.ledger.travelEur);
    assert.equal(g.CAMERA_STRESS, 6);
  });

  test('Scotland: ferry cutoffs and shuttle flex boundaries use local terminal time', () => {
    const random = () => 0.5;
    for (const [spec, close] of [[CROSSINGS.dfds_ijm_ncl, 1005], [CROSSINGS.dfds_ncl_ijm, 975]]) {
      assert.equal(bufferMinutes(spec, close - 1), 1);
      assert.equal(bufferMinutes(spec, close + 1), -1);
      assert.equal(resolveArrival(spec, close - 1, random).status, 'booked');
      assert.equal(resolveArrival(spec, close, random).status, 'booked');
      const late = resolveArrival(spec, close + 1, random);
      assert.deepEqual([late.status, late.lostDays, late.addedCostEur, late.stress], ['missed-ferry', 1, 1095, 25]);
      assert.equal(late.actualDeparture, spec.departureLocal + 1440);
    }
    const spec = CROSSINGS.leshuttle_fr_uk;
    assert.equal(resolveArrival(spec, spec.departureLocal - 61, random).status, 'booked');
    for (const offset of [-59, 0, 59]) {
      const flex = resolveArrival(spec, spec.departureLocal + offset, random);
      assert.deepEqual([flex.status, flex.addedCostEur, flex.stress], ['flex', 0, 3]);
    }
    const expired = resolveArrival(spec, spec.departureLocal + 60, random);
    assert.equal(expired.status, 'expired');
    assert.equal(expired.stress, 10);
    near(expired.addedCostEur, 325 * g.GBP_TO_EUR);
  });

  test('Scotland: seeded crossing forecasts reproduce the buffer table to one percentage point', () => {
    const ferry = CROSSINGS.dfds_ijm_ncl;
    const tunnel = CROSSINGS.leshuttle_fr_uk;
    for (const [buffer, late, signal] of [[30, 0.41, 'red'], [60, 0.14, 'red'], [90, 0.05, 'yellow'],
      [120, 0.03, 'green'], [180, 0.004, 'green']]) {
      const expected = crossingProbability(ferry, buffer, 42);
      const byShuttle = crossingProbability(tunnel, buffer, 42);
      near(expected.late, late, 0.01);
      near(byShuttle.flex, late, 0.01);
      assert.equal(byShuttle.late, expected.late);
      assert.equal(crossingSignal(buffer), signal);
      assert.ok(byShuttle.expired < 0.01);
    }
    assert.equal(crossingSignal(89), 'red');
    assert.equal(crossingSignal(119), 'yellow');
    assert.deepEqual(crossingProbability(ferry, 60, 42), crossingProbability(ferry, 60, 42));
    const a = tourRandom(42), b = tourRandom(42);
    assert.deepEqual(Array.from({ length: 100 }, () => approachDelay(a)), Array.from({ length: 100 }, () => approachDelay(b)));
  });

  test('Scotland: the June weekdays, last tours, Speyside, Dalmore and unavailable Clynelish are enforced', () => {
    assert.deepEqual([0, 1, 2, 6, 8, 13].map(tourWeekday), [6, 0, 1, 5, 0, 5]);
    for (const id of ['old_pulteney', 'wolfburn']) {
      const distillery = getDistillery(id);
      assert.ok(isDistilleryOpen(distillery, 0));
      assert.equal(isDistilleryOpen(distillery, 1), false);
    }
    assert.equal(isDistilleryOpen(getDistillery('auchentoshan'), 2), false);
    assert.equal(isDistilleryOpen(getDistillery('clynelish'), 4), false);
    assert.equal(DISTILLERIES.filter(d => d.visitorCentre).length, 21);
    const dalmore = getDistillery('dalmore');
    assert.deepEqual([dalmore.feeGbp, dalmore.tourMinutes, dalmore.scoreBonus, dalmore.privateTour], [250, 180, 30, true]);
    assert.equal(visitStatus(dalmore, 4, 960, 500), 'visited');
    assert.equal(visitStatus(dalmore, 4, 961, 500), 'late');
    assert.equal(visitStatus(dalmore, 4, 960, 499), 'budget');
    assert.deepEqual(scotlandDays({ ...createScotlandPlan(modelY), speyside: true })[3].distilleryIds,
      ['glenfiddich', 'glenlivet', 'cardhu', 'strathisla', 'glen_grant']);
    assert.equal(petTreatmentValid(0, 24 * 60 - 1), false);
    assert.equal(petTreatmentValid(0, 24 * 60), true);
    assert.equal(petTreatmentValid(0, 120 * 60), true);
    assert.equal(petTreatmentValid(0, 120 * 60 + 1), false);
  });

  test('Scotland: all four crossing pairs compose a continuous mapped 14-day route', () => {
    for (const outbound of ['dfds', 'leshuttle']) for (const inbound of ['dfds', 'leshuttle']) {
      const plan = { ...createScotlandPlan(modelY), outbound, inbound };
      plan.days[0].departureMinute = crossingMorning(outbound, false);
      plan.days[inbound === 'dfds' ? 12 : 13].departureMinute = crossingMorning(inbound, true);
      const calendar = scotlandDays(plan);
      const legs = calendar.flatMap(day => day.legs);
      assert.equal(calendar.length, 14);
      assert.equal(legs[0].from, 'aachen');
      assert.equal(legs[legs.length - 1].to, 'aachen');
      assert.ok(legs.every((leg, index) => !index || leg.from === legs[index - 1].to));
      const crossings = legs.filter(leg => leg.crossingId);
      assert.deepEqual(crossings.map(leg => leg.crossingId.split('_')[0]), [outbound, inbound]);
      assert.ok(crossings.every(leg => !leg.distanceKm && !leg.sites.length && asLevelLeg(leg).fixedMinutes > 0));
      assert.ok(legs.filter(leg => leg.country === 'UK' && !leg.crossingId).every(leg => asLevelLeg(leg).drivesOnLeft));
      assert.ok(legs.filter(leg => leg.country !== 'UK').every(leg => !asLevelLeg(leg).drivesOnLeft));
      const legacy = createDefaultPlan(level, plan.vehicleId);
      const mapped = getActiveRouteLegs(level, { ...legacy, scotland: plan });
      assert.deepEqual(mapped, legs.map(asLevelLeg));
      assert.ok(mapped.every(leg => getEdgeById(leg.edgeId).id === leg.edgeId));
      assert.ok(simulateScotland(level, plan).homeMinute < 14 * 1440);
    }
  });

  test('Scotland: no road stage follows a visit that day; Dounreay charges for free', () => {
    const plan = createScotlandPlan(modelY);
    const result = simulateScotland(level, plan);
    const day = result.days[6];
    assert.equal(day.visit.distillery.id, 'wolfburn');
    assert.equal(day.visit.status, 'visited');
    assert.equal(day.legs[day.legs.length - 1].leg.to, 'thurso');
    const next = result.days[7];
    assert.equal(next.legs[0].leg.from, 'thurso');
    assert.equal(DOUNREAY_CHARGER.fictional, true);
    const charge = next.legs.flatMap(leg => leg.road?.charges ?? []).find(item => item.legend);
    assert.equal(charge.costEur, 0);
    assert.match(charge.legend, /60ern/);
    assert.ok(charge.kwh > 0);
    assert.equal(result.visits.length, 10);
    assert.equal(result.days.filter(day => day.visit?.status === 'visited').length, result.visits.length);
    assert.equal(result.days[2].night.label, 'Wohnwagen · Stellplatz mit Strom');
    assert.ok(result.days[2].night.kwh > 0);
    plan.days[2].powered = false;
    assert.equal(simulateScotland(level, plan).days[2].night.kwh, 0);

    const ferry = createScotlandPlan(modelY);
    ferry.days[0].departureMinute = 15 * 60;
    const missed = simulateScotland(level, ferry, 42);
    assert.equal(missed.days[0].legs.find(leg => leg.crossing).crossing.status, 'missed-ferry');
    assert.equal(missed.days[1].calendarIndex, 2);
    assert.equal(missed.days[1].visit.status, 'lost');
  });

  test('Scotland: the combined coastal stage can yield the eleventh stamp', () => {
    const plan = createScotlandPlan(modelY);
    plan.longCoastDay = true;
    plan.days[7].departureMinute = 4 * 60 + 30;
    plan.days[7].distilleryId = 'talisker';
    plan.days[9].distilleryId = 'raasay';
    plan.driveModes.l4_ullapool_torridon = 'fast';
    const result = simulateScotland(level, plan);
    assert.equal(result.days[7].visit.status, 'visited');
    assert.equal(result.days[9].visit.status, 'visited');
    assert.equal(result.visits.length, 11);
    assert.equal(result.score.values.whisky, 100);
  });

  test('Scotland: scoring weights, budget isolation, rent and Dalmore bonus', () => {
    const dalmore = getDistillery('dalmore');
    const ledger = { travelEur: 2200, visitsEur: 40, extrasEur: 50 };
    const inputs = { visits: [], homeMinute: TOUR_HOME_DEADLINE, ledger, benchmarkEur: 2400, stress: 40,
      peakStress: 50, damagePoints: 0, energyKwh: 500, benchmarkKwh: 500, decisionPoints: 0 };
    const score = scoreScotlandTour(inputs);
    assert.deepEqual(score.weights, { whisky: 0.30, stress: 0.20, cost: 0.20, efficiency: 0.10, time: 0.10, decisions: 0.10 });
    near(Object.values(score.weights).reduce((sum, value) => sum + value, 0), 1);
    const extras = { ...ledger, visitsEur: 500, extrasEur: 100 };
    assert.equal(scoreScotlandTour({ ...inputs, ledger: extras }).values.cost, score.values.cost);
    assert.ok(tourBudgetLeft(4000, extras) < tourBudgetLeft(4000, ledger));
    const pricier = { ...ledger, travelEur: ledger.travelEur + fendt.rentPerDayEur * HOLIDAY_DAYS };
    assert.ok(scoreScotlandTour({ ...inputs, ledger: pricier }).values.cost < score.values.cost);
    assert.equal(scoreScotlandTour({ ...inputs, homeMinute: TOUR_HOME_DEADLINE + 60 }).values.time, 90);
    const privateVisit = scoreScotlandTour({ ...inputs, visits: [dalmore] });
    const publicVisit = scoreScotlandTour({ ...inputs, visits: [getDistillery('balblair')] });
    assert.equal(privateVisit.total, publicVisit.total + 30);
    near(privateVisit.values.whisky, 100 / 11);
    assert.equal(privateVisit.dalmoreBonus, 30);
    const capped = scoreScotlandTour({ ...inputs, stress: 0, peakStress: 0, energyKwh: 0, decisionPoints: 100,
      visits: [dalmore, ...DISTILLERIES.filter(d => d.id !== 'dalmore').slice(0, 10)], ledger: { ...ledger, travelEur: 0 } });
    assert.equal(capped.total, 1000);
  });

  test('Scotland: trailer articulation, steering recovery limit and swept path match the model', () => {
    const angle = 30 * Math.PI / 180;
    for (const [caravan, limit, offTrack] of [[kip, 51, 0.46], [eriba, 69, 0.92], [fendt, 70, 1.65]]) {
      const distance = caravan.hitchToAxleM;
      assert.ok(stepTrailerAngle(angle, 0, 2, distance, 1.15, 15) < 0.01);
      assert.ok(stepTrailerAngle(angle, 0, -2, distance, 1.15, 0.5) > angle);
      near(criticalTrailerAngle(distance) * 180 / Math.PI, limit, 2);
      near(trailerOffTrackM(8, distance), offTrack, 0.05);
    }
    near(criticalTrailerAngle(fendt.hitchToAxleM) * 180 / Math.PI, 70);
  });

  test('Scotland: fixed-duration crossings carry no road energy and Single-Track has no mode UI', () => {
    const plan = createScotlandPlan(modelY);
    const result = simulateScotland(level, plan);
    const road = result.days[0].legs.find(leg => leg.comparison);
    assert.match(renderRoadModes(road), /Hinter Lkw bleiben.*Schnellstmöglich/s);
    assert.match(renderRoadModes(road), /Ankunft.*Ladestopps/s);
    assert.equal(renderRoadModes(result.days[7].legs.find(leg => leg.leg.roadType === 'single_track')), '');
    const crossing = result.days[0].legs.find(leg => leg.crossing);
    assert.equal(crossing.road, undefined);
    assert.equal(crossing.crossing.spec.fixedMinutes, 1005);
    assert.equal(crossing.crossing.plannedArrival - crossing.crossing.actualArrival, 0);
    const single = result.days[7].legs.find(leg => leg.leg.roadType === 'single_track').leg;
    const roadForecast = forecastTourRoad({ vehicle: modelY, caravan: eriba, loadKg: 150, socPct: 80,
      dogMinutes: 0, leg: single, mode: 'fast' });
    assert.equal(roadForecast.cameraChance, 0);
  });

  test('Scotland: completion saves to localStorage only and skips score POST even on the live host', async () => {
    const record = new Map();
    const storage = { getItem: key => record.get(key), setItem: (key, value) => record.set(key, value) };
    const calls = [];
    const fetch = globalThis.fetch;
    const api = window.ArcadeScores;
    globalThis.fetch = (...args) => { calls.push(args); return Promise.reject(new Error('Unexpected request')); };
    window.ArcadeScores = { record: (...args) => calls.push(args), fetchLeaderboard: (...args) => calls.push(args) };
    try {
      const plan = createScotlandPlan(modelY);
      const completed = completeScotlandPreview(level, plan, 123, storage);
      assert.equal(readScotlandScores(storage)[0].score, completed.result.score.total);
      assert.equal(readScotlandScores(storage)[0].vehicle, modelY.shortName);
      assert.equal(record.size, 1);
      completeScotlandPreview(level, plan, 333);
      assert.equal(readScotlandScores(storage).length, 1);
      assert.equal(level.boardId, undefined);
      assert.equal(level.playable, false);
      const run = { ...mkRun(level), leaderboardRunId: 'scotland-should-never-post' };
      const evaluation = g.evaluateRun(level, run, true);
      assert.deepEqual(await submitRun(level, run, evaluation, { hostname: 'hunterjoeing.github.io', search: '' }, window.ArcadeScores),
        { ok: false, dryRun: false });
      assert.deepEqual(calls, []);
    } finally {
      globalThis.fetch = fetch;
      window.ArcadeScores = api;
    }
  });

  test('Scotland: existing standard scores and the Level 7 ferry-configuration snapshot are unchanged', () => {
    const scores = g.LEVELS.slice(0, 3).map(legacy => g.evaluateRun(legacy, {
      ...mkRun(legacy), elapsedMinutes: legacy.targetArrivalMinutes, distanceDrivenKm: 650,
      energyUsedKwh: 120, chargingCostEur: 60
    }, true).totalScore);
    assert.deepEqual(scores, [866, 905, 912]);
    const level7 = g.LEVELS[6];
    assert.equal(level7.ferryDeadlineMinutes, 420);
    assert.equal(level7.departureTimeHour, 4.5);
    assert.ok(level7.routeOptions.some(route => route.legs.some(leg => leg.citySegmentAtEnd === 'ferry_denmark')));
    assert.equal(level7.tour, undefined);
  });
}

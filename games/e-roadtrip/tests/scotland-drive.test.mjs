import assert from 'node:assert/strict';

export default function register(test, g) {
  const level = g.getLevelById(g.SCOTLAND_LEVEL_ID);
  const [kip, eriba, fendt] = g.CARAVANS;
  const car = g.getVehicleById('tesla_model_y_lr');
  const plan = () => g.createScotlandPlan(car);
  const storage = () => {
    const map = new Map();
    return { setItem: (k, v) => map.set(k, v), getItem: k => map.get(k) ?? null, removeItem: k => map.delete(k) };
  };
  const runUntil = (session, condition = () => false) => {
    for (let i = 0; session.step && !condition(session.step); i++) {
      assert.ok(i < 250, 'trip should always make progress');
      session.advance();
    }
    return session.step;
  };
  const rigAt = (kind, van = eriba) => new g.TrailerRig(kind, van);

  test('Tour drive: rig dynamics use real caravan geometry, reverse cap and yaw limit', () => {
    for (const [van, critical, swept] of [[kip, 51, .46], [eriba, 69, .92], [fendt, 70, 1.65]]) {
      const angle = Math.PI / 6;
      let forward = { x: 0, y: 0, yaw: 0, angle, speed: 0 }, reverse = forward;
      for (let i = 0; i < 300; i++) {
        forward = g.driveRig(forward, van, 'pitch', 1, 0, .02);
        reverse = g.driveRig(reverse, van, 'pitch', -1, 0, .02);
        assert.ok(reverse.speed >= -46);
        assert.ok(Math.abs(g.driveRig(forward, van, 'pitch', 1, 1, .02).yaw) <= .028001);
      }
      assert.ok(forward.angle < .001);
      assert.equal(reverse.angle, g.JACKKNIFE_RAD);
      assert.ok(Math.abs(g.criticalTrailerAngle(van.hitchToAxleM) / g.DEG - critical) <= 2);
      assert.ok(Math.abs(g.trailerOffTrackM(8, van.hitchToAxleM) - swept) <= .05);
    }
  });

  test('Tour drive: jackknife stops, debits once, requires pulling forward', () => {
    const rig = rigAt('pitch', kip);
    for (let i = 0; i < 100; i++) rig.step(.03, -1, 1);
    assert.equal(rig.locked, true);
    assert.equal(rig.pose.speed, 0);
    assert.equal(rig.log.eur, 150);
    assert.equal(rig.log.stress, 8);
    for (let i = 0; i < 15; i++) rig.step(.03, 1, 0);
    assert.equal(rig.locked, false);
  });

  test('Tour drive: deck gap, direction, coupled tolerance and no reverse in LeShuttle', () => {
    for (const gap of [.5, .75, 1]) assert.equal(g.deckStop(gap, 0), true);
    assert.ok(!g.deckStop(.49, 0) && !g.deckStop(1.01, 0) && !g.deckStop(.8, 7));
    for (const van of g.CARAVANS) {
      const rig = rigAt('shuttle', van);
      rig.step(.5, -1, -1);
      assert.equal(rig.pose.speed, 0);
      for (let i = 0; i < 300; i++) rig.step(.03, 1, 0);
      assert.ok(rig.done && !rig.log.contact);
      const deck = rigAt('deck', van);
      for (let i = 0; i < 200; i++) deck.step(.025, deck.pose.y > -77 ? 1 : 0, 0);
      assert.ok(deck.done && !deck.log.contact);
      const hitch = rigAt('couple', van);
      const at = { ...hitch.pose, y: -11.5 };
      assert.ok(g.reachedTarget(hitch.yard, at, van, -1));
      for (const wrong of [{ x: 7 }, { yaw: .18 }, { speed: -9 }])
        assert.equal(g.reachedTarget(hitch.yard, { ...at, ...wrong }, van, -1), false);
    }
  });

  test('Tour drive: parking needs the whole trailer inside, a stop and the correct direction', () => {
    for (const van of g.CARAVANS) for (const kind of ['pitch', 'hedge', 'through', 'visitor', 'charger']) {
      const rig = rigAt(kind, van);
      const dir = rig.yard.reverse ? -1 : 1;
      const at = { ...rig.pose, x: 0, y: rig.yard.target.y + 47 - 11.5 - (van.lengthM + 1) * 5 };
      assert.ok(g.reachedTarget(rig.yard, at, van, dir));
      assert.ok(!g.reachedTarget(rig.yard, at, van, -dir));
      for (const wrong of [{ x: 32 }, { angle: .35 }, { speed: -12 }])
        assert.equal(g.reachedTarget(rig.yard, { ...at, ...wrong }, van, dir), false);
    }
    const rig = rigAt('hedge');
    rig.pose.x = 24;
    for (let i = 0; i < 200; i++) rig.step(.02, -1, 0);
    assert.ok(rig.log.contact && !rig.done);
    assert.equal(rig.log.eur, 300);
  });

  test('Tour drive: left passing place clears oncoming traffic only after the rig stops', () => {
    for (const van of g.CARAVANS) {
      const rig = rigAt('passing', van);
      for (let i = 0; i < 115; i++) rig.step(.04, rig.pose.y > -20 ? 1 : 0, i === 17 || i === 18 ? -1 : 0);
      assert.equal(rig.done, false);
      for (let i = 0; i < 100; i++) rig.step(.04, 0, 0);
      assert.ok(rig.done && !rig.log.contact);
      const back = rigAt('backtrack', van);
      assert.equal(back.pose.y, -600);
      const at = { ...back.pose, x: -34, y: -35 };
      assert.equal(g.reachedTarget(back.yard, at, van, 1), false);
      assert.equal(g.reachedTarget(back.yard, at, van, -1), true);
      assert.equal(g.reachedTarget(back.yard, { ...at, x: 0 }, van, -1), false);
      const wait = rigAt('wait', van);
      for (let i = 0; i < 220; i++) wait.step(.04, wait.pose.y > -20 ? 1 : 0, 0);
      assert.ok(wait.done);
    }
  });

  test('Tour drive: praise, extra moves, guidance, impact thresholds and rental excess', () => {
    const grade = (props, paid = 0) => g.gradeManoeuvre({ ...g.manoeuvreLog(), moves: 3, ...props }, eriba, paid, 'pitch');
    assert.equal(grade({}).stress, -4);
    assert.match(grade({}).label, /Frau/);
    for (const props of [{ assisted: true }, { guided: true }, { moves: 4 }, { contact: true }])
      assert.equal(grade(props).clean, false);
    assert.equal(grade({ moves: 7 }).stress, 2);
    for (const [v, cost, stress] of [[14, 0, 0], [15, 80, 3], [35, 300, 6], [70, 700, 10]]) {
      const log = g.manoeuvreLog();
      g.impact(log, 'trailer', -v);
      assert.equal(log.eur, cost);
      assert.equal(log.stress, stress);
    }
    assert.equal(grade({ eur: 700 }, 850).eur, 150);
    const rig = rigAt('pitch');
    rig.guide(); rig.guide(); rig.inspect();
    g.impact(rig.log, 'trailer', 35);
    assert.equal(rig.log.extraSeconds, 80);
    assert.equal(rig.log.stress, 3);
  });

  test('Tour drive: switching mid-leg accounts for travelled km, energy, speed cap and live check-in', () => {
    const config = g.createScotlandPlan(car, kip);
    config.outbound = 'leshuttle';
    config.days[0].departureMinute = 540;
    const trip = new g.TourSession(level, config, 1207);
    const start = trip.step;
    assert.equal(start.forecast.speedKmh, 88);
    trip.advance({ km: 4, mode: 'fast' });
    assert.equal(trip.step.km, 4);
    assert.equal(trip.step.forecast.speedKmh, 107);
    assert.ok(Math.abs(trip.step.soc - (start.soc - 4 * start.forecast.consumption / car.batteryKwh)) < 1e-7);
    assert.ok(trip.step.time + trip.step.forecast.driveMinutes < start.time + start.forecast.driveMinutes);
    // Charging can consume the entire time saving on the approach.
    assert.notEqual(trip.step.checkIn.eta, start.checkIn.eta);
    for (const country of ['BE', 'FR']) {
      runUntil(trip, step => step.leg?.country === country);
      trip.advance({ km: 0, mode: 'fast' });
      assert.equal(trip.step.forecast.speedKmh, 115);
      assert.equal(trip.step.forecast.cameraChance, 0);
    }
    runUntil(trip, s => s.leg?.roadType === 'single_track');
    assert.equal(trip.step.comparison, undefined);
    assert.equal(trip.step.forecast.speedKmh, 45);
  });

  test('Tour drive: every crossing combination plays 14 days with reloads, local-only results and no driving after visits', () => {
    const calls = [], previous = globalThis.fetch;
    globalThis.fetch = (...args) => { calls.push(args); throw new Error('Unexpected fetch'); };
    try {
      for (const outbound of ['dfds', 'leshuttle']) for (const inbound of ['dfds', 'leshuttle']) {
        const config = { ...plan(), outbound, inbound };
        config.days[0].departureMinute = g.crossingMorning(outbound, false);
        config.days[inbound === 'dfds' ? 12 : 13].departureMinute = g.crossingMorning(inbound, true);
        const db = storage();
        let trip = new g.TourSession(level, config, 1207, db);
        const days = new Set(), visits = new Set(), crossings = [];
        let legend = false;
        for (let i = 0; trip.step; i++) {
          assert.ok(i < 250);
          const s = trip.step;
          days.add(s.day);
          if (s.type === 'drive') assert.ok(!visits.has(s.day) && s.forecast.speedKmh <= 115);
          if (s.type === 'crossing') crossings.push(s.crossing.spec.id.split('_')[0]);
          if (s.type === 'visit' && s.visit.status === 'visited') visits.add(s.day);
          if (s.charge?.legend) { assert.equal(s.charge.costEur, 0); legend = true; }
          trip.advance();
          if (s.type === 'night') {
            const restored = g.TourSession.restore(level, db);
            assert.deepEqual(restored.step, trip.step);
            trip = restored;
          }
        }
        assert.equal(legend, true);
        assert.equal(days.size, 14);
        assert.deepEqual(crossings, [outbound, inbound]);
        assert.equal(trip.result.visits.length, visits.size);
        assert.equal(trip.result.days.length, 14);
        assert.equal(db.getItem(g.TOUR_SAVE_KEY), null);
        g.saveTourResult(config, trip.result, db);
        assert.equal(g.readScotlandScores(db)[0].score, trip.result.score.total);
      }
      assert.deepEqual(calls, []);
    } finally { globalThis.fetch = previous; }
  });

  test('Tour drive: missed DFDS, Calais diversion, flex and expired shuttle are distinct live outcomes', () => {
    const depart = (outbound, minute) => {
      const config = plan();
      config.outbound = outbound;
      config.days[0].departureMinute = minute;
      const trip = new g.TourSession(level, config, 1207);
      runUntil(trip, s => s.type === 'crossing');
      return trip;
    };
    const ferry = depart('dfds', 900);
    assert.equal(ferry.step.crossing.status, 'missed-ferry');
    assert.ok(ferry.step.crossing.addedCostEur >= 945);
    assert.equal(ferry.step.crossing.stress, 25);
    runUntil(ferry);
    assert.equal(ferry.result.days[1].visit.status, 'lost');
    assert.equal(ferry.result.days[1].calendarIndex, 2);
    const diversion = depart('dfds', 900);
    diversion.advance({ reroute: true });
    runUntil(diversion, s => s.type === 'crossing');
    assert.equal(diversion.step.crossing.spec.id, 'leshuttle_fr_uk');
    runUntil(diversion);
    assert.equal(diversion.result.days[1].legs[0].leg.from, 'cambridge');
    const train = depart('leshuttle', 660);
    assert.equal(train.step.crossing.status, 'flex');
    assert.equal(train.step.crossing.stress, 3);
    assert.equal(train.step.crossing.addedCostEur, 0);
    assert.equal(depart('leshuttle', 840).step.crossing.status, 'expired');
  });

  test('Tour drive: seeded radar and departure inspection stop the live drive', () => {
    const config = plan();
    config.driveModes.l4_bocholtz_ijmuiden = 'fast';
    const trip = new g.TourSession(level, config, 41);
    const radar = runUntil(trip, s => s.type === 'notice' && s.title.startsWith('Blitzer'));
    assert.match(radar.text, /43 EUR.*6 Stress/);
    runUntil(trip);
    assert.equal(trip.result.days[0].legs[1].fine.amount, 43);
    const overloaded = g.createScotlandPlan(g.getVehicleById('mg4_standard'), kip);
    overloaded.itemLocations.water = 'trailer';
    const inspection = new g.TourSession(level, overloaded, 1972);
    assert.equal(inspection.step.title, 'Gewichtskontrolle');
    assert.equal(inspection.step.time, overloaded.days[0].departureMinute + 90);
    assert.equal(inspection.step.stress, level.passengers.initialStress + 16);
  });

  test('Tour drive: DFDS cabin precedes morning exit, through-bay and uncoupling use different sequences', () => {
    const trip = new g.TourSession(level, plan(), 1207);
    const sequence = [];
    while (trip.step) {
      const s = trip.step;
      sequence.push(s.kind ?? (s.charge ? s.charge.uncouple ? 'detach' : 'pullThrough' : s.type));
      if (s.kind === 'exit') assert.equal(s.day, 1);
      trip.advance();
    }
    assert.match(sequence.join(' '), /gate crossing deck night notice exit/);
    assert.match(sequence.join(' '), /pullThrough charger/);
    assert.match(sequence.join(' '), /detach couple/);
  });

  test('Tour drive: checkpoint replays partial stages, keeps assists and tolerates unavailable storage', () => {
    const db = storage();
    const trip = new g.TourSession(level, plan(), 411, db);
    trip.advance({ km: 7, mode: 'fast' });
    assert.deepEqual(g.TourSession.restore(level, db).step, trip.step);
    runUntil(trip, s => s.kind === 'gate');
    const log = { ...g.manoeuvreLog(), guided: true, extraSeconds: 60, stress: 3, eur: 300 };
    trip.advance({ log });
    const restored = g.TourSession.restore(level, db);
    assert.deepEqual(restored.step, trip.step);
    runUntil(restored);
    runUntil(trip);
    assert.deepEqual(restored.result, trip.result);
    db.setItem(g.TOUR_SAVE_KEY, 'corrupt');
    assert.equal(g.TourSession.restore(level, db), undefined);
    assert.equal(g.TourSession.restore(level, { getItem() { throw Error(); } }), undefined);
  });

  test('Tour drive: actual damage counts across days, capped once for the rental', () => {
    const trip = new g.TourSession(level, plan(), 1207);
    while (trip.step) {
      const log = g.manoeuvreLog();
      g.impact(log, 'trailer', 90);
      g.impact(log, 'car', 90);
      trip.advance(trip.step.type === 'yard' ? { log } : {});
    }
    assert.equal(trip.result.depositPaid, 1000);
    assert.equal(trip.result.damagePoints, 80);
    assert.equal(trip.result.days[0].manoeuvres.clean, 0);
    assert.ok(trip.result.days[0].stress > 20);
  });
}

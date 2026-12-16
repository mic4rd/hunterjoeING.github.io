import assert from 'node:assert/strict';

export default function register(test, g) {
  const tracks = g.SCOTLAND_LEGS.filter(l => l.roadType === 'single_track');
  const basic = { km: 12, traffic: 'car', side: 'left', reverse: 'neither', metres: 19, following: false };
  const rigFor = (changes, van = g.CARAVANS[1]) => {
    const encounter = { ...basic, ...changes };
    return new g.TrailerRig(g.passingKind(encounter), van, 8, { encounter });
  };
  const advance = (rig, seconds, gas = 0) => {
    for (let i = 0; i < seconds * 40; i++) rig.step(0.025, gas, 0);
  };
  const park = (rig, y = -30) => {
    rig.pose.y = y;
    rig.pose.x = rig.traffic.event.side === 'left' ? -34 : -10;
    rig.direction = rig.yard.reverse ? -1 : 1;
    rig.pose.speed = 0;
    assert.ok(g.reachedTarget(rig.yard, rig.pose, rig.van, rig.direction));
  };

  test('Single-Track: seeded kilometre boundaries, route density, time of day and complete traffic mix', () => {
    const mix = new Set();
    const lengths = [];
    for (const leg of tracks) {
      let day = 0, late = 0;
      for (let seed = 0; seed < 100; seed++) {
        const events = g.trackEncounters(leg, seed, 720);
        assert.deepEqual(g.trackEncounters(leg, seed, 720), events);
        assert.notDeepEqual(g.trackEncounters(leg, seed + 1, 720), events);
        day += events.filter(e => !g.livestock(e)).length;
        late += g.trackEncounters(leg, seed, 1200).filter(e => !g.livestock(e)).length;
        events.forEach((e, i) => {
          mix.add(e.traffic);
          assert.ok(e.km > (events[i - 1]?.km ?? 0) && e.km < leg.distanceKm);
          if (e.reverse !== 'neither') assert.ok(e.metres >= 60 && e.metres <= 150);
          if (e.following) assert.ok(e.side === 'left' && e.reverse === 'neither');
        });
      }
      assert.ok(day > late);
      lengths.push(day / leg.distanceKm);
    }
    assert.equal(new Set(lengths).size, 3);
    assert.deepEqual([...mix].sort(), ['car', 'cattle', 'motorhome', 'post', 'sheep', 'tractor']);
    assert.deepEqual(g.trackEncounters(g.SCOTLAND_LEGS.find(l => l.roadType === 'motorway'), 2, 720), []);
  });

  test('Single-Track: use a reachable bay first, otherwise weigh distance and reversing effort', () => {
    const left = { side: 'left', metres: 80 }, right = { side: 'right', metres: 100 };
    assert.deepEqual(g.chooseBay('car', left, right, { side: 'left', metres: 21 }),
      { side: 'left', metres: 21, reverse: 'neither' });
    assert.deepEqual(g.chooseBay('car', left, right), { ...right, reverse: 'traffic' });
    assert.deepEqual(g.chooseBay('tractor', left, right), { ...left, reverse: 'rig' });
    assert.equal(g.chooseBay('car', { ...right, metres: 60 }, { ...left, metres: 150 }).reverse, 'rig');
    assert.equal(g.chooseBay('tractor', { ...right, metres: 150 }, { ...left, metres: 60 }).reverse, 'traffic');
  });

  test('Single-Track: left-hand lanes, opposite a right bay and never crossing into it', () => {
    for (const leg of g.SCOTLAND_LEGS.filter(l => !l.crossingId)) {
      const road = g.roadGeometry(leg);
      if (road.track) assert.equal(road.lane, 0);
      else assert.equal(Math.sign(road.lane), leg.country === 'UK' ? -1 : 1);
    }
    for (const side of ['left', 'right']) {
      const rig = rigFor({ side });
      park(rig);
      assert.ok(rig.pose.x < 0);
      assert.ok(!g.reachedTarget(rig.yard, { ...rig.pose, x: 34 }, rig.van, 1));
      assert.ok(!g.reachedTarget(rig.yard, { ...rig.pose, speed: 7 }, rig.van, 1));
      assert.ok(!g.reachedTarget(rig.yard, { ...rig.pose, y: 45 }, rig.van, 1));
    }
  });

  test('Single-Track: traffic waits for both bodies, clears on its left, and the player waves once and leaves', () => {
    for (const side of ['left', 'right']) {
      const rig = rigFor({ side, traffic: 'motorhome' });
      advance(rig, 2);
      assert.equal(rig.traffic.phase, 'waiting');
      rig.traffic.action(rig.log);
      assert.equal(rig.log.waved, false);
      park(rig);
      advance(rig, 1.3);
      assert.equal(rig.traffic.phase, 'passing');
      assert.ok(rig.traffic.x > (side === 'right' ? 30 : 0));
      rig.traffic.action(rig.log);
      rig.traffic.action(rig.log);
      assert.equal(rig.log.stress, -1);
      advance(rig, 3);
      assert.equal(rig.traffic.phase, 'clear');
      assert.equal(rig.done, false);
      advance(rig, 0.1, 1);
      assert.ok(rig.done && !rig.log.contact);
      assert.ok(g.gradeManoeuvre(rig.log, rig.van, 0, rig.yard.kind).clean);
    }
  });

  test('Single-Track: AI reverses to the bay, trailer can follow without deadlock', () => {
    const rig = rigFor({ side: 'right', metres: 150, reverse: 'traffic' });
    const y = rig.traffic.y;
    advance(rig, 1, 1);
    assert.ok(rig.traffic.y < y);
    assert.equal(rig.traffic.phase, 'reverse');
    for (let i = 0; i < 1200 && rig.traffic.phase !== 'clear'; i++)
      rig.step(0.025, rig.pose.y > -19 ? 1 : 0, 0);
    assert.equal(rig.traffic.phase, 'clear');
    assert.equal(rig.log.contact, false);
    advance(rig, 0.5, 1);
    assert.ok(rig.done);
  });

  test('Single-Track: all rigs clear a reverse or following encounter at both ends of the usable bay', () => {
    for (const van of g.CARAVANS) for (const config of [
      { reverse: 'rig', metres: 150 }, { reverse: 'rig', side: 'right', metres: 60 }, { following: true }
    ]) for (const y of [-58, Math.floor(94 - van.lengthM * 10 - 12)]) {
      const rig = rigFor(config, van);
      if (config.reverse) assert.equal(rig.pose.y, -config.metres * 10);
      park(rig, y);
      for (let i = 0; i < 1120 && !rig.done; i++) rig.step(0.025, rig.traffic.phase === 'clear' ? 1 : 0, 0);
      assert.ok(rig.done && !rig.log.contact, JSON.stringify({ config, y, van: van.id }));
    }
  });

  test('Single-Track: missing the bay, blocking or parking incurs one penalty and excludes praise', () => {
    for (const cause of ['miss', 'block', 'park']) {
      const rig = rigFor({});
      if (cause === 'miss') rig.pose.y = -72;
      if (cause === 'park') park(rig);
      advance(rig, 24);
      assert.ok(rig.log.blocked);
      assert.equal(rig.log.extraSeconds, 60);
      assert.equal(rig.log.stress, 2);
      assert.equal(g.gradeManoeuvre(rig.log, rig.van, 0, 'passing').clean, false);
      if (cause === 'park') assert.ok(rig.done);
      else {
        rig.reset();
        park(rig);
        advance(rig, 5);
        advance(rig, 0.1, 1);
        assert.ok(rig.done && rig.log.blocked);
      }
    }
  });

  test('Single-Track: sheep and cattle leave unaided, horn shortens the wait and costs mood once', () => {
    for (const traffic of ['sheep', 'cattle']) {
      const slow = rigFor({ traffic }), quick = rigFor({ traffic });
      quick.traffic.action(quick.log);
      quick.traffic.action(quick.log);
      advance(quick, 4);
      advance(slow, 4);
      assert.ok(quick.done && !slow.done);
      assert.equal(quick.log.stress, 2);
      advance(slow, 5);
      assert.ok(slow.done && !slow.log.stress);
    }
  });

  test('Single-Track: reload at the encounter restores the seed and booking the log advances the clock once', () => {
    const level = g.getLevelById(g.SCOTLAND_LEVEL_ID);
    const plan = g.createScotlandPlan(g.getVehicleById('tesla_model_y_lr'));
    let saved;
    const db = { getItem: () => saved, setItem: (_, data) => { saved = data; } };
    const trip = new g.TourSession(level, plan, 1207, db);
    while (trip.step && !trip.step.encounter) trip.advance();
    const s = trip.step;
    const replay = g.TourSession.restore(level, db);
    assert.deepEqual(replay.step, s);
    assert.ok(s.encounter && !g.livestock(s.encounter));
    const log = { ...g.manoeuvreLog(), seconds: 12, extraSeconds: 60, blocked: true, stress: 2 };
    trip.advance({ log });
    replay.advance({ log });
    assert.deepEqual(replay.step, trip.step);
    assert.equal(trip.step.time, s.time + 1.2);
    assert.equal(trip.step.stress, s.stress + 2);
  });
}

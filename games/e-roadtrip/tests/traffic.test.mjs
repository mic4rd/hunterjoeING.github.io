import assert from 'node:assert/strict';
import { createFixtures } from './fixtures.mjs';

function sprite(x = 0, y = 0, texture = '') {
  const image = {
    x, y, angle: 0, rotation: 0, scale: 1, texture: { key: texture },
    body: { x: x - 8, y: y - 8, width: 16, height: 16 },
    getBounds() { return { x: this.x - 16, y: this.y - 32, right: this.x + 16, bottom: this.y + 32 }; },
    destroy() { this.destroyed = true; },
    setText(text) { this.text = text; return this; },
    setTexture(key) { this.texture.key = key; return this; },
    setAlpha(alpha) { this.alpha = alpha; return this; },
    setVisible(visible) { this.visible = visible; return this; },
    setRotation(rotation) { this.rotation = rotation; return this; },
    setPosition(x, y) { Object.assign(this, { x, y }); return this; },
    setScale(scale) { this.scale = scale; return this; }
  };
  // Ignore rendering calls while preserving positions and rotations used by traffic.
  return new Proxy(image, {
    get(target, key, receiver) {
      return key in target ? Reflect.get(target, key, receiver) : () => receiver;
    }
  });
}

export default function register(test, game) {
  const {
    CityDriveScene, paintDrivingPlace, getLevelById, createDefaultPlan, getActiveRouteLegs,
    getChargerById, getChargersForEdge, getEdgeById, evaluateTripPlan, computeRouteSocBandSegments,
    HIGHWAY_PX_PER_KM, stepHighwayTraffic, countSpriteOverlaps, CHARGERS,
    capsuleOverlapsRect, capsulesOverlap, circleAt, vehicleCapsule, evaluatePropertyDamage, evaluateRun,
    detectPlayerTrafficViolation, npcMustYield, trafficShape, COLLISION_GRACE_SEC, TRAFFIC_DEADLOCK_SEC, capsuleOnRoad,
    AlpinePassTraffic, passOffset, passRoadContains, passRoadPosition, passSample, passVehiclePose, PASS_NEAR_MISS_STRESS,
    PASS_LANE_OFFSET, CITY_STOP_SPEED_PX_PER_SEC, CITY_TURN_SIGNAL_HZ, MAPPED_CITY_LANE_OFFSET,
    aachenCityDrive, regionalCityDrive, winterCityDrive, cityTravelLaneSpans, laneSideOffset, mappedCityLane,
    placeOnTravelLane, findCollisionRecoveryPoint, pointInCityRect,
    TouchInput, pressTouchPointer, releaseTouchPointer, releaseAllTouchPointers, visiblePatrols
  } = game;
  const dt = 1 / 60;
  const { mkRun, route1 } = createFixtures(game);

  function createCity(preset, station, mobile, routeId, light, levelOrder) {
    const city = new CityDriveScene();
    city.preset = preset;
    const images = [];
    city.add = {
      rectangle: () => sprite(),
      triangle: () => sprite(),
      graphics: () => sprite(),
      renderTexture: () => Object.assign(sprite(), { texture: { setFilter() {} } }),
      text: () => sprite(),
      image: (...args) => {
        const image = sprite(...args);
        images.push(image);
        return image;
      }
    };
    city.physics = { add: { image: sprite }, world: { pause() {} } };
    city.place = paintDrivingPlace(city, { preset, station, mobile, routeId, light, levelOrder });
    city.worldW = city.place.worldW;
    city.worldH = city.place.worldH;
    city.zebras = city.place.zebras;
    city.spawnEnvironmentAndProps();
    city.spawnTrafficAndPedestrians();
    city.bridge = {
      plan: { vehicleId: 'mg4_standard' },
      paused: false,
      onPropertyImpact(damage) { city.damageEvents.push(damage); }
    };
    city.spawnPlayer();
    city.damageEvents = [];
    city.handleCollision = kind => { city.lastCollision = kind; };
    return { city, images };
  }

  function prepareCityUpdate(city, preset, level) {
    city.preset = preset;
    city.bridge.level = level;
    city.bridge.onCityGuidanceChanged = text => { city.guidance = text; };
    city.bridge.touch = { left: false, right: false, up: false, down: false, brake: false };
    city.targetZone = city.place.targetZone;
    city.passThrough = city.place.passThrough;
    city.scale = { width: 390, height: 480 };
    city.surface = { update() {} };
    city.updateLightingVisuals = () => {};
    city.pedestrians = [];
    const idle = { isDown: false };
    city.wasd = { W: idle, A: idle, S: idle, D: idle, SPACE: idle, H: idle };
    city.cursors = { up: idle, down: idle, left: idle, right: idle };
    city.setupNavIndicator();
  }

  function cycleLights(city, elapsed) {
    const cycle = elapsed % 14;
    const eastWest = cycle < 5.5 ? 'green' : cycle < 7 ? 'amber' : 'red';
    const northSouth = cycle < 7 ? 'red' : cycle < 12.5 ? 'green' : 'amber';
    city.intersections.forEach((intersection, index) => {
      intersection.ewPhase = index === 0 ? eastWest : northSouth;
      intersection.nsPhase = index === 0 ? northSouth : eastWest;
    });
  }

  function preparePoliceEncounter() {
    const { city, images } = createCity('aachen_start');
    prepareCityUpdate(city, 'aachen_start', route1);
    const run = mkRun(route1);
    const indicators = [];
    const stops = [];
    Object.assign(city.bridge, {
      runState: run,
      onCollisionEvent: assert.fail,
      onCityPoliceActive: active => indicators.push(active),
      onCityPoliceStop: (offense, resolve) => stops.push({ offense, resolve })
    });
    const [patrol] = city.trafficCars.filter(car => car.route.isPolice);
    const second = { ...patrol, sprite: sprite(695, 700) };
    city.sirenGlows.set(second, sprite().setVisible(false));
    city.trafficCars = [patrol, second];
    patrol.sprite.setPosition(440, 550);
    patrol.route = { ...patrol.route, path: [{ x: 440, y: 550 }, { x: 3200, y: 550 }] };
    second.route = { ...patrol.route, path: [{ x: 695, y: 700 }, { x: 3200, y: 700 }] };
    patrol.wpIndex = second.wpIndex = 1;
    city.cameras = { main: {
      worldView: { x: 400, y: 350, right: 750, bottom: 750 },
      renderList: [patrol.sprite, second.sprite], shake() {}
    } };
    city.physics.world.pause = function () { this.isPaused = true; };
    city.obstacleRects = city.obstacleCircles = city.cones = [];
    city.intersections = [{ id: 'test', box: {
      left: 540, right: 660, top: 460, bottom: 540, centerX: 600, centerY: 500, width: 120, height: 80
    }, centerX: 600, centerY: 500 }];
    city.trafficTimer = 8;
    city.player.setPosition(538, 500).setRotation(Math.PI / 2);
    city.carSpeed = 150;
    city.wasd.W = { isDown: true };
    delete city.handleCollision;
    return { city, run, indicators, stops, patrol, second, images };
  }

  test('City patrol visibility requires a rendered sprite with positive overlap in the camera', () => {
    const { city, patrol, second } = preparePoliceEncounter();
    const camera = city.cameras.main;
    patrol.sprite.setPosition(384, 500);
    assert.deepEqual(visiblePatrols(camera, city.trafficCars), [second]);
    patrol.sprite.x += 1;
    assert.deepEqual(visiblePatrols(camera, city.trafficCars), [patrol, second]);
    camera.renderList = [second.sprite];
    assert.deepEqual(visiblePatrols(camera, city.trafficCars), [second]);
  });

  test('City patrol routes are sparse and Alpine pass and Autohof traffic have no patrols', () => {
    for (const preset of ['aachen_start', 'aachen_finish', 'muenchen_start', 'innsbruck_finish', 'montpellier_finish',
      'hannover_messe', 'koeln_ring', 'ferry_denmark']) {
      const { city } = createCity(preset);
      const patrols = city.trafficCars.filter(car => car.route.isPolice);
      assert.equal(patrols.length, 1, preset);
      assert.equal(patrols[0].sprite.texture.key, 'npc_police');
      assert.ok(patrols[0].route.path.length > 2);
      assert.equal(city.sirenGlows.get(patrols[0]).visible, false);
    }
    for (const [preset, station] of [['alpine_pass'], ['charger_park', getChargerById('chg_aachener_land_ionity')]]) {
      const { city } = createCity(preset, station);
      assert.equal(city.sirenGlows.size, 0, preset);
      assert.equal(city.startPolicePursuit({ kind: 'red_light' }), false, preset);
    }
  });

  test('Visible patrol pursues a red-light violation, forces a stop, then approaches before one dialog', () => {
    const { city, indicators, stops, patrol, second, images } = preparePoliceEncounter();
    const glow = city.sirenGlows.get(patrol);
    assert.equal(glow.visible, false);
    city.renderedPatrols = visiblePatrols(city.cameras.main, city.trafficCars);
    city.update(0, 50);
    assert.deepEqual(indicators, [true]);
    assert.equal(city.cleanRun, false);
    assert.equal(glow.visible, true);
    assert.equal(city.sirenGlows.get(second).visible, false);
    assert.ok(patrol.sprite.x > 440);
    assert.ok(city.carSpeed > 0);
    assert.equal(city.bridge.paused, false);
    assert.equal(stops.length, 0);
    assert.equal(city.startPolicePursuit({ kind: 'zebra_crossing' }), false);

    let frame = 1;
    for (; city.carSpeed > 0 && frame < 100; frame++) {
      const speed = city.carSpeed;
      city.update(frame * 50, 50);
      assert.ok(city.carSpeed < speed, 'held throttle cannot accelerate');
      assert.equal(stops.length, 0);
    }
    assert.equal(city.carSpeed, 0);
    for (; !images.some(image => image.texture.key === 'ped_police') && frame < 150; frame++) {
      city.update(frame * 50, 50);
      assert.equal(stops.length, 0);
    }
    const officer = images.find(image => image.texture.key === 'ped_police');
    assert.ok(officer);
    const start = { x: officer.x, y: officer.y };
    for (; stops.length === 0 && frame < 200; frame++) city.update(frame * 50, 50);
    assert.equal(city.bridge.paused, true);
    assert.equal(city.physics.world.isPaused, true);
    assert.equal(stops.length, 1);
    assert.deepEqual(stops[0].offense, { kind: 'red_light' });
    assert.ok(Math.hypot(officer.x - start.x, officer.y - start.y) > 0);
    assert.ok(Math.abs(Math.hypot(officer.x - city.player.x, officer.y - city.player.y) - 24) < 1e-6);
    for (let i = 0; i < 30; i++) city.update(0, 50);
    assert.equal(stops.length, 1);
    stops[0].resolve();
    city.bridge.paused = false;
    assert.deepEqual(indicators, [true, false]);
    assert.equal(glow.visible, false);
    assert.equal(officer.destroyed, true);
    city.update(0, 50);
    assert.ok(city.carSpeed > 0);
    assert.equal(city.startPolicePursuit({ kind: 'zebra_crossing' }), false);
  });

  test('Red light and zebra entry without a patrol in the rendered view leave run accounting untouched', () => {
    for (const kind of ['red_light', 'zebra_crossing']) {
      const { city, run, indicators, stops } = preparePoliceEncounter();
      const camera = city.cameras.main;
      camera.worldView.x = 525;
      camera.renderList = [city.trafficCars[0].sprite];
      city.renderedPatrols = visiblePatrols(camera, city.trafficCars);
      assert.deepEqual(city.renderedPatrols, []);
      if (kind === 'zebra_crossing') {
        city.zebras = city.intersections;
        city.intersections = [];
        city.pedestrians = [{ isCrossing: true, sprite: sprite(600, 535), speed: 31, crossTarget: { x: 600, y: 560 } }];
      }
      const before = structuredClone(run);
      city.update(0, 50);
      assert.ok((kind === 'red_light' ? city.wasInInter : city.wasInZebra).has('test'));
      assert.equal(city.cleanRun, true);
      assert.equal(city.bridge.paused, false);
      assert.ok(city.carSpeed > 150);
      assert.deepEqual(run, before);
      assert.deepEqual(indicators, []);
      assert.deepEqual(stops, []);
      city.trafficCars[0].sprite.setPosition(539, 550);
      city.renderedPatrols = visiblePatrols(camera, city.trafficCars);
      assert.equal(city.renderedPatrols.length, 1);
      city.update(50, 50);
      assert.deepEqual(indicators, [], 'a patrol coming into view after entry cannot witness it');
    }
  });

  test('A witnessed traffic accident opens its specific charge only after stopping', () => {
    const { city, run, indicators, stops } = preparePoliceEncounter();
    city.intersections = [];
    city.renderedPatrols = visiblePatrols(city.cameras.main, city.trafficCars);
    city.handleCollision('cyclist', 560, 500, 50);
    assert.equal(run.collisionsCount, 1);
    assert.deepEqual(indicators, [true]);
    assert.deepEqual(stops, []);
    assert.equal(city.bridge.paused, false);
    assert.equal(city.carSpeed, 150);
    for (let frame = 0; !stops.length && frame < 200; frame++) city.update(frame * 50, 50);
    assert.equal(city.carSpeed, 0);
    assert.equal(stops.length, 1);
    assert.equal(stops[0].offense.kind, 'cyclist');
    assert.equal(stops[0].offense.playerAtFault, true);
    assert.match(stops[0].offense.reason, /Seitenabstand/);
    assert.equal(run.collisionsCount, 1);
  });

  test('A blocked patrol still confronts the stopped player on foot', () => {
    const { city, patrol } = preparePoliceEncounter();
    city.renderedPatrols = [patrol];
    city.startPolicePursuit({ kind: 'red_light' });
    const pursuit = city.police;
    for (let frame = 0; frame < 63; frame++) {
      assert.equal(pursuit.step(0.05, city.player, true, () => true, () => false), false);
    }
    assert.equal(patrol.sprite.x, 440);
    assert.equal(pursuit.officer, undefined);
    let confronted = false;
    for (let frame = 0; !confronted && frame < 100; frame++) {
      confronted = pursuit.step(0.05, city.player, true, () => true, () => false);
    }
    assert.ok(confronted);
    assert.ok(pursuit.officer);
  });

  test('Property damage never starts a pursuit even with a patrol in view', () => {
    const { city, run, indicators, stops } = preparePoliceEncounter();
    city.preset = 'koeln_ring';
    city.renderedPatrols = visiblePatrols(city.cameras.main, city.trafficCars);
    for (const contact of ['water', 'worldEdge', { x: 570, y: 540, w: 25, h: 25 }, circleAt(570, 540, 8)]) {
      city.hitProperty(contact, 200);
    }
    assert.equal(city.damageEvents.length, 4);
    assert.equal(run.collisionsCount, 0);
    assert.equal(city.bridge.paused, false);
    assert.deepEqual(indicators, []);
    assert.deepEqual(stops, []);
  });

  test('city steering uses the run car and current weather while snow still enables wet visuals', () => {
    const { city } = createCity('aachen_start');
    prepareCityUpdate(city, 'aachen_start', route1);
    delete city.updateLightingVisuals;
    city.nightOverlay = sprite();
    city.fogOverlay = sprite();
    city.lightningOverlay = sprite();
    city.cameras = { main: { worldView: { x: 0, y: 0, right: 390, bottom: 480 } } };
    city.trafficCars = [];
    city.cursors.up = { isDown: true };
    city.cursors.right = { isDown: true };

    let motion;
    city.movePlayer = (_step, turn, grip) => {
      motion = { turn, grip };
      return true;
    };
    const steer = (vehicleId, weather) => {
      const run = mkRun(route1);
      run.plan.vehicleId = vehicleId;
      run.activeWeather = weather;
      city.bridge.runState = run;
      city.carSpeed = 100;
      city.update(0, 16);
      return motion;
    };

    assert.deepEqual(steer('mg4_standard', 'rain'), { turn: 2.75 * 0.78, grip: 0.78 });
    assert.deepEqual(steer('tesla_model_y_lr', 'rain'), { turn: 2.75 * 0.92, grip: 0.92 });
    assert.deepEqual(steer('mg4_standard', 'snow'), { turn: 2.75, grip: 1 });
    assert.equal(city.roadWet, true);
  });

  test('Stopped city indicators flash on the held side without steering or changing the run', t => {
    const { city } = createCity('aachen_start');
    prepareCityUpdate(city, 'aachen_start', route1);
    city.trafficCars = [];
    city.bridge.touch = TouchInput;
    const run = mkRun(route1);
    Object.assign(city.bridge, { runState: run, onCityPoliceStop: assert.fail, onCityStressChanged: assert.fail });
    t.after(releaseAllTouchPointers);
    const before = structuredClone(run);
    const rotation = city.player.rotation;
    const { left, right } = city.turnLamps;
    const tick = () => city.update(0, 1000 / 60);
    const checkLamps = (l, r) => assert.deepEqual([left.visible, right.visible], [l, r]);

    city.wasd.A = { isDown: true };
    const edges = [];
    for (let frame = 0; frame < 360; frame++) {
      const wasLit = left.visible;
      tick();
      if (left.visible && !wasLit) edges.push(frame);
      assert.equal(right.visible, false);
      assert.equal(city.player.rotation, rotation);
    }
    assert.equal(edges.length, 9);
    for (let i = 1; i < edges.length; i++) {
      assert.ok(Math.abs((edges[i] - edges[i - 1]) * dt - 1 / CITY_TURN_SIGNAL_HZ) <= dt);
    }
    city.wasd.A.isDown = false;
    tick();
    checkLamps(false, false);

    city.wasd.D = { isDown: true };
    tick();
    checkLamps(false, true);
    assert.deepEqual([right.x, right.y, right.rotation], [city.player.x, city.player.y, rotation]);
    city.cursors.left = { isDown: true };
    tick();
    checkLamps(false, false);
    city.wasd.D.isDown = false;
    tick();
    checkLamps(true, false);
    city.cursors.left.isDown = false;
    city.cursors.right = { isDown: true };
    tick();
    checkLamps(false, true);
    city.cursors.right.isDown = false;
    tick();
    checkLamps(false, false);

    for (const side of ['left', 'right']) {
      pressTouchPointer(1, side);
      tick();
      checkLamps(side === 'left', side === 'right');
      assert.equal(city.player.rotation, rotation);
      releaseTouchPointer(1);
      tick();
      checkLamps(false, false);
    }

    city.wasd.D.isDown = true;
    city.wasd.W = { isDown: true };
    city.update(0, 20);
    assert.ok(city.carSpeed > 0 && city.carSpeed < CITY_STOP_SPEED_PX_PER_SEC);
    assert.equal(city.player.rotation, rotation);
    checkLamps(false, true);
    city.update(0, 5);
    assert.equal(city.carSpeed, CITY_STOP_SPEED_PX_PER_SEC);
    assert.ok(city.player.rotation > rotation);
    checkLamps(false, false);
    assert.deepEqual(run, before);
    assert.equal(city.lastCollision, undefined);
  });

  test('City indicators clear on pause, automatic preview and same-frame arrival', () => {
    const { city } = createCity('ferry_denmark');
    prepareCityUpdate(city, 'ferry_denmark', route1);
    city.trafficCars = [];
    city.wasd.D = { isDown: true };
    const tick = () => city.update(0, 1000 / 60);
    tick();
    assert.equal(city.turnLamps.right.visible, true);
    city.bridge.paused = true;
    tick();
    assert.equal(city.turnLamps.right.visible, false);
    city.bridge.paused = false;
    tick();
    assert.equal(city.turnLamps.right.visible, true);

    city.previewFx = true;
    city.previewDriveSec = dt / 2;
    tick();
    assert.ok(city.previewDriveSec <= 0);
    tick();
    assert.equal(city.turnLamps.right.visible, false);

    city.previewFx = false;
    tick();
    assert.equal(city.turnLamps.right.visible, true);
    let reached = false;
    city.bridge.onCitySegmentComplete = () => { reached = true; };
    city.player.setPosition(city.targetZone.centerX, city.targetZone.centerY);
    tick();
    assert.equal(reached, true);
    assert.equal(city.completed, true);
    assert.equal(city.turnLamps.right.visible, false);
  });

  test('Every authored city entrance places the player on the travel side of its road', () => {
    const cases = [
      ['aachen_start', 'l1_route_a_hannover', 1], ['koeln_start', 'l2_route_b_alsace', 2],
      ['aachen_finish', 'l1_route_c_sauerland', 1],
      ['hannover_messe', 'l1_route_a_hannover'], ['hannover_messe', 'l1_route_c_sauerland'],
      ['koeln_ring', 'l1_route_c_sauerland'], ['ferry_denmark'],
      ['montpellier_finish', 'l2_route_a_lyon'], ['montpellier_finish', 'l2_route_mid_reims'],
      ['muenchen_start', 'l3_route_a_brenner'], ['muenchen_start', 'l3_route_b_fernpass_reschen'],
      ['innsbruck_finish', 'l3_route_a_brenner'], ['innsbruck_finish', 'l3_route_b_fernpass_reschen']
    ];
    for (const [preset, routeId = '', order] of cases) {
      const { city } = createCity(preset, undefined, true, routeId, false, order);
      const winter = preset === 'muenchen_start' || preset === 'innsbruck_finish';
      const { spawn } = preset.startsWith('aachen') ? aachenCityDrive(preset, order, routeId)
        : winter ? winterCityDrive(preset, routeId) : regionalCityDrive(preset, routeId);
      const label = `${preset} ${routeId}`;
      const { x, y, rotation } = city.player;
      const centerY = preset === 'innsbruck_finish' ? 1240 : spawn.y;
      const side = (x - spawn.x) * Math.cos(rotation) + (y - centerY) * Math.sin(rotation);
      assert.ok(Math.cos(rotation - spawn.rot) > 0.95, label);
      assert.ok(Math.abs(side - (winter ? 22 : MAPPED_CITY_LANE_OFFSET)) < 1e-6, `${label}: offset ${side}`);
      const shape = vehicleCapsule(x, y, rotation);
      assert.ok(!city.hitsObstacle(shape), `${label}: occupied spawn`);
      const onRoad = city.place.roadSurface ?? (point => city.place.asphalt.some(rect => pointInCityRect(point, rect)));
      assert.ok(capsuleOnRoad(shape, onRoad), `${label}: off-road spawn`);
    }
  });

  test('Autohof spawns, previews and recovery use the signed lanes at every station', () => {
    const ukStations = new Set(['chg_peterborough_ionity', 'chg_cumbria_ac', 'chg_alnwick_ac']);
    for (const station of CHARGERS.filter(station => !station.fairStay)) {
      const { city } = createCity('charger_park', station, true);
      const spur = city.place.travelLanes.find(({ a, b }) => a.x === b.x);
      const expectedSide = ukStations.has(station.id) ? 1 : -1;
      const checkLane = () => {
        assert.equal(city.player.x - spur.a.x, expectedSide * 26, station.id);
        assert.equal(city.player.rotation, Math.PI);
        assert.ok(!city.hitsObstacle(vehicleCapsule(city.player.x, city.player.y, city.player.rotation)), station.id);
      };
      checkLane();
      city.previewFx = true;
      city.spawnPlayer();
      checkLane();
      assert.equal(city.player.y, city.place.previewPoint.y);
    }

    const station = getChargerById('chg_peterborough_ionity');
    const { city } = createCity('charger_park', station);
    const spur = city.place.travelLanes.find(({ a, b }) => a.x === b.x);
    city.player.setPosition(spur.a.x, city.player.y);
    city.collisionRecoveryHeading = Math.PI;
    city.updateCollisionRecovery(dt);
    assert.equal(city.player.x - spur.a.x, 26);
    assert.equal(city.player.rotation, Math.PI);
  });

  test('A left-driving layout mirrors city lanes and keeps recovery out of the oncoming lane', () => {
    const layout = {
      drivesOnLeft: true,
      roads: [{ points: [{ x: 100, y: 200 }, { x: 700, y: 200 }] }]
    };
    const [road] = layout.roads;
    const spans = cityTravelLaneSpans(layout.roads, layout.drivesOnLeft);
    const offset = laneSideOffset(MAPPED_CITY_LANE_OFFSET, layout.drivesOnLeft);
    const [npc] = mappedCityLane(road.points, offset);
    assert.deepEqual(npc, { x: 100, y: 181 });
    const eastbound = { x: 400, y: 220, rot: Math.PI / 2 };
    const westbound = { ...eastbound, rot: -Math.PI / 2 };
    assert.deepEqual(placeOnTravelLane(eastbound, spans), { x: 400, y: 181, rot: eastbound.rot });
    assert.deepEqual(placeOnTravelLane(westbound, spans), { x: 400, y: 219, rot: westbound.rot });
    const recovery = findCollisionRecoveryPoint(eastbound, eastbound.rot, spans, [], shape => shape.a.x > 450);
    assert.ok(recovery.x > 450);
    assert.equal(recovery.y, 181);
    assert.equal(recovery.rot, eastbound.rot);
  });

  test('The active-leg SoC band turns green again after charging at Herford', () => {
    const level = getLevelById('level_1_aachen_hannover');
    const plan = createDefaultPlan(level, 'mg4_standard');
    const legs = getActiveRouteLegs(level, plan);
    const station = getChargerById('chg_herford_tesla');
    const legIndex = legs.findIndex(leg => leg.edgeId === station.edgeId);
    assert.ok(legIndex >= 0);
    plan.plannedStops = [{ chargerId: station.id, legIndex, targetSocPct: 80 }];
    const forecast = evaluateTripPlan(level, plan);
    const nextLeg = legs[legIndex + 1];
    const nextForecast = forecast.legForecasts[legIndex + 1];
    assert.ok(forecast.legForecasts[legIndex].stopSummaries[0].arriveSoc < 10);
    assert.ok(nextForecast.startSocPct > 25 && nextForecast.endSocPct < 25);
    const greenSegments = computeRouteSocBandSegments(
      getEdgeById(nextLeg.edgeId), !!nextLeg.reverse, nextForecast.socSections, 25, 15
    );
    assert.ok(greenSegments.length > 0);

    // A stop below arrival SoC must preserve the section boundary on either stage.
    const firstCharger = getChargersForEdge(legs[0].edgeId).find(charger => !charger.fairStay);
    for (const [chargerId, index] of [[station.id, legIndex], [firstCharger.id, 0]]) {
      plan.plannedStops = [{ chargerId, legIndex: index, targetSocPct: 1 }];
      const [beforeStop, afterStop] = evaluateTripPlan(level, plan).legForecasts[index].socSections;
      assert.equal(beforeStop.endSocPct, afterStop.startSocPct);
    }
    const depleted = evaluateTripPlan(level, { ...plan, plannedStops: [] })
      .legForecasts.flatMap(leg => leg.socSections);
    assert.ok(depleted.some(section => section.startSocPct > 0 && section.endSocPct < 0));
    assert.ok(depleted.some(section => !section.reachableStart));
  });

  test('Highway gaps hold and an occupied target lane cancels the change', t => {
    t.mock.method(Math, 'random', () => 0.5);
    const makeCar = (lane, distancePx, speed = 100, overrides = {}) => ({
      sprite: {}, lanePos: lane, targetLane: lane, pendingLane: null, distanceKm: distancePx / HIGHWAY_PX_PER_KM,
      speedKmh: speed, baseDesired: speed, kind: 'car', blinkDir: 0, blinkHold: 0, reckless: false,
      cooldown: 100, pullTimer: 10, burstTimer: 10, braking: false, ...overrides
    });
    const separateLanes = [makeCar(0, 200), makeCar(1, 200)];
    stepHighwayTraffic(separateLanes, dt, 100, [0, 1], 500, 700, 0.2, true, 130);
    assert.ok(separateLanes.every(car => Math.abs(car.distanceKm * HIGHWAY_PX_PER_KM - 200) < 1e-9));

    const signal = { pendingLane: 1, blinkHold: 0.01, blinkDir: 1 };
    const blocked = makeCar(0, 200, 100, signal);
    stepHighwayTraffic([blocked, makeCar(1, 210)], dt, 100, [2], 500, 700, 0.2, true, 130);
    assert.equal(blocked.targetLane, 0);
    assert.equal(blocked.pendingLane, null);
    assert.equal(blocked.blinkDir, 0);
    const allowed = makeCar(0, 200, 100, signal);
    stepHighwayTraffic([allowed, makeCar(1, 480)], dt, 100, [2], 500, 700, 0.2, true, 130);
    assert.equal(allowed.targetLane, 1);
    assert.ok(allowed.lanePos > 0);

    const fastRear = makeCar(1, 120, 155);
    const slowFront = makeCar(1, 195, 65);
    const speed = stepHighwayTraffic([fastRear, slowFront], 0.05, 155, [1], 500, 700, 0.2, true, 155);
    assert.ok((slowFront.distanceKm - fastRear.distanceKm) * HIGHWAY_PX_PER_KM >= 74 - 1e-6);
    assert.ok(speed <= 155);

    for (const height of [280, 440, 860]) {
      const fast = { cooldown: 0, kind: 'fast' };
      const car = { cooldown: 0 };
      const truck = { cooldown: 0, kind: 'truck' };
      const traffic = [
        makeCar(0, 200, 155, fast), makeCar(0, -150, 160, fast),
        makeCar(1, 200, 120, car), makeCar(1, 90, 100, car),
        makeCar(2, 100, 90, truck), makeCar(2, -120, 88, truck)
      ];
      for (let frame = 0; frame < 4500; frame++) {
        const rightLaneOpen = frame < 1500 || frame > 2800;
        const playerLanes = frame < 300 ? [0, 1] : [1];
        stepHighwayTraffic(
          traffic, dt, rightLaneOpen ? 130 : 70, playerLanes,
          height * 0.72, height, 0.37, rightLaneOpen, rightLaneOpen ? 160 : 70
        );
        assert.ok(traffic.every(vehicle => Number.isFinite(vehicle.distanceKm)));
        assert.equal(countSpriteOverlaps(traffic, [1]), 0, `height=${height} frame=${frame}`);
      }
    }
  });

  test('Autohof traffic reverses into a bay and exits across station and screen variants', t => {
    t.mock.method(Math, 'random', () => 0.5);
    for (const station of CHARGERS) {
      for (const mobile of [true, false]) {
        const { city, images } = createCity('charger_park', station, mobile);
        const { cityId, spawn, chargingBays, buildings, parkedVehicles } = city.place;
        const description = `${station.id} ${cityId} mobile=${mobile}`;
        const props = images.filter(({ texture, scale }) =>
          texture.key.startsWith('charger_') || (texture.key.startsWith('npc_') && scale < 1)
        );
        for (const prop of props) {
          const footprintList = prop.texture.key.startsWith('charger_') ? buildings : parkedVehicles;
          assert.ok(
            footprintList.some(rect => capsuleOverlapsRect(circleAt(prop.x, prop.y, 2), rect)),
            `missing obstacle for ${prop.texture.key}: ${description}`
          );
        }
        assert.ok(!city.hitsObstacle(vehicleCapsule(spawn.x, spawn.y, spawn.rot)), `spawn: ${description}`);
        const freeBays = chargingBays.filter(bay => !bay.occupied);
        assert.ok(freeBays.length >= Math.min(2, chargingBays.length), description);
        assert.equal(images.filter(image => image.texture.key === `stall_badge_${station.network}`).length,
          chargingBays.length, description);
        for (const bay of freeBays) {
          const { x, y, w, h } = bay.bounds;
          const parkedCar = vehicleCapsule(x + w / 2, y + h / 2, Math.PI);
          assert.ok(!city.hitsObstacle(parkedCar), `charging bay: ${description}`);
        }
        const [visitor, passing] = city.trafficCars;
        let reversed = false;
        let parked = false;
        let visitorExited = false;
        let passingExited = false;
        for (let frame = 0; frame < 60 * 98; frame++) {
          const visitorX = visitor.sprite.x;
          const passingX = passing.sprite.x;
          city.stepTraffic(dt);
          reversed ||= visitor.vy < -40 && Math.cos(visitor.sprite.rotation) < -0.92;
          parked ||= visitor.holdLeft > 7.5;
          visitorExited ||= visitorX > city.worldW && visitor.sprite.x < 0;
          passingExited ||= passingX < 0 && passing.sprite.x > city.worldW;
          if (passing.currentSpeed) assert.ok(passing.vx < 0, `through lane direction: ${description}`);
          if (visitor.sprite.y > 140 && visitor.sprite.y < 150 &&
              visitor.currentSpeed && visitor.sprite.x > spawn.x + 70) {
            assert.ok(visitor.vx > 0, `visitor exit direction: ${description}`);
          }
        }
        assert.ok(reversed && parked && visitorExited, `visitor did not complete its stop: ${description}`);
        assert.ok(passingExited, `through vehicle did not exit: ${description}`);
      }
    }
  });

  test('Each free bay can initiate charging and occupied bays become available when vacated', () => {
    const station = { ...getChargerById('chg_herford_tesla'), occupancyRisk: 0.5 };
    const { city } = createCity('charger_park', station, false);
    const { chargingBays } = city.place;
    assert.ok(chargingBays.some(bay => bay.occupied));
    assert.ok(chargingBays.filter(bay => !bay.occupied).length > 1);
    for (const bay of chargingBays) {
      const { x, y, w, h } = bay.bounds;
      city.player.setPosition(x + w / 2, y + h / 2).setRotation(Math.PI);
      const { parked, nearest } = city.updateChargingBays();
      if (bay.parkedCar) {
        assert.equal(parked, undefined);
        assert.notEqual(nearest, bay);
      } else {
        assert.equal(parked?.pillar, bay.pillar);
        assert.equal(nearest, bay);
      }
    }
    const bay = chargingBays.find(candidate => !candidate.parkedCar);
    const { x, y, w, h } = bay.bounds;
    const visitor = city.trafficCars[0].sprite;
    const previous = { x: visitor.x, y: visitor.y };
    city.player.setPosition(x + w / 2, y + h / 2).setRotation(Math.PI);
    visitor.setPosition(city.player.x, city.player.y).setRotation(Math.PI);
    assert.equal(city.updateChargingBays().parked, undefined);
    assert.equal(bay.occupied, true);
    visitor.setPosition(previous.x, previous.y);
    assert.equal(city.updateChargingBays().parked, bay);
    assert.equal(bay.occupied, false);

    prepareCityUpdate(city, 'charger_park', getLevelById('level_1_aachen_hannover'));
    let connectedPillar;
    city.playDriverPlugInSequence = pillar => { connectedPillar = pillar; };

    const occupied = chargingBays.find(candidate => candidate.parkedCar);
    city.player.setPosition(occupied.bounds.x + occupied.bounds.w / 2,
      occupied.bounds.y + occupied.bounds.h / 2);
    city.update(0, 50);
    assert.equal(connectedPillar, undefined);

    const alternate = chargingBays.find(candidate => candidate !== bay && !candidate.occupied);
    city.player.setPosition(alternate.bounds.x + alternate.bounds.w / 2,
      alternate.bounds.y + alternate.bounds.h / 2);
    city.update(0, 50);
    assert.equal(connectedPillar, alternate.pillar);
  });

  test('Hannover, Köln and Hirtshals traffic clears crossings and completes its routes', t => {
    t.mock.method(Math, 'random', () => 0.5);
    for (const preset of ['koeln_ring', 'hannover_messe', 'ferry_denmark']) {
      const { city } = createCity(preset);
      city.player.setPosition(20, city.worldH - 20);
      const laps = city.trafficCars.map(() => 0);
      for (let frame = 0; frame < 60 * 110; frame++) {
        cycleLights(city, frame * dt);
        const before = city.trafficCars.map(car => car.wpIndex);
        city.stepTraffic(dt);
        city.trafficCars.forEach((car, index) => {
          if (car.wpIndex < before[index]) laps[index]++;
        });
      }
      assert.ok(laps.every(count => count >= 2), `city traffic stuck: ${preset} (${laps} laps)`);
    }
  });

  test('Aachen traffic completes its routes in daylight and at night', () => {
    for (const [preset, mobile] of [['aachen_start', true], ['aachen_finish', false]]) {
      const { city } = createCity(preset, undefined, mobile);
      assert.deepEqual(city.intersections.map(inter => inter.id), ['hansemannplatz', 'kaiserplatz']);
      assert.equal(city.signalVisuals.length, 8);
      const laps = city.trafficCars.map(() => 0);
      for (let frame = 0; frame < 60 * 170; frame++) {
        cycleLights(city, frame * dt);
        const before = city.trafficCars.map(car => car.wpIndex);
        city.stepTraffic(dt);
        city.trafficCars.forEach((car, index) => {
          if (car.wpIndex < before[index]) laps[index]++;
        });
      }
      assert.ok(laps.every(count => count >= 2), `${preset}: ${JSON.stringify(city.trafficCars.map((car, index) => ({
        laps: laps[index], x: Math.round(car.sprite.x), y: Math.round(car.sprite.y), wp: car.wpIndex,
        target: car.route.path[car.wpIndex],
        nearest: city.place.buildings.filter(area =>
          capsuleOverlapsRect(vehicleCapsule(car.sprite.x, car.sprite.y, car.sprite.rotation + 0.05, car.route.isCyclist), area))
      })))}`);
    }
  });

  test('Every signal uses its visible side lamp for player entry and NPC yield', () => {
    const presets = [
      ['aachen_start', 2], ['aachen_finish', 2], ['hannover_messe', 1], ['montpellier_finish', 1],
      ['muenchen_start', 0], ['innsbruck_finish', 0], ['koeln_ring', 1], ['ferry_denmark', 1]
    ];
    const cardinal = [
      ['ns', 0, 1], ['ns', 0, -1], ['ew', 1, 0], ['ew', -1, 0]
    ];
    for (const [preset, signalCount] of presets) {
      const { city } = createCity(preset);
      assert.equal(city.intersections.length, signalCount, preset);
      assert.equal(city.signalVisuals.length, 4 * signalCount, preset);
      if (!signalCount) continue;
      prepareCityUpdate(city, preset, route1);
      city.trafficCars = [];
      for (const elapsed of [0, 8]) {
        city.trafficTimer = elapsed;
        city.update(0, 16);
        for (const [index, signal] of city.intersections.entries()) {
          const { centerX: x, centerY: y, box } = signal;
          const context = `${preset} ${signal.id}`;
          assert.equal(signal.ewPhase, (elapsed === 0) === (index === 0) ? 'green' : 'red', context);
          const lamps = city.signalVisuals.filter(visual => visual.interId === signal.id);
          const checkApproach = (before, entering, fx, fy, expectedAxis) => {
            const [lamp] = lamps.slice().sort((a, b) => {
              const distance = ({ sprite }) => Math.hypot(sprite.x - entering.x, sprite.y - entering.y);
              return distance(a) - distance(b);
            });
            if (expectedAxis) assert.equal(lamp.axis, expectedAxis, context);
            const rotation = Math.atan2(fx, -fy);
            const phase = lamp.axis === 'ew' ? signal.ewPhase : signal.nsPhase;
            assert.equal(lamp.sprite.texture.key, `tlight_${phase}`, context);
            const history = new Set();
            const detect = ({ x, y }) => detectPlayerTrafficViolation(
              x, y, 85, rotation, city.intersections, [], [], history, new Set()
            );
            assert.equal(detect(before), null, context);
            assert.equal(detect(entering), phase === 'red' ? 'red_light' : null, context);
            assert.equal(detect(entering), null, context);
            assert.equal(npcMustYield({ sprite: before }, [], city.intersections, [], fx, fy), phase === 'red', context);
          };
          for (const [axis, fx, fy] of cardinal) {
            const radius = fx ? box.width / 2 : box.height / 2;
            const near = distance => ({ x: x - fx * distance, y: y - fy * distance });
            assert.ok(lamps.some(({ sprite, axis: lampAxis }) =>
              lampAxis === axis && sprite.x === near(radius + 8).x && sprite.y === near(radius + 8).y), context);
            checkApproach(near(radius + 34), near(radius - 0.1), fx, fy, axis);
          }
          // Follow each connected street in both the centre and the offset travel lanes.
          for (const { points } of city.place.cityMinimap) {
            const neighbors = points.flatMap((point, i) => point.x === x && point.y === y
              ? [points[i - 1], points[i + 1]].filter(Boolean) : []);
            for (const from of neighbors) {
              const length = Math.hypot(x - from.x, y - from.y);
              const fx = (x - from.x) / length;
              const fy = (y - from.y) / length;
              for (const offset of [-19, 0, 19]) {
                const near = distance => ({ x: x - fy * offset - fx * distance, y: y + fx * offset - fy * distance });
                const inside = point => point.x >= box.left && point.x <= box.right &&
                  point.y >= box.top && point.y <= box.bottom;
                let distance = box.width;
                while (distance > 0 && !inside(near(distance))) distance -= 0.05;
                assert.ok(distance > 0, `missing road entry at ${context}`);
                checkApproach(near(distance + 34), near(distance), fx, fy);
              }
            }
          }
          if (signal.id === 'hansemannplatz') {
            // The right-hand lane from Krefelder Straße is angled southwest into the north edge.
            const before = { x: 2789, y: 1146 };
            const entering = { x: 2778, y: box.top + 0.1 };
            const length = Math.hypot(entering.x - before.x, entering.y - before.y);
            checkApproach(before, entering, (entering.x - before.x) / length, (entering.y - before.y) / length, 'ns');
          }
        }
      }
    }
  });

  test('Aachen roads can be driven to each motorway and the home parking lot', () => {
    for (const [preset, order] of [['aachen_start', 1], ['aachen_start', 2], ['aachen_finish', 1]]) {
      const { city } = createCity(preset, undefined, true, undefined, false, order);
      city.trafficCars = [];
      city.pedestrians = [];
      const { targetZone, cityGuide: { navigate } } = city.place;
      const hasArrived = () => city.player.x >= targetZone.left && city.player.x <= targetZone.right &&
        city.player.y >= targetZone.top && city.player.y <= targetZone.bottom;
      for (let frame = 0; frame < 3600 && !hasArrived(); frame++) {
        const { player } = city;
        const { aim } = navigate(player);
        const error = Math.atan2(aim.y - player.y, aim.x - player.x) + Math.PI / 2 - player.rotation;
        const arc = Math.atan2(Math.sin(error), Math.cos(error));
        const turn = Math.max(-2.75, Math.min(2.75, arc * 8));
        city.carSpeed = Math.abs(arc) > 0.35 ? 62 : 100;
        assert.ok(city.movePlayer(dt, turn), `${preset} Level ${order}: obstacle at ${player.x}, ${player.y}`);
      }
      assert.ok(hasArrived(), `${preset} Level ${order}: missed destination at ${city.player.x}, ${city.player.y}`);
    }
  });

  test('Köln ignores wrong exits and Aachen triggers confetti only after parking at home', () => {
    const level1 = getLevelById('level_1_aachen_hannover');
    const level2 = getLevelById('level_2_family_summer');
    const { city: start } = createCity('koeln_start', undefined, true, level2.defaultRouteId, false, 2);
    prepareCityUpdate(start, 'koeln_start', level2);
    const completed = [];
    start.bridge.onCitySegmentComplete = (...args) => completed.push(args);
    const wrong = start.place.cityGuide.wrongExits.find(exit => exit.label === 'A3 Frankfurt');
    start.player.setPosition(wrong.x, wrong.y);
    start.update(0, 50);
    assert.equal(start.reverseHintText.text, 'Falsche Ausfahrt · bitte wenden');
    assert.equal(start.reverseHintText.visible, true);
    assert.match(start.guidance, /Zur A4 Aachen/);
    assert.equal(start.cleanRun, true);
    assert.deepEqual(completed, []);
    start.player.setPosition(start.targetZone.centerX, start.targetZone.centerY);
    start.update(50, 50);
    assert.match(start.guidance, /^A4 Aachen erreicht/);
    assert.deepEqual(completed, [['koeln_start', true]]);

    const finish = createCity('aachen_finish', undefined, true, level1.defaultRouteId, true).city;
    prepareCityUpdate(finish, 'aachen_finish', level1);
    let confetti = 0;
    finish.triggerArrivalConfetti = () => { confetti++; };
    finish.update(0, 50);
    assert.match(finish.guidance, /Nach Hause · Pontviertel/);
    finish.player.setPosition(finish.targetZone.centerX, finish.targetZone.centerY);
    for (let frame = 0; frame < 11; frame++) finish.update(50 + frame * 50, 50);
    assert.equal(confetti, 0);
    for (let frame = 11; frame < 15; frame++) finish.update(50 + frame * 50, 50);
    assert.equal(confetti, 1);
  });

  test('Regional city steering reaches the signed targets and preserves their arrival rules', () => {
    const [a, b, c] = route1.routeOptions;
    const level2 = getLevelById('level_2_family_summer');
    const preview = getLevelById('level_7_nordkapp_ultimate');
    for (const [preset, level, route] of [
      ...[a, b, c].map(route => ['hannover_messe', route1, route]),
      ...level2.routeOptions.map(route => ['koeln_start', level2, route]),
      ...[a, c].map(route => ['koeln_ring', route1, route]),
      ['ferry_denmark', preview, preview.routeOptions[0]]
    ]) {
      const { city } = createCity(preset, undefined, true, route.id, true);
      const { player, place: { cityGuide, targetZone } } = city;
      city.trafficCars = [];
      prepareCityUpdate(city, preset, level);
      const arrived = () => player.x >= targetZone.left && player.x <= targetZone.right &&
        player.y >= targetZone.top && player.y <= targetZone.bottom;
      for (let frame = 0; frame < 2400 && !arrived(); frame++) {
        const { aim } = cityGuide.navigate(player);
        const error = Math.atan2(aim.y - player.y, aim.x - player.x) + Math.PI / 2 - player.rotation;
        const arc = Math.atan2(Math.sin(error), Math.cos(error));
        city.carSpeed = Math.abs(arc) > 0.35 ? 62 : 110;
        assert.ok(city.movePlayer(dt, Math.max(-2.75, Math.min(2.75, arc * 8))),
          `${preset} ${route.id} hit an obstacle at ${player.x}, ${player.y}`);
      }
      assert.ok(arrived(), `${preset} ${route.id} missed the target at ${player.x}, ${player.y}`);
      const completions = [];
      city.bridge.onCitySegmentComplete = (...args) => completions.push(args);
      if (cityGuide.wrongExits.length) {
        const position = { x: player.x, y: player.y };
        for (const { x, y } of cityGuide.wrongExits) {
          player.setPosition(x, y);
          city.update(0, 50);
          assert.equal(city.reverseHintText.text, preset === 'koeln_start'
            ? 'Falsche Ausfahrt · bitte wenden' : 'Falsche Auffahrt · bitte wenden');
          assert.equal(city.reverseHintText.visible, true);
        }
        player.setPosition(position.x, position.y);
      }
      if (preset === 'hannover_messe') city.carSpeed = 110;
      city.update(50, 50);
      if (preset === 'hannover_messe') {
        assert.deepEqual(completions, []);
        player.setPosition(targetZone.centerX, targetZone.centerY);
        city.carSpeed = 0;
        for (let frame = 0; frame < 11; frame++) city.update(100 + frame * 50, 50);
        assert.deepEqual(completions, []);
        for (let frame = 11; frame < 15; frame++) city.update(100 + frame * 50, 50);
      }
      assert.deepEqual(completions, [[preset, true]]);
      city.update(1000, 50);
      assert.equal(completions.length, 1);
    }
  });

  test('München and Innsbruck cars and cyclists complete their routes in both themes', () => {
    for (const preset of ['muenchen_start', 'innsbruck_finish']) {
      for (const light of [true, false]) {
        const routeId = light ? 'l3_route_b_fernpass_reschen' : 'l3_route_c_jaufenpass';
        const { city } = createCity(preset, undefined, light, routeId, light);
        assert.ok(city.trafficCars.some(car => car.route.isCyclist));
        assert.ok(city.pedestrians.length > 0 && city.cones.length > 0);
        const laps = city.trafficCars.map(() => 0);
        for (let frame = 0; frame < 60 * 110; frame++) {
          const before = city.trafficCars.map(car => car.wpIndex);
          city.stepTraffic(dt);
          city.trafficCars.forEach((car, index) => {
            if (car.wpIndex < before[index]) laps[index]++;
          });
        }
        assert.ok(laps.every(count => count >= 2), `${preset} light=${light}: ${laps.join(', ')} laps`);
      }
    }
  });

  test('Pass touch steering can overtake and unsafe lane changes add stress only once', t => {
    const level = getLevelById('level_3_alps_winter');
    const { city } = createCity('alpine_pass', undefined, true, level.defaultRouteId, true);
    prepareCityUpdate(city, 'alpine_pass', level);
    const run = mkRun(level);
    run.alpinePass = { legIndex: 0, name: 'Fernpass', chainsFitted: true, complete: false };
    const road = city.place.passRoad;
    const traffic = new AlpinePassTraffic(road, city);
    const stressUpdates = [];
    city.passTraffic = traffic;
    Object.assign(city.bridge, { runState: run, touch: TouchInput, onCityStressChanged: state => stressUpdates.push(state.stress) });
    t.after(releaseAllTouchPointers);

    const placePlayer = (along, side) => {
      const sample = passSample(road, along);
      const { x, y } = passOffset(sample, side);
      city.player.setPosition(x, y).setRotation(Math.atan2(sample.dy, sample.dx) + Math.PI / 2);
      city.travelHeading = undefined;
    };
    const start = road.truck.startPx - 85;
    placePlayer(start, 33);
    city.carSpeed = 150;
    pressTouchPointer(1, 'up');
    city.update(0, 16);
    assert.ok(city.carSpeed < 110 && run.elapsedMinutes > 0);
    assert.match(city.reverseHintText.text, /Überholen möglich/);
    city.updateNavigationAndArrival(0, true);
    assert.match(city.reverseHintText.text, /Glatteis · sanft lenken und bremsen/);
    city.updateNavigationAndArrival(0, false);
    assert.doesNotMatch(city.reverseHintText.text, /Glatteis/);
    const steerAlongStraight = (lane, until) => {
      for (let i = 0; i < 200 && !until(); i++) {
        const player = city.player;
        const goalY = road.path[0].y + lane;
        const heading = Math.atan2(goalY - player.y, 65) + Math.PI / 2;
        const error = heading - player.rotation;
        if (Math.abs(error) > 0.06) pressTouchPointer(2, error < 0 ? 'left' : 'right');
        else releaseTouchPointer(2);
        city.update(16 * (i + 1), 16);
      }
      releaseTouchPointer(2);
      assert.ok(until(), 'the touch-controlled car reached the next phase of the overtake');
    };
    steerAlongStraight(-33, () => passRoadPosition(road, city.player).along > traffic.truckPose.along + 65);
    steerAlongStraight(33, () => passRoadPosition(road, city.player).side > 26);
    assert.equal(city.lastCollision, undefined);
    assert.deepEqual(stressUpdates, []);

    const bend = (road.bends[0][0] + road.bends[0][1]) / 2;
    placePlayer(bend, -26);
    city.carSpeed = 30;
    const initialStress = run.stress;
    city.update(500, 16);
    city.update(516, 16);
    assert.deepEqual(stressUpdates, [initialStress + PASS_NEAR_MISS_STRESS]);
    assert.equal(run.peakStress, run.stress);
    releaseTouchPointer(1);
  });

  test('Only the selected München ramp completes departure and Innsbruck finishes once after parking', () => {
    const level = getLevelById('level_3_alps_winter');
    const start = createCity('muenchen_start', undefined, true, level.routeOptions[2].id, true).city;
    prepareCityUpdate(start, 'muenchen_start', level);
    const completed = [];
    start.bridge.onCitySegmentComplete = (...args) => completed.push(args);
    const wrong = start.place.cityGuide.wrongExits.find(exit => exit.label === 'A95 Garmisch');
    start.player.setPosition(wrong.x, wrong.y);
    start.update(0, 50);
    assert.equal(start.reverseHintText.visible, true);
    assert.match(start.reverseHintText.text, /Falsche Auffahrt/);
    assert.match(start.guidance, /A8 Salzburg/);
    assert.equal(start.cleanRun, true);
    assert.deepEqual(completed, []);
    start.player.setPosition(start.targetZone.centerX, start.targetZone.centerY);
    start.update(50, 50);
    assert.equal(start.reverseHintText.visible, false);
    assert.deepEqual(completed, [['muenchen_start', true]]);

    const finish = createCity('innsbruck_finish', undefined, true, 'l3_route_b_fernpass_reschen', false).city;
    prepareCityUpdate(finish, 'innsbruck_finish', level);
    finish.bridge.onCitySegmentComplete = (...args) => completed.push(args);
    finish.update(0, 50);
    assert.match(finish.guidance, /Innsbruck-West/);
    const { goal } = finish.place.cityGuide.approach;
    finish.player.setPosition(goal.x, goal.y);
    finish.update(50, 50);
    assert.match(finish.guidance, /Hotelparkplatz/);
    finish.player.setPosition(finish.targetZone.centerX, finish.targetZone.centerY);
    for (let frame = 0; frame < 11; frame++) finish.update(100 + frame * 50, 50);
    assert.equal(completed.length, 1);
    for (let frame = 0; frame < 4; frame++) finish.update(650 + frame * 50, 50);
    assert.deepEqual(completed, [['muenchen_start', true], ['innsbruck_finish', true]]);
  });

  test('City steering follows both roads out of München and both ramps into Innsbruck', () => {
    for (const preset of ['muenchen_start', 'innsbruck_finish']) {
      for (const routeId of ['l3_route_b_fernpass_reschen', 'l3_route_c_jaufenpass']) {
        const { city } = createCity(preset, undefined, false, routeId, false);
        city.trafficCars = [];
        city.pedestrians = [];
        const { targetZone, cityGuide: { approach, navigate } } = city.place;
        let approachReached = !approach;
        const hasArrived = () => city.player.x >= targetZone.left && city.player.x <= targetZone.right &&
          city.player.y >= targetZone.top && city.player.y <= targetZone.bottom;
        for (let frame = 0; frame < 3600 && !hasArrived(); frame++) {
          const { player } = city;
          if (approach && Math.hypot(approach.goal.x - player.x, approach.goal.y - player.y) < 54) approachReached = true;
          const { aim } = approachReached ? navigate(player) : approach.navigate(player);
          const error = Math.atan2(aim.y - player.y, aim.x - player.x) + Math.PI / 2 - player.rotation;
          const arc = Math.atan2(Math.sin(error), Math.cos(error));
          const turn = Math.max(-2.75, Math.min(2.75, arc * 8));
          city.carSpeed = Math.abs(arc) > 0.35 ? 62 : 100;
          assert.ok(city.movePlayer(dt, turn), `${preset} ${routeId} contact at ${player.x}, ${player.y}`);
        }
        assert.ok(hasArrived() && approachReached, `${preset} ${routeId} missed its destination`);
      }
    }
  });

  test('Static property damage uses absolute impact speed and three half-open tiers', () => {
    for (const speed of [0, 16, 59.99, -59.99]) assert.equal(evaluatePropertyDamage(speed), null);
    for (const speed of [60, -60, 109.99]) assert.equal(evaluatePropertyDamage(speed).points, 8);
    for (const speed of [110, -115, 199.99]) assert.equal(evaluatePropertyDamage(speed).points, 18);
    for (const speed of [200, -200, 230]) assert.equal(evaluatePropertyDamage(speed).points, 30);
  });

  test('The first hard Aachen property impact marks the spot with no penalty or pause', () => {
    const { city } = createCity('aachen_start', undefined, true, route1.defaultRouteId, false, 1);
    prepareCityUpdate(city, 'aachen_start', route1);
    const run = mkRun(route1);
    city.bridge.runState = run;
    city.cameras = { main: { shake() {} } };
    city.add.circle = sprite;
    let expire;
    city.time = { delayedCall(_ms, callback) { expire = callback; return { remove() {} }; } };

    city.carSpeed = 200;
    city.hitProperty('worldEdge', city.carSpeed, { x: 303, y: 180 });
    assert.equal(city.carSpeed, 200);
    assert.equal(run.propertyDamagePenaltyPoints, undefined);
    assert.equal(run.propertyDamageEur, 0);
    assert.equal(city.bridge.paused, false);
    assert.equal(run.aachenDepartureGraceUsed, true);
    assert.deepEqual(city.damageEvents, []);
    assert.equal(city.departureImpact.x, 303);
    assert.equal(city.departureImpact.y, 180);
    city.updateNavigationAndArrival(0, false);
    assert.equal(city.reverseHintText.text, 'Zurück auf die Fahrspur');
    city.carSpeed = 0;
    city.updateNavigationAndArrival(0, false);
    assert.ok(city.navArrow.scale > 1.5);
    city.carSpeed = 20;
    city.updateNavigationAndArrival(0, false);
    assert.equal(city.navArrow.scale, 1);
    expire();

    city.carSpeed = 200;
    city.hitProperty('water', city.carSpeed);
    assert.equal(city.bridge.paused, false);
    assert.deepEqual(city.damageEvents, [evaluatePropertyDamage(200)]);
  });

  test('Aachen traffic accidents count without consuming the first hard property contact', () => {
    const { city } = createCity('aachen_start');
    const run = mkRun(route1);
    Object.assign(city.bridge, { runState: run, onCollisionEvent: assert.fail, onCityPoliceStop: assert.fail });
    city.cameras = { main: { shake() {} } };
    delete city.handleCollision;

    city.carSpeed = 230;
    city.handleCollision('car', city.player.x, city.player.y - 15, 10);
    assert.equal(city.carSpeed, 0);
    assert.equal(city.bridge.paused, false);
    assert.equal(run.collisionsCount, 1);
    assert.ok(!run.aachenDepartureGraceUsed);
  });

  test('The hard-contact protection is limited to the first Level 1 city departure', () => {
    const { useAachenDepartureGrace } = game;
    const laterStops = ['charger_park', 'hannover_messe', 'aachen_finish', 'autobahn'];
    for (const preset of laterStops) assert.equal(useAachenDepartureGrace(mkRun(route1), preset, 230), false);
    assert.equal(useAachenDepartureGrace(mkRun(getLevelById('level_2_family_summer')), 'aachen_start', 230), false);
    const run = mkRun(route1);
    assert.equal(useAachenDepartureGrace(run, 'aachen_start', 199), false);
    assert.equal(useAachenDepartureGrace(run, 'aachen_start', 200), true);
    assert.equal(useAachenDepartureGrace(run, 'aachen_start', 200), false);
    assert.equal(evaluatePropertyDamage(230).points, 30);
  });

  test('Charger posts trigger property damage before the car bumper reaches the post', t => {
    t.mock.method(Math, 'random', () => 0.5);
    const station = getChargerById('chg_herford_tesla');
    for (const direction of [-1, 1]) {
      const { city, images } = createCity('charger_park', station, false);
      const post = images.find(image => image.texture.key === `charger_${station.network}`);
      city.player.setPosition(post.x - direction * 48, post.y - 1).setRotation(direction * Math.PI / 2);
      city.carSpeed = 230;
      for (let steps = 0; steps < 30 && !city.damageEvents.length; steps++) {
        assert.equal(city.movePlayer(dt, 0), true);
      }
      assert.deepEqual(city.damageEvents.map(damage => damage.points), [30]);
      assert.ok(Math.abs(city.player.x - post.x) > 27, 'car bumper stopped short of the charger');
      assert.equal(city.bridge.paused, false);
      assert.equal(city.lastCollision, undefined);
    }
  });

  test('A static contact rearms only after the capsule clears the 6 px margin', () => {
    const { city } = createCity('aachen_start');
    const wall = { x: 200, y: 90, w: 1, h: 60 };
    city.obstacleRects = [wall];
    city.obstacleCircles = city.trafficCars = city.pedestrians = [];
    city.physics.world.pause = assert.fail;
    city.player.setPosition(177, 120).setRotation(Math.PI / 2);
    const drive = (speed, steps) => {
      city.carSpeed = speed;
      for (let i = 0; i < steps; i++) {
        assert.equal(city.movePlayer(dt, 0), true);
        assert.ok(!capsuleOverlapsRect(vehicleCapsule(city.player.x, city.player.y, city.player.rotation), wall));
        assert.equal(city.bridge.paused, false);
      }
    };
    drive(230, 60);
    assert.ok(city.player.x <= 178);
    assert.deepEqual(city.damageEvents.map(damage => damage.points), [30]);
    drive(-60, 5);
    drive(110, 10);
    assert.deepEqual(city.damageEvents.map(damage => damage.points), [30]);
    drive(-60, 7);
    drive(110, 10);
    assert.deepEqual(city.damageEvents.map(damage => damage.points), [30, 18]);
    assert.equal(city.cleanRun, true);
  });

  test('The car keeps its tangential speed and moves along buildings, water and world edges', () => {
    for (const kind of ['building', 'water', 'world', 'reverse']) {
      const { city } = createCity('aachen_start');
      const wall = { x: 200, y: 0, w: 10, h: 360 };
      city.obstacleRects = kind === 'building' || kind === 'reverse' ? [wall] : [];
      city.place.water = kind === 'water' ? [wall] : [];
      city.worldW = kind === 'world' ? wall.x : 500;
      city.obstacleCircles = city.trafficCars = city.pedestrians = [];
      city.physics.world.pause = assert.fail;
      const reverse = kind === 'reverse';
      const rotation = Math.PI / 4 + (reverse ? Math.PI : 0);
      city.player.setPosition(180, 120).setRotation(rotation);
      city.carSpeed = reverse ? -115 : 230;
      const speed = city.carSpeed;
      assert.equal(city.movePlayer(dt, 0), true);
      assert.ok(city.player.x <= 200 - (14 + 8 * Math.SQRT1_2));
      assert.ok(Math.abs(city.player.y - (120 - Math.abs(speed) * Math.SQRT1_2 * dt)) < 0.02);
      assert.ok(Math.abs(city.carSpeed - speed * Math.SQRT1_2) < 1e-6);
      for (let i = 0; i < 15; i++) {
        const lastY = city.player.y;
        assert.equal(city.movePlayer(dt, 0), true);
        assert.ok(city.player.y < lastY);
        assert.ok(city.player.x <= 200 - (14 + 8 * Math.SQRT1_2));
      }
      assert.deepEqual(city.damageEvents.map(damage => damage.points), [reverse ? 18 : 30]);
      assert.equal(city.bridge.paused, false);
    }
  });

  test('Two objects can make distinct contacts at a corner without either being crossed', () => {
    const { city } = createCity('aachen_start');
    const walls = [{ x: 200, y: 101, w: 3, h: 90 }, { x: 120, y: 98, w: 80, h: 3 }];
    city.obstacleRects = walls;
    city.obstacleCircles = city.trafficCars = city.pedestrians = [];
    city.player.setPosition(180, 126).setRotation(Math.PI / 4);
    city.carSpeed = 230;
    for (let i = 0; i < 12; i++) {
      assert.equal(city.movePlayer(dt, 0), true);
      const shape = vehicleCapsule(city.player.x, city.player.y, city.player.rotation);
      assert.ok(!walls.some(wall => capsuleOverlapsRect(shape, wall)));
    }
    assert.deepEqual([...city.propertyContacts], walls);
    assert.deepEqual(city.damageEvents.map(damage => damage.points), [30, 18]);
    assert.equal(city.bridge.paused, false);
  });

  test('Parked cars use property damage and moving cars use the opponent collision flow', t => {
    t.mock.method(Math, 'random', () => 0.5);
    const station = getChargerById('chg_herford_tesla');
    const { city } = createCity('charger_park', station, false);
    city.player.setPosition(850, 45).setRotation(Math.PI / 2);
    city.trafficCars[0].sprite.setPosition(905, 45).setRotation(0);
    city.carSpeed = 230;
    for (let steps = 0; steps < 30; steps++) if (!city.movePlayer(dt, 0)) break;
    assert.equal(city.lastCollision, 'car');
    assert.deepEqual(city.damageEvents, []);

    const parked = city.place.parkedVehicles[0];
    city.trafficCars = [];
    city.lastCollision = undefined;
    city.player.setPosition(parked.x + parked.w / 2, parked.y + parked.h + 22).setRotation(0);
    city.carSpeed = 230;
    assert.equal(city.movePlayer(dt, 0), true);
    assert.equal(city.lastCollision, undefined);
    assert.deepEqual(city.damageEvents.map(damage => damage.points), [30]);
    assert.ok(!capsuleOverlapsRect(vehicleCapsule(city.player.x, city.player.y, city.player.rotation), parked));
  });

  test('City traffic accidents score with or without fault while an off-camera patrol leaves no dialog', () => {
    for (const [kind, speed, otherY, otherSpeed] of [
      ['car', 60, 115, 120], ['car', 230, 85, 10], ['cyclist', 60, 85, 10], ['pedestrian', 120, 85, 10]
    ]) {
      const { city } = createCity('koeln_ring');
      const run = mkRun();
      Object.assign(city.bridge, {
        runState: run, onCollisionEvent: assert.fail, onCityPoliceStop: assert.fail, onCityPoliceActive: assert.fail,
        onPropertyImpact: assert.fail
      });
      city.player.setPosition(100, 100).setRotation(0);
      city.cameras = { main: { shake() {} } };
      delete city.handleCollision;
      city.carSpeed = speed;
      city.handleCollision(kind, 100, otherY, otherSpeed);
      assert.equal(city.bridge.paused, false);
      assert.equal(city.carSpeed, 0);
      assert.equal(run.collisionsCount, 1);
      assert.equal(run.incidentLog.length, 0);
      assert.equal(city.cleanRun, false);
      assert.equal(run.propertyDamageEur, 0);
      assert.ok(!city.police);
    }
  });

  test('An unwitnessed city collision next recovers on free roadway with blinking grace and moving traffic', () => {
    const { city } = createCity('aachen_start');
    prepareCityUpdate(city, 'aachen_start', route1);
    const run = mkRun(route1);
    Object.assign(city.bridge, { runState: run, onCollisionEvent: assert.fail, onCityPoliceStop: assert.fail });
    city.cameras = { main: { shake() {} } };
    delete city.handleCollision;

    const hitAt = { x: 2720, y: 1240 };
    city.player.setPosition(hitAt.x, hitAt.y).setRotation(Math.PI / 2);
    const [first, second] = city.trafficCars;
    city.trafficCars = [first, second];
    for (const [car, x] of [[first, 2764], [second, 2808]]) {
      car.sprite.setPosition(x, hitAt.y).setRotation(Math.PI / 2);
      car.route = { path: [{ x, y: hitAt.y }, { x: 3100, y: hitAt.y }], speed: 90 };
      car.wpIndex = 1;
    }
    city.carSpeed = 100;
    assert.equal(city.movePlayer(dt, 0), false);
    assert.equal(run.collisionsCount, 1);
    assert.equal(city.bridge.paused, false);
    assert.equal(city.player.x, hitAt.x);
    assert.equal(city.collisionGraceSec, 0);

    city.update(0, 50);
    const relocated = vehicleCapsule(city.player.x, city.player.y, city.player.rotation);
    assert.ok(city.player.x > hitAt.x);
    assert.equal(city.player.y, hitAt.y + MAPPED_CITY_LANE_OFFSET);
    assert.equal(city.player.rotation, Math.PI / 2);
    assert.ok(capsuleOnRoad(relocated, city.place.roadSurface));
    assert.ok(!city.hitsObstacle(relocated));
    const { box } = city.intersections[0];
    assert.ok(!capsuleOverlapsRect(relocated, { x: box.x, y: box.y, w: box.width, h: box.height }));
    assert.ok(city.trafficCars.every(car => !capsulesOverlap(relocated, trafficShape(car)) && car.ghostSec > 0));
    assert.ok(first.sprite.x > 2764 && second.sprite.x > 2808);
    assert.equal(city.collisionGraceSec, COLLISION_GRACE_SEC);
    assert.equal(city.player.alpha, 0.45);

    const trafficPosition = { x: first.sprite.x, y: first.sprite.y };
    first.sprite.setPosition(city.player.x + 38, city.player.y);
    city.carSpeed = 230;
    assert.equal(city.movePlayer(dt, 0), true, 'grace ignores moving traffic');
    city.hitProperty({ x: city.player.x, y: city.player.y, w: 15, h: 15 }, city.carSpeed);
    assert.deepEqual(city.damageEvents, []);
    assert.equal(run.collisionsCount, 1);
    assert.equal(city.bridge.paused, false);
    first.sprite.setPosition(trafficPosition.x, trafficPosition.y);
    for (let frame = 0; frame < 42; frame++) city.update(frame * 50, 50);
    assert.equal(city.collisionGraceSec, 0);
    assert.equal(city.player.alpha, 1);
    assert.equal(first.ghostSec, 0);
    assert.ok(second.sprite.x > 2808 + 2 * second.route.speed);
    first.sprite.setPosition(city.player.x + 44, city.player.y);
    city.carSpeed = 100;
    assert.equal(city.movePlayer(dt, 0), false);
    assert.equal(run.collisionsCount, 2);
  });

  test('Blocked city traffic ghosts through other cars and static footprints after the deadlock timeout', () => {
    const { city } = createCity('aachen_start');
    city.intersections = city.pedestrians = city.obstacleRects = city.obstacleCircles = [];
    city.player.setPosition(500, 300);
    const [east, west] = city.trafficCars;
    city.trafficCars = [east, west];
    const route = (car, x, target) => {
      car.sprite.setPosition(x, 300).setRotation(Math.sign(target - x) * Math.PI / 2);
      car.route = { path: [{ x, y: 300 }, { x: target, y: 300 }], speed: 100 };
      car.wpIndex = 1;
      car.blockedSec = car.ghostSec = 0;
    };
    route(east, 700, 950);
    route(west, 744, 550);
    const runUntilTimeout = () => {
      for (let frame = 0; frame < Math.ceil(TRAFFIC_DEADLOCK_SEC / dt) - 1; frame++) city.stepTraffic(dt);
      assert.equal(east.sprite.x, 700);
      assert.equal(east.ghostSec, 0);
      for (let frame = 0; frame < 2; frame++) city.stepTraffic(dt);
      assert.ok(east.ghostSec > 0 && east.sprite.x > 700);
    };
    runUntilTimeout();
    for (let frame = 0; frame < 45; frame++) city.stepTraffic(dt);
    assert.ok(east.sprite.x > west.sprite.x);
    assert.ok(!capsulesOverlap(trafficShape(east), trafficShape(west)));

    city.trafficCars = [east];
    city.obstacleRects = [{ x: 722, y: 270, w: 80, h: 60 }];
    route(east, 700, 950);
    runUntilTimeout();
    for (let frame = 0; frame < 85; frame++) city.stepTraffic(dt);
    assert.ok(east.sprite.x > 824 && !city.hitsObstacle(trafficShape(east)));
  });

  test('Pass collisions resume on a free road capsule while the truck and oncoming cars keep moving', () => {
    const level = getLevelById('level_3_alps_winter');
    const { city } = createCity('alpine_pass', undefined, true, level.defaultRouteId, true);
    prepareCityUpdate(city, 'alpine_pass', level);
    const run = mkRun(level);
    const hits = [];
    Object.assign(city.bridge, { runState: run, onCollisionEvent: info => hits.push(info) });
    city.cameras = { main: { shake() {} } };
    delete city.handleCollision;
    const road = city.place.passRoad;
    const traffic = new AlpinePassTraffic(road, city);
    city.passTraffic = traffic;
    const playerAtTruck = gap => {
      const truck = passVehiclePose(road, road.truck, traffic.elapsed);
      const { x, y } = passOffset(passSample(road, truck.along - gap), road.truck.sidePx);
      city.player.setPosition(x, y).setRotation(truck.rotation);
    };
    playerAtTruck(56);
    city.carSpeed = 230;
    assert.equal(city.movePlayer(dt, 0), false);
    assert.equal(hits.length, 1);
    assert.equal(run.collisionsCount, 1);
    assert.equal(city.bridge.paused, true);
    city.update(5000, 50);
    assert.equal(traffic.elapsed, 0);

    city.bridge.paused = false;
    city.update(0, 50);
    const { x, y, rotation } = city.player;
    const relocated = vehicleCapsule(x, y, rotation);
    assert.ok(passRoadContains(road, relocated));
    assert.ok(Math.abs(passRoadPosition(road, { x, y }).side - PASS_LANE_OFFSET) < 1);
    assert.equal(traffic.obstructs(relocated), false);
    assert.equal(city.collisionGraceSec, COLLISION_GRACE_SEC);
    assert.ok(traffic.elapsed > 0);

    playerAtTruck(0);
    city.carSpeed = 200;
    assert.equal(city.movePlayer(dt, 0), true);
    assert.equal(hits.length, 1);
    assert.equal(run.collisionsCount, 1);
    city.player.setPosition(x, y).setRotation(rotation);
    city.carSpeed = 0;
    for (let frame = 0; frame < 42; frame++) city.update(frame * 50, 50);
    assert.equal(city.collisionGraceSec, 0);
    playerAtTruck(56);
    city.carSpeed = 230;
    assert.equal(city.movePlayer(dt, 0), false);
    assert.equal(hits.length, 2);
    assert.equal(run.collisionsCount, 2);
  });

  test('Low-speed contacts in city and pass scenes give feedback without a penalty or recovery', () => {
    for (const preset of ['aachen_start', 'alpine_pass']) {
      const { city } = createCity(preset);
      delete city.handleCollision;
      const run = mkRun(route1);
      const before = structuredClone(run);
      Object.assign(city.bridge, { runState: run, onCollisionEvent: assert.fail, onPropertyImpact: assert.fail });
      const originalPose = { x: city.player.x, y: city.player.y };
      let bumps = 0;
      city.cameras = { main: { shake() { bumps++; } } };
      for (const kind of ['car', 'cyclist', 'pedestrian', 'obstacle', 'property']) {
        city.bumpFeedbackSec = 0;
        city.carSpeed = 59.99;
        if (kind === 'property') city.hitProperty('worldEdge', city.carSpeed);
        else city.handleCollision(kind, originalPose.x, originalPose.y, 10);
        assert.equal(city.carSpeed, kind === 'obstacle' ? -59.99 * 0.4 : kind === 'property' ? 59.99 : 0);
        assert.deepEqual(run, before);
        assert.equal(city.bridge.paused, false);
        assert.equal(city.collisionGraceSec, 0);
        assert.equal(city.collisionRecoveryHeading, undefined);
        assert.equal(city.player.x, originalPose.x);
        assert.equal(city.player.y, originalPose.y);
      }
      assert.equal(bumps, 5);
    }
  });

  test('Construction cones fling away, count once each, and only increase stress', () => {
    const { city, images } = createCity('aachen_start');
    const [first, second] = images.filter(image => image.texture.key === 'cone');
    const run = mkRun(route1);
    run.completed = false;
    city.bridge.runState = run;
    const hudStressUpdates = [];
    city.bridge.onCityStressChanged = current => hudStressUpdates.push(current.stress);
    city.trafficCars = [];
    city.pedestrians = [];
    const flung = [];
    city.tweens = { add(tween) { flung.push(tween); } };
    const hit = cone => {
      city.player.setPosition(cone.x - 27, cone.y).setRotation(Math.PI / 2);
      city.carSpeed = 230;
      assert.equal(city.movePlayer(dt, 0), true);
      assert.ok(city.player.x > cone.x - 27);
      assert.equal(city.carSpeed, 230);
    };
    const original = structuredClone(run);
    const directScoring = current => evaluateRun(route1, current, true).subScores.decisions;
    hit(first);
    assert.deepEqual(run, { ...original, stress: 21, peakStress: 21 });
    hit(first);
    assert.deepEqual(run, { ...original, stress: 21, peakStress: 21 });
    hit(second);
    assert.deepEqual(run, { ...original, stress: 22, peakStress: 22 });
    assert.deepEqual(hudStressUpdates, [21, 22]);
    assert.deepEqual(flung.map(tween => tween.targets), [first, second]);
    assert(flung.every(tween => tween.x !== tween.targets.x));
    assert.equal(directScoring(run), directScoring(original));
    assert.equal(city.bridge.paused, false);
    assert.equal(city.lastCollision, undefined);
    assert.deepEqual(city.damageEvents, []);
  });
}

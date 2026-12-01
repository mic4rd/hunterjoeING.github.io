import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    AutobahnCockpit, AutobahnScene, COCKPIT_HEIGHT_PX, COCKPIT_NEED_THRESHOLD, COCKPIT_PADDING_PX,
    DrivingHUD, SHOWROOM_CAMERA, SHOWROOM_WIDTH, SHOWROOM_HEIGHT, ShowroomRaster, VEHICLES,
    applyPause, applyUnplannedToiletStop, cockpitReadoutLayout, cockpitViewport, createShowroomCar, drivingOverlayOpen, highwayDisplay, predictLiveTripSoc,
    ERoadtripController, formatClock, getChargerById, getEdgeById, showroomDeck, showroomProfile, showroomProjection, stopKey, wheelContacts
  } = game;
  const { route1, mkRun, near } = createFixtures(game);
  const input = { socPct: 94.6, stress: 59.9, bladderNeed: 12, hungerNeed: 45, elapsedMinutes: 17.1 };
  const pred = {
    nextStopName: 'Tesla Supercharger Kamen V4', nextStopKind: 'charger',
    exactArrivalNextSocPct: 83.6, distanceToNextKm: 26.7, driveMinutesToNext: 67.6
  };

  test('cockpit formats signed arrival SoC, rounded distance and both game clocks', () => {
    const normal = highwayDisplay(route1, input, pred, 1);
    assert.deepEqual(normal, {
      socPct: 94.6, socText: '95 %', nextStop: 'Kamen V4', nextStopIcon: '⚡',
      reachesNext: true, nextStatus: 'Ankunft mit 84%', distanceToNextKm: 27,
      currentClock: '7:17', arrivalClock: '8:25', timeScale: '1×', needs: ''
    });
    const goal = { ...pred, nextStopKind: 'destination', nextStopName: 'Ziel Montpellier' };
    assert.equal(highwayDisplay(route1, input, goal, 1).nextStop, 'Montpellier');
    assert.equal(highwayDisplay(route1, input, goal, 1).nextStopIcon, '🏁');
    assert.equal(goal.nextStopName, 'Ziel Montpellier');
    const turn = { ...pred, nextStopKind: 'turnaround', nextStopName: 'Hannover Messe' };
    assert.equal(highwayDisplay(route1, input, turn, 1).nextStopIcon, '🏁');
    for (const [arrival, expected] of [[0, '0%'], [-0.4, '0%'], [-3.2, '−3%']]) {
      const low = highwayDisplay(route1, { ...input, socPct: -3 }, { ...pred, exactArrivalNextSocPct: arrival }, 15);
      assert.equal(low.reachesNext, false);
      assert.equal(low.nextStatus, 'Ankunft mit ' + expected);
      assert.equal(low.socText, '0 %');
      assert.equal(low.timeScale, '15×');
    }
    const close = highwayDisplay(route1, input, { ...pred, exactArrivalNextSocPct: 0.1 }, 5);
    assert.equal(close.reachesNext, true);
    assert.equal(close.nextStatus, 'Ankunft mit 0%');
    assert.equal(close.timeScale, '5×');
    assert.equal(highwayDisplay(route1, input, { ...pred, distanceToNextKm: 26.4 }, 1).distanceToNextKm, 26);
    assert.equal(highwayDisplay(route1, input, { ...pred, distanceToNextKm: -1.6 }, 1).distanceToNextKm, 0);
  });

  test('the cockpit only names needs at or above the raw 60 percent threshold', () => {
    assert.equal(COCKPIT_NEED_THRESHOLD, 60);
    assert.equal(highwayDisplay(route1, input, pred, 5).needs, '');
    assert.equal(highwayDisplay(route1, { ...input, stress: 60, bladderNeed: 79.6, hungerNeed: 59.9 }, pred, 5).needs,
      'Stress 60% · WC 80%');
    assert.equal(highwayDisplay(route1, { ...input, stress: 82, bladderNeed: 75, hungerNeed: 60 }, pred, 5).needs,
      'Stress 82% · WC 75% · Hunger 60%');
  });

  function setupCockpit(t, { target = 130, timeScale = 1 } = {}) {
    const root = new DomStub();
    const cockpit = new DomStub();
    const listeners = new Map();
    const run = mkRun(route1);
    const updates = [];
    const actions = [];
    const bridge = { runState: run, timeScale, paused: false };
    const controller = Object.assign(Object.create(ERoadtripController.prototype), { level: route1, bridge });
    let blocked = false;
    const previousActiveElement = document.activeElement;
    const layout = cockpitReadoutLayout(390, 585);
    cockpit.style = { setProperty() {} };
    t.mock.method(document, 'addEventListener', (type, listener) => listeners.set(type, listener));
    t.after(() => { document.activeElement = previousActiveElement; });
    run.plan.legPlans[0].targetSpeedKmh = target;
    const hud = new DrivingHUD(root, new DomStub(), {
      onHighwayDisplay: display => updates.push(display),
      onStopSkipDecision: (key, action) => controller.changeRoadStopSkip(key, action),
      onSpeedChange: next => {
        run.plan.legPlans.find(plan => plan.legIndex === run.currentLegIndex).targetSpeedKmh = next;
        update();
      },
      onTimeScaleChange: next => { timeScale = next; update(); },
      onToggleMapPreview: () => actions.push('trip-plan'),
      onForceEarlierStop: () => actions.push('replan'),
      onUnplannedToiletStop: () => actions.push('toilet'),
      onTailgate: () => actions.push('flash'),
      isHighwayInputBlocked: () => blocked
    }, cockpit);
    controller.drivingHUD = hud;
    const update = (level = route1) => hud.update(level, run, timeScale);
    const node = id => cockpit.querySelector('#' + id);
    const button = (id, panel) => {
      const btn = node(id);
      btn.closest = selector => selector === '[hidden]' && (btn.hidden || (panel && node(panel).hidden)) ? btn : null;
      btn.focus = () => { document.activeElement = btn; };
      return btn;
    };
    hud.setMode('autobahn');
    hud.setCockpitLayout(layout);
    update();
    return { hud, root, cockpit, run, updates, update, button, node, actions, listeners, block: () => { blocked = true; } };
  }

  test('the next-charger readout renders Ankunft mit 84% above 27km • 8:25', t => {
    const { cockpit, run, update } = setupCockpit(t);
    run.plan.vehicleId = 'tesla_model_3_highland';
    run.plan.plannedStops = [{ legIndex: 2, chargerId: 'chg_kamen_tesla', targetSocPct: 80 }];
    run.currentLegIndex = 1;
    run.legProgressKm = 86.8;
    run.socPct = 91;
    run.elapsedMinutes = 69;
    update();

    const field = name => cockpit.querySelector(`[data-field="${name}"]`).textContent;
    assert.equal(field('next-stop'), 'Kamen V4');
    assert.equal(field('next-status'), 'Ankunft mit 84%');
    assert.equal(field('arrival-distance') + field('arrival-clock'), '27km • 8:25');
    assert.equal(field('current-clock'), '8:09');
  });

  test('highway HUD keeps the forecast and the stop card and moves driving controls into the cockpit', t => {
    const { hud, root, cockpit, run, updates, update, node } = setupCockpit(t);
    const prediction = predictLiveTripSoc(route1, run);
    assert.deepEqual(updates, [highwayDisplay(route1, run, prediction, 1)]);
    assert.match(root.innerHTML, /dhud-stop-card/);
    assert.match(root.innerHTML, /dhud-replan-feedback/);
    assert.doesNotMatch(root.innerHTML + cockpit.innerHTML, /Fahrsteuerung|<details|type="range"|dhud-presets/);
    const a11y = cockpit.querySelector('[data-field="cockpit-a11y"]');
    assert.equal(cockpit.querySelector('[data-field="next-icon"]').textContent, '🏁');
    assert.equal(cockpit.querySelector('[data-field="current-clock"]').textContent, '7:00');
    const arrivalClock = formatClock(route1, prediction.driveMinutesToNext);
    const distance = Math.round(prediction.distanceToNextKm);
    assert.equal(cockpit.querySelector('[data-field="arrival-distance"]').textContent
      + cockpit.querySelector('[data-field="arrival-clock"]').textContent, `${distance}km • ${arrivalClock}`);
    const stopLabel = node('cockpit-stop').getAttribute('aria-label');
    assert.match(stopLabel, new RegExp(`^Nächster Halt: Hannover Messe, Ankunft mit −?\\d+%, ${distance} Kilometer, ${arrivalClock} Uhr$`));
    assert.ok(a11y.textContent.includes(stopLabel));
    assert.match(a11y.textContent, /Aktuelle Uhrzeit 7:00 Uhr/);
    assert.match(a11y.textContent, /Ist-Tempo 130 km\/h.*Unbeschränkt.*Zeitraffer 1×/);
    run.currentSpeedKmh = 77.6;
    run.highwaySignKmh = 80;
    run.highwaySignLegIndex = run.currentLegIndex;
    run.speedCapLabel = 'Baustelle';
    update();
    assert.match(a11y.textContent, /Ist-Tempo 78 km\/h.*Tempolimit 80 km\/h/);
    assert.equal(cockpit.querySelector('[data-field="tempo-cap"]').textContent, 'Baustelle');
    assert.match(node('cockpit-speed').getAttribute('aria-label'), /Ist-Tempo 78 km\/h.*Tempolimit 80 km\/h/);

    hud.setMode('city');
    hud.update(route1, run, 1, 'Zur A544 · 400 m');
    assert.equal(updates.length, 2);
    assert.equal(cockpit.hidden, true);
    assert.match(root.innerHTML, /dhud-city-hint/);
    assert.equal(root.querySelector('[data-field="route"]').textContent, 'Zur A544 · 400 m');
  });

  test('a planned charger offers both actions beyond 15 km, keeps them after Anfahren, and supports undo until the exit', t => {
    const { root, cockpit, run, update } = setupCockpit(t);
    const charger = getChargerById('chg_aachener_land_ionity');
    const exitKm = charger.edgeProgress * getEdgeById(charger.edgeId).distanceKm;
    run.plan.plannedStops = [{ legIndex: 0, chargerId: charger.id, targetSocPct: 80 }];
    run.socPct = 100;
    run.plan.vehicleId = 'tesla_model_3_highland';
    run.legProgressKm = exitKm - 20;
    const card = root.querySelector('.dhud-stop-card');
    const keep = card.querySelector('[data-stop-action="keep"]');
    const skip = card.querySelector('[data-stop-action="skip"]');
    const undo = card.querySelector('[data-stop-action="undo"]');
    const icon = cockpit.querySelector('[data-field="next-icon"]');
    const distance = cockpit.querySelector('[data-field="arrival-distance"]');
    update();
    assert.equal(card.hidden, false);
    assert.match(card.querySelector('[data-field="skip-title"]').textContent, /in 20 km/);
    assert.equal(icon.textContent, '⚡');
    assert.equal(distance.textContent, '20km • ');
    assert.deepEqual([keep.hidden, skip.hidden, skip.disabled, undo.hidden], [false, false, false, true]);

    keep.click();
    update();
    assert.equal(card.hidden, false);
    assert.equal(keep.getAttribute('aria-pressed'), 'true');
    assert.equal(skip.hidden, false);
    skip.click();
    assert.deepEqual(run.skippedStopKeys, [stopKey(0, charger.id)]);
    assert.equal(icon.textContent, '🏁');
    const skipped = predictLiveTripSoc(route1, run);
    assert.equal(distance.textContent, `${Math.round(skipped.distanceToNextKm)}km • `);
    assert.equal(cockpit.querySelector('[data-field="arrival-clock"]').textContent, formatClock(route1, skipped.driveMinutesToNext));
    assert.deepEqual([card.hidden, keep.hidden, skip.hidden, undo.hidden], [false, true, true, false]);
    undo.click();
    assert.deepEqual(run.skippedStopKeys, []);
    assert.equal(icon.textContent, '⚡');
    assert.equal(distance.textContent, '20km • ');
    assert.deepEqual([keep.hidden, skip.hidden, undo.hidden], [false, false, true]);

    skip.click();
    run.legProgressKm = exitKm;
    undo.click();
    assert.deepEqual(run.skippedStopKeys, [stopKey(0, charger.id)], 'a stale undo button cannot restore a reached exit');
    update();
    assert.equal(card.hidden, true);
    run.legProgressKm += 1;
    update();
    assert.equal(card.hidden, true);
  });

  test('cockpit strips the destination prefix from the readout and its accessible label', t => {
    const { cockpit, root, run, update, node } = setupCockpit(t);
    const { route2 } = createFixtures(game);
    const level2Run = mkRun(route2);
    level2Run.currentLegIndex = level2Run.plan.legPlans.length - 1;
    const prediction = predictLiveTripSoc(route2, level2Run);
    assert.equal(prediction.nextStopName, 'Ziel Montpellier');
    Object.assign(run, level2Run);
    update(route2);
    assert.equal(cockpit.querySelector('[data-field="next-stop"]').textContent, 'Montpellier');
    assert.match(node('cockpit-stop').getAttribute('aria-label'), /^Nächster Halt: Montpellier, Ankunft mit /);
    assert.equal(cockpit.querySelector('[data-field="arrival-distance"]').textContent, `${Math.round(prediction.distanceToNextKm)}km • `);
    assert.doesNotMatch(cockpit.querySelector('[data-field="cockpit-a11y"]').textContent, /Ziel Montpellier|reicht/i);
    const card = root.querySelector('.dhud-stop-card');
    assert.equal(card.hidden, true);

    run.socPct = 5;
    run.plan.plannedStops = [{ legIndex: run.currentLegIndex, chargerId: 'chg_orange_tesla', targetSocPct: 80 }];
    update(route2);
    assert.equal(card.hidden, false);
    assert.match(card.querySelector('#dhud-skip-warning').textContent, /^Reicht nicht – nur noch ≈ .+ % bei Montpellier$/);
  });

  test('cockpit time scale cycles 1→5→15→1 and is blocked by pause, overlays and inactive mode', t => {
    const { hud, cockpit, updates, button, block } = setupCockpit(t);
    const scale = button('cockpit-scale');
    for (let i = 0; i < 3; i++) scale.click();
    assert.deepEqual(updates.map(display => display.timeScale), ['1×', '5×', '15×', '1×']);

    hud.setPaused(true);
    assert.equal(cockpit.inert, true);
    assert.equal(cockpit.hidden, false);
    scale.click();
    hud.setPaused(false);
    hud.setCockpitAvailability(false, true);
    assert.equal(cockpit.hidden, true);
    scale.click();
    hud.setCockpitAvailability(false, false);
    block();
    scale.click();
    hud.setMode('hidden');
    scale.click();
    assert.equal(updates.length, 4);
  });

  test('±5 changes the current target within 40–Vmax and keeps the popup open for 5 s after every adjustment', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    t.mock.method(window, 'setTimeout', (...args) => setTimeout(...args));
    t.mock.method(window, 'clearTimeout', timer => clearTimeout(timer));
    const { hud, run, node, button, update } = setupCockpit(t, { target: 40 });
    const trigger = button('cockpit-speed');
    const panel = node('cockpit-speed-panel');
    const slower = button('btn-slower', 'cockpit-speed-panel');
    const faster = button('btn-faster', 'cockpit-speed-panel');
    panel.contains = node => node === slower || node === faster;
    const target = () => run.plan.legPlans[0].targetSpeedKmh;

    trigger.click();
    t.mock.timers.tick(4999);
    assert.equal(panel.hidden, false);
    t.mock.timers.tick(1);
    assert.equal(panel.hidden, true);

    trigger.click();
    slower.click();
    assert.equal(target(), 40);
    t.mock.timers.tick(4500);
    faster.click();
    assert.equal(target(), 45);
    assert.equal(run.currentSpeedKmh, 130);
    t.mock.timers.tick(4500);
    slower.click();
    assert.equal(target(), 40);
    t.mock.timers.tick(4999);
    assert.equal(panel.hidden, false);
    t.mock.timers.tick(1);
    assert.equal(panel.hidden, true);
    assert.equal(document.activeElement, trigger);

    trigger.click();
    run.plan.legPlans[0].targetSpeedKmh = 155;
    update();
    faster.click();
    faster.click();
    assert.equal(target(), 160);
    trigger.click();
    assert.equal(panel.hidden, true);

    run.currentLegIndex = 1;
    run.plan.legPlans[1].targetSpeedKmh = 85;
    update();
    trigger.click();
    faster.click();
    assert.equal(run.plan.legPlans[1].targetSpeedKmh, 90);
    assert.equal(target(), 160);
    trigger.click();
    for (const interrupt of [
      () => hud.setPaused(true),
      () => hud.setCockpitAvailability(false, true),
      () => hud.setMode('city')
    ]) {
      hud.setMode('autobahn');
      hud.setCockpitLayout(cockpitReadoutLayout(390, 585));
      hud.setCockpitAvailability(false, false);
      trigger.click();
      assert.equal(panel.hidden, false);
      interrupt();
      assert.equal(panel.hidden, true);
    }
  });

  test('the next-stop popup has four actions, with independent and conditional headlight flash', t => {
    const { cockpit, run, update, button, node, actions, listeners } = setupCockpit(t);
    const menu = cockpit.innerHTML.match(/id="cockpit-stop-panel"[^>]* hidden>([\s\S]*?)<\/div>/)[1];
    assert.deepEqual([...menu.matchAll(/<button[^>]* id="([^"]+)"/g)].map(match => match[1]),
      ['btn-peek-map', 'btn-navi', 'btn-force-stop', 'btn-wc-stop']);
    assert.match(menu, /WC Stop <small>\+8 min, −2 % SoC/);
    const stop = button('cockpit-stop');
    const stopPanel = node('cockpit-stop-panel');
    const tailgate = button('btn-tailgate');

    assert.equal(tailgate.hidden, true);
    tailgate.click();
    assert.deepEqual(actions, []);
    run.tailgateReady = true;
    update();
    assert.equal(tailgate.hidden, false);
    tailgate.click();
    assert.deepEqual(actions, ['flash']);
    run.tailgateReady = false;
    update();
    assert.equal(tailgate.hidden, true);

    for (const [id, action] of [['btn-peek-map', 'trip-plan'], ['btn-force-stop', 'replan'], ['btn-wc-stop', 'toilet']]) {
      stop.click();
      assert.equal(stopPanel.hidden, false);
      button(id, 'cockpit-stop-panel').click();
      assert.equal(stopPanel.hidden, true);
      assert.equal(actions.at(-1), action);
    }
    stop.click();
    button('btn-navi', 'cockpit-stop-panel').click();
    assert.equal(stopPanel.hidden, true);
    assert.equal(node('cockpit-nav-panel').hidden, false);
    assert.equal(stop.getAttribute('aria-expanded'), 'true');
    stop.click();
    assert.equal(node('cockpit-nav-panel').hidden, true);
    stop.click();
    listeners.get('pointerdown')({ target: new DomStub() });
    assert.equal(stopPanel.hidden, true);
    stop.click();
    const event = { key: 'Escape', preventDefault: () => { event.defaultPrevented = true; } };
    listeners.get('keydown')(event);
    assert.equal(stopPanel.hidden, true);
    assert.equal(event.defaultPrevented, true);
    assert.equal(document.activeElement, stop);
  });

  test('only an unplanned WC stop withdraws charge and records actual battery energy at the zero floor', () => {
    for (const [before, expected, spent] of [[60, 58, 2], [0.75, 0, .75], [0, 0, 0]]) {
      const run = mkRun(route1);
      run.socPct = before;
      run.energyUsedKwh = 4;
      applyUnplannedToiletStop(run, 50);
      assert.equal(run.elapsedMinutes, 8);
      assert.equal(run.socPct, expected);
      assert.equal(run.bladderNeed, 0);
      assert.equal(run.stress, 6);
      assert.equal(run.peakStress, 20);
      near(run.energyUsedKwh, 4 + 50 * spent / 100);
    }

    const run = mkRun(route1);
    applyPause(run, { minutes: 8, costEur: 4, resetBladder: true, stressDelta: -14 });
    assert.equal(run.elapsedMinutes, 8);
    assert.equal(run.socPct, 80);
    assert.equal(run.energyUsedKwh, 0);
  });

  test('the highway scene hides the cockpit while paused by any modal and restores it after closing', t => {
    const oldQuery = document.querySelector;
    let selector;
    document.querySelector = query => selector && query.split(', ').includes(selector) ? {} : null;
    t.after(() => { document.querySelector = oldQuery; });
    const visibility = [];
    const cockpit = Object.assign(Object.create(AutobahnCockpit.prototype), {
      frame: { setVisible: value => visibility.push(value) }, draw() {}
    });
    const scene = Object.assign(new AutobahnScene(), {
      bridge: { paused: true, runState: {}, highwayDisplay: highwayDisplay(route1, input, pred, 1), isLightTheme: () => false },
      playerCar: {}, cockpit
    });
    for (const open of ['#er-modal-overlay:not(.hidden)', '#er-results-overlay:not(.hidden)', 'dialog[open]', '#arcade-modal-root', '#arcade-auth-modal-root']) {
      selector = open;
      assert.equal(drivingOverlayOpen(), true);
      scene.update(0, 16);
      selector = undefined;
      assert.equal(drivingOverlayOpen(), false);
      scene.update(0, 16);
    }
    assert.deepEqual(visibility, Array.from({ length: 5 }, () => [false, true]).flat());
  });

  test('the cockpit reserves its own bottom viewport with readable metrics at phone width', () => {
    for (const [width, height] of [[1280, 610], [390, 585], [390, 375]]) {
      const view = cockpitViewport(width, height);
      assert.equal(view.dashHeight, COCKPIT_HEIGHT_PX);
      assert.equal(view.roadHeight + view.dashHeight, height);
      assert.ok(view.roadZoomY > 0 && view.roadZoomY < 1);
      assert.ok(view.panelWidth <= width - 12);
    }
  });

  test('four columns and their click targets fit the dashboard at desktop and phone widths', () => {
    assert.equal(COCKPIT_PADDING_PX, 12);
    for (const width of [298, 368, 390, 1260, 1280]) {
      const { screen, left, right, top, bottom, gap, stopX, speedX, scaleX,
        batteryWidth, stopWidth, speedWidth, scaleWidth, hitHeight } = cockpitReadoutLayout(width, 586);
      const sidePadding = width < 340 ? 6 : COCKPIT_PADDING_PX;
      assert.equal(left - screen.x, sidePadding);
      assert.equal(screen.x + screen.width - right, sidePadding);
      assert.equal(top - screen.y, COCKPIT_PADDING_PX);
      assert.equal(screen.y + screen.height - bottom, COCKPIT_PADDING_PX);
      assert.equal(left + batteryWidth + gap, stopX);
      assert.equal(stopX + stopWidth + gap, speedX);
      assert.equal(speedX + speedWidth + gap, scaleX);
      assert.equal(scaleX + scaleWidth, right);
      assert.ok(right < width);
      assert.ok(Math.min(stopWidth, speedWidth, scaleWidth) >= 44);
      assert.ok(hitHeight >= 44 && top + hitHeight <= bottom);
      assert.ok(stopWidth >= 13 * 6 && scaleWidth >= 10 * 6);
    }
  });

  test('the dealer uses a detailed 11:8 pixel raster', () => {
    assert.ok(SHOWROOM_WIDTH >= 704 && SHOWROOM_HEIGHT >= 512);
    assert.equal(SHOWROOM_WIDTH * 8, SHOWROOM_HEIGHT * 11);
  });

  test('the nine car profiles and pixel meshes are deterministic and have distinct silhouettes', () => {
    const styles = new Set();
    for (const vehicle of VEHICLES) {
      const profile = showroomProfile(vehicle);
      assert.deepEqual(showroomProfile(vehicle), profile);
      const mesh = createShowroomCar(vehicle);
      assert.deepEqual(createShowroomCar(vehicle), mesh);
      assert.ok(mesh.length > 100);
      styles.add(JSON.stringify([profile.deck, profile.canopy]));
      assert.ok(profile.roof > Math.max(...profile.deck.map(station => station[2])));
      assert.ok(profile.rearAxle - profile.tire > -profile.halfLength);
      assert.ok(profile.frontAxle + profile.tire < profile.halfLength);
      assert.ok(profile.halfTrack < profile.halfWidth);
      const tireWalls = mesh.filter(face => face.color.join(',') === '28,37,44');
      assert.equal(tireWalls.length, 4);
      assert.ok(tireWalls.every(wall => wall.points.every(([x, y, z]) =>
        Math.abs(x) < profile.halfWidth && Math.abs(z) < profile.halfLength && y >= 0)));
      assert.ok(profile.rim < profile.tire);
      assert.ok(profile.frontAxle - profile.rearAxle < 2 * profile.halfLength);
      assert.deepEqual(wheelContacts(profile).map(p => p[2]), [profile.rearAxle, profile.frontAxle, profile.rearAxle, profile.frontAxle]);
    }
    assert.equal(styles.size, 9);
  });

  test('showroom proportions preserve the catalogued lengths, heights and different overhangs', () => {
    const models = VEHICLES.map(car => ({ id: car.id, ...showroomProfile(car) }));
    const order = key => [...models].sort((a, b) => a[key] - b[key]).map(model => model.id);
    assert.equal(order('halfLength')[0], 'vw_id3_pro');
    assert.deepEqual(models.find(model => model.id === 'vw_id3_pro').dimensions, [4053, 1816, 1530, 2592]);
    assert.deepEqual(models.find(model => model.id === 'tesla_model_y_lr').dimensions, [4790, 1921, 1624, 2890]);
    assert.deepEqual(order('halfLength').slice(4, 6), ['xpeng_g6_lr', 'tesla_model_y_lr']);
    assert.deepEqual(order('halfLength').slice(-3), ['vw_id7_tourer', 'porsche_taycan', 'tesla_model_s_2015']);
    assert.equal(order('roof')[0], 'porsche_taycan');
    assert.deepEqual(order('roof').slice(-2), ['tesla_model_y_lr', 'xpeng_g6_lr']);
    for (const p of models) {
      assert.equal(Math.round((p.frontAxle - p.rearAxle) * 1000), p.dimensions[3]);
      assert.equal(Math.round((p.halfLength - p.frontAxle) * 1000), p.frontOverhang);
    }
    const roofEnd = id => {
      const p = models.find(model => model.id === id);
      return p.canopy[p.headers[0]][0] * p.halfLength;
    };
    assert.ok(roofEnd('vw_id7_tourer') < roofEnd('tesla_model_s_2015') - .65);
  });

  test('all mesh vertices fit the canvas and their footprints fit the turntable throughout a full rotation', () => {
    for (const vehicle of VEHICLES) {
      const mesh = createShowroomCar(vehicle);
      const vertices = [...new Map(mesh.flatMap(face => face.points.map(point => [point.join(','), point]))).values()];
      for (const point of vertices) {
        assert.ok(Math.hypot(point[0], point[2]) < SHOWROOM_CAMERA.platformRadius, vehicle.id);
      }
      for (let degrees = 0; degrees < 360; degrees += 5) {
        const project = showroomProjection(degrees * Math.PI / 180);
        assert.ok(vertices.every(point => {
          const { x, y } = project(point);
          return x >= 1 && x < SHOWROOM_WIDTH - 1 && y >= 1 && y < SHOWROOM_HEIGHT - 1;
        }), vehicle.id + ' at ' + degrees);
      }
    }
  });

  test('Polo hatch and Juniper fastback keep their distinct bonnet lengths and glazing', () => {
    function proportions(id) {
      const car = VEHICLES.find(vehicle => vehicle.id === id);
      const mesh = createShowroomCar(car);
      const pane = kind => mesh.filter(face => face.glass === kind).flatMap(face => face.points);
      const rear = pane('backlight').filter(([x]) => x === 0).sort((a, b) => a[2] - b[2]);
      const first = rear[0], last = rear.at(-1);
      const { halfLength, frontAxle } = showroomProfile(car);
      const screen = pane('windscreen').filter(([x]) => x === 0).sort((a, b) => a[2] - b[2]);
      const screenBase = screen.at(-1), screenTop = screen[0];
      const doorGlass = pane('left').filter(point => Math.abs(point[2] + .18) < .05);
      assert.ok(doorGlass.length, id);
      return {
        rearSlope: (last[1] - first[1]) / (last[2] - first[2]),
        screenAngle: Math.atan2(screenTop[1] - screenBase[1], screenBase[2] - screenTop[2]) * 180 / Math.PI,
        bonnetFraction: (halfLength - screenBase[2]) / (2 * halfLength),
        cowlBehindAxle: frontAxle - screenBase[2],
        beltHeight: Math.min(...doorGlass.map(point => point[1])),
        windowTop: Math.max(...doorGlass.map(point => point[1])),
        panoramic: pane('roof').length > 0
      };
    }
    const polo = proportions('vw_id3_pro'), juniper = proportions('tesla_model_y_lr');
    const sedan = proportions('tesla_model_3_highland');
    assert.ok(polo.rearSlope > sedan.rearSlope);
    assert.ok(polo.bonnetFraction > .21 && polo.bonnetFraction < sedan.bonnetFraction);
    const backlightAngle = Math.atan(juniper.rearSlope) * 180 / Math.PI;
    assert.ok(backlightAngle > 16 && backlightAngle < 21);
    assert.ok(juniper.screenAngle > 24 && juniper.screenAngle < 28);
    assert.ok(juniper.cowlBehindAxle > .38 && juniper.cowlBehindAxle < .48);
    assert.ok(juniper.beltHeight > 1.12 && juniper.windowTop - juniper.beltHeight < .48);
    assert.equal(juniper.panoramic, true);
    assert.equal(polo.panoramic, false);
  });

  test('Juniper roof falls from the B-pillar over the broad rear axle to the spoiler', () => {
    const car = VEHICLES.find(vehicle => vehicle.id === 'tesla_model_y_lr');
    const profile = showroomProfile(car), mesh = createShowroomCar(car);
    const points = mesh.flatMap(face => face.points);
    const peak = points.filter(point => point[1] >= profile.roof - .001);
    assert.ok(peak.length > 0 && peak.every(point => point[2] > -.30 && point[2] < -.07));
    const at = (points, z) => points.filter(point => Math.abs(point[2] - z) < .04);
    // Sample the rendered silhouette in metres, including the lip beyond the backlight.
    for (const [z, min, max] of [
      [-profile.halfLength, 1.05, 1.10], [-2, 1.15, 1.21], [-1.7, 1.24, 1.32],
      [profile.rearAxle, 1.35, 1.41], [-.96, 1.47, 1.54], [-.54, 1.55, 1.61]
    ]) {
      const top = Math.max(...at(points, z).map(point => point[1]));
      assert.ok(top > min && top < max, 'roof or spoiler at z=' + z);
    }
    const quarter = at(mesh.filter(face => face.glass === 'left').flatMap(face => face.points), -1.47);
    const heights = quarter.map(point => point[1]);
    assert.ok(heights.length && Math.max(...heights) - Math.min(...heights) < .16);
  });

  test('the Polo, MG4 and G6 roofs dip over the rear wheels', () => {
    for (const [id, minDrop] of [
      ['vw_id3_pro', .045], ['mg4_standard', .075], ['xpeng_g6_lr', .17]
    ]) {
      const car = VEHICLES.find(vehicle => vehicle.id === id);
      const { rearAxle } = showroomProfile(car);
      const points = createShowroomCar(car).flatMap(face => face.points);
      const wheelSection = points.filter(point => Math.abs(point[2] - rearAxle) < .13);
      assert.ok(wheelSection.length, id);
      const highest = vertices => Math.max(...vertices.map(point => point[1]));
      assert.ok(highest(points) - highest(wheelSection) > minDrop, id);
    }
  });

  test('the projected metal outline encloses every pane through a 5-degree rotation sweep', () => {
    // Upper convex envelope of the opaque structural points, independent of glazing.
    // Pixel y increases downwards, so every pane must lie on or below every support line.
    const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    const vertices = faces => [...new Map(faces.flatMap(f => f.points.map(p => [p.join(','), p]))).values()];
    for (const car of VEHICLES) {
      const mesh = createShowroomCar(car);
      const metal = vertices(mesh.filter(f => !f.glass));
      const panes = vertices(mesh.filter(f => f.glass));
      assert.ok(panes.length > 0);
      for (let degrees = 0; degrees < 360; degrees += 5) {
        const project = showroomProjection(degrees * Math.PI / 180);
        const outline = [];
        for (const p of metal.map(project).sort((a, b) => a.x - b.x || a.y - b.y)) {
          while (outline.length >= 2 && cross(outline.at(-2), outline.at(-1), p) <= 0) outline.pop();
          outline.push(p);
        }
        const glass = panes.map(project);
        assert.ok(outline.slice(1).every((b, i) => glass.every(p => cross(outline[i], b, p) >= -1e-7)),
          car.id + ' at ' + degrees);
      }
    }
  });

  function rasterContext() {
    return {
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData(image) { this.pixels = image.data; }
    };
  }

  test('Juniper mesh fits the full exterior envelope and carries wide glass down to the hatch lip', () => {
    const vehicle = VEHICLES.find(car => car.id === 'tesla_model_y_lr');
    const profile = showroomProfile(vehicle), mesh = createShowroomCar(vehicle);
    const points = mesh.flatMap(face => face.points);
    const extent = (pts, axis) => {
      const values = pts.map(point => point[axis]);
      return Math.max(...values) - Math.min(...values);
    };
    assert.deepEqual([2, 0, 1].map(axis => Math.round(extent(points, axis) * 1000)), [4790, 2129, 1624]);
    assert.deepEqual([profile.halfTrack * 2000, profile.clearance * 1000], [1636, 167]);
    const glass = mesh.filter(face => face.glass === 'backlight').flatMap(face => face.points);
    for (const z of [-2.14, -1.47]) {
      const section = glass.filter(point => Math.abs(point[2] - z) < .10);
      assert.ok(extent(section, 0) > 1.60, 'rear glass breadth at z=' + z);
    }
    const roof = mesh.filter(face => face.glass === 'roof').flatMap(face => face.points);
    assert.ok(extent(roof.filter(point => Math.abs(point[2] + 1) < .10), 0) > 1.58);
  });

  test('eight dealer rasters match 6fa4bbc across six main and mirrored poses', () => {
    const expected = {
      mg4_standard: 'ad9191a26799a0a9e16c194e9248e8ec3664737a011e90edc28b237f10bf1996',
      tesla_model_s_2015: 'a07f479c7f9c2f82f5f5b8f04d972a1ef3d4b4616ae5268fb2eeccae939656c0',
      vw_id3_pro: '041c0029384894b0f0beffd175ff8fad2244033c0e78b68222195021258e724d',
      tesla_model_3_highland: '8a0bb911ac6204022b18362fda3d2306d6f55e876f25ded2fc1ff5a14cbadab1',
      xpeng_g6_lr: '8c55e43ce254c2a8dd0ad70671922cf1bbafaf0753c6160a4a887a84656eb01c',
      kia_ev6_gtline: '36fcb57ba41e905e770b56dda4428fcace790062f1cb3149d04827f6b72a75ef',
      vw_id7_tourer: '3fd52fef954cf748926cb335d67d9da348a9aca9a77e060c62e4ab2c0ab73782',
      porsche_taycan: '5d1f9bf3566b49a6cd3d873b7998067c837b1774adb1d41690475f071674be96',
    };
    const others = VEHICLES.filter(car => car.id !== 'tesla_model_y_lr');
    assert.deepEqual(others.map(car => car.id).sort(), Object.keys(expected).sort());
    for (const car of others) {
      const hash = createHash('sha256'), ctx = rasterContext();
      const mesh = createShowroomCar(car), main = new ShowroomRaster(ctx), mirror = new ShowroomRaster(ctx, .5);
      for (const degrees of [0,36,90,180,216,270]) {
        const yaw = degrees * Math.PI / 180;
        main.draw(ctx, mesh, yaw);
        hash.update(ctx.pixels);
        mirror.draw(ctx, mesh, yaw, true);
        hash.update(ctx.pixels);
      }
      assert.equal(hash.digest('hex'), expected[car.id], car.id);
    }
  });

  test('Polo and Juniper glass stays within the local roofline in every side-view pixel column', () => {
    const ctx = rasterContext(), raster = new ShowroomRaster(ctx);
    function roofline(mesh, yaw) {
      raster.draw(ctx, mesh, yaw);
      const line = new Int16Array(SHOWROOM_WIDTH).fill(SHOWROOM_HEIGHT);
      for (let i = 0; i < line.length * SHOWROOM_HEIGHT; i++) {
        const x = i % SHOWROOM_WIDTH;
        if (ctx.pixels[4 * i + 3] && line[x] === SHOWROOM_HEIGHT) line[x] = Math.floor(i / SHOWROOM_WIDTH);
      }
      return line;
    }
    for (const id of ['vw_id3_pro', 'tesla_model_y_lr']) {
      const mesh = createShowroomCar(VEHICLES.find(car => car.id === id));
      const frame = mesh.filter(face => !face.glass);
      for (const yaw of [Math.PI / 2, 3 * Math.PI / 2]) {
        assert.deepEqual(roofline(mesh, yaw), roofline(frame, yaw), id);
      }
    }
  });

  test('side views expose only the near side windows and foreshorten the panoramic roof', () => {
    const ctx = rasterContext();
    const raster = new ShowroomRaster(ctx);
    for (const car of VEHICLES) {
      const labels = { left: 1, right: 2, roof: 3 };
      const mesh = createShowroomCar(car).map(f => ({ ...f, skin: undefined, color: [labels[f.glass] ?? 0, 0, 0] }));
      for (const degrees of [80, 85, 90, 95, 100, 260, 265, 270, 275, 280]) {
        raster.draw(ctx, mesh, degrees * Math.PI / 180);
        const near = degrees < 180 ? 1 : 2, far = 3 - near;
        let sidePixels = 0, farPixels = 0;
        const roof = new Uint16Array(SHOWROOM_WIDTH);
        for (let i = 0; i < ctx.pixels.length; i += 4) {
          const label = ctx.pixels[i];
          if (label === near) sidePixels++;
          if (label === far) farPixels++;
          if (label === 3) roof[(i / 4) % SHOWROOM_WIDTH]++;
        }
        const view = car.id + ' at ' + degrees;
        assert.ok(sidePixels > 400 * (SHOWROOM_WIDTH / 352) ** 2, view);
        assert.equal(farPixels, 0, view);
        if (degrees === 90 || degrees === 270) assert.ok(Math.max(...roof) <= SHOWROOM_HEIGHT / 64, view);
      }
    }
  });

  test('car and fixed yaw apply only to the dealer preview and keep score submission disabled', t => {
    const old = window.location;
    t.after(() => { window.location = old; });
    const visits = [];
    const controller = Object.assign(Object.create(game.ERoadtripController.prototype), {
      save: {}, openDealer: (...args) => visits.push(args)
    });
    for (const [search, yaw] of [['?erpreview=dealer&car=porsche_taycan&yaw=450', Math.PI / 2],
      ['?erpreview=dealer&car=porsche_taycan&yaw=0', 0], ['?erpreview=dealer&car=porsche_taycan&yaw=x', undefined],
      ['?erpreview=dealer&car=porsche_taycan', undefined]]) {
      window.location = { hostname: 'hunterjoeing.github.io', search };
      controller.openInitialScreen();
      assert.deepEqual(visits.pop(), [route1.id, 'porsche_taycan', yaw]);
      assert.equal(game.shouldSubmit(window.location), false);
    }
    window.location = { search: '?car=porsche_taycan&yaw=90' };
    controller.openInitialScreen();
    assert.deepEqual(visits.pop(), []);
  });

  test('tires and the turntable share the same ground projection for every rotation', () => {
    const { y: originY, platformRadius } = SHOWROOM_CAMERA;
    const { x, y, rx, ry } = showroomDeck();
    const groundRadius = point => ((point.x - x) / rx) ** 2 + ((point.y - y) / ry) ** 2;
    for (const vehicle of VEHICLES) {
      const profile = showroomProfile(vehicle);
      for (const yaw of [0, Math.PI / 4, Math.PI / 2, Math.PI, Math.PI * 1.45]) {
        const project = showroomProjection(yaw);
        const reflect = showroomProjection(yaw, -1);
        for (let i = 0; i < 72; i++) {
          const theta = i * Math.PI / 36;
          const edge = project([platformRadius * Math.cos(theta), 0, platformRadius * Math.sin(theta)]);
          assert.ok(Math.abs(groundRadius(edge) - 1) < 1e-10);
        }
        for (const contact of wheelContacts(profile)) {
          assert.equal(contact[1], 0);
          const landing = project(contact);
          assert.deepEqual(reflect(contact), landing);
          assert.ok(groundRadius(landing) < 1);
          assert.ok(contact[0] ** 2 + contact[2] ** 2 < .5 * platformRadius ** 2);
        }
        const corner = project([profile.halfWidth, 0, profile.halfLength]);
        assert.ok(groundRadius(corner) < 1);
        assert.ok(profile.halfWidth ** 2 + profile.halfLength ** 2 < .75 * platformRadius ** 2);
        assert.ok(project([0, profile.roof, 0]).y < originY && reflect([0, profile.roof, 0]).y > originY);
      }
    }
  });

  function lampClusters(id, degrees, [red, green, blue]) {
    const ctx = rasterContext();
    const car = VEHICLES.find(vehicle => vehicle.id === id);
    new ShowroomRaster(ctx).draw(ctx, createShowroomCar(car), degrees * Math.PI / 180);
    const pixels = new Set(), clusters = [];
    for (let i = 0; i < ctx.pixels.length; i += 4) {
      if (ctx.pixels[i] === red && ctx.pixels[i + 1] === green && ctx.pixels[i + 2] === blue) pixels.add(i / 4);
    }
    while (pixels.size) {
      const todo = [pixels.values().next().value], component = new Set();
      while (todo.length) {
        const i = todo.pop();
        if (!pixels.delete(i)) continue;
        component.add(i);
        for (const dy of [-1, 0, 1]) {
          for (const dx of [-1, 0, 1]) {
            const x = i % SHOWROOM_WIDTH + dx;
            if (x >= 0 && x < SHOWROOM_WIDTH) todo.push(i + dy * SHOWROOM_WIDTH + dx);
          }
        }
      }
      clusters.push(component);
    }
    return { clusters: clusters.sort((a, b) => b.size - a.size), rgba: ctx.pixels };
  }

  const headlight = [236, 255, 251], taillight = [255, 85, 91];
  const column = i => i % SHOWROOM_WIDTH;
  const columns = component => new Set([...component].map(column));
  const solid = component => [...component].some(i =>
    component.has(i + 1) && component.has(i + SHOWROOM_WIDTH) && component.has(i + SHOWROOM_WIDTH + 1));

  test('the 2015 Model S shows a compact black nose cone with a subdued chrome edge', () => {
    const car = VEHICLES.find(vehicle => vehicle.id === 'tesla_model_s_2015');
    const { halfWidth, halfLength } = showroomProfile(car);
    const front = showroomProjection(0);
    const ctx = rasterContext();
    new ShowroomRaster(ctx).draw(ctx, createShowroomCar(car), 0);
    const value = (x, y) => {
      const i = 4 * (Math.floor(y) * SHOWROOM_WIDTH + Math.floor(x));
      return Math.max(ctx.pixels[i], ctx.pixels[i + 1], ctx.pixels[i + 2]);
    };
    // Cross the insert below the badge and above the plate at bumper mid-height.
    const centre = front([0, .57, halfLength]);
    const width = front([halfWidth, .57, halfLength]).x - centre.x;
    for (const side of [-1, 1]) {
      let extent = 0;
      while (extent < width && value(centre.x + side * extent, centre.y) < 55) extent++;
      assert.ok(extent > .32 * width && extent < .45 * width);
      assert.ok(value(centre.x + side * extent, centre.y) < 160);
    }
  });

  test('all nine cars show a lit area against contrasting trim in straight and three-quarter views', () => {
    for (const { id } of VEHICLES) {
      for (const yaw of [0, 36, 180, 216]) {
        const color = yaw < 180 ? headlight : taillight;
        const { clusters: [lamp], rgba } = lampClusters(id, yaw, color);
        assert.ok(lamp && solid(lamp), id + ' at ' + yaw);
        // Look immediately outside this emitting area, including on white/red cars.
        assert.ok([...lamp].some(i => [-2, 2, -2 * SHOWROOM_WIDTH, 2 * SHOWROOM_WIDTH].some(step => {
          const p = (i + step) * 4;
          return rgba[p + 3] === 255 && color.some((channel, j) => channel - rgba[p + j] >= 80);
        })), id + ' lamp surround at ' + yaw);
      }
    }
  });

  test('the Taycan resolves four solid LEDs per front housing and the G6 has one through-beam', () => {
    const { clusters } = lampClusters('porsche_taycan', 0, headlight);
    assert.equal(clusters.length, 8);
    for (const side of [-1, 1]) {
      const lamps = clusters.filter(group => [...group].every(i => side * (column(i) - SHOWROOM_WIDTH / 2) > 0));
      assert.equal(lamps.length, 4);
      assert.ok(lamps.every(solid));
    }
    const [beam] = lampClusters('xpeng_g6_lr', 0, headlight).clusters;
    const span = columns(beam);
    assert.ok(span.size > SHOWROOM_WIDTH / 4);
    assert.equal(Math.max(...span) - Math.min(...span) + 1, span.size);
  });

  test('Juniper light bars span both ends while the Polo resolves paired front lamps and four rear LEDs', () => {
    const profile = showroomProfile({ id: 'tesla_model_y_lr' });
    for (const [yaw, color] of [[0, headlight], [180, taillight]]) {
      const [bar] = lampClusters('tesla_model_y_lr', yaw, color).clusters;
      const span = columns(bar);
      const project = showroomProjection(yaw * Math.PI / 180);
      const axle = yaw === 0 ? profile.frontAxle : profile.rearAxle;
      for (const side of [-1, 1]) {
        assert.ok(span.has(Math.floor(project([side * profile.halfTrack, 0, axle]).x)));
      }
      assert.ok(solid(bar));
    }
    for (const [yaw, color, perSide] of [[0, headlight, 1], [180, taillight, 2]]) {
      const lamps = lampClusters('vw_id3_pro', yaw, color).clusters.filter(solid);
      assert.equal(lamps.length, 2 * perSide);
      assert.equal(lamps.filter(group => Math.max(...columns(group)) < SHOWROOM_WIDTH / 2).length, perSide);
      assert.equal(lamps.filter(group => Math.min(...columns(group)) > SHOWROOM_WIDTH / 2).length, perSide);
    }
  });

  test('one EV6 rear blade reaches from the boot centre to the upper rear wheel opening on either side', () => {
    const id = 'kia_ev6_gtline', p = showroomProfile({ id });
    for (const [yaw, side] of [[144, -1], [216, 1]]) {
      const project = showroomProjection(yaw * Math.PI / 180);
      const boot = project([0, .99, -p.halfLength + .04]);
      // The tip meets the rear-facing quadrant of the wheel arch, below the C-pillar.
      const arch = project([side * p.halfWidth, 2 * p.tire + .07, p.rearAxle - .5 * p.tire]);
      const [blade] = lampClusters(id, yaw, taillight).clusters;
      const touches = ({ x, y }) => [...blade].some(i =>
        Math.hypot(column(i) + .5 - x, Math.floor(i / SHOWROOM_WIDTH) + .5 - y) < SHOWROOM_CAMERA.scale * .065);
      assert.ok(touches(boot) && touches(arch), id + ' at ' + yaw);
    }
  });

  test('the car raster writes sharp silhouette pixels and stays within the showroom frame', () => {
    let data;
    const ctx = {
      createImageData(width, height) { return { data: new Uint8ClampedArray(width * height * 4) }; },
      putImageData(image) { data = image.data; }
    };
    const raster = new ShowroomRaster(ctx);
    raster.draw(ctx, createShowroomCar(VEHICLES[0]), .73);
    const filled = [];
    for (let i = 3; i < data.length; i += 4) {
      assert.ok(data[i] === 0 || data[i] === 255);
      if (data[i]) filled.push((i - 3) / 4);
    }
    assert.ok(filled.length > 2300);
    assert.ok(filled.every(i => i % SHOWROOM_WIDTH > 40 && i % SHOWROOM_WIDTH < SHOWROOM_WIDTH - 40 &&
      i / SHOWROOM_WIDTH > 50 && i / SHOWROOM_WIDTH < SHOWROOM_HEIGHT - 20));
  });
}

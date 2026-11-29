import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    AutobahnCockpit, AutobahnScene, COCKPIT_HEIGHT_PX, COCKPIT_NEED_THRESHOLD, COCKPIT_PADDING_PX, COCKPIT_VALUE_PX,
    DrivingHUD, SHOWROOM_CAMERA, SHOWROOM_WIDTH, SHOWROOM_HEIGHT, ShowroomRaster, VEHICLES,
    cockpitReadoutLayout, cockpitViewport, createShowroomCar, drivingOverlayOpen, highwayDisplay, predictLiveTripSoc,
    showroomProfile, showroomProjection, wheelContacts
  } = game;
  const { route1, mkRun } = createFixtures(game);
  const input = { socPct: 94.6, stress: 59.9, bladderNeed: 12, hungerNeed: 45 };
  const pred = { nextStopName: 'Tesla Supercharger Kamen V4', exactArrivalNextSocPct: 39.2 };

  test('cockpit displays the current battery, exact next-stop reachability and selected time scale', () => {
    const normal = highwayDisplay(input, pred, 1);
    assert.deepEqual(normal, {
      socPct: 94.6, socText: '95 %', nextStop: pred.nextStopName,
      reachesNext: true, nextStatus: 'reicht · 39 %', timeScale: '1×', needs: ''
    });
    for (const arrival of [0, -0.1, -30]) {
      const low = highwayDisplay({ ...input, socPct: -3 }, { ...pred, exactArrivalNextSocPct: arrival }, 15);
      assert.equal(low.reachesNext, false);
      assert.equal(low.nextStatus, 'reicht nicht');
      assert.equal(low.socText, '0 %');
      assert.equal(low.timeScale, '15×');
      assert.doesNotMatch(low.nextStatus, /[−-]\d/);
    }
    const close = highwayDisplay(input, { ...pred, exactArrivalNextSocPct: 0.1 }, 5);
    assert.equal(close.reachesNext, true);
    assert.equal(close.nextStatus, 'reicht · < 1 %');
    assert.equal(close.timeScale, '5×');
  });

  test('the cockpit only names needs at or above the raw 60 percent threshold', () => {
    assert.equal(COCKPIT_NEED_THRESHOLD, 60);
    assert.equal(highwayDisplay(input, pred, 5).needs, '');
    assert.equal(highwayDisplay({ ...input, stress: 60, bladderNeed: 79.6, hungerNeed: 59.9 }, pred, 5).needs,
      'Stress 60% · WC 80%');
    assert.equal(highwayDisplay({ ...input, stress: 82, bladderNeed: 75, hungerNeed: 60 }, pred, 5).needs,
      'Stress 82% · WC 75% · Hunger 60%');
  });

  test('highway HUD publishes the existing prediction, has no status pills and keeps controls and Navi collapsed', () => {
    const root = new DomStub();
    const updates = [];
    const hud = new DrivingHUD(root, new DomStub(), { onHighwayDisplay: display => updates.push(display) });
    const run = mkRun(route1);
    hud.setMode('autobahn');
    hud.update(route1, run, 5);
    assert.deepEqual(updates, [highwayDisplay(run, predictLiveTripSoc(route1, run), 5)]);
    assert.doesNotMatch(root.innerHTML, /dhud-pill|data-field="(?:pred|stress|cost|route|clock|shortfall)"/);
    assert.equal([...root.innerHTML.matchAll(/<details[^>]*>/g)].length, 2);
    assert.doesNotMatch(root.innerHTML, /<details[^>]*\bopen\b/);
    for (const label of ['Fahrsteuerung', 'Navi', 'Früher laden', 'WC (+8 Min)', 'Reiseplan', 'Lichthupe']) {
      assert.ok(root.innerHTML.includes(label), label);
    }
    assert.match(root.innerHTML, /aria-label="Zieltempo"/);
    assert.deepEqual([...root.innerHTML.matchAll(/data-scale="(\d+)"/g)].map(([, scale]) => Number(scale)), [1, 5, 15]);
    assert.match(root.querySelector('[data-field="cockpit-a11y"]').textContent, /Zeitraffer 5×/);

    hud.setMode('city');
    hud.update(route1, run, 1, 'Zur A544 · 400 m');
    assert.equal(updates.length, 1);
    assert.match(root.innerHTML, /dhud-city-hint/);
    assert.equal(root.querySelector('[data-field="route"]').textContent, 'Zur A544 · 400 m');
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
      bridge: { paused: true, runState: {}, highwayDisplay: highwayDisplay(input, pred, 1), isLightTheme: () => false },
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
      assert.ok(view.panelWidth <= width - 16);
    }
    assert.ok(COCKPIT_VALUE_PX >= 14);
  });

  test('measured time-scale labels stay inside the cockpit screen padding at both sizes', () => {
    assert.equal(COCKPIT_PADDING_PX, 12);
    for (const width of [368, 390, 1260, 1280]) {
      for (const labelWidth of [60, 63.5, 72]) {
        const { screen, left, right, top, bottom, stopX, speedX } = cockpitReadoutLayout(width, 586, labelWidth);
        assert.equal(left - screen.x, COCKPIT_PADDING_PX);
        assert.equal(screen.x + screen.width - right, COCKPIT_PADDING_PX);
        assert.equal(top - screen.y, COCKPIT_PADDING_PX);
        assert.equal(screen.y + screen.height - bottom, COCKPIT_PADDING_PX);
        assert.ok(speedX + labelWidth <= right);
        assert.ok(right - speedX - labelWidth < 1);
        assert.ok(speedX - stopX - 12 >= 110);
      }
    }
  });

  test('the nine car profiles and pixel meshes are deterministic and have distinct silhouettes', () => {
    const styles = new Set();
    for (const vehicle of VEHICLES) {
      const profile = showroomProfile(vehicle);
      assert.deepEqual(showroomProfile(vehicle), profile);
      const mesh = createShowroomCar(vehicle);
      assert.deepEqual(createShowroomCar(vehicle), mesh);
      assert.ok(mesh.length > 100);
      styles.add(JSON.stringify(profile));
      assert.ok(profile.roof > profile.belt && profile.halfLength > profile.axle + profile.tire);
    }
    assert.equal(styles.size, VEHICLES.length);
    const get = id => showroomProfile(VEHICLES.find(car => car.id === id));
    assert.ok(get('porsche_taycan').roof < get('tesla_model_y_lr').roof);
    assert.ok(get('vw_id3_pro').halfLength < get('vw_id7_tourer').halfLength);
    assert.ok(get('vw_id7_tourer').rearRoof < get('tesla_model_s_2015').rearRoof);
  });

  test('tires and the turntable share the same ground projection for every rotation', () => {
    const { x, y, scale, pitch, platformRadius } = SHOWROOM_CAMERA;
    const rx = platformRadius * scale, ry = rx * Math.sin(pitch);
    const groundRadius = point => ((point.x - x) / rx) ** 2 + ((point.y - y) / ry) ** 2;
    for (const vehicle of VEHICLES) {
      const profile = showroomProfile(vehicle);
      for (const yaw of [0, Math.PI / 4, Math.PI / 2, Math.PI, Math.PI * 1.45]) {
        const project = showroomProjection(yaw);
        const reflect = showroomProjection(yaw, -1);
        for (const contact of wheelContacts(profile)) {
          assert.equal(contact[1], 0);
          const landing = project(contact);
          assert.deepEqual(reflect(contact), landing);
          assert.ok(groundRadius(landing) < .5);
        }
        const corner = project([profile.halfWidth, 0, profile.halfLength]);
        assert.ok(groundRadius(corner) < .75);
        assert.ok(project([0, profile.roof, 0]).y < y && reflect([0, profile.roof, 0]).y > y);
      }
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

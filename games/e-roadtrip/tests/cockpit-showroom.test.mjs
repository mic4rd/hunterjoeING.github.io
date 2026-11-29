import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

export default function register(test, game) {
  const {
    AutobahnCockpit, AutobahnScene, COCKPIT_HEIGHT_PX, COCKPIT_NEED_THRESHOLD, COCKPIT_PADDING_PX, COCKPIT_VALUE_PX,
    DrivingHUD, SHOWROOM_CAMERA, SHOWROOM_WIDTH, SHOWROOM_HEIGHT, ShowroomRaster, VEHICLES,
    cockpitReadoutLayout, cockpitViewport, createShowroomCar, drivingOverlayOpen, highwayDisplay, predictLiveTripSoc,
    showroomDeck, showroomProfile, showroomProjection, wheelContacts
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
    for (const [arrival, expected] of [[0, '0 %'], [-0.4, '0 %'], [-30, '−30 %']]) {
      const low = highwayDisplay({ ...input, socPct: -3 }, { ...pred, exactArrivalNextSocPct: arrival }, 15);
      assert.equal(low.reachesNext, false);
      assert.equal(low.nextStatus, 'reicht nicht · ' + expected);
      assert.equal(low.socText, '0 %');
      assert.equal(low.timeScale, '15×');
    }
    const close = highwayDisplay(input, { ...pred, exactArrivalNextSocPct: 0.1 }, 5);
    assert.equal(close.reachesNext, true);
    assert.equal(close.nextStatus, 'reicht · 0 %');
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

  test('Polo and Juniper glazing gives the two hatches shorter bonnets and steeper backs than the Model 3', () => {
    function proportions(id) {
      const car = VEHICLES.find(vehicle => vehicle.id === id);
      const mesh = createShowroomCar(car);
      const pane = kind => mesh.filter(face => face.glass === kind).flatMap(face => face.points);
      const rear = pane('backlight').filter(([x]) => x === 0).sort((a, b) => a[2] - b[2]);
      const first = rear[0], last = rear.at(-1);
      const { halfLength } = showroomProfile(car);
      const screenBase = Math.max(...pane('windscreen').map(point => point[2]));
      const doorGlass = pane('left').filter(point => Math.abs(point[2]) < .20);
      assert.ok(doorGlass.length, id);
      return {
        rearSlope: (last[1] - first[1]) / (last[2] - first[2]),
        bonnetFraction: (halfLength - screenBase) / (2 * halfLength),
        beltHeight: Math.min(...doorGlass.map(point => point[1])),
        panoramic: pane('roof').length > 0
      };
    }
    const polo = proportions('vw_id3_pro'), juniper = proportions('tesla_model_y_lr');
    const sedan = proportions('tesla_model_3_highland');
    assert.ok(polo.rearSlope > juniper.rearSlope && juniper.rearSlope > sedan.rearSlope);
    assert.ok(polo.bonnetFraction < sedan.bonnetFraction && juniper.bonnetFraction < sedan.bonnetFraction);
    assert.ok(juniper.beltHeight > sedan.beltHeight + .10);
    assert.equal(juniper.panoramic, true);
    assert.equal(polo.panoramic, false);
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
      const mesh = createShowroomCar(car).map(f => ({ ...f, color: [labels[f.glass] ?? 0, 0, 0] }));
      for (const degrees of [80, 85, 90, 95, 100, 260, 265, 270, 275, 280]) {
        raster.draw(ctx, mesh, degrees * Math.PI / 180);
        const near = degrees < 180 ? 1 : 2, far = 3 - near;
        let sidePixels = 0, farPixels = 0;
        const roof = new Uint8Array(SHOWROOM_WIDTH);
        for (let i = 0; i < ctx.pixels.length; i += 4) {
          const label = ctx.pixels[i];
          if (label === near) sidePixels++;
          if (label === far) farPixels++;
          if (label === 3) roof[(i / 4) % SHOWROOM_WIDTH]++;
        }
        const view = car.id + ' at ' + degrees;
        assert.ok(sidePixels > 400, view);
        assert.equal(farPixels, 0, view);
        if (degrees === 90 || degrees === 270) assert.ok(Math.max(...roof) <= 4, view);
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
      const todo = [pixels.values().next().value], columns = new Set();
      while (todo.length) {
        const i = todo.pop();
        if (!pixels.delete(i)) continue;
        columns.add(i % SHOWROOM_WIDTH);
        todo.push(i - 1, i + 1, i - SHOWROOM_WIDTH, i + SHOWROOM_WIDTH);
      }
      clusters.push(columns);
    }
    return clusters;
  }

  const headlight = [236, 255, 251], taillight = [255, 85, 91];
  test('front-on raster resolves eight Taycan LED points and a continuous G6 light bar', () => {
    assert.equal(lampClusters('porsche_taycan', 0, headlight).length, 8);
    const columns = new Set(lampClusters('xpeng_g6_lr', 0, headlight).flatMap(cluster => [...cluster]));
    assert.ok(columns.size > 48);
    assert.equal(Math.max(...columns) - Math.min(...columns) + 1, columns.size);
  });

  test('Juniper light bars span both ends while the Polo resolves paired front lamps and four rear LEDs', () => {
    const profile = showroomProfile({ id: 'tesla_model_y_lr' });
    for (const [yaw, color] of [[0, headlight], [180, taillight]]) {
      const clusters = lampClusters('tesla_model_y_lr', yaw, color);
      assert.equal(clusters.length, 1);
      const [bar] = clusters;
      const project = showroomProjection(yaw * Math.PI / 180);
      const axle = yaw === 0 ? profile.frontAxle : profile.rearAxle;
      for (const side of [-1, 1]) {
        assert.ok(bar.has(Math.floor(project([side * profile.halfTrack, 0, axle]).x)));
      }
    }
    for (const [yaw, color, perSide] of [[0, headlight, 1], [180, taillight, 2]]) {
      const clusters = lampClusters('vw_id3_pro', yaw, color);
      assert.equal(clusters.length, 2 * perSide);
      assert.equal(clusters.filter(cols => Math.max(...cols) < SHOWROOM_WIDTH / 2).length, perSide);
      assert.equal(clusters.filter(cols => Math.min(...cols) > SHOWROOM_WIDTH / 2).length, perSide);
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

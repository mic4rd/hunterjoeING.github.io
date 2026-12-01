import assert from 'node:assert/strict';
import { DomStub } from './dom-stub.mjs';
import { createFixtures } from './fixtures.mjs';

function pointer(canvas, type, id, x, y = 0) {
  canvas.dispatchEvent(Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: y, button: 0 }));
}

function wheel(canvas, deltaY) {
  const event = Object.assign(new Event('wheel', { cancelable: true }), { deltaY, deltaMode: 0 });
  canvas.dispatchEvent(event);
  return event.defaultPrevented;
}

class CanvasStub extends EventTarget {
  classes = new Set();
  classList = { add: name => this.classes.add(name), remove: name => this.classes.delete(name) };
  captures = new Set();
  drawCount = 0;
  getClientRects() { return this.parent ? [{}] : []; }
  setAttribute(name, value) { this[name] = value; }
  setPointerCapture(id) { this.captures.add(id); }
  hasPointerCapture(id) { return this.captures.has(id); }
  releasePointerCapture(id) { this.captures.delete(id); }
  remove() {
    if (this.parent) delete this.parent.canvas;
    this.parent = undefined;
  }
  getContext() {
    return {
      canvas: this, createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      drawImage(source, ...args) {
        this.canvas.drawCount++;
        this.canvas.lastLayer = [source.width, source.height, ...args, this.imageSmoothingEnabled];
      },
      fillRect() {}, putImageData() {}, clearRect() {}, fill() {}, beginPath() {}, closePath() {},
      moveTo() {}, lineTo() {}, ellipse() {}, save() {}, restore() {}, clip() {}, scale() {}, translate() {}
    };
  }
}
export default function register(test, game) {
  const {
    PlanningUI, ERoadtripController, ShowroomOrbit, SHOWROOM_CAMERA, SHOWROOM_WIDTH, SHOWROOM_HEIGHT,
    SHOWROOM_DEFAULT_ZOOM, SHOWROOM_MIN_ZOOM, SHOWROOM_MAX_ZOOM, VEHICLES, clampShowroomZoom,
    createShowroomCar, showroomDeck, showroomProjection, createPlayerPlan, evaluateTripPlan, migrateCampaignSave
  } = game;

  test('optical zoom keeps every catalog mesh in front of the camera through a full turn', () => {
    const { x, y, distance, pitch } = SHOWROOM_CAMERA;
    assert.equal(SHOWROOM_DEFAULT_ZOOM, 1);
    assert.equal(clampShowroomZoom(0), .86);
    assert.equal(clampShowroomZoom(3), 1.14);
    assert.ok(Math.abs(SHOWROOM_MAX_ZOOM - 1 - (1 - SHOWROOM_MIN_ZOOM)) < 1e-12);
    assert.ok(VEHICLES.some(car => car.id === 'tesla_model_y_lr'));
    for (const vehicle of VEHICLES) {
      const points = [...new Set(createShowroomCar(vehicle).flatMap(face => face.points))];
      // Analytic worst case over every yaw, including the mirrored mesh and the actual hull details.
      for (const [width, height, length] of points) {
        const clearance = distance - Math.hypot(width, length) * Math.cos(pitch) - Math.abs(height) * Math.sin(pitch);
        assert.ok(clearance > 5, `${vehicle.id}: ${clearance} m`);
      }
      for (let degrees = 0; degrees < 360; degrees += 15) {
        const yaw = degrees * Math.PI / 180;
        const normal = showroomProjection(yaw);
        const close = showroomProjection(yaw, 1, SHOWROOM_MAX_ZOOM);
        const far = showroomProjection(yaw, 1, SHOWROOM_MIN_ZOOM);
        let left = SHOWROOM_WIDTH, right = 0;
        for (const point of points) {
          const p = close(point), f = far(point), d = normal(point);
          assert.ok(distance / p.depth > 5);
          assert.equal(p.depth, d.depth);
          assert.equal(f.depth, d.depth);
          assert.ok(p.x > 0 && p.x < SHOWROOM_WIDTH && p.y > 0 && p.y < SHOWROOM_HEIGHT, `${vehicle.id} at ${degrees}°`);
          assert.ok(Math.abs((f.x - x) - (d.x - x) * .86) < 1e-9);
          assert.ok(Math.abs((f.y - y) - (d.y - y) * .86) < 1e-9);
          left = Math.min(left, f.x);
          right = Math.max(right, f.x);
        }
        assert.ok(right - left > showroomDeck(SHOWROOM_MIN_ZOOM).rx * .55, `${vehicle.id} at ${degrees}°`);
      }
    }
  });

  test('drag changes yaw, pauses automatic rotation until release, and also works with reduced motion', () => {
    const orbit = new ShowroomOrbit(), canvas = new CanvasStub();
    let changes = 0;
    const unbind = orbit.bind(canvas, () => { changes++; });
    assert.equal(orbit.advance(50, false), true);
    const start = orbit.yaw;
    pointer(canvas, 'pointerdown', 1, 10);
    assert.ok(canvas.hasPointerCapture(1));
    assert.equal(orbit.advance(100, false), false);
    assert.equal(orbit.yaw, start);
    pointer(canvas, 'pointermove', 1, 80);
    assert.equal(orbit.yaw, start + 70 * .012);
    assert.equal(changes, 1);
    pointer(canvas, 'pointerup', 1, 80);
    assert.equal(orbit.advance(200, false), true);
    assert.equal(orbit.yaw, start + 70 * .012 + 100 * .00027);
    assert.equal(orbit.advance(50, true), false);
    pointer(canvas, 'pointerdown', 2, 80);
    pointer(canvas, 'pointermove', 2, 10);
    assert.equal(changes, 2);
    pointer(canvas, 'pointercancel', 2, 10);
    assert.equal(orbit.advance(50, false), true);
    unbind();
    assert.equal(canvas.classes.size, 0);
    assert.equal(wheel(canvas, -50), false);
  });

  test('pinch clamps both ways, keeps the zoom on release, and returns to one-finger drag', () => {
    const orbit = new ShowroomOrbit(), canvas = new CanvasStub();
    const unbind = orbit.bind(canvas, () => {});
    const yaw = orbit.yaw;
    pointer(canvas, 'pointerdown', 1, 0);
    pointer(canvas, 'pointerdown', 2, 100);
    pointer(canvas, 'pointermove', 2, 110);
    assert.ok(orbit.zoom > 1 && orbit.zoom < SHOWROOM_MAX_ZOOM);
    pointer(canvas, 'pointermove', 2, 170);
    assert.equal(orbit.zoom, SHOWROOM_MAX_ZOOM);
    assert.equal(orbit.yaw, yaw);
    pointer(canvas, 'pointermove', 2, 50);
    assert.equal(orbit.zoom, SHOWROOM_MIN_ZOOM);
    pointer(canvas, 'lostpointercapture', 2, 50);
    pointer(canvas, 'pointermove', 1, 35);
    pointer(canvas, 'pointerup', 1, 35);
    assert.equal(orbit.yaw, yaw + 35 * .012);
    assert.equal(orbit.zoom, SHOWROOM_MIN_ZOOM);
    assert.equal(wheel(canvas, -500), true);
    assert.equal(orbit.zoom, SHOWROOM_MAX_ZOOM);
    unbind();
  });

  test('a fixed yaw including zero ignores drag, pinch, wheel and automatic rotation', () => {
    for (const yaw of [0, Math.PI / 2]) {
      const orbit = new ShowroomOrbit(yaw), canvas = new CanvasStub();
      assert.equal(orbit.bind(canvas, () => assert.fail('fixed pose changed')), undefined);
      pointer(canvas, 'pointerdown', 1, 0);
      pointer(canvas, 'pointermove', 1, 90);
      pointer(canvas, 'pointerdown', 2, 100);
      pointer(canvas, 'pointermove', 2, 200);
      assert.equal(wheel(canvas, -90), false);
      assert.equal(orbit.advance(100, false), false);
      assert.deepEqual([orbit.yaw, orbit.zoom], [yaw, 1]);
    }
  });

  test('Auto & Abo reattaches the same painted canvas and pose, then switches to the actual owned car', t => {
    const { route1 } = createFixtures(game);
    const [mg4, juniper] = ['mg4_standard', 'tesla_model_y_lr'].map(id => VEHICLES.find(car => car.id === id));
    const oldWindow = window, oldDocument = document;
    const browserWindow = new EventTarget();
    const frames = new Map();
    let nextFrame = 0, canvases = 0, light = true;
    globalThis.window = Object.assign(browserWindow, oldWindow, {
      requestAnimationFrame(callback) { frames.set(++nextFrame, callback); return nextFrame; },
      cancelAnimationFrame(id) { frames.delete(id); }
    });
    globalThis.document = { ...oldDocument, documentElement: { getAttribute: () => light ? 'light' : 'dark' },
      createElement() { canvases++; return new CanvasStub(); } };
    t.after(() => Object.assign(globalThis, { window: oldWindow, document: oldDocument }));

    const root = new DomStub();
    const ui = new PlanningUI(root, {}, new DomStub());
    const plan = createPlayerPlan(route1, mg4.id, migrateCampaignSave()), forecast = evaluateTripPlan(route1, plan);
    let html = '', slot;
    const query = root.querySelector.bind(root);
    root.querySelector = selector => selector === '.plan-current-car-model' ? slot : query(selector);
    Object.defineProperty(root, 'innerHTML', {
      get: () => html,
      set(value) {
        html = value;
        slot = html.includes('plan-current-car-model') ? { isConnected: true, append(canvas) {
          this.canvas = canvas;
          canvas.parent = this;
        } } : undefined;
      }
    });
    const render = vehicle => ui.render(route1, plan, migrateCampaignSave({ ownedVehicleId: vehicle?.id }), forecast);
    ui.setView({ step: 'car', all: false });
    render();
    assert.match(html, /Du hast noch kein eigenes Auto\./);
    assert.equal(slot, undefined);
    assert.equal(canvases, 0);

    render(juniper);
    const firstSlot = slot, canvas = slot.canvas;
    assert.match(html, /Tesla Model Y Long Range AWD \(Juniper\)/);
    assert.equal(canvas['aria-label'], `3D-Ansicht: ${juniper.name}`);
    assert.ok(canvas.drawCount > 0);
    const hdLayer = [2112, 1536, 0, 0, 1056, 768, true];
    assert.deepEqual(canvas.lastLayer, hdLayer);
    pointer(canvas, 'pointerdown', 1, 10);
    pointer(canvas, 'pointermove', 1, 60);
    wheel(canvas, -300);
    const { yaw, zoom } = ui.ownedVehicleView.orbit;
    const drawCount = canvas.drawCount;
    render(juniper);
    assert.notEqual(slot, firstSlot);
    assert.equal(firstSlot.canvas, undefined);
    assert.equal(slot.canvas, canvas);
    assert.deepEqual([ui.ownedVehicleView.orbit.yaw, ui.ownedVehicleView.orbit.zoom], [yaw, zoom]);
    assert.equal(canvas.captures.size, 0);
    assert.ok(canvas.drawCount > drawCount);
    assert.equal(frames.size, 0);
    assert.equal(canvases, 4);
    const parkedDraws = canvas.drawCount;
    render(juniper);
    assert.equal(canvas.drawCount, parkedDraws);

    ui.setView({ step: 'route', all: false });
    render(juniper);
    light = false;
    window.dispatchEvent(new Event('arcade:theme-changed'));
    assert.equal(frames.size, 0);
    ui.setView({ step: 'car', all: false });
    render(juniper);
    assert.equal(slot.canvas, canvas);
    assert.deepEqual([ui.ownedVehicleView.orbit.yaw, ui.ownedVehicleView.orbit.zoom], [yaw, zoom]);
    assert.ok(canvas.drawCount > parkedDraws);
    render(mg4);
    assert.equal(slot.canvas, canvas);
    assert.equal(canvas['aria-label'], `3D-Ansicht: ${mg4.name}`);
    assert.deepEqual([ui.ownedVehicleView.orbit.yaw, ui.ownedVehicleView.orbit.zoom], [new ShowroomOrbit().yaw, 1]);
    for (const other of VEHICLES.filter(car => car !== juniper)) {
      render(other);
      assert.deepEqual(canvas.lastLayer, [1056, 768, 0, 0, false], other.id);
    }
    render(juniper);
    assert.deepEqual(canvas.lastLayer, hdLayer);
    // Browsing can change density twice between animation frames, destroying the backing pixels.
    const owned = ui.ownedVehicleView;
    owned.view.setVehicle(mg4);
    owned.view.setVehicle(juniper);
    const previousDraws = canvas.drawCount;
    render(juniper);
    assert.ok(canvas.drawCount > previousDraws);
    assert.deepEqual(canvas.lastLayer, hdLayer);
    render();
    assert.equal(slot, undefined);
    assert.equal(canvas.parent, undefined);
    assert.equal(wheel(canvas, -80), false);
    assert.equal(ui.ownedVehicleView, undefined);
  });

  test('plan-auto previews a Juniper in memory and leaves the saved campaign alone', t => {
    const { route1 } = createFixtures(game);
    const oldLocation = window.location;
    window.location = { ...oldLocation, search: '?erpreview=plan-auto' };
    t.after(() => { window.location = oldLocation; });
    const liveSave = migrateCampaignSave({ ownedVehicleId: 'mg4_standard', cashEur: 12345 });
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level: route1, save: liveSave, bridge: {}, plannerEl: new DomStub(),
      planningUI: { setView(view) { assert.equal(view.step, 'car'); } }, renderPlanning() {}, maybeStartPreview() {}
    });
    controller.openInitialScreen();
    assert.equal(controller.save.ownedVehicleId, 'tesla_model_y_lr');
    assert.equal(controller.plan.vehicleId, 'tesla_model_y_lr');
    assert.equal(controller.bridge.plan, controller.plan);
    assert.equal(controller.save.unlockedLevelOrder, VEHICLES.find(car => car.id === 'tesla_model_y_lr').unlockLevel);
    assert.deepEqual(liveSave, migrateCampaignSave({ ownedVehicleId: 'mg4_standard', cashEur: 12345 }));
    assert.equal(game.shouldSubmit(window.location), false);
  });
}

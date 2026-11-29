import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createFixtures } from './fixtures.mjs';
import { DomStub } from './dom-stub.mjs';

export default function register(test, game) {
  const {
    ERoadtripController, ResultsUI, MontpellierFinaleScene, InnsbruckFinaleScene, SirmioneFinaleScene, FINALE_DURATION_MS,
    calculateOverallStress, hasRelaxedBeachFinale, evaluateRun
  } = game;
  const { route1, route2, mkRun } = createFixtures(game);

  test('Montpellier uses the weighted stress from scoring and treats exactly 60% as the sad ending', () => {
    assert.equal(calculateOverallStress({ peakStress: 74, stress: 34 }), 60);
    assert.equal(hasRelaxedBeachFinale({ peakStress: 74, stress: 33.99 }), true);
    assert.equal(hasRelaxedBeachFinale({ peakStress: 74, stress: 34 }), false);
    assert.equal(hasRelaxedBeachFinale({ peakStress: 74, stress: 34.01 }), false);
  });

  test('The controller freezes the arrival branch and waits for the finale before completing', t => {
    window.requestAnimationFrame = callback => callback();
    t.after(() => { delete window.requestAnimationFrame; });
    const run = { ...mkRun(route2), stress: 34, peakStress: 74, socPct: 12 };
    const modes = [];
    const finished = [];
    let finale;
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level: route2,
      bridge: { runState: run, paused: true, isLightTheme: () => true },
      drivingHUD: { setMode: mode => modes.push(mode) },
      stageWrapEl: new DomStub(),
      stopAllGameplayScenes() {},
      game: {
        scale: { refresh() {} },
        scene: { start(key, data) { assert.equal(key, 'MontpellierFinaleScene'); finale = data; } }
      },
      finishLevel: clean => finished.push([clean, run.socPct])
    });
    controller.playDestinationFinale();
    assert.deepEqual(modes, ['hidden']);
    assert.equal(finale.relaxed, false);
    assert.deepEqual(finished, []);
    assert.equal(controller.bridge.paused, true);
    finale.onComplete();
    assert.deepEqual(finished, [[true, 12]]);
    controller.bridge.runState = null;
    finale.onComplete();
    assert.equal(finished.length, 1);
  });

  test('The pixel finales fit both orientations and finish once by timer, key, or tap', () => {
    for (const [Finale, light, start, trigger, expectedTitle] of [
      [MontpellierFinaleScene, true, [320, 600], 'timer', 'MONTPELLIER'],
      [MontpellierFinaleScene, false, [800, 260], 'tap', 'MONTPELLIER'],
      [MontpellierFinaleScene, true, [390, 640], 'key', 'MONTPELLIER'],
      [InnsbruckFinaleScene, true, [320, 600], 'tap', 'INNSBRUCK'],
      [InnsbruckFinaleScene, false, [800, 260], 'key', 'INNSBRUCK'],
      [InnsbruckFinaleScene, false, [390, 640], 'timer', 'INNSBRUCK'],
      ...[[390, 640], [1280, 720]].flatMap((size, i) => ['tap', 'key', 'timer'].map(trigger =>
        [SirmioneFinaleScene, i === 0, size, trigger, 'SIRMIONE · GARDASEE']))
    ]) {
      const scene = new Finale();
      const frame = {
        setPosition(x, y) { Object.assign(this, { x, y }); },
        setScale(zoom) { this.zoom = zoom; }
      };
      const palette = [];
      const graphics = () => ({
        clear() { return this; },
        fillStyle(color) { palette.push(color); return this; },
        fillRect() { return this; },
        fillPoints() { return this; },
        destroy() {}
      });
      let timeout;
      let finished = 0;
      const sky = [];
      const labels = [];
      const baked = [];
      const sparkles = [];
      const scale = Object.assign(new EventEmitter(), { width: start[0], height: start[1] });
      const input = Object.assign(new EventEmitter(), { keyboard: new EventEmitter() });
      Object.assign(scene, {
        add: {
          graphics, container: () => frame, text(_x, _y, text) {
            labels.push(text);
            return { setOrigin() {} };
          },
          renderTexture() {
            return {
              setOrigin() { return this; },
              draw() { baked.push(palette.slice()); return this; },
              texture: { setFilter() {} }
            };
          },
          rectangle() {
            const sprite = { setDepth() { return this; }, setAlpha(alpha) { this.alpha = alpha; } };
            sparkles.push(sprite);
            return sprite;
          }
        },
        scale, input, events: new EventEmitter(),
        time: { delayedCall(ms, callback) { assert.equal(ms, FINALE_DURATION_MS); timeout = callback; } },
        cameras: { main: { setBackgroundColor: color => sky.push(color) } }
      });
      scene.init({ relaxed: light, carColor: 0x3980b5, isLightTheme: () => light, onComplete: () => { finished++; } });
      scene.create();
      assert.equal(labels[0], expectedTitle);
      assert.match(labels[1], /Überspringen/);
      assert.equal(frame.zoom, Math.min(scale.width / 192, scale.height / 108));
      [scale.width, scale.height] = [scale.height, scale.width];
      scale.emit('resize');
      assert.equal(frame.zoom, Math.min(scale.width / 192, scale.height / 108));
      const firstGlitter = sparkles.map(sprite => sprite.alpha);
      scene.update(0, 4200);
      if (Finale === MontpellierFinaleScene) {
        assert.equal(palette.includes(0xd94365), light);
        assert.deepEqual(sky, [0xc89162]);
        assert.equal(baked.length, 1);
        assert.ok(baked[0].includes(0xffecac));
        assert.equal(sparkles.length, start[0] < 640 ? 16 : 30);
        assert.notDeepEqual(sparkles.map(sprite => sprite.alpha), firstGlitter);
      } else if (Finale === SirmioneFinaleScene) {
        assert.ok(palette.includes(0xffe4a1));
        assert.ok(palette.includes(0x3980b5));
        assert.equal(palette.includes(0xbf4b48), true);
        assert.equal(sky.at(-1), light ? 0xc9e5ec : 0x233e53);
      } else {
        assert.ok(palette.includes(0xffe1a0));
        assert.equal(sky.at(-1), light ? 0xb8d5e9 : 0x22334b);
      }
      input.keyboard.emit('keydown', { key: 'Tab' });
      input.keyboard.emit('keydown', { key: 'Enter', repeat: true });
      assert.equal(finished, 0);
      if (trigger === 'timer') timeout();
      else if (trigger === 'tap') input.emit('pointerup');
      else input.keyboard.emit('keydown', { key: 'Enter' });
      timeout();
      input.emit('pointerup');
      input.keyboard.emit('keydown', { key: 'Enter' });
      assert.equal(finished, 1);
      scene.events.emit('shutdown');
      assert.equal(scale.listenerCount('resize'), 0);
      assert.equal(input.listenerCount('pointerup'), 0);
      assert.equal(input.keyboard.listenerCount('keydown'), 0);
    }
  });

  test('Results show score damage and conditionally show legacy vehicle depreciation', () => {
    const run = { ...mkRun(route1), propertyDamagePenaltyPoints: 80 };
    const root = new DomStub();
    const results = new ResultsUI(root, {});
    const level = { ...route1, boardId: undefined };
    const save = { cashEur: 26000, unlockedLevelOrder: 1, completedLevels: {} };
    const result = evaluateRun(level, run, true);
    results.show(level, run, result, save);
    assert.equal(result.cleanArrival, true);
    assert.match(root.innerHTML, /Schäden am Fahrzeug −80/);
    assert.match(root.innerHTML, /Detail-Auswertung|Prämie erhalten/);
    assert.doesNotMatch(root.innerHTML, /Wertverlust Auto|Airbag/);

    run.propertyDamagePenaltyPoints = 0;
    run.propertyDamageEur = 42;
    results.show(level, run, evaluateRun(level, run, true), save);
    assert.match(root.innerHTML, /Wertverlust Auto <strong>42\.00 €/);
    assert.doesNotMatch(root.innerHTML, /Schäden am Fahrzeug/);
  });

  test('A completed results panel keeps the arrival battery as information without points', () => {
    const run = { ...mkRun(route2), socPct: 12 };
    const root = new DomStub();
    const results = new ResultsUI(root, {});
    results.show({ ...route2, boardId: undefined }, run, evaluateRun(route2, run, true),
      { cashEur: 26000, unlockedLevelOrder: 2, completedLevels: {} });
    assert.equal([...root.innerHTML.matchAll(/class="res-bar-row"/g)].length, 5);
    assert.match(root.innerHTML, /Rest-Akku <strong>12 %<\/strong>/);
    assert.deepEqual(root.innerHTML.match(/\bPkt\b/g), ['Pkt']);
    assert.doesNotMatch(root.innerHTML, /Puffer-Poker|Abzug/);
  });

  test('The results preview completes Level 1 without recording a score or saving the campaign', async t => {
    const { location, ArcadeScores, requestAnimationFrame } = window;
    const storage = globalThis.localStorage;
    t.after(() => {
      window.location = location;
      window.ArcadeScores = ArcadeScores;
      window.requestAnimationFrame = requestAnimationFrame;
      globalThis.localStorage = storage;
    });
    const records = [];
    const writes = [];
    window.location = { hostname: 'hunterjoeing.github.io', search: '?erpreview=results' };
    window.requestAnimationFrame = () => {};
    window.ArcadeScores = {
      record: (...args) => records.push(args),
      fetchLeaderboard: async () => ({ ok: true, top: [] })
    };
    globalThis.localStorage = { setItem: (...args) => writes.push(args) };

    const root = new DomStub();
    const controller = Object.assign(Object.create(ERoadtripController.prototype), {
      level: route1,
      bridge: { level: route1 },
      stageWrapEl: new DomStub(),
      plannerEl: new DomStub(),
      drivingHUD: { setMode() {} },
      eventModal: { close() {} },
      stopAllGameplayScenes() {},
      resultsUI: new ResultsUI(root, {})
    });
    controller.openInitialScreen();
    await Promise.resolve();

    const run = controller.bridge.runState;
    assert.equal(run.completed, true);
    assert.equal(run.levelId, route1.id);
    assert.ok(run.socPct > 0);
    assert.ok(run.distanceDrivenKm > 0);
    assert.match(root.innerHTML, /abgeschlossen!/);
    assert.match(root.innerHTML, /Rest-Akku <strong>[\d,]+ %<\/strong>/);
    assert.equal(game.shouldSubmit(window.location), false);
    assert.deepEqual(records, []);
    assert.deepEqual(writes, []);
  });
}

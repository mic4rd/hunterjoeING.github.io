import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const gameDir = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(await readFile(join(gameDir, 'package.json'), 'utf8'));
const tempDir = await mkdtemp(join(tmpdir(), 'e-roadtrip-tests-'));
const bundle = join(tempDir, 'game.mjs');
const modules = [
  'main', 'data/events', 'data/europeMap', 'data/levels', 'data/vehicles',
  'data/europeCityCoordinates', 'data/europeGeoData.generated', 'data/europeGeography', 'data/routes/northCoast500', 'data/routes/alpsToGarda',
  'phaser/EuropeMapLabelLayout', 'phaser/EuropeMapLabels', 'phaser/EuropeMapScene', 'phaser/EuropePixelMap',
  'sim/RoutePlanner', 'sim/SaveState', 'sim/VehicleOwnership', 'sim/EnergyModel', 'sim/ScoringEngine', 'sim/Leaderboard',
  'sim/ChargingBay', 'sim/RouteNavigation', 'sim/PropertyDamage', 'sim/CoastalLight', 'sim/PauseEffects',
  'sim/AlpineDriving', 'sim/AlpineDescent', 'data/alpineEvents', 'phaser/AlpinePass', 'sim/AlpineRoad', 'sim/AlpineHazards',
  'sim/WinterDriving', 'sim/WinterCharging', 'data/winterEvents',
  'sim/WinterTunnel', 'phaser/DestinationFinale', 'phaser/InnsbruckFinaleScene', 'phaser/SirmioneFinaleScene', 'phaser/AlpinePassTraffic',
  'data/caravans', 'data/crossings', 'data/distilleries', 'data/driveModes', 'data/routes/scotlandTour', 'data/weightFines',
  'sim/CrossingRisk', 'sim/ScotlandLeaderboard', 'sim/ScotlandTour', 'sim/TourCharging', 'sim/TourDays', 'sim/TourRandom',
  'sim/SingleTrack', 'phaser/ScotlandHighway', 'sim/TourSession', 'sim/TourDrive', 'sim/Manoeuvres', 'phaser/TrailerRig', 'sim/TourScoring', 'sim/Towing', 'sim/TrailerKinematics', 'sim/WeightCheck', 'ui/ScotlandPlanner', 'ui/ScotlandPlanningView',
  'sim/WinterCity', 'data/cityLayouts/muenchen', 'data/cityLayouts/innsbruck', 'phaser/CityTraffic',
  'sim/AachenCity', 'sim/MappedCity', 'data/cityLayouts/aachen', 'phaser/AachenLandmarks',
  'sim/RegionalCity', 'data/cityLayouts/hannover', 'data/cityLayouts/koeln', 'data/cityLayouts/hirtshals',
  'data/cityLayouts/montpellier', 'sim/BeachArrival', 'phaser/MontpellierBeachArrivalScene',
  'phaser/GameBridge', 'phaser/CityCollision', 'phaser/CityCollisionRecovery', 'phaser/CityPolicePursuit', 'phaser/MapLayout', 'phaser/AutobahnTraffic', 'phaser/HighwayWorkZone', 'phaser/WorkCrewArt',
  'phaser/ChargerBadges', 'phaser/PlaceStyles', 'phaser/AutohofLayout', 'phaser/AutohofRoads', 'phaser/CityDriveScene', 'phaser/PlacePainter', 'phaser/AutobahnScene', 'phaser/MontpellierFinaleScene',
  'phaser/AutobahnCockpit', 'phaser/ShowroomGeometry', 'phaser/ShowroomCar', 'phaser/ShowroomRaster', 'phaser/ShowroomOrbit',
  'ui/DealerUI', 'ui/EventModal', 'ui/DrivingHUD', 'ui/HighwayDisplay', 'ui/DrivingStatus', 'ui/PlanningUI', 'ui/PlanningStops', 'ui/TripDisplay',
  'ui/GameControls', 'ui/ResultsUI', 'ui/PlanningView', 'ui/PlanningAdvice', 'ui/PlanningForecast'
];

try {
  await build({
    stdin: {
      resolveDir: gameDir,
      contents: modules.map(name => `export * from './src/${name}.ts';`).join('\n')
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: bundle,
    define: { __EROADTRIP_VERSION__: JSON.stringify(version) },
    // The stub covers only the Phaser APIs exercised by the tests.
    logOverride: { 'import-is-undefined': 'silent' },
    plugins: [{
      name: 'test-stubs',
      setup(builder) {
        builder.onResolve({ filter: /^phaser$/ }, () => ({
          path: fileURLToPath(new URL('./phaser-stub.mjs', import.meta.url))
        }));
        // Expose the controller inside the test bundle without starting the game.
        builder.onLoad({ filter: /[\\/]src[\\/]main\.ts$/ }, async ({ path }) => ({
          contents: await readFile(path, 'utf8') + '\nexport { ERoadtripController };',
          resolveDir: dirname(path),
          loader: 'ts'
        }));
      }
    }]
  });

  const noOp = () => {};
  Object.assign(globalThis, {
    window: {
      location: { search: '' },
      ArcadeAudio: { isMuted: () => true, click: noOp },
      addEventListener: noOp,
      requestAnimationFrame: noOp,
      setInterval, clearInterval, setTimeout, clearTimeout,
      matchMedia: () => ({ matches: false, addEventListener: noOp })
    },
    document: { addEventListener: noOp, activeElement: null }
  });

  const game = await import(pathToFileURL(bundle).href);
  for (const name of ['scotland', 'scotland-drive', 'single-track', 'simulation', 'traffic', 'workzone-controls', 'controller', 'interactions', 'finale', 'winter', 'winter-city', 'aachen-city',
    'regional-city', 'montpellier', 'winter-tunnel', 'alpine', 'europe-map', 'releases', 'worker-validation', 'arcade-scores', 'leaderboard', 'charger-badges', 'charger-looks', 'formatting', 'ux-quick-wins', 'dealer', 'planner-steps', 'cockpit-showroom', 'showroom-interaction']) {
    const { default: register } = await import(`./${name}.test.mjs`);
    register(test, game);
  }
  test.after(() => rm(tempDir, { recursive: true, force: true }));
} catch (error) {
  await rm(tempDir, { recursive: true, force: true });
  throw error;
}

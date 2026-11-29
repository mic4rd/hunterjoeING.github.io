# E-Roadtrip – Architecture & AI Handoff Documentation

> **Purpose:** Machine- and human-readable architecture reference for `games/e-roadtrip/`. Intended as a shared handoff interface between different AI agents and developers so changes can be made without reverse-engineering the codebase.

---

## 1. Overview & Tech Stack

- **Game:** e-Roadtrip: Pixel Europe, a pixel-art EV road trip with top-down city driving
- **Location:** `games/e-roadtrip/`
- **Runtime:** Browser (static HTML/CSS + pre-bundled IIFE JS, hosted on GitHub Pages)
- **Engine & Language:** **Phaser 3** (`./dist/phaser.min.js`) + **TypeScript** (`ES2020`, `strict: true`)
- **Bundler:** `esbuild` (`src/main.ts` $\rightarrow$ `dist/e-roadtrip.js`, global name `ERoadtripApp`, inline sourcemap)
- **Arcade Shell Integration:** Loads `../../shared/arcade.css`, `../../shared/arcade.js`, and `../../shared/burger-menu.js` from the root repository.

### Build and checks

Run these commands from `games/e-roadtrip/`. See `package.json`, `esbuild.mjs`, and `tsconfig.json`.
```bash
npm ci              # installs locked dependencies into node_modules
npm run typecheck   # tsc --noEmit
npm run build       # node esbuild.mjs
node --check dist/e-roadtrip.js
npm test
```
`esbuild.mjs` bundles `src/main.ts` as an IIFE named `ERoadtripApp` (`--bundle --format=iife --global-name=ERoadtripApp --outfile=dist/e-roadtrip.js --sourcemap=inline`). A `phaser-global` plugin resolves `import … from 'phaser'` to `window.Phaser`, loaded by `index.html` from `dist/phaser.min.js`. The inline sourcemap (`sourcemap: 'inline'`) accounts for most of the roughly 3.1 MB game bundle. Phaser is served separately.

GitHub Pages serves `dist/e-roadtrip.js` directly. Rebuild and commit it with changes to `src/`. Resolve bundle conflicts by merging the source and running `npm run build`. The root `.gitattributes` marks the bundle `-diff linguist-generated merge=binary` so Git retains the current side in a conflict without inserting markers.

A push to `main` that changes `games/e-roadtrip/src/**`, `package.json`, `package-lock.json`, `tsconfig.json`, or `esbuild.mjs` runs `npm ci`, typecheck, tests, and build. CI commits the generated bundle back to `main` only if its bytes change. The path filter excludes `dist/` and the commit uses the default `GITHUB_TOKEN`. [CI rebuild workflow](../../.github/workflows/rebuild-e-roadtrip.yml)

### Regenerate the Europe map

With Node.js 22.18+ and the Natural Earth GeoJSON files available locally, run `npm run build:geo -- /home/box/projects/geodata` from `games/e-roadtrip/`. The argument takes precedence over `NATURAL_EARTH_DIR` and the default shown here. The generator reads the 10m land, minor-island and populated-place layers, the 50m admin-0, lake and river layers, and selected 10m lake outlines around the Italian Alps. The added polygons include Garda and the Maggiore geometry (labelled “Lago di Como” in the supplied file). That snapshot has no geometry at the actual Lake Como or Iseo locations. It writes `src/data/europeGeoData.generated.ts` with packed delta-coded paths. Commit that output with geography changes, then rebuild the game bundle. The normal build and CI use the generated file directly. The Natural Earth snapshot is public domain. The supplied files do not identify a version or commit. [Natural Earth](https://www.naturalearthdata.com/) · [GeoJSON source](https://github.com/nvkelso/natural-earth-vector/tree/master/geojson)

---

## 2. Directory & Module Map

```text
games/e-roadtrip/
├── index.html                  # Host page, game bar and menu, Phaser stage, dealer, planner, HUD and dialogs
├── styles.css                  # Light/Dark theme styles, responsive workspace, HUD, modals, touch controls
├── controls.css                # Game bar, menu and reset dialogs, compact driving strip
├── dealer.css                  # Responsive showroom, vehicle card, condition badges, trade-in quote and budget history
├── planner.css                 # Step navigation, stage cards and charger disclosures, fixed start bar
├── highway.css                 # Above-road disclosures, highway menu controls, and screen reader output
├── package.json                # Game version and typecheck, bundle, geography and test commands
├── package-lock.json           # Locked npm dependency tree
├── esbuild.mjs                 # IIFE build with host-supplied Phaser and version from package.json
├── tsconfig.json               # TypeScript strict config
├── scripts/                   # Offline Natural Earth processing
│   ├── build-europe-geo.mjs    # Fits and crops the projection, adds detailed Alpine lakes, and generates the map layers
│   ├── europe-geo-geometry.mjs # Polygon and line clipping, simplification and geometry predicates
│   └── europe-geo-places.mjs   # German names, country labels and city selection
├── dist/
│   ├── phaser.min.js           # Pre-bundled Phaser 3 runtime
│   └── e-roadtrip.js           # Compiled IIFE bundle of src/main.ts
├── tests/                     # Node regression tests with an esbuild test bundle
│   ├── run.mjs                 # Builds in the OS temp directory and registers the tests
│   ├── phaser-stub.mjs         # Phaser primitives used by scene tests
│   ├── dom-stub.mjs            # Minimal DOM and event fixture
│   ├── fixtures.mjs            # Run state, highway scene, and sprite fixtures
│   ├── simulation.test.mjs     # Empty simulation plans, route forecasts, navigation, reachable stops, pricing, and scoring
│   ├── traffic.test.mjs        # Signals, stopped indicators, travel-lane placement and recovery, impacts, charging bays, and the SoC band
│   ├── controller.test.mjs     # Campaign reset, Messe, vehicle/tariff selection, tolls, and highway transitions
│   ├── finale.test.mjs        # Finale rendering, skip and timing, damage, and results including the preview
│   ├── interactions.test.mjs   # Parking, highway ticks, hotel, charging, and HUD
│   ├── winter.test.mjs         # Level 3 campaign, winter effects, charger choices, and route completions
│   ├── winter-city.test.mjs    # Landmark geography, motorway mapping, city guidance, and dawn
│   ├── aachen-city.test.mjs    # Aachen geography, ramp selection, drivable guidance, lighting, and traffic lanes
│   ├── regional-city.test.mjs  # Hannover, Köln, and Hirtshals geography, guides, traffic lanes, and handoffs
│   ├── montpellier.test.mjs    # City guidance and parking, evening timetable, weather overrides, cutscenes, and score bounds
│   ├── winter-tunnel.test.mjs  # Section-control math, highway boundaries and lighting, fines, and closure choices
│   ├── alpine.test.mjs         # Seeded ice, traffic clearance, pass driving, chains, collisions, descent boundaries, and regen
│   ├── charger-badges.test.mjs # Every charger network draws its badge without a missing glyph
│   ├── europe-map.test.mjs     # Coast, cities, Garda and road placement, Scotland loop, label collisions, textures, and forecast invariants
│   ├── releases.test.mjs       # Public catalog, release order, spoiler checks, and asset versions
│   ├── worker-validation.test.mjs # Forecast and score bounds, payload plausibility, and rejected POST requests
│   ├── arcade-scores.test.mjs  # Score callbacks, dry-run behavior, and name updates
│   ├── leaderboard.test.mjs    # Payload validation, hostname gating, duplicate protection, and results panel
│   ├── formatting.test.mjs    # Consumption units and precision
│   ├── ux-quick-wins.test.mjs  # Suggested itineraries, score copy, charging, winter rules, and menu controls
│   ├── dealer.test.mjs        # Catalog condition, specs and charging times, trade-in, purchase, unlocks, migration, reset and handoffs
│   ├── planner-steps.test.mjs  # Step navigation and storage, per-stage controls and charger disclosures, advice, camera fit, and arrival display
│   └── cockpit-showroom.test.mjs # Highway readings, padding, visibility and controls; showroom proportions, framing, preview selection and lamp pixels
└── src/
    ├── main.ts                 # ERoadtripController (central orchestrator, DOM ↔ Phaser lifecycle, refreshStageSize())
    ├── types.ts                # All TypeScript domain models & state interfaces
    ├── data/                   # Static game data (no simulation logic)
    │   ├── vehicles.ts         # Nine vehicle specs and their new or used catalog condition (see §9)
    │   ├── subscriptions.ts    # 10 tariff entries plus fixed provider roaming rates (see §9 for the inventory and exceptions)
    │   ├── europeGeoData.generated.ts # Map bounds and fit, packed Natural Earth layers and reference places
    │   ├── europeGeoEncoding.ts # Packs and decodes coordinate deltas
    │   ├── europeProjection.ts # Shared Lambert azimuthal equal-area projection
    │   ├── europeGeography.ts  # Converts latitude and longitude with the generated map fit
    │   ├── europeCityCoordinates.ts # City centres, junctions, passes and terminal locations
    │   ├── europeRoadCoordinates.ts # Projected corridors' geographic bends and crossing anchors
    │   ├── europeMap.ts        # Graph data plus derived map coordinates and charger pins
    │   ├── europeMapPath.ts    # Display polyline length, direction and interpolation
    │   ├── europeTerrain.ts    # Geographic ridge and forest axes for pixel-art relief
    │   ├── routes/
    │   │   ├── northCoast500.ts # Ordered Scottish scenic loop, road bends and label stops
    │   │   └── alpsToGarda.ts  # Level 3 stages, ordered valley bends, chargers and reference stops
    │   ├── levels.ts           # 7 campaign levels (1–3 playable, 4–7 previews)
    │   ├── cityLayouts/        # North-up city layout data
    │   │   ├── types.ts        # Layout schema, driving side, roads, landmarks, signs, and traffic data
    │   │   ├── aachen.ts       # Rings, Pontviertel parking, Europaplatz and signed corridors
    │   │   ├── hannover.ts     # Cityring, expressway, route entrances and Messe parking
    │   │   ├── koeln.ts        # Rhein, Ringe, crossings, motorway interchanges and exits
    │   │   ├── hirtshals.ts    # Coast, harbour, E39 approach and ferry check-in
    │   │   ├── montpellier.ts # A9/A750 approaches, Lez and lagoons, Palavas promenade and hotel bay
    │   │   ├── muenchen.ts     # Munich roads, Isar, traffic routes, and named landmarks and ramps
    │   │   └── innsbruck.ts    # Reserved Innsbruck roads, waterways, approaches, hotel lot, and landmarks
    │   ├── events.ts           # Event registry, radar and section-control fines, and partner dialogues
    │   ├── winterEvents.ts     # Munich departure, winter road choices including tunnel closure, and the queue dialog
    │   └── alpineEvents.ts     # Chain requirement and check, regen selection, and brake cooldown dialogs
    ├── sim/                    # Pure simulation & persistence (framework-agnostic)
    │   ├── EnergyModel.ts      # Consumption physics, charging curve interpolation and integration, tariff pricing
    │   ├── RoutePlanner.ts     # Player and reference plans, outbound/return corridors, forecasts, nearby chargers, and skip eligibility
    │   ├── RouteNavigation.ts  # Remaining highway stages, next waypoint, distance, and travel ETA
    │   ├── ChargingBay.ts      # Rear-facing parking test and parking tolerances
    │   ├── BeachArrival.ts     # Prelude duration and pure family exit, running and splash poses
    │   ├── CoastalLight.ts     # Fixed Montpellier lighting profile, run weather override, and preview clock
    │   ├── PauseEffects.ts     # Shared accounting for pause time, costs, needs, and stress
    │   ├── WinterDriving.ts    # Winter tyre and cold-start energy, convoy, route event triggers, and seeded queue size
    │   ├── WinterCity.ts       # Route-specific city entries and exits, road-graph guidance, and bridge clearance
    │   ├── AachenCity.ts       # Home departure/arrival, motorway selection, and wrong ramps
    │   ├── RegionalCity.ts     # Hannover, Köln, Hirtshals and Montpellier approaches, targets and signed directions
    │   ├── MappedCity.ts       # Road-graph guidance, signed lane offsets and travel-lane poses, crossings and bridge clearance
    │   ├── WinterCharging.ts   # Reachable lower-power alternatives to a queued charger
    │   ├── WinterTunnel.ts     # Inntal tunnel markers and pure section-control calculations
    │   ├── AlpineDriving.ts    # Level 3 pass markers, chain-check odds, grip, and sliding
    │   ├── AlpineRoad.ts       # Pass geometry, bend and straight intervals, and lane sampling
    │   ├── AlpineHazards.ts    # Seeded ice polygons, vehicle poses, and passing and following rules
    │   ├── AlpineDescent.ts    # Regen modes, battery headroom, and accumulated brake heat
    │   ├── ScoringEngine.ts    # Weighted evaluation, overall stress, and game over
    │   ├── PropertyDamage.ts   # Shared bump threshold, static impact tiers, and single-hit cone stress
    │   ├── Leaderboard.ts      # Score payload, client plausibility, host guard, run IDs, and ArcadeScores adapter
    │   ├── VehicleOwnership.ts # Trade-in quote, eligibility, atomic exchange, mileage and budget ledger
    │   └── SaveState.ts        # Campaign migration and persistence in localStorage ('eroadtrip_campaign_v1')
    ├── phaser/                 # Phaser 3 scenes & procedural pixel art
    │   ├── GameBridge.ts       # ERoadtripBridge interface + TouchInput keyed by pointerId
    │   ├── BootScene.ts        # Procedural texture initialization and handoff to the controller
    │   ├── ShowroomScene.ts    # Composites the car, shadows and reflections in a nearest-neighbour texture
    │   ├── ShowroomArt.ts      # Day and dusk backdrops, background cars, pixel lettering and turntable
    │   ├── ShowroomGeometry.ts # Nine model profiles, wheel contacts, perspective camera and projected deck ellipse
    │   ├── ShowroomCar.ts      # Assembles the body, wheel arches, cabin, liftgate seams, spoilers and roof rails
    │   ├── ShowroomCabin.ts    # Roof sections, raked quarter windows, painted frames and outward-facing panes
    │   ├── ShowroomTrim.ts     # Model-specific lamps and bumper details fitted to the body panels
    │   ├── ShowroomRaster.ts   # Scanline triangle rasteriser and per-pixel depth buffer
    │   ├── PixelArtGenerator.ts# Runtime canvas/pixel-art sprite, landmark & additive light/rain texture generation
    │   ├── ChargerBadges.ts    # Bitmap provider initials (letters and the digit 2) on Autohof charging posts
    │   ├── EuropePixelMap.ts   # Cached nearest-neighbour basemap canvas per theme
    │   ├── EuropeMapLabelLayout.ts # Pure viewport projection, camera fits and priority collision pass
    │   ├── EuropeMapLabels.ts  # City and reference labels, motorway shields, and route and stage badges
    │   ├── MapLayout.ts        # Itinerary polyline slices, SoC bands and charger card placement
    │   ├── EuropeMapScene.ts   # Planning map with route and stage fits, live map and Europe overview
    │   ├── AutobahnScene.ts    # Curved FSD highway: weather, lane traffic, work zones, tunnel, and events
    │   ├── AutobahnCockpit.ts  # Road and console viewports and measured display layout
    │   ├── AutobahnTraffic.ts  # Lane roster, bumper gap, follow speed, overtakes
    │   ├── CityDriveScene.ts   # Top-down city, Autohof and pass driving, with shared controls, indicators and collisions
    │   ├── AlpinePass.ts       # Snowbound roads, ice and lane markings, guard rails and pass guidance
    │   ├── AlpinePassTraffic.ts # Scripted truck and oncoming traffic, breakdown, warning cues and collision footprints
    │   ├── DestinationFinale.ts # Shared responsive cutscene frame, timer, and skip controls
    │   ├── CoastalEffects.ts   # Directional coastal shadows, animated sea glitter, and baked cutscene backdrops
    │   ├── MontpellierBeachArrivalScene.ts # Parked family exits the car and the children and dog run into the shallows
    │   ├── MontpellierFinaleScene.ts # Animated family and sea over a baked sunny beach backdrop
    │   ├── InnsbruckFinaleScene.ts # Reserved snowy hotel arrival beneath the Nordkette
    │   ├── SirmioneFinaleScene.ts # Daylight castle and lake arrival, with a stress-dependent family animation
    │   ├── PlaceStyles.ts      # Autohof classification and nearby skyline selection
    │   ├── PlacePainter.ts     # Drive presets, player placements and Autohof painting
    │   ├── MappedCityPainter.ts # Baked city tiles, waterways, roads, signs, signed lanes and minimap
    │   ├── AachenLandmarks.ts  # Aachen landmark silhouettes and collision footprints
    │   ├── RegionalCityLandmarks.ts # Hannover, Köln and Hirtshals silhouettes and collision footprints
    │   ├── MontpellierLandmarks.ts # Mediterranean palette, landmark footprints, and baked beach props
    │   ├── WinterCityPainter.ts # Winter palettes, road and river rendering, scenery, signs, and traffic lanes
    │   ├── WinterCityLandmarks.ts # Pixel silhouettes and ground-level footprints for both cities
    │   ├── SurfaceFx.ts        # Persistent grass tyre marks, grass clods, and wet-road or snow spray
    │   ├── CityTraffic.ts      # AI motion and deadlock recovery, right of way, signals, crosswalks, and lighting profiles
    │   ├── CityLanes.ts        # Directed lanes and rounded AI routes
    │   ├── CityCollision.ts    # Sprite footprints and rotated vehicle capsules
    │   ├── CityCollisionRecovery.ts # Free travel-lane pose search and player grace settings
    │   └── SoundFX.ts          # Procedural WebAudio SFX (respects ArcadeAudio mute state)
    └── ui/                     # DOM UI components (vanilla TS, no framework)
        ├── DealerUI.ts         # Vehicle browsing, catalog condition and specs, trade-in disclosure and purchase controls
        ├── PlanningUI.ts       # Route and tariff steps, stage cards with speed, stops and collapsible charger lists
        ├── PlanningView.ts     # Step and expanded view preferences, and planner preview presets
        ├── PlanningAdvice.ts   # Outbound route comparison and single-tariff savings estimate
        ├── PlanningForecast.ts # Shared status and arrival readouts in the trip forecast and persistent start bar
        ├── PlanningStops.ts    # Authored speeds and route suggestions, or saved stop lists, across route directions
        ├── TripDisplay.ts      # Shared range, SoC, weather, provider and vehicle condition markup
        ├── GameControls.ts     # Game menu, reset confirmation, pause and the map's zoom controls
        ├── DrivingHUD.ts       # City guidance and touch pads, highway controls and shared forecast handoff
        ├── HighwayDisplay.ts   # Exact next-stop reachability, signed arrival readout, conditional needs and common modal check
        ├── HighwayControls.ts  # Collapsible driving controls and Navi with the remaining trip
        ├── StopSkipCard.ts     # Live highway approach card, keep/skip buttons, and undo
        ├── DrivingStatus.ts    # Shared driving clock, trip expenses, and dialog status snapshot
        ├── BreakPixelAnim.ts   # Pixel-art mini-animations during charging/break activities
        ├── EventModal.ts       # Dynamic events, charging dialog lifecycle, travel plan and breakdowns
        ├── ChargingDialog.ts   # Charge estimate, live charge and pause controls, and DC-only chart
        ├── ChargingCurve.ts    # Shared SoC and power chart for the dealer and DC charging
        ├── ResultsUI.ts        # Scorecard or abort notice, leaderboard, incident log, trade-in value and level shortcuts
        └── speedSign.ts        # Shared speed sign markup
```

---

## 3. Core Architecture & Control Flow

### 3.1 Central Controller & Bridge Pattern

- **`ERoadtripController`** (`src/main.ts`) owns:
  - `CampaignSave` (`SaveState.ts`)
  - Active `LevelConfig` & `TripPlan`
  - The `Phaser.Game` instance (mounted in `#phaser-stage`)
  - All DOM UI instances (`DealerUI`, `PlanningUI`, `DrivingHUD`, `GameControls`, `EventModal`, `ResultsUI`)
  - The **`ERoadtripBridge`** (`src/phaser/GameBridge.ts`), which is passed into Phaser scenes on `scene.start(..., { bridge })`.

Phaser scenes read state from `bridge` and emit callbacks (`onBootReady`, `onMapSelectCharger`, `onMapSelectRoute`, `onMapSelectLeg`, `onAutobahnHudTick`, `onCityStressChanged`, `onTriggerChargerSegment`, `onTriggerCitySegment`, `onCitySegmentComplete`, `onAlpineEvent`, `onDynamicEventTrigger`, `onWifeDialogueTrigger`, `onCollisionEvent`, `onPropertyDamage`, `onDestinationArrival`, `onPoliceViolation`, `onBatteryDepleted`) back to `ERoadtripController`.

**Data flow** · Plan → `RoutePlanner.evaluateTripPlan` → map band/sidebar · Run → `AutobahnScene` tick → `DrivingHUD` using `predictLiveTripSoc` → `bridge.highwayDisplay` → `AutobahnCockpit` · Charging dialog and trip plan use the same forecast function · Finish → `ScoringEngine.evaluateRun` → `ResultsUI` / `SaveState`.

### 3.2 Gameplay Loop & Scene Transitions

1. **Boot and dealer** · `BootScene` generates textures via `PixelArtGenerator` and calls `onBootReady()`. A campaign without a car starts in `ShowroomScene`. Drivers with an owned car go directly to the planner. Arrows, A/D, arrow buttons and horizontal swipes select cars, including cars that are locked or unaffordable. The display honours reduced motion.
   - The showroom rotates a depth-buffered mesh. A fixed eye-level camera projects the car, turntable, tire contacts and mirrored reflection. The deck edge and reflection clip use the projected ground circle. Each vehicle ID has its own deck and canopy sections, side-window boundaries, wheel track, rims and fender rise. Length, width, height and wheelbase use the approximate manufacturer dimensions in millimetres, with one metre per scene unit. The front overhang positions both axles. Body paint comes from the vehicle catalog. The mesh is built on selection. The roof follows the model’s height stations with a rounded transverse section. The headers and side seals bound the windscreen, rear glass and panoramic panel. The wheel haunch can close a quarter window where its sill meets the roof rail. The rasteriser culls the inside of each pane and reverses its winding test for the reflection. Lamp outlines follow the folds of the wings and bumpers, including the Taycan’s four LEDs per headlamp and the G6’s front light bar. The room has soft spotlights, parked cars and a pixel-lettered sign. The arrows occupy a strip below the scene.
   - The VW ID. Polo (4,053 × 1,816 × 1,530 mm, 2,592 mm wheelbase) has a short bonnet, two side windows, a wide painted C-pillar and an upright hatch. Its front light strips meet at the badge. Two rectangular red lamps sit at each end of the dark rear panel. The Model Y Long Range AWD Juniper (4,790 × 1,921 × 1,624 mm, 2,890 mm wheelbase) carries its beltline higher than the Model 3. The panoramic roof arcs back over a tapered quarter window and a tall liftgate. A white front bar sits above separate bumper lamps, and a full-width red band sits under the liftgate lip. Both models span the glass between the side seals at each roof section so the painted frame defines the profile from either side.
   - The vehicle heading shows the name, condition badge and price. Its restriction and any used-car tagline appear before a single technical list, followed by the DC curve and the finances on both layouts. The list combines the battery, range, consumption, DC and AC power, ideal 10–80% charge time, top speed, towing capacity (including 0 kg), drivetrain and comfort out of ten. It includes voltage and free Supercharging where specified. The comfort hint reflects the effect on highway stress accumulation.
   - Confirming a purchase debits the price, credits the trade-in value when applicable, saves ownership and returns to the planner. The dealer can also open from the planner, the game menu between drives, and results. From results it targets the next playable unlocked level if there is one. Returning to the same level from the dealer keeps the route, stops and tariffs. Preset speeds follow the purchased car's selectable range. “So rechnet der Händler” sits with the trade-in credit ahead of the balance and purchase button. It starts open on desktop and collapsed in the compact layout.
2. **Planning** · Planning, the live map and “Europa” share `EuropeMapScene` and the same themed basemap. `EuropePixelMap.ts` bakes the sea, land, terrain, waterways, borders and urban pixels once per theme. The scene switches cached textures when `<html data-theme>` changes. Route fit uses all waypoints on the selected itinerary. “Europa” fits the full projected bounds, which also set the pan limits and texture dimensions (see §9).
   - `EuropeMapLabelLayout` uses measured screen-space boxes and tries alternate anchors before hiding a label. Level and graph cities come first, then the scenic labels, route badges, capitals and other reference places. Motorway and country labels use remaining space. Reference cities use paired hollow markers that leave with their labels. Zoom, pan and resize rerun placement. Köln’s anchors stay to the right of its marker. The Level 3 destination uses a preferred lower-left anchor and the first choice of space near Affi and Verona.
   - The North Coast 500 appears as a dashed, theme-aware scenic line. Inverness uses its existing graph marker. Applecross, Ullapool, Durness and John o’ Groats use scenic markers. Their labels become eligible when zoomed in (see §9).
   - The desktop map stays in its left column while the planner content scrolls independently above the start bar. At narrow widths the map and planner stack and the start bar stays at the bottom of the viewport. The map overlay provides zoom in, zoom out, route fit and Europe fit. On phones the provider buttons scroll within one horizontal row, with the range legend at the bottom of the map.
   - The Route step shows a short briefing, independent outbound and return cards where applicable, and a comparison using the owned vehicle and suggested speeds. Auto & Abo shows the current vehicle with its condition badge, its dealer link, and a tariff estimate based on expected charging at the planned road stops. Stopps starts with the total number of planned stops, then lists the entire itinerary in travel order under Hinweg and, where applicable, Rückweg. Each stage card shows the speed sign, stage conditions, SoC, target-speed slider, estimated traffic pace and consumption, and the planned stops with their charge targets. The Level 2 hotel and overnight note is attached to the stage marked `overnightAtEnd`. The detailed trip forecast follows the list.
   - Each stage has a native “Ladepunkte (N)” disclosure with charger cards priced for the current tariffs. It starts collapsed and opens through its summary. The planner reads the current disclosure state before re-rendering so manual choices survive stage selection, speed edits and stop removal. Adding a stop from an open list closes that list, selects its stage and updates the map with the new stop. Players can reopen the list at any time. Switching levels, vehicles, or outbound or return routes resets those choices. The summary shows the red “⚠️ Ladestopp empfohlen” warning even while collapsed if the stage has no planned stop and drops below the reserve in §9. The reserve check uses the stage endpoints and exact driving sections so it catches stage-local depletion and dips before recuperation.
   - The step bar supports arrow keys in single-step view. Players can use the section buttons or tap a step directly. “Alles zeigen” expands the three sections in order. Clicking a card, activating its title, or opening its charger disclosure selects and highlights that stage and focuses its map view, including in “Alles zeigen”. Closing a disclosure, editing speed and removing stops preserve the selection. The planning map follows the whole route in Route and Auto & Abo and zooms to the selected stage in Stopps. Opening the full-route map remains possible at any time. The departure control and compact forecast stay visible in every step.
   - The controller opens each route with the saved stop list for that direction or the route's authored “Vorschlag” stops. “Stopps leeren” clears the entire current itinerary and saves an empty list for each selected corridor. `TripPlan.selectedRouteId` and `returnRouteId` select the outbound and return corridors independently when a level has a return. `getActiveRouteLegs()` composes the stages for speed, charging, and total-trip forecasts. `createDefaultPlan()` still supplies an empty plan to simulation callers. The ad-hoc checkbox stays checked and disabled.
   - The level selector has its own row and puts the lock reason next to the budget. The start button says “Roadtrip starten” and uses “Trotz Reichweiten-Warnung starten” in the depleted status in §9. The start action requires ownership and level eligibility.
   - The default speed follows the edge sign and applicable rain limit, with 130 km/h on unrestricted stretches. Level 3 uses the suggested cruise on each route leg, and individual player suggestions can set a cruise (see §9). The planner and HUD offer speeds in 5 km/h steps up to the vehicle’s top selectable speed (200 for Model 3, 185 for EV6). The forecast uses `congestedCruiseKmh` and `baseTrafficRisk`. The forecast includes fixed allowances for the city transitions listed in §9. It accounts for the Messe visit as dwell time.
   - Level 1 has the six default provider chips (`tesla`, `enbw`, `ewego`, `electra`, `ionity`, `ac_village`). Level 2 shows `tesla`, `electra`, `ionity`, `atlante`, `vianeo`, and `ac_dorfladen` when it occurs on a level route. Level 3 adds the local Autobrennero chip (three A22 stations) and the Neogy chip (four stations). `filterNetworksForLevel()` shows a chip only when the level has a charger of that provider (also for the six default chips, so Level 3 has no EWE Go chip), and a test requires a charger behind every chip and a visible Autobrennero and Neogy station on every Level 3 route. With “Alle Ladestationen” off, a chip shows its stations only on the selected stage: Autobrennero pins appear on Sterzing → Bozen (Route A) and Bozen → Trento (all routes), Neogy pins on Brenner → Sterzing (A, C), Reschenpass → Meran (B), Jaufenpass → Meran (C) and Meran → Bozen (B, C).
   - The toggle “🔌 Alle Ladestationen” starts off (`DEFAULT_SHOW_ALL_CHARGERS` in `PlanningUI.ts`). When off, the map shows planned stops plus, for enabled provider chips, icons on the active stage only. Detail tiles remain unpinned. When on, the map displays icons along the selected itinerary and pins detail tiles for enabled chips on the active stage. `resolveNonOverlappingCards` separates nearby tiles. Visible icons open a card with a wrapped station name on hover or tap. The planner and charging dialog use full station names and a shared provider name table. Clicking a card toggles the planned stop. Subscribed provider icons are coloured, ad-hoc and roaming icons are grey, and the stage charger cards list the latter with muted rows and a red price.
   - `stopKey` identifies a visit by stage index and station ID. On a shared road edge, the selected stage determines which visit a map click adds. The planner, map, and run distinguish both visits, including completion and failure status.
   - `evaluateTripPlan()` supplies SoC at the ends of each driving interval between stops. The planner and live forecast identify the first unreachable charger, visit or destination. The UI previously capped displayed SoC at 0% (später ersetzt: signed forecast displays, 2026-11-29). The forecast reports any energy deficit at that halt in kWh. The map's along-route range overlay covers green at 25–15%, yellow at 15–10%, orange at 10–5%, and red at 5–0%, stopping at the first depletion. After a reachable charging stop it uses the new SoC. A target below arrival SoC leaves the battery unchanged.
   - The detailed forecast and start bar share the status in §9 and show estimated destination SoC. The detailed forecast also shows the minimum SoC. Stage conditions use the German labels from `TripDisplay.ts` in Stopps and Alles zeigen, mapping `WeatherKind` to klar, Regen, Sturm, Schnee and Nebel.
3. **Trip execution** · Starting a trip creates a `RunState`. Levels 1–2 launch `CityDriveScene` in Aachen. Level 3 opens the cold-start decision and then starts at Marienplatz in `CityDriveScene`. The forecast assumes preconditioning, a vignette purchase on routes A and C, a typical queue delay at planned queue-enabled stops, and chains with Normal regen on pass routes. Each winter route gets a single summary sentence in the planner. All rules remain available from “Winterregeln im Reiseplan” before departure and in the driving trip plan. The existing events cover the cold start in Munich, chains before the first hairpin and the vignette near Kufstein. Road hints cover ice and the tunnel approach.
   - **Highway.** The `1×`, `5×`, and `15×` buttons select the simulation rate, with a fixed slower rate in work zones. The actual game minutes per real second are listed under `simMinPerRealSec` in §9. Traffic on the curved road follows `baseTrafficRisk` and maintains lane gaps using relative speed. Lane-changing cars occupy both lanes, and AI rechecks the target gap when the indicator period ends. Vehicle positions relative to the player are in kilometres and projected into the view. Traffic movement uses real time. Actual speed determines travel time, distance, and energy, and can increase stress above 145 km/h or when following closely. A tick stops at a planned charger, section boundary, pass entry, regen decision, or stage end. Resuming after the hotel at a stage end advances without billing another drive tick.
   - **Signs and radar.** `highwaySection()` resolves country and sign in either direction, including Level 2’s approximate border splits. The HUD, AI, and radar share the effective sign, including 60/80 km/h work zones, 110 instead of 130 km/h on French motorway sections with a rain limit, and 70 km/h on country-road diversions. More than 8 km/h over the signed limit can trigger a sighting, subject to cooldown and a maximum of two per stage. The dialog offers braking before measurement. Fines use the current section’s country. The “Lichthupe” action rechecks that the lead car is still slowing the player in the left lane before flashing the headlights. Car yaw and indicators follow lane changes.
   - **Game controls.** The game bar shows Back, the title, Pause and the game menu. The theme switch moves into the menu on the highway. The menu contains the current level's leaderboard, player name, wishes, touch toggle, sound, changelog, dealer and “Neu”. The sound button reads the current ArcadeAudio state on opening and after a toggle. The menu preview draws the map before opening the dialog. Opening the menu pauses an active drive and closing it leaves the drive paused. Escape first closes the game menu or reset confirmation. During a drive it toggles manual pause when gameplay and shared dialogs are closed. Manual pause uses `bridge.paused` in both driving scenes and releases held touch inputs.
   - **Inntal tunnel.** Routes A and C warn drivers before the portal and slows simulation playback through the approach and the tunnel so players can adjust the target speed. The approach and the tunnel both display “Licht an” in Fahrsteuerung. The entered tunnel replaces roadside scenery, darkens the road, and turns on headlights. One closure roll at the portal can open a choice to wait for clearance or drive around it. Waiting adds dwell time. The detour books its full driving time, distance, and winter consumption and resumes at the far portal. The forecast uses planned cruise and leaves contingent events to the live drive. See §9 for the markers and timing.
   - **HUD and touch.** `DrivingHUD` creates touch pads once, tracks fingers by `pointerId` through `GameBridge`, and uses pointer capture for combined steering and throttle. It releases on pointer up/cancel/leave (unless captured), lost capture, touch end/cancel, window blur, and hidden visibility. The context menu is suppressed. An empty pointer map clears held inputs each city frame, with the horn pulse retained until consumed. `?erpreview=` exposes `__erTouch`, `__erTouchCount`, and `__erRun`. The city HUD shows SoC, estimated range and the next signed instruction with distance from `CityDriveScene`. The compact layout keeps SoC, guidance, distance and pause in one row above the road. The keyboard hint is hidden on touch devices, with touch controls enabled, and in the compact layout. The pads stay in two clusters. HUD surfaces use theme variables. The speed slider stays mounted as the sign changes, and action buttons respond to `pointerdown` and keyboard activation.
   - **Highway cockpit.** The Phaser console has its own viewport below the road and reads the same live forecast via the bridge. It shows SoC with a bar, the next stop's reachability, the selected time scale and any needs at the threshold in §9. The road keeps its world coordinates and scales into its viewport. The console hides while a game, menu or shared overlay is open, including while the road is paused. A visually hidden reading retains the full stop name for assistive technology.
   - **Fahrsteuerung and Navi.** Both disclosures start closed and expand above the road. Fahrsteuerung contains the speed selector, time scale, earlier charging, WC, trip plan and context-dependent headlight flash. The summary carries transient notices such as the tunnel approach. The stop-approach card stays directly accessible. The city keeps SoC and guidance in its compact row to leave room for steering pads.

### 3.3 UI number formatting (`DrivingStatus.ts`)

`formatConsumption()` shows every consumption figure with exactly one decimal place and a point, matching the rest of the kWh UI (`25.7 kWh/100km`). Planning speed and forecast cards, the dealer data card, the results card and the live trip plan use it. Trip costs use two decimals and the available budget and purchase balance use full euro amounts. Added kWh has one decimal. Distances, minutes and most SoC displays use whole numbers. The planner previously showed “Ziel < 1 %” when a positive reserve rounded to zero (später ersetzt: rounded zero and signed deficits, 2026-11-29). `displaySoc()` rounds stage, stop, minimum and destination forecasts, including charging and live trip forecasts, and uses a typographic minus for negative results. Both zero and values that round to negative zero display as `0 %`. The actual driving battery has a zero floor. The highway charger skip prompt retains extra precision for a blocked skip that rounds up to the skip reserve.

   - **Highway navigation.** `buildRemainingRoute()` walks the active route from the current driving direction and position to the first pending road charger, visit, hotel stop, turnaround, or final city. The next charger truncates its stage at the station position. Pass-through city drives stay on the itinerary. The ETA estimates driving time using planned pace, traffic, applicable current caps, and fixed city-transition minutes. Opening Navi shows the destination, distance and ETA and highlights the current road in a scrollable list. The desktop stage map reverses the planning waypoints once for return stages.
   - **Skipping a planned road charge.** The highway refreshes the HUD on entering the approach window (see §9). A compact card shows the next pending road charger on the current stage and the live arrival SoC at the next target without that charge. It uses the regular HUD ticks and leaves the drive running at the selected time scale. “Anfahren” dismisses the card and keeps the route. “Auslassen” records the stage-local skipped key and logs the projected arrival. The highway trigger, Navi, live map and forecast read the same skip state. “Rückgängig” restores the stop and logs the change through the exit marker. Only player-initiated skips offer undo. The Messe visit and morning rest stop are fixed.
   - **Winter charging queues.** Queue-enabled stops show a dialog at the exit before the charger park. The number of waiting cars is stable per run ID and stop key. Waiting advances time and opens the park. Continuing without the stop uses `evaluateStopSkip()` with the usual reserve. A nearby lower-power station can replace the planned stop when its own arrival reserve is met. Both departure choices mark the queued stop skipped. The alternative preserves an existing plan at that station or inherits the original target SoC.
   - **City driving.** Playable presets are `aachen_start`, `hannover_messe`, `aachen_finish`, `charger_park`, `montpellier_finish`, `muenchen_start`, and `alpine_pass`. The last two are part of Level 3. The `koeln_ring` map is reserved for the still unplayable Level 5 start in Köln and is not used in Level 1: the Aachen–Köln stage continues on the Autobahn at Kreuz Köln-West. The `ferry_denmark` map belongs to the Level 7 preview. City maps are north-up. The generic service areas use the rural, classic, and urban classes in `PlaceStyles`. AI follows directed lanes and rounded turns. At service areas, it reserves busy intersections and manoeuvring areas. An eastbound visitor backs into a charging bay and rejoins the eastbound lane forwards. Westbound traffic passes through.
     - **Player placement.** Start and preview anchors project onto a nearby road that fits the intended heading. The player faces along the road on the travel side. City layouts can opt into left-hand traffic with `drivesOnLeft`. Service areas use the country at the charger and start in the inbound spur lane. Both passes use the right-hand lane from their existing entry point. Landmark and navigation anchors retain their original coordinates. The Scotland level remains a preview, with the city-side rule covered by a synthetic left-driving layout.
     - **Signals.** Four lamps sit just outside the stop box at the side midpoints. North and south show the NS phase. West and east show the EW phase. The player entry check and NPC look-ahead use the side crossed by the travel vector, including on diagonal approaches. The paired phases still alternate on the staggered cycle.
     - **Aachen home base.** Both presets use the same north-up street map. The Grabenring surrounds the Dom–Katschhof–Rathaus axis. The Alleenring connects the Ponttor, Ludwigsallee, Quellenhof and Eurogress on Monheimsallee, Hansemannplatz, Kaiserplatz, and the southern gates and station approaches. The Lousberg, Stadtgarten and Tivoli sit to the north, with the RWTH sites, Uniklinik and Westpark to the west. The Europaplatz fountain is on the east-northeast edge of the city. Street shapes and distances are compressed, with the distant motorway junctions and border crossings represented by signed map exits.
     - **Aachen driving.** In the Pontviertel, the home driveway joins Pontstraße near the campus. Cobbled streets have a lower speed cap and carry pedestrians. The rings and eastern corridors carry traffic, with a separate cycle route by the RWTH. Pedestrians use the zebra crossing rules, and Hansemannplatz and Kaiserplatz have traffic lights. At night the rings have street lamps and the Dom, Quellenhof and Eurogress are lit. The map and minimap are drawn once, with camera-sized portions displayed as the player moves. The in-city Navi follows the road graph and the roundabout's traffic direction.

       | City drive | Selected route | Signed route and target |
       | --- | --- | --- |
       | Leave Aachen | Level 1 A / C | Alleenring → Hansemannplatz → Jülicher Straße → Europaplatz → A544, Kreuz Aachen / A4 Köln |
       | Leave Aachen | Level 1 B | Same A544 approach, signed for A44 Düsseldorf at Kreuz Aachen |
       | Leave Aachen | Level 2 A / Mitte / B | Alleenring → Kaiserplatz → Adalbertsteinweg → Trierer Straße → Aachen-Brand and A44 Lüttich / Lichtenbusch. This uses the southern approach for a separate city drive. |
       | Arrive in Aachen | Level 1 return | A544 → Europaplatz → Jülicher Straße → Alleenring → Zuhause in the Pontviertel. Holding in the parking zone starts the existing arrival sequence. |

     - **Hannover Messe.** The Cityring encloses Kröpcke, Hauptbahnhof and Ernst-August-Platz, and the Altstadt. Neues Rathaus and Maschpark lie south of the centre, with the long Maschsee to their south and the arena and Leine to the west. The Messeschnellweg runs north–south through the Eilenriede past the zoo and Seelhorster Kreuz. The Messe halls, Hermesturm, and EXPO-Dach occupy the southeast, between Bahnhof Messe/Laatzen and EXPO-Plaza and ZAG Arena. The A2 runs across the north, the A7 runs east of the city, and the A352 passes the airport to the northwest. Outer corridors and interchanges are compressed, with grade-separated approaches drawn as connected junctions.
     - **Köln.** A curved Rhein separates the Dom, Hauptbahnhof, Altstadt and Rheinauhafen from Deutz, KölnTriangle, the Lanxess Arena, and the Messe. The Hohenzollernbrücke is a visual rail crossing. The Zoobrücke, Deutzer Brücke, Severinsbrücke and Rodenkirchener Brücke carry cars. The Ringe form a crescent inside the motorway ring, with signed local access for a drive past the Dom. The A1 and A4 are the main through routes. The city core and motorway distances are compressed, including the A1 stretch toward Leverkusen. Water is solid outside the road bridge decks.
     - **Hirtshals.** The Skagerrak bounds the north coast and the ferry basins and check-in sit at the northeast harbour. The lighthouse overlooks the western shore. The station sits near the centre, with the Oceanarium to the east-southeast. The E39/Rute 55 connects the southern approach to the terminal. The shoreline and quays use simplified rectangular forms. Level 7 retains its configured ferry deadline and preview status. The check-in completes on entry.
     - **Montpellier arrival.** The north-up map puts Comédie and the Esplanade in a compact drivable centre, with Écusson and the Peyrou to the west, Saint-Roch to the south, and Antigone and Port Marianne by the Lez to the east. The A9/A709 curves around the east and south. Lattes and the lagoons lie between the urban area and the lido. The Lez reaches the Mediterranean at Palavas, by the Phare and the playable hotel lot. Carnon and Grand Travers lie east along the coast. Maguelone lies southwest. The supplied OSM-relative positions set the compass order. The road graph compresses the centre–sea separation, flattens junctions, simplifies the lagoon and coast shapes, and uses a representative beachfront hotel and charging bay.

       | City drive | Selected route | Signed route and target |
       | --- | --- | --- |
       | Hannover Messe | Level 1 A / B from the A2 | Kreuz Hannover-Buchholz approach → A37 / Messeschnellweg → Messe-Nord → E-Parkplatz. Holding in the lot opens the existing Messe visit and AC choices. |
       | Hannover Messe | Level 1 C from the A7 | Dreieck Hannover-Süd approach → A37 → Messe-Süd → same E-Parkplatz. |
       | Köln | reserved for Level 5 start | Level 1 no longer has a Köln city drive. Routes A and C stay on the Autobahn at Kreuz Köln-West (A1 north or A4 east). The north-up map and `koelnMotorway()` guidance remain for the later Köln → München start. |
       | Hirtshals harbour | Level 7 preview via Denmark | E39 / Rute 55 from Hjørring and Aalborg → ferry terminal check-in. |
       | Montpellier | Level 2 A from Lyon | A9 from the northeast → Montpellier-Est (29) → D66 past the airport → Pérols and D172 via Carnon → Hôtel de la Plage in Palavas. |
       | Montpellier | Level 2 Mitte / B from Clermont | A750 from the west → Saint-Jean-de-Védas and A709 via Montpellier-Ouest → Montpellier-Sud → D986 through Lattes → the same Palavas hotel. |

       Wrong exits remain connected to the guidance graph and display a turn-back hint. Montpellier includes signed branches toward the centre, Sète and Nîmes. The west approach also marks the airport turn-off as wrong. Montpellier shares the mapped-city minimap, traffic, cyclists, pedestrians, crossings, cone and damage rules, and `SurfaceFx`. The city uses the fixed early-afternoon palette in §9. The controller sets the HUD to clear weather before city entry and reapplies the rule at both beach scene transitions. Static shadows and coastal scenery are baked into city tiles. The player, traffic and pedestrians have moving shadows. Both cutscenes bake their backdrops once and animate small pools of sea sparkles and the family.
     - **Munich departure.** The north-up map has the Altstadtring, Mittlerer Ring, and A99 bypass open to the south. The Isar runs east of the old town with bridges and the Museumsinsel. Olympiapark sits to the northwest, the Englischer Garten follows the west bank, and the Allianz Arena marks the far north. Routes A and C take the A8 Salzburg ramp at Ramersdorf to the southeast. Route B takes the A95 at Luise-Kiesselbach-Platz to the southwest. The other signed ramps show a turn-back hint.
     - **Innsbruck layout, reserved for later.** The Altstadt sits south of the Inn, with the Nordkette to the north, the Sill joining from the southeast, the airport to the west, and Bergisel and A13 to the south. The A12 signs follow the west–east interchange order. The saved approach presets start at Innsbruck-Ost or Innsbruck-West. The Level 3 through routes stay on the motorway. The in-city arrow follows connected roads to the indicated ramp and the hotel lot by Maria-Theresien-Straße.
     - Both winter cities use the standard city traffic, pedestrians, cyclists, cones, static damage, snow effects, and clock-based lighting. Water blocks cars outside the bridges and the museum island.
   - **Alpine passes.** Fernpass and Jaufenpass open the chain requirement at their route markers (see §9). Fitting takes two taps in the lay-by. `CityDriveScene` uses the standard steering, pedals and touch pads. Jaufenpass includes hairpins on both sides of the summit. The seed combines the run ID and pass identity. `AlpineHazards` scatters varying polygons around the bend approaches and apexes and favours shaded traverses. The painted polygon is also the point test for grip at the car centre and shows the local icy-road warning. Snow and ice change acceleration, braking, steering and heading lag.
     - The dashed centre line marks overtaking straights. An oncoming vehicle in range blocks the manoeuvre and raises a HUD warning. Driving into the opposing lane under either restriction adds stress once until the unsafe condition clears. Following the slow truck caps speed and adds time outside collision grace. A warning triangle precedes the car on the shoulder, whose hazard lamps blink throughout the scene. The truck and oncoming cars advance on scripted routes independently of other vehicles and obstacles, so they keep moving through any overlap.
     - Skipping chains can trigger a check after the pass. The highway resumes at the saved route marker. It counts the base road time and kilometres there. Chain fitting, following delays, and penalties advance the clock separately.
   - **Downhill recuperation.** A dialog at the descent marker offers Segeln, Normal, or B-Modus. During the descent Fahrsteuerung shows the mode and cumulative returned kWh. Mode, recovery, and brake heat follow the stage across events and charging scene restarts. Overheating pauses the run once for a cooldown before the drive resumes.
   - **City physics.** Vehicle and bicycle hit areas are rotated capsules. Static obstacles use the drawn sprite footprints. Motion is checked in steps of at most 1/60 s. Lift-off regeneration slows the car by 640 px/s². Braking takes precedence over both pedals and slows the car by 1050 px/s². Blocking dialogs pause city physics and traffic. `SurfaceFx` draws tyre marks, dirt, and wet-road spray. Light and weather effects are reduced on mobile.
     - Holding exactly one steering direction in the stop band switches on the matching front and rear amber indicators. A/D, arrows, and touch share the same control. The small residual steering angle in that band had no separate gameplay interaction, so the car now holds its heading. The indicators are visual only, with a quiet SoundFX tick on each flash, and clear on motion out of the band, release, a second direction, pause, or scene completion. The automatic effects preview suppresses them.
   - **Collisions and property damage.** Contacts below the shared threshold give brief bump feedback (see §9). Higher-speed contacts with moving traffic, pedestrians, cyclists, or parked vehicles use the fault dialog. On resuming, the player moves to a nearby free travel-lane pose. The search tests the full capsule and favours the pre-impact direction and space outside stop boxes. During blinking grace, moving traffic can pass through the player and nearby vehicles can pass through each other to clear the jam. Collision and property penalties are suspended. Blocked city vehicles also ghost through traffic or obstacles after the deadlock timeout. Signal stops, zebra yields and parking dwell stay in effect.
     - Static footprints, including charger posts, and the world edge stop the car. A blocked substep evaluates damage at the speed before the stop. Each object rearms once the player capsule clears its contact margin (see §9). Scratches and dents open a single notice and add stress and vehicle depreciation. An airbag notice leads to the game-over result. Level 1’s first threshold-speed impact on the Aachen departure instead stops the car, shakes the camera briefly and marks the impact with “Zurück auf die Fahrspur.” It spends the run’s only departure grace and skips the usual damage or fault consequences for that contact. The direction arrow enlarges while stopped in that departure scene. Construction cones are non-blocking sensors. The first player contact with each cone flings it away and adds one point of stress through the existing clamp and peak tracker. Each scene tracks which cones the player has already hit. Damage and cone stress contribute to the next dialog status and results.
   - **Charger parks.** Free bays are green. Parked cars and a visiting vehicle within a bay make the corresponding bay red. Every free bay accepts a near-stationary car centered in the bounds with sufficient footprint overlap and its rear facing the post (see §9). The current pose triggers the driver animation immediately. The driver connects to that bay’s post and the rear port rotates with the car. Posts display a high-contrast two-letter provider badge. Each rendered bay uses its station’s provider, power and price data. Occupancy is represented in the scene. Communication faults use the station’s defect chance.
   - **Dialogs, charging, and breaks.** The controller pauses the run during blocking events, breaks, and the live map. A translucent scrim dims the background and decision cards show the current hunger, SoC, stress, expenses, and clock on opening. Charging, WC, food, and Messe activities share pause and needs accounting. At a charger, time spent is the later of the charge and activity end times. Bladder need drops after a chosen WC activity or stop. The charging dialog introduces the station, effective power and tariff, with a total estimate from arrival SoC to the current target based on `estimateChargeSession()`. The live meter labels battery and charge target. The forecast names the trip destination separately from the next stop. DC adds a chart in SoC % and kW. A stop with the target already reached offers forwarding or raising the target.
   - **Messe visit.** A planned Hannover Messe AC stop presets the “AC am Messeparkplatz” checkbox at the end of the outbound drive. It remains editable at the visit. The planner shows departure SoC with a free point and with all points occupied, plus the return-range scenario without fair charging. The live map carries both scenarios until the parking outcome is known. If a point is free, charging uses the visit’s AC window and target. Full occupancy leaves arrival SoC unchanged. The visit includes a toilet break, optional €50 meal, and one of ten reports. Visit and charger values are in §9.
   - **Replanning.** “Früher laden”, passenger dialogue, and replanning events share `findReachableAdditionalStop()`. It searches ahead using forecast consumption and reachable planned charges, excludes completed and skipped stops by stage, and offers additional road chargers. Confirming the passenger suggestion adds the stop shown.
4. **Completion** · The last Level 2 motorway stage books its toll and opens `montpellier_finish`. At the hotel, the player backs into the green E-Parkplatz, stops with the rear facing the charger, and holds for the city dwell. The bay uses `isRearParked()` from the charging parks. Completion books the city time and starts `MontpellierBeachArrivalScene` through the destination handler. The family gets out and the children and dog run to the water. Its timer or skip opens `MontpellierFinaleScene`, which gets a fresh timer and skip. The controller chooses the finale branch from the unrounded stress at parking (see §4.2 and §9), then carries the city arrival status into results and the Level 2 leaderboard.
   - Every Level 3 route books its last toll at Sirmione and calls `onDestinationArrival`. `SirmioneFinaleScene` animates the car on the causeway to Scaliger Castle and the family getting out beside the moat in winter sun. Higher stress delays and slows the walk. Tap, click, key, or the shared timer opens the results and Level 3 board. Completing Level 2 unlocks Level 3.
   - `finishLevel(cleanArrival, gameOver)` evaluates the run once. A completed drive pays `prizeMoneyEur`, updates campaign progress and personal bests, and submits to the leaderboards. An airbag ends the drive with 0 points and shows an abort notice, costs, and the incident log. It skips campaign rewards, unlocks, and leaderboard submissions.

---

## 4. Key Simulation Rules (`src/sim/`)

### 4.1 Energy & Tariff Model (`EnergyModel.ts`)

- `computeConsumptionKwh100()` applies a drag term above 100 km/h of `(speedRatio^1.82 - 1) * vehicle.aeroFactor * 0.62`. Rain, fog, storms, and snow scale with `vehicle.weatherSensitivity`. Elevation adds 0.0056 kWh per metre climbed and normally recovers 0.0033 kWh per metre descended. For a qualifying Level 3 leg, `alpineRoadEnergy()` applies the selected mode and headroom to the loss inside its descent window. It subtracts recovery from road draw and applies the net amount to both SoC and run energy. Remaining gravitational braking demand accumulates as brake heat (see §9). Trailers use `1.42 + (trailerWeightKg / 1500) * 0.18`, reduced by 0.14 while slipstreaming a truck.
- `getChargingPowerKw()` uses the shared linear vehicle curve interpolation and then applies station power limits. Tesla stalls cap 800 V vehicles at 150 kW. AC points (`isAcOnly` or `maxKw <= 43`) use `min(station.maxKw, vehicle.acMaxKw)`. Charge steps, the charging dialog graph, and its marker use the same function. Calculations and unplugging retain exact SoC, while the display rounds it.
- `dcChargeMinutes()` integrates battery energy divided by power over the same linear DC curve, splitting at each catalog point and interpolating the requested SoC boundaries. The power stays within the catalog peak. The dealer adds the dialog's `CHARGE_SETUP_MINUTES` to the active 10–80% estimate for an ideal station and rounds to whole minutes.
- `getBestPriceForStation()` starts with the station’s ad-hoc price and compares each active tariff’s own-network or fixed roaming rate. For Tesla vehicles, the native Tesla tariff applies at Superchargers (see §9). The owned vehicle determines the tariff card and station quote. For another make, the paid Pass is stored only after explicit booking. A previously booked Pass survives a vehicle switch. Its trip fee is charged only when driving another make. `subscriptionAppliesAtStation()` limits this: the Tesla pass only applies at Tesla Superchargers, and networks without any tariff in the game (Autobrennero, Neogy, Fastned, TotalEnergies, AC-Dorfladen) always charge their own ad-hoc price, shown as “Ad-hoc” (Autobrennero 0.75 €/kWh, Neogy 0.76 €/kWh at the HPC sites). Charging times are unaffected, only costs.
- `estimateAcWindow()` uses vehicle and station AC power, arrival SoC, target, and the time available within the hotel or Messe stay. An arrival above the target is preserved. The good hotel includes charging and breakfast. Planning shows the post-rest SoC and destination range for the hotel AC scenario. The rest-stop note records a robbery only when its follow-up event occurs.
- Planning splits the SoC profile at both ends of the descent and the range band can show rising SoC. Live reserve and reachable-stop forecasts use the active mode after selection and Segeln for future choices.
- `evaluateStopSkip()` compares the unrounded next-target SoC from `predictLiveTripSoc(..., { skipStopKey })` with the reserve (see §9). Both pre-planned and “Früher laden” road stops qualify. The controller checks the forecast again when the player acts. Later changes in driving conditions can use up the reserve and trigger the usual battery rescue.
- Winter tyres are fitted automatically. `winterRoadEnergyKwh()` shares their rolling-consumption factor between driving and forecasting. It prorates the cold-start surcharge and the snowplough discount across their applicable distances. Live reserve forecasts include remaining cold kilometres and use cruise speed without relying on the temporary convoy savings. Heating choices also record the energy drawn from the battery.
- `nextWinterRoadEvent()` selects one-time events at distance thresholds (see §9). The child asks for heat after a cold departure. The motorway has the Inntaldreieck jam and a vignette check before crossing into Austria. The pass roads have a snowplough convoy and an avalanche closure. A detour charges extra distance, time and energy separately from progress on the planned road, so it leaves upcoming exits intact.
- Section control clips drive ticks to both portals and measures tunnel distance divided by in-tunnel simulated driving time. Modal pauses and time spent waiting for the tunnel to open are outside the measurement. The signed speed limits AI traffic. Players can choose their speed, and an excessive average triggers one fine at the exit using the Austrian speeding tiers.

### 4.2 Scoring (`ScoringEngine.ts`)

- Time, cost, stress, efficiency, and decisions each score on `0..100` and use `LevelConfig.scoringWeights`. `calculateOverallStress()` blends peak and current stress on the same 0–100 scale for scoring and the Montpellier and Sirmione endings. The weights and branch threshold are in §9.
- The rounded weighted result is the completed drive's score (see §9). Grades and prize money use that score. The result card shows the category bars and reports the remaining battery percentage as trip information for completed drives.
- Cost includes charging, subscription shares, tolls, pauses, incidentals, lodging, and vehicle depreciation. A toll is booked once per completed highway stage index, including stages interrupted by an event. Planning, the Navi details and results show tolls separately. Results list vehicle depreciation separately. Benchmarks and grade thresholds are in §9.
- Skipping or restoring a planned charge leaves the replanning counters and decision score unchanged. Time, charging costs and arrival SoC continue to follow the actual drive.

### 4.3 Global leaderboards (`Leaderboard.ts`)

- Starting a drive allocates one run ID for a configured `boardId`. Completion sends the score to Gesamt with a derived `_all` ID, then to the level board with the original ID. The level submission provides the rank and entry count. The client deduplicates by run ID and checks for an integer score within the scoring bounds, finite time within the Worker's allowed range, and finite nonnegative cost. The metadata includes the level board and the game version injected from `package.json`.
- Real submissions require `hunterjoeing.github.io`. Runs with IDs on forks, local copies, `?lbdebug=1`, or `?erpreview=` use `ArcadeScores.record()` in dry-run mode, which logs the payload and updates local bests. The dedicated results preview has no run ID and skips recording entirely. The results panel can read the top 10 and highlights names using case-insensitive matching.
- Results use the shared name dialog. For two minutes after a real submission, it can re-send the latest level entry under the new name, then refresh the panel. Test-mode name changes skip the re-send. The results panel and game menu open the shared leaderboard on the selected level, with tabs for Levels 1–3 and Gesamt. The hub shows all three level bests.

### 4.4 Persistence (`SaveState.ts`)

- `localStorage` key `eroadtrip_campaign_v1` stores `cashEur`, `ownedVehicleId`, `unlockedLevelOrder`, and `completedLevels` (`bestScore`, `bestMinutes`). The optional `planningStops` field stores edited charge lists per level, corridor and direction, with direction-local stage indices. Confirming “Neu” clears the campaign and returns to the dealer.
- `vehicleHistory` has one record per purchase, with price paid, purchase level, distance and `completedLevelIds` for the distinct levels finished with that car. The existing run odometer counts highway distance, including simulated detours. The controller records it on arrival or an airbag abort. Both results and dealer use the mileage-based trade-in quote in §9. Trade-in, purchase and trip prizes append their own delta and resulting balance to `budgetHistory`.
- For older saves, migration keeps an owned catalog car, cash, route edits and progression. Missing ownership data starts with the catalog purchase price, unknown purchase level and zero recorded distance and age. The ledger opens at the saved cash amount. Routes without saved stops use authored suggestions.
- The planner saves the active step and whether every step is expanded under `eroadtrip_planner_view_v1`. Missing or invalid settings default to Route in single-step view. The preferences are independent of the campaign save. Preview interactions use in-memory views.

---

## 5. Content Inventory & Current Status

- **Map graph** (`src/data/europeMap.ts`) · City markers and road vertices use one projection. Each edge begins and ends at its graph markers and follows geographic road and crossing anchors. Charger pins and the live car use fractional edge progress along the projected path. The desktop HUD stage sketch uses the same waypoints, including reverse traversal. Distances, signs, elevation, time, tolls, energy, events and scoring read the explicit simulation fields. Projected positions and path lengths feed only the map visuals.
- **Reference geography** · The map reaches from Iceland and Iberia to the Urals and the full Black Sea, with the North African shore and Italy, Greece and their islands. River and lake outlines come from Natural Earth, whose shared admin-0 arcs supply the inland borders. The place list selects up to four cities per country, with capitals first and other cities ranked by population. Graph duplicates are skipped. Ridge, peak and woodland art uses geographic axes for the Highlands, Pyrenees, Alps, Scandinavian mountains and other ranges.
- **Scenic routes** · `northCoast500.ts` supplies the geographic stops and road bends for an Inverness loop. A handful of coastal display anchors sit on the adjacent road where the supplied coordinates fall outside the simplified land. The scenic line lives entirely in the display overlay.
- **Vehicles** (`src/data/vehicles.ts`) · Nine EVs. `VehicleSpec.drivetrain` is required and accepts `RWD`, `FWD`, `AWD` or `4WD`. See §9 for the catalog.
- **Level 1** (`level_1_aachen_hannover`, playable) · Aachen ↔ Hannover Messe. Routes are “Route A · Ruhr-Klassik (A4 → A1 → A2)”, “Route B · Nord-Flachland (A44 → A43 → A30 → A2)”, and “Route C · Sauerland & Kasseler Berge (A4 → A45 → A7)”.
- **Level 2** (`level_2_family_summer`, playable) · Four clear-weather stages from Aachen to Montpellier. The family leaves Aachen at 12:00, rests in the evening after stage three and continues the next morning toward an early-afternoon arrival at Palavas (nominal clocks in §9). Routes are “Route A · Luxemburg & Lyon (A31 → A6 → A7/A9)”, “Route Mitte · Reims & Nevers (A4 → A77 → A71)”, and “Route B · Paris & Clermont-Ferrand (A1 → A71 → A75)”. The last two share the rest stop in Clermont-Ferrand. The hotel with AC (spa and breakfast buffet) and the budget hotel last 16 hours; sleeping in the car at the rest area lasts 14 hours (10% robbery chance). The planner uses the hotel night in the forecast. The nominal schedule is in §9. Level select displays Level 2 from the start and enables departure after Level 1.
- **Level 3** (`level_3_alps_winter`, playable) · The family drives from snowy Munich and the high passes to dry, sunny Sirmione. Route distances use the supplied OSRM/OpenStreetMap itinerary from 2026-11-26. `alpsToGarda.ts` supplies explicit stage distances and geographic valley bends. The shared southern approach follows the A22 via Affi to Verona Nord, then the A4 west and the Sirmione peninsula.

  | Route | km | Passes and corridor | Charging sites |
  | --- | ---: | --- | --- |
  | A · Brenner-Autobahn | 450 | A8/A93 via Inntaldreieck and Kufstein, A12 through Innsbruck, A13 Brenner (1,370 m), A22 via Sterzing and Bozen | Weyarn, Irschenberg, Angath / Kufstein, Innsbruck, Brenner Outlet and Supercharger, Neogy Sterzing, Autobrennero Schlern West |
  | B · Fernpass & Reschenpass | 483 | A95/B2 to Garmisch, B23/B187/B179 near Fernsteinsee (1,216 m pass and top-down drive), B189/B171 via Imst and Landeck, B180/SS40 to Reschen (1,504 m), SS38 via Meran and Bozen | Garmisch, Lermoos AC, Imst, Nauders AC, Electra Schlanders, Electra Meran Süd |
  | C · Jaufenpass | 477 | A’s motorway to Sterzing, SS44 across both Jaufenpass ramps (2,094 m and top-down drive), St. Leonhard in Passeier, Meran and Bozen | A’s sites through Sterzing, AC-Ladepunkt St. Leonhard and Electra Meran Süd |
  | Shared southern approach | Included above | A22 Bozen → Trento → Affi, A22/A4 via Verona Nord to Sirmione | Autobrennero Bozen Süd (180 kW) and Paganella West (2 × 150 kW), IONITY and Tesla Trento, IONITY Affi (18 × 350 kW), Tesla Affi (24 stalls) and Electra Grand’Affi |

  Charger positions follow the supplied GoingElectric/Next-To-X and Autobrennero inventory. Stage-specific simulation and geography can be tuned independently.
- **Levels 4–7** · `level_4_scotland_highlands` through `level_7_nordkapp_ultimate` define routes, passengers, and scoring parameters with `playable: false`.

---

## 6. Host Repository Integration (`hunterjoeING.github.io`)

- **Game ID:** `eroadtrip`
- **Registered in:**
  - `index.html` (game card + JSON-LD)
  - `shared/arcade.js` (`GAME_CATALOG`, `detectGameId()`, `FEEDBACK_TARGETS`)
  - `shared/burger-menu.js` (`GAMES` list)
  - `cloudflare-worker/worker.js` (`GAMES_META`)
  - `shared/releases.js` (public version and release history)
- **Theming:** The game bar uses `ArcadeTheme`. The scenes read `data-theme` via `bridge.isLightTheme()` and the stylesheets use the shared theme variables.
- **Global leaderboards.** The game uses the shared `ArcadeScores` client and the Worker score contract. See §4.3 and §9. [Worker score contract](../../cloudflare-worker/README.md#e-roadtrip-bestenlisten)

### Versioning & release notes

The changelog button in the game menu reads the current `eroadtrip` version from [the release catalog](../../shared/releases.js) and opens the shared changelog dialog through `shared/update-banner.js`. The public notes also appear on [the changelog page](../../changelogs.html#app=eroadtrip). §11 records developer changes and their Git references.

Follow [AGENTS.md rule 10](../../AGENTS.md) for release notes and version bumps. Keep the package version, both root lockfile version fields, and the host page's `?v=` values for `styles.css`, `controls.css`, `dist/e-roadtrip.js`, `releases.js`, and `update-banner.js` equal to the latest E-Roadtrip release. Use the hub's Arcade version for `arcade.js`. Every release entry names its `author` (Joe or Michi) and, when verifiable, the `model` in the user-facing form (e.g. „Michi · Sol 6.2“); agent tool names are never shown. On PRs to `main`, [the versioning workflow](../../.github/workflows/check-versioning.yml) checks version bumps and runs the game checks.

---

## 7. Design Decisions ("Why")

- **Pre-bundled IIFE in `dist/` (`esbuild` + `phaser.min.js`):** The host repository is a pure static GitHub Pages site without a server-side build pipeline. Pre-bundling `src/main.ts` as an IIFE keeps `games/e-roadtrip/index.html` zero-config in production while still allowing strict TypeScript development.
- **`ERoadtripBridge` decoupling (`src/phaser/GameBridge.ts`):** Phaser scenes (`EuropeMapScene`, `AutobahnScene`, `CityDriveScene`) use `ERoadtripBridge` callbacks to communicate with the controller. This keeps simulation/UI state in `ERoadtripController` + `PlanningUI` / `DrivingHUD` / `EventModal` and makes both sides independently testable and replaceable.
- **Procedural pixel art and geographic outlines.** `PixelArtGenerator.ts` builds sprites, vehicles and landmarks at boot. The Natural Earth build fits a similarity transform by least squares to nine original corridor markers from Aachen to Montpellier, the Alps, and Hirtshals. All map layers use the same projection, scale and rotation. A translated, rectangular crop covers the continent.
- **Framework-agnostic simulation.** `EnergyModel`, `RoutePlanner`, and `ScoringEngine` share calculation code across planning and driving without a Phaser or DOM dependency. `SaveState` handles browser storage.
- **Staged campaign:** Preview levels already define route options, passenger profiles, and scoring weights so later iterations can add balancing, city presets, and events without redesigning `types.ts`.

---

## 8. Known Limitations & Open Points

- **City time.** Review the Aachen departure allowance and the Montpellier approaches after playing both corridors. The Messe approaches measure about 1,100 px and keep their existing visit-only schedule. The Köln map remains for Level 5. The Innsbruck layout, landmarks, and finale remain reserved for later. The city allowances in §9 feed both the planner and runtime.
- **Ferry preview.** Level 7's deadline is configuration only. The relevant preview routes reference the harbour preset.
- **Showroom profiles.** At showroom resolution the Polo badge reads as a small disc. The Juniper’s indirect rear light uses two solid red tones. Its white nose gives the front light bar less contrast than the rear band.
- **Legacy provider paths.** Fastned and TotalEnergies have roaming entries, but zero stations in `europeMap.ts`. Their network types, filter/name/colour tables, and sprite generation remain in `types.ts`, `TripDisplay.ts`, `PlanningUI.ts`, `EuropeMapScene.ts`, and `PixelArtGenerator.ts`. `main.ts` also retains their default filter keys.
- **Verification.** CI runs `npm ci`, typecheck, `npm test`, and build (see §1). Local checks also include `node --check dist/e-roadtrip.js`. Node regressions use Phaser and DOM stubs. `simulation.test.mjs` covers empty simulation plans, route composition, and score, prize and grade independence from arrival SoC. `ux-quick-wins.test.mjs` checks range and time targets on the nine playable MG4 suggestions, mixed Level 1 corridors, saved stops, start and forecast status, including tight range and energy shortfall, charging estimates and controls, winter rules, and menu behaviour. `dealer.test.mjs` covers condition badges, zero starting mileage for used purchases, all nine drivetrains, integrated charge times against the simulated dialog, technical and financial card order, quote math, purchases, restrictions, migration, trip mileage, reset and planner and results handoffs. `planner-steps.test.mjs` checks step persistence, stage selection and independent editing, charger disclosure defaults, manual choices across renders and closing when adding a stop, the mixed preview, both directions, the Level 2 rain and hotel notes, winter stages, route and tariff advice, map framing, and the arrival percentage in the start bar and detailed forecast. `cockpit-showroom.test.mjs` checks live readings, padding and overlay visibility, the collapsed controls, all nine profiles and axle bounds, full-turn vertex projection and glazing containment, near-side window visibility, the projected deck rim, fixed-angle previews, visible light signatures and unblended car pixels. For the Polo and Juniper it also compares the uppermost pixel in every column with and without glazing in both side views. `europe-map.test.mjs` checks land and coast distances, straits and Scottish firths, the scenic loop, charger and waypoint alignment, collision-free labels at 390 px, texture caching for both themes, the six original Level 1–2 empty-plan forecasts, and the three Level 3 reference forecasts. It samples the Level 3 roads against the land and lake polygons. Traffic and Alpine tests cover signal approaches across the bundled layouts, impact thresholds, recovery after a collision and traffic clearance. Alpine tests also cover seeded hazards and passing. Both reserved Innsbruck approaches are tested directly, and finale tests exercise the three exit paths at 390 px and desktop widths, results markup, and score and save isolation in the results preview. The manual checklist in §10 covers browser rendering and touch.

---

## 9. Tuning values (where to change what)

All prices and timing values below are in-game settings.

| File and constant or field | Meaning | Current value |
| --- | --- | --- |
| `src/data/levels.ts` · Level 2 `departureTimeHour`, `targetArrivalMinutes`; `HOTEL_AC.stayMinutes`, `REST_AREA_STAY_MINUTES` | Aachen departure, overnight lengths, empty MG4 hotel clocks, and the charged score target | 12:00. Hotel nights last 16 h, the rest-area sleep 14 h. Empty hotel plans: A Lyon 18:24–10:24, arrive 13:29 (1529 min). Mitte Clermont-Ferrand 18:55–10:55, arrive 13:53 (1553). B there 20:01–12:01, arrive 14:59 (1619). Rest-area arrivals 11:29, 11:53 and 12:59. Target 1882 is 112% of the slowest charged MG4 reference plan. Worker `eroadtrip_l2` matches; `legacyMaxMinutes` stays 40800 (20 × 1882 = 37640). |
| `src/data/events.ts` · `HOTEL_AC` | Good hotel’s charger cap, target, and lodging cost | 11 kW, 95%, €289. Charging uses the hotel night above. |
| `src/sim/CoastalLight.ts` · `MONTPELLIER_LIGHTING`, `MONTPELLIER_PREVIEW_HOUR` and `src/phaser/CoastalEffects.ts` | Montpellier city and beach lighting | Dry, clear and early-afternoon at every clock and in both themes. Warm daylight wash in the city (`0xffe3a6` at 7%). Actor shadows still use the baked east-northeast slope. A smaller animated sea-glitter pool on mobile. Both arrival previews start at 14:00 with clear weather. |
| `src/phaser/CityDriveScene.ts` · `updateLightingVisuals()` | Level 2 Aachen departure visibility | Clear-weather night overlay at 44% opacity. Motorway signs, nav arrow and minimap render above the overlay. |
| `src/main.ts` · `refreshStageSize()` | Re-read the Phaser parent size before every scale refresh | Stops the canvas staying on the previous height after a scene change such as highway to city, which left dark bars on phones (e.g. 338 instead of 489 px at 390 px width). |
| `src/data/europeGeoData.generated.ts` · `MAP_BOUNDS`, `src/data/europeProjection.ts` and `src/phaser/EuropePixelMap.ts` · `PIXEL_MAP_SCALE` | Europe projection, world bounds and texture size | Lambert azimuthal equal-area at 52°N, 12°E. The fit is about 4,109 px per unit-sphere radius and 1.9° clockwise. The 3474 × 2946 px world uses one 1737 × 1473 texture per theme, scaled 2× with nearest-neighbour filtering. |
| `scripts/build-europe-geo.mjs` · `coastTolerance`, `buildPolygons()`, `buildLines()` | Douglas–Peucker tolerance and map detail in world pixels | Coast 0.55 in the Scotland region, 1.15 in western and central Europe, 1.65 elsewhere, and 0.12 close to protected stops. Vertices are integer pixels with tenths near those stops. Land rings smaller than 2 px² and 50m lakes smaller than 7 px² are dropped. The 50m lake, river and border tolerances are 1.35, 1.5 and 1.15 px. Added Alpine lakes retain tenths of a pixel with a 0.6 px² minimum and a 0.25 px tolerance reduced to 0.035 px near protected stops. |
| `src/phaser/EuropeMapLabelLayout.ts` · camera fits, `src/phaser/EuropeMapLabels.ts` · `SCENIC_LABEL_ZOOM` | Europe overview and route camera | The full-map fit sets the minimum zoom. Route fit caps at 2.2× and manual zoom at 4.8×. Scenic labels become eligible at 1.15×. |
| `src/sim/RoutePlanner.ts` · `MESSE_VISIT_MINUTES`, `MESSE_CHARGE_MINUTES` | Messe dwell time and AC window within the visit | 240 min, 210 min |
| `src/sim/RoutePlanner.ts` · `CITY_TRANSITION_MINUTES` | Fixed city-drive allowance at the first stage’s start and applicable stage ends | `aachen_start: 9`, `koeln_ring: 6` (reserved for Level 5), `montpellier_finish: 7`, `muenchen_start: 5`, `innsbruck_finish: 4` (reserved, minutes). Montpellier’s 7 min cover the compressed exit-to-coast drive and reversing into the lot. Winter values come from `WINTER_CITY_MINUTES` in `src/sim/WinterCity.ts`. Other presets default to zero. |
| `src/data/cityLayouts/` · `AACHEN`, `HANNOVER`, `KOELN`, `HIRTSHALS`, `MONTPELLIER`, `MUENCHEN`, `INNSBRUCK` | Mapped city world bounds | Aachen 4320 × 3120 px, Hannover 2440 × 1740 px, Köln 2360 × 1760 px, Hirtshals 2140 × 1560 px, Montpellier 3040 × 2370 px, Munich 2400 × 1760 px, Innsbruck 2400 × 1580 px. |
| `src/phaser/CityDriveScene.ts` · `zoomFor()`, city speed, `CITY_STOP_SPEED_PX_PER_SEC`, `CITY_TURN_SIGNAL_HZ` | Mapped city camera, pace and indicators | 0.64 below 360 px, 0.7 below 640 px, 0.9 elsewhere. Cobbled streets cap forward speed at 125 px/s. Below 8 px/s in either direction the steering angle is held and the indicator flashes at 1.5 Hz. The same threshold is used for snap-to-stop. |
| `src/sim/MappedCity.ts` · `MAPPED_CITY_LANE_OFFSET`, `cityTravelLaneSpans()`, `placeOnTravelLane()` | Travel-lane centres | 19 px from the road axis in mapped cities, 22 px in winter cities, a quarter of the local road width at service areas, and `PASS_LANE_OFFSET` (33 px) on passes. Left-hand traffic mirrors the applicable offset. |
| `src/phaser/MappedCityPainter.ts` · `bakeCityGround()`, `ringLamps()` | Static ground and details on different screens | 960 px world tiles, rendered at 62.5% on mobile. Mobile thins trees, pavers, roof details and lamps. |
| `src/ui/PlanningUI.ts` · `STAGE_CHARGE_RESERVE_PCT` | Charging recommendation on stages without a planned stop and low stage-arrival SoC styling | Below 10% |
| `src/sim/RoutePlanner.ts` · `SKIP_PROMPT_KM`, `SKIP_RESERVE_SOC_PCT` | Road charger approach window and minimum projected arrival SoC for skipping | 15 km, 10% |
| `src/sim/ChargingBay.ts` · `PARKING_MIN_OVERLAP`, `PARKING_REAR_TOLERANCE_DEG`, `PARKING_MAX_SPEED` | Required share of rotated car bounds inside a bay, rear angle to the post, and speed ceiling | 75%, 35°, 6 px/s |
| `src/phaser/PlacePainter.ts` · `layoutCapacity`, `freeCount` in `paintAutohof()` | Visible charging bays and initial availability | Up to the station’s stall count, capped at 4 rural, 6 classic, and 6 mobile or 8 desktop urban. The free count is the rounded unoccupied share with at least two free bays when the layout permits. |
| `styles.css` · modal and drawer backdrops | Dialog dimming in both themes | Black at 45% opacity |
| `src/data/subscriptions.ts` · `PROVIDER_ROAMING_EUR_PER_KWH` | Fixed €/kWh per tariff provider, independent of tier | `tesla` 0.61, `enbw` 0.79, `ewego` 0.75, `electra` 0.84, `ionity` 0.89, `ac_village` 0.69, `atlante` 0.69, `vianeo` 0.72. `ac_dorfladen` 0.29 is below the typical 0.69–0.89 HPC band, as is Tesla. Italian rates are `a22` 0.75 and `neogy` 0.76. Legacy rates are `fastned` 0.79 and `totalenergies` 0.75. |
| `src/data/subscriptions.ts` · `SUBSCRIPTIONS` | Tariff inventory and own-network rates | See the 10 entries below. Level 2 hides EnBW and EWE Go, while Level 1 hides Atlante and ENGIE Vianeo. |
| `src/sim/EnergyModel.ts` · `getBestPriceForStation()` | Supercharger price for Tesla vehicles | €0.00/kWh for the 2015 Model S (`superchargerFree`), €0.39/kWh for Model 3/Y |
| `src/ui/DrivingStatus.ts` · `formatConsumption()` | Consumption labels in planning, HUD, results and briefings | Always one decimal place with a point: `25.7 kWh/100km`. The HUD uses the short unit `kWh/100`. |
| `src/data/vehicles.ts` · `batteryKwh`, `acMaxKw`, `chargingCurve`, `superchargerFree` | Usable capacity, AC onboard limit, DC power by SoC, and free Tesla charging | See the vehicle table below. |
| `src/data/levels.ts` · `targetArrivalMinutes` | Target trip duration for time scoring, by level order. Keep the Worker's `EROADTRIP_LEVEL_TARGETS` in sync with the playable levels. | 797 / 1,882 / 564 / 860 / 270 / 640 / 2,150 min. The Worker test verifies the Level 3 target as the slowest MG4 reference forecast × 1.12, rounded. |
| `src/data/levels.ts` · `boardId`, `cloudflare-worker/worker.js` · `EROADTRIP_LEVEL_TARGETS` | Level board IDs and shared ranking | Levels 1–3 use `eroadtrip_l1` through `eroadtrip_l3`, plus Gesamt `eroadtrip`. Score range 0–1,000 and duration 0.5–20 times target. The Worker retains the legacy Level 2 ceiling of 40,800 min. |
| `src/data/levels.ts` · `costBenchmarkEurPerKm` and `src/sim/ScoringEngine.ts` fallback | Cost scoring reference per km | Level 2 €0.30/km, Level 3 €0.28/km, default €0.082/km. Benchmark floors at €30. |
| `src/data/routes/alpsToGarda.ts` · `defaultPlannedStops`, `src/sim/RoutePlanner.ts` · `createReferencePlan()`, `src/data/events.ts` · `AUSTRIAN_VIGNETTE` | Level 3 MG4 reference schedule and road charges. The helper copies the route’s stops into a fresh plan. | A charges at Innsbruck and Trento (402 min, 13:12, €47.50 tolls). B charges at Imst and Trento (504 min, 14:54, €17). C charges at Innsbruck, Sterzing and Trento (480 min, 14:30, €42.50). All three reference forecasts arrive at 30% SoC. A and C include €11.50 and 2 min for the vignette and €12 for A13. |
| `src/data/levels.ts` · `requiresWinterTires`, `src/sim/WinterDriving.ts` · `winterStartEffects()` and energy constants | Winter preparation and tyre consumption | 06:30 at −8 °C. Tyres add 2% to road energy. Precondition: +8 min, −3 SoC points, −7 stress. Cold: +9 stress and 15% more road energy over the first 24 km. |
| `src/sim/WinterDriving.ts` · queue constants, `src/sim/WinterCharging.ts` · alternative search, `src/data/routes/alpsToGarda.ts` · winter chargers | Ski-holiday queue and nearby alternative | 2–4 cars at IONITY Angath / Kufstein, 6 min per car, typical forecast 3 cars. Use the normal skip reserve or switch to the 22 kW AC point (€0.42/kWh ad hoc) within 5 km with at least 2% SoC on arrival. |
| `src/sim/WinterDriving.ts` · `nextWinterRoadEvent()`, `src/data/winterEvents.ts` · `WINTER_EVENTS` | Winter event thresholds and choices | Child at 10 km if started cold (heat: −2 SoC points, −9 stress, save: +8 stress). A and C jam at 85% of the A8 approach (+18 min wait or +6 km/+9 min detour), vignette at 80% of the A93 leg. Pass convoy at 33% (follow for 12 km at 55 km/h and 6% lower consumption, or wait 16 min). Avalanche at 68% (+25 min wait or +12 km/+14 min detour). |
| `src/sim/WinterTunnel.ts` · `WINTER_TUNNEL`, `src/data/winterEvents.ts` · tunnel closure, `src/data/events.ts` · `buildSectionControlEvent()` | Route A and C tunnel signs, playback, closure, and measured speeding | On Kufstein → Innsbruck, warning at km 42, portals at km 45–50, 80 km/h. Playback runs at 0.6 simulated min per real sec from warning to exit. One 12% closure roll. Wait 18 min (+2 stress) or replace the section with a 9 km, 12 min detour (+3 stress). Speeding costs the Austrian fine, +8 stress and −8 decision points. |
| `src/sim/AlpineDriving.ts` · `PASSES`, `DESCENT_WINDOWS`, `ALPINE_DESCENT_MIN_LOSS_M` | Stage-local pass entry and downhill windows | Fernpass entry at 68% of its climb and Jaufenpass at 72%. Reschen → Meran recovers over 18–82%, Jaufenpass → Meran over 0–62%. Other Level 3 legs with at least 800 m of directional elevation loss use 55–85% for the descent. |
| `src/sim/AlpineRoad.ts` · `PASS_HALF_WIDTH`, `buildPassCourse()` | Hairpin geometry and rail boundaries | 68 px half-width. Fernpass has three 116 px hairpins in a 1800 × 1050 px world. Jaufenpass has five 96 px hairpins in a 1800 × 1410 px world. |
| `src/sim/AlpineHazards.ts` · `buildPassRoad()`, `passOvertake()`, `passFollowingCap()` | Ice distribution and passing | At least one patch before and inside each hairpin. Passing straights reserve 150 px at each end and show oncoming traffic within 270 px ahead. An unsafe lane incursion adds 8 stress. The truck travels at 27–34 km/h. The cap adds up to 0.28 game minutes per real second while held behind. The triangle stands 118 px before the car. |
| `src/sim/AlpineDriving.ts` · `PASS_GRIP`, `passTravelHeading()` | Multipliers for acceleration, braking and steering, followed by heading lag below full grip | With chains, 1.00 on snow and 0.78 on ice. Without chains, 0.64 on snow and 0.34 on ice. Heading response uses an exponential rate of `18 × grip²` per second. |
| `src/sim/AlpineDriving.ts` · chain fitting and check constants | Lay-by time and possible police penalty at the summit | Fitting takes 10 min. Without chains, one 35% check chance for €150, 8 min and 12 stress. |
| `src/sim/AlpineDescent.ts` · `REGEN_MODES`, `REGEN_TAPER_START_PCT`, brake and integration constants | Recovery, charge acceptance and heat during the descent | Segeln 12%, Normal 60%, B-Modus 90% of gravitational energy. Capture tapers linearly from 85% SoC to zero at 100%, capped by battery headroom. Accounting steps are at most 0.10 km. At 550 m of accumulated friction-braking equivalent, cooldown adds 12 min and 14 stress once. |
| `src/data/levels.ts` · `rewardBaseEur` → `src/sim/ScoringEngine.ts` · `prizeMoneyEur` | Base reward by level order and score-adjusted payout | €6,500 / €8,000 / €9,500 / €11,000 / €14,000 / €13,000 / €25,000. Payout is `Math.round(rewardBaseEur * (0.55 + 0.95 * totalScore / 1000))`. |
| `src/phaser/AutobahnScene.ts` · `simMinPerRealSec` | Game minutes advanced per real second | `1×` → 2.8, `5×` → 11, `15×` → 28. Work zones force 0.85. |
| `src/sim/ScoringEngine.ts` · `calculateOverallStress()`, `BEACH_FINALE_STRESS_THRESHOLD` | Shared stress metric and ending threshold | 65% of peak stress + 35% of current stress. Below 60% is relaxed. At or above 60% is stressed. |
| `src/phaser/DestinationFinale.ts` · `FINALE_DURATION_MS` | Montpellier, reserved Innsbruck, and Sirmione finale duration | 6,500 ms of real scene time, skippable by tap, click, or key press |
| `src/sim/BeachArrival.ts` · `BEACH_ARRIVAL_DURATION_MS` | Palavas prelude duration | 3,750 ms of real scene time, with its own skip via the shared cutscene frame |
| `src/phaser/CityDriveScene.ts` · `CITY_PARKING_DWELL_SEC` | City parking confirmation | Hold a valid pose continuously for 0.6 s. The Palavas bay uses the same rear-facing pose check as charger parks. |
| `src/sim/ScoringEngine.ts` · `evaluateRun()` | Total score | On completion, multiply the weighted category score by 10, clamp to 100–1,000, then round. Game over scores 0. |
| `src/sim/RoutePlanner.ts` · `evaluateTripPlan()` and `MIN_PLAN_SOC_PCT`, `src/ui/TripDisplay.ts` · `forecastRating()` | Planner status and departure validity | Use the exact trip minimum `minSocRaw`. Below 1% is red “Reicht nicht” and sets `valid` to false. From 1% up to but excluding 10% is yellow “Planung ist knapp”. From 10% upwards, additional warnings give yellow “Reicht · Hinweise” and a clear warning list gives green “Planung stabil”. The previous green rule checked positive reachability and an empty warning list (später ersetzt: exact minimum SoC bands, 2026-11-29). |
| `src/ui/PlanningAdvice.ts` | Route and tariff comparison | Compare the active outbound corridor with the alternative with the lowest forecast energy at suggested speeds. Show distance, ascent and energy differences. Recommend the single eligible tariff with the greatest positive estimated road-stop savings after its trip share. Use catalog order to break ties and ignore tariffs already native to the vehicle. |
| `src/data/levels.ts`, `src/data/routes/alpsToGarda.ts` · `defaultPlannedStops`, `suggestedPlannedStops`, `suggestedTargetSpeedKmh` | Authored planner suggestions | Use the player suggestion where a route defines one. Sauerland-Süd targets 62% at the last Olpe stop. Reims–Nevers omits the Entraygues AC stop and suggests 115 km/h on the last stage. Reference plans retain their own stops and speeds. |
| `styles.css`, `controls.css`, `planner.css` | Planning and driving layout and hit areas | The independent desktop planner and map start at 921 px. The desktop map is at least 320 px high. On narrower screens the start bar is fixed to the viewport bottom. The provider row scrolls horizontally at 560 px and below. Planner, topbar, menu, zoom and provider controls have at least 44 px target height. Touch pads are at least 48 × 48 px. |
| `src/ui/ChargingDialog.ts` · `renderChargingDialog()` break `meta` | Charging-stop break activities (time, cost, needs) | Eat 20 min, €20, −10 stress, −60 hunger. WC 5 min. Dog 8 min. Kids 10 min. Shopping 10 min, €50. The Messe meal (€50, `main.ts`) is a separate decision. |
| `src/sim/PropertyDamage.ts` · `evaluatePropertyDamage()`, `MIN_DAMAGE_IMPACT_PX_PER_SEC`, `DENT_IMPACT_PX_PER_SEC`, `AIRBAG_IMPACT_PX_PER_SEC` | Bump feedback for any contact, and static damage tiers by absolute substep speed | Below 60 px/s gives brief bump feedback with no cost, stress, dialog, or collision count. From 60 to below 110 px/s gives a scratch (€800, +10 stress). From 110 to below 200 px/s gives a dent (€1,300, +20 stress). From 200 px/s the airbag deploys (€5,000 and game over). City and pass share the 230 px/s forward and 115 px/s reverse caps, so an airbag requires near-top forward speed. |
| `src/sim/PropertyDamage.ts` · `useAachenDepartureGrace()`, `src/phaser/CityDriveScene.ts` · `AACHEN_IMPACT_NOTICE_MS`, `AACHEN_IDLE_GUIDE_SCALE` | Level 1 departure protection and wayfinding | Once per run during Aachen departure, at the airbag threshold for a static or traffic impact. The marker and hint last 4 s. The stopped arrow scales to 1.75×. |
| `src/main.ts` · charge target, `src/ui/ChargingDialog.ts` · quote and target control | Charging estimate and target | Planned target or 80% for an unplanned stop. Quote from arrival SoC to the current target. Raise the target by 10 percentage points, capped at 100%. |
| `src/sim/PropertyDamage.ts` · `recordConeHit()` | First player contact with each construction cone | +1 stress via `applyStress(run, 1)`. Later hits on the same cone do nothing. The cone is flung away and does not block the car. |
| `src/sim/PropertyDamage.ts` · `STATIC_CONTACT_CLEARANCE_PX` | Extra clearance beyond the player capsule before the same static contact rearms | 6 px |
| `src/phaser/CityCollisionRecovery.ts` · `COLLISION_GRACE_SEC`, `TRAFFIC_RECOVERY_RADIUS_PX`, `RECOVERY_TRAFFIC_CLEARANCE_PX` and `src/phaser/CityTraffic.ts` · `TRAFFIC_DEADLOCK_SEC`, `TRAFFIC_ESCAPE_SEC` | Player recovery and blocked city traffic | Recovery allows 8 px of extra clearance from traffic. The player blinks for 2 s of active driving after the dialog. Traffic within 160 px of the impact or recovery position ghosts during that window. After 2.5 s spent blocked while trying to move, a city agent ghosts for at least 1 s. An agent stays a ghost while its footprint overlaps a blocker. |
| `src/sim/ScoringEngine.ts` · `gradeLabel` | Score thresholds | ≥880 “S-Rang”, ≥760 “A-Rang”, ≥620 “B-Rang”, 480–619 “Solide E-Fahrt”, <480 “C-Rang” |
| `src/sim/SaveState.ts` · `STARTING_BUDGET_EUR` | New campaign, reset, and invalid cash fallback | €26,000 |
| `src/sim/VehicleOwnership.ts` · `TRADE_IN` | Trade-in calculation | Start with the purchase price. Deduct 10% for the dealer and €0.60 per recorded km after rounding distance to whole km. Mileage starts at zero for every in-game purchase. Round each deduction to whole euros and round the result to the nearest €50. The floor is 25% of the price rounded up to a €50 increment. |
| `src/phaser/AutobahnCockpit.ts` · `COCKPIT_HEIGHT_PX`, `COCKPIT_VALUE_PX`, `COCKPIT_PADDING_PX`, `src/ui/HighwayDisplay.ts` · `COCKPIT_NEED_THRESHOLD` | Highway display | The bottom viewport reserves 116 px. Main values are 14–21 px. Readouts use 12 px of padding on each side of the screen, with the time-scale column positioned from its measured label and value. A need appears from 60% of its unrounded value. The destination is reachable when exact predicted arrival SoC is positive. |
| `src/phaser/ShowroomGeometry.ts` · `SHOWROOM_CAMERA`, `MODELS` · deck and canopy sections from tail (−1) to nose (+1), widths in fractions of half-width, optional quarter pillar in `sideGlass`; `src/phaser/ShowroomScene.ts` · `MOTION_STEP_MS` | Showroom rendering | 352 × 256 source pixels with nearest-neighbour scaling, a 3.14-unit turntable radius and a camera aimed 14° down at the deck centre from 6.6 units away (eye height about 1.60 m). Tire contacts sit at ground height. Reflection mirrors the same mesh about the deck. The rotation takes about 23 s per turn and refreshes about every 48 ms. |
| `src/ui/DealerUI.ts` · catalog numbers | Showroom data | Base range is 100 × capacity ÷ base consumption, rounded to km. The curve and peak DC power come from the vehicle's catalog points. AC uses its catalog limit. See §4.1 for the DC charge-time estimate. The trade-in disclosure starts collapsed at 920 px and below. Its summary has a minimum hit height of 44 px. |
| `src/data/europeMap.ts` · `chg_messe_ac_a2`, `chg_messe_ac_a30`, `chg_messe_ac_a7` | Messe parking for the Bielefeld, Osnabrück, and Kassel approaches, respectively | All are `ac_village`, `isAcOnly: true`, `fairStay: true`, 6 points at 22 kW, €0.49/kWh ad-hoc, occupancy risk 0.50, data defect risk 0.04, at edge progress 0.96. The visit rolls occupancy once. |

### Tariff entries

| ID | Monthly fee / trip share (€) | Own network (€/kWh) |
| --- | ---: | --- |
| `adhoc` | 0.00 / 0.00 | Station ad-hoc price (entry stores 0.72) |
| `tesla_suc` | 9.99 / 3.50 | 0.41 |
| `enbw_m` | 5.99 / 2.20 | 0.49 |
| `enbw_l` | 17.99 / 5.50 | 0.39 |
| `ewe_go` | 0.00 / 0.00 | 0.52 |
| `electra_plus` | 9.99 / 3.50 | 0.41 |
| `ionity_passport` | 11.99 / 4.00 | 0.39 |
| `ac_rural_pass` | 3.99 / 1.50 | 0.46 |
| `atlante_go` | 4.99 / 1.70 | 0.29 |
| `vianeo_pass` | 0.00 / 0.00 | 0.33 |

### Vehicle catalog, drivetrain and charging data

`VehicleSpec.condition` is `new` or `used` and is displayed as “Neu” or “Gebraucht”. Used-car prices and capacities account for their condition. `batteryKwh` is the usable capacity after 5% degradation for both used cars, as described in their dealer taglines. Each DC curve lists its control points as SoC % → kW. The station cap applies after interpolation. Drivetrain is displayed as a catalog spec.

| Vehicle ID | Model | Condition | Drivetrain | Battery (kWh) | AC limit (kW) | DC curve (SoC % → kW) | Free Supercharging |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| `mg4_standard` | MG4 Electric Standard | New | RWD | 50.8 | 7 | 0→85, 20→88, 55→84, 75→62, 90→34, 100→11 | — |
| `tesla_model_s_2015` | Tesla Model S 85 (2015) | Used | RWD | 71.3 | 22 | 0→108, 25→96, 50→62, 70→38, 80→20, 90→10, 100→0 | Yes |
| `vw_id3_pro` | VW ID. Polo (52 kWh) | New | FWD | 52.0 | 11 | 0→85, 12→105, 25→103, 45→99, 60→88, 75→69, 82→53, 92→28, 100→12 | — |
| `tesla_model_3_highland` | Tesla Model 3 Highland SR (LFP) | New | RWD | 60.0 | 11 | 0→165, 20→172, 45→145, 65→105, 82→68, 95→34, 100→14 | — |
| `tesla_model_y_lr` | Tesla Model Y Long Range AWD (Juniper) | New | AWD | 75.0 | 11 | 0→245, 20→250, 45→160, 70→92, 85→50, 100→14 | — |
| `xpeng_g6_lr` | XPeng G6 Long Range (800V) | New | RWD | 84.0 | 11 | 0→255, 18→280, 45→245, 68→175, 82→105, 92→48, 100→16 | — |
| `kia_ev6_gtline` | Kia EV6 800V RWD | New | RWD | 77.4 | 11 | 0→225, 25→240, 55→220, 78→145, 88→65, 100→18 | — |
| `vw_id7_tourer` | VW ID.7 Tourer GTX | New | AWD | 86.0 | 11 | 0→190, 25→200, 55→155, 78→105, 90→55, 100→16 | — |
| `porsche_taycan` | Porsche Taycan Turbo (2020) | Used | AWD | 79.5 | 11 | 0→190, 10→250, 20→270, 35→260, 45→200, 60→145, 75→123, 80→105, 92→55, 100→14 | — |

---

## 10. Agent workflow

1. Work in the fork clone (`origin` = `mic4rd/hunterjoeING.github.io`, `upstream` = `hunterjoeING/hunterjoeING.github.io`). Fetch upstream and base new work on a feature branch from `upstream/main`.
2. Run `npm run typecheck`, `npm run build`, `node --check dist/e-roadtrip.js`, and `npm test` from `games/e-roadtrip/`. Use `npm ci` if dependencies need installing.
3. Push the working branch to the fork when authorized. In the fork’s Pages settings, switch the publishing source to the branch under test and serve from the repository root. [Fork Pages test server](https://mic4rd.github.io/hunterjoeING.github.io/games/e-roadtrip/index.html)
4. Open an upstream PR only on Michael’s request. Update this document and the Handoff with the branch, SHAs, checks, PR status, Pages link, and next steps as required by rules 7 and 9. [Repository instructions](../../AGENTS.md)

### Browser preview URLs

Append these queries to the local game URL. Use a fresh browser profile for default stops in previews that read the campaign. The dealer, results and five Level 1 Stopps previews load isolated campaign fixtures. The results preview completes the default MG4 itinerary for Level 1 using its forecast values with a zero floor for the battery. Regular results read the nonnegative actual arrival battery, so there is no negative-battery results preset. Preview changes stay out of the campaign save. The previews expose `__erRun()`, `__erTouch` and `__erTouchCount()` for inspection. Mock or intercept external requests during local browser tests.

Both dealer previews accept an optional `car` catalog ID and `yaw` in degrees (0° front, 90° side, 180° rear). A finite angle holds the turntable, including when browsing to the next car. Omitting the angle restores the usual motion preference. These parameters only apply on dealer preview entry. Score submission is disabled for every `erpreview` URL.

| View | Query |
| --- | --- |
| Dealer, first visit with €26,000 | `?erpreview=dealer` |
| Dealer screenshot of the selected vehicle at a fixed angle | `?erpreview=dealer&car=porsche_taycan&yaw=30` |
| Dealer, Level 1 finished with an MG4, 716 km and a €17,100 trade-in credit | `?erpreview=dealer-tradein` |
| Planner · Route | `?erpreview=plan` |
| Planner · Auto & Abo | `?erpreview=plan-auto` |
| Planner · Stopps, green status on the default MG4 itinerary and first charging stage selected | `?erpreview=plan-stopps` |
| Planner · Stopps, yellow status with stage 6 selected (40% → 9%) and a red charging warning in its collapsed summary. Other stages have planned stops. | `?erpreview=plan-stopps-mix` |
| Planner · Stopps, red status and −5% on the selected final return stage, minimum and destination. The red charging warning is visible in the collapsed summary. | `?erpreview=plan-stopps-short` |
| Planner · Stopps, the mixed itinerary with stage 6 selected on the map and its charger list open with the red warning. | `?erpreview=plan-stopps-open` |
| Planner · Stopps, stage 6 still runs from 40% to 9% with a planned charge at Kamen. The stage is selected and its charger list starts collapsed, as after adding a stop. Removing the stop restores the warning with the list still collapsed. | `?erpreview=plan-stopps-planned` |
| Planner · Alles zeigen | `?erpreview=plan-alles` |
| Level 1 results with remaining battery | `?erpreview=results` |
| Level 2 planner · open Stopps for rain and hotel notes | `?erpreview=level2plan` |
| Level 3 planner · Route | `?erpreview=level3plan` |
| Level 3 planner · Stopps with “Schnee” in the stage conditions and the first planned charging stage selected | `?erpreview=level3stopps` |
| Aachen city start | `?erpreview=aachen` |
| Highway cockpit | `?erpreview=autobahn` |
| Highway cockpit with the needs row | `?erpreview=autobahn-needs` |
| AC charging dialog | `?erpreview=ac` |
| AC with the target already reached | `?erpreview=ac-full` |
| DC charging dialog | `?erpreview=dc` |
| Game menu over the route map | `?erpreview=menu` |
| Route map for sign inspection | `?erpreview=signs` |
| Köln Ring city drive | `?erpreview=koeln` |
| Hannover Messe city drive | `?erpreview=hannover` |
| Hannover Messe visit decision | `?erpreview=messe` |
| Rural Autohof at Aachener Land | `?erpreview=autohof-rural` |
| Urban Autohof in Frechen | `?erpreview=autohof-urban` |
| UK Autohof in Cumbria | `?erpreview=autohof-uk` |
| Wet-surface effects at the rural Autohof | `?erpreview=tracks` |
| Highway traffic on the unrestricted section | `?erpreview=traffic` |
| Country-road speed limit | `?erpreview=country` |
| Level 2 hotel approach | `?erpreview=level2hotel` |
| Montpellier arrival | `?erpreview=level2arrival` |
| Montpellier arrival with high stress | `?erpreview=level2arrival-stress` |
| Level 2 French rain limit | `?erpreview=level2rain` |
| Level 2 WC-event approach | `?erpreview=level2wc` |

### Manual test checklist

- [ ] Open both dealer previews at 390 and 1280 px in light and dark mode. Browse by key, arrows and swipe. Compare front, side and rear silhouettes at fixed angles using the screenshot parameters. Check the near window and roof contour on both sides at 80°–100° and 260°–280°. Check tire contact throughout the rotation, full car framing above the arrows, and lock states. Check that the “Neu” and “Gebraucht” badges fit beside the names and that the prices remain readable. Check that the specs fit above the curve and the finances follow it. Verify that the calculation opens directly below the credit on phones and is expanded on desktop. In a fresh local campaign buy a car, reload, and open the dealer from the planner and menu. Confirm “Neu” returns to the dealer with the starting budget.
- [ ] Open the planner previews at 390 and 1280 px in both themes. Confirm the default collapsed lists and readable red warnings in the mixed and short previews. Open two different stages' charger lists by touch and keyboard. Confirm that the newly opened list stays open as the card and map follow that stage, and that closing keeps it selected. Edit speed and check that disclosure choices and selection survive. Add the Kamen stop from the open list and check that the list closes, the stage stays selected and the map shows the stop. Reopen the list manually and close it again. Remove the stop and verify that the warning returns while the list stays closed. Check the green, yellow and red statuses in both forecast locations, the negative figures in the short preview, and the German weather labels on the winter stages. Outside the previews, reload to check step and expanded-view persistence.
- [ ] At 320 and 390 px, test the HUD and touch pads in light and dark mode, including simultaneous steering and throttle and releasing both controls. Check both stopped indicator sides with touch and keyboard, then start driving and steer. Verify that the keyboard hint is hidden on touch and narrow screens. Check the compact SoC, guidance and distance with Pause, then test Escape in driving, the menu and a modal. Drag the speed slider and check it stays usable through a sign change.
- [ ] At 320 and 390 px in both themes, check the Level 1 results preview for remaining battery, then check the results leaderboard, long player names, name dialog, and the Levels 1–3 and Gesamt tabs. Check the game menu’s leaderboard button on all three levels.
- [ ] Complete a drive on fork Pages. Check that the results show the dry-run hint and the console logs both boards with distinct run IDs. Confirm there is no score POST, including after a name change.
- [ ] Open the AC and DC previews at 390 and 1280 px in both themes. Check the charge quote, chart axes on DC, the reached-target action and the parallel break choices.
- [ ] At an Autohof, stop rear-first in different green bays, including slightly off-center. Check that the connector uses the chosen post, the pixel badge is readable on a phone, and a visiting car turns its bay red until it leaves.
- [ ] At 320 and 390 px in both themes, open the Messe meal dialog, the live map, and the shared changelog. Check that the background stays sharp and the Messe card shows the hunger and trip values.
- [ ] Open both highway previews at 390 and 1280 px in day and dark themes. Check that all cockpit labels clear the bezel, including the time-scale caption and the needs row. Open the driving controls and change the time scale. Open a dialog and the menu and check that the console hides while each is open.
- [ ] On the highway, open the Navi and follow the remaining road list to a charger, the Messe, and the Level 2 hotel. Check the highlighted road, distance and ETA updates, scrolling, and the next destination after each stop.
- [ ] At 320 and 390 px in both themes, approach a planned road charger at 1×. Check the live forecast, blocked skip when the reserve is too low, the speed controls, and tap “Anfahren”, “Auslassen”, and “Rückgängig” on separate approaches. An accepted skip moves the Navi and live map to the next target. Drive past the exit to check that the undo button disappears. At 15×, check that the prompt appears while the drive continues.
- [ ] In Level 1, check that Aachen and Köln have separate, readable labels at 390 px in both themes. Select Route A both ways and add Tesla Eschweiler on stages 1 and 8. Confirm that both stops are planned and can trigger independently.
- [ ] Plan Hannover Messe AC and check the opt-in checkbox at the visit. Check departure/return forecasts for both a free point and full occupancy.
- [ ] Plan a reachable Herford charge and confirm the range band turns green again after the stop.
- [ ] In Level 2, depart Aachen at 12:00 and check daylight on the home-base exit. Check one toll per outbound stage, including the evening hotel rest and the final approach. Watch the highway lighting cross from afternoon through evening and night at the hotel, then morning to early afternoon. Drive both signed Montpellier approaches, try a wrong exit, and reverse into the green hotel bay. At 320 and 390 px in both themes, check the clear HUD, coastal colors, directional shadows, sea glitter, minimap and touch steering. Confirm the results show the remaining battery percentage.
- [ ] After unlocking Level 3, check both themes at 320 and 390 px. Open each route and verify the suggestions, selected map markers and forecast. Edit a charge, then change routes and reload the game. Verify that edited and cleared stop lists persist. On a planned drive, try both cold-start choices, the Inntal vignette, and the pass events. At Kufstein, check waiting, the skip reserve, and the AC alternative.
- [ ] Drive Aachen Level 1 A/C and B, then a Level 2 midday departure at 12:00. Check the starting lane, exit signs, turn-back hint, cones, zebra crossings, traffic lights, and the Navi through the roundabout and at Kaiserplatz. Enter Hansemannplatz from Krefelder Straße on green. After a fault collision in a jam, check that the car moves to a free travel lane, blinks and can drive away as traffic clears. Return at night through the same roundabout and park at Zuhause. On desktop and at 320 and 390 px in both themes, check landmark visibility, illumination, the minimap above the touch pads and combined throttle/steering.
- [ ] In Hannover, arrive on the A2 and A7 corridors and follow Messe-Nord and Messe-Süd to the E-Parkplatz. Hold in the marked zone and confirm the Messe visit and AC choices. On desktop and at 320 and 390 px in both themes, check sign and landmark readability, zebra crossings, the Navi and touch steering. The Köln city drive is no longer part of Level 1.
- [ ] In Munich, drive the A8 and A95 departures and one wrong ramp. At 320 and 390 px in both themes, check landmark and motorway sign readability, dawn lighting, snow spray, and the Navi arrows at turns.
- [ ] On the Fernpass and Jaufenpass, try both chain choices and steer through icy hairpins with combined touch input. Follow the truck, overtake on a clear marked straight, and check the unsafe-pass warning and stress with oncoming traffic. Try passing the broken-down car slowly and check the triangle, hazards and damage. Check both themes and orientations. Repeat without chains to see the grip change and possible police check.
- [ ] At the start of a pass descent, compare Segeln and B-Modus, including after a high-SoC charge at St. Leonhard. Check the HUD recovery readout, the brake cooldown when it triggers, and continuous route progress after resuming from a charger.
- [ ] On Route A or C past Kufstein, check the tunnel warning at 1× and 15×, the 80 km/h sign and headlights, and the return to daylight. Compare an 80 km/h passage and one with an excessive average. If closed, check both choices on separate drives and the time, distance, battery and incident log after rejoining.
- [ ] At Sirmione, let the castle finale play through once and skip it by tap or key on other drives. Check the relaxed and stressed family animations. Check both themes in portrait and landscape, then confirm the result opens on the Level 3 board.
- [ ] Open `?erpreview=level2arrival` and `?erpreview=level2arrival-stress` on the fork and park at the hotel. Check the prelude and both finale variants in light and dark mode, portrait and landscape. Let both timers expire in one run. In another run, tap once to skip the prelude, then press a key to skip the finale and check the Level 2 leaderboard.
- [ ] In the city, hit a charger or wall across all four speed bands in §9. Check that a gentle bump gives brief feedback. Check that a sustained damaging contact counts once and the damage notice shows the new stress. Check the first hard Aachen departure hit for the stopped car, shake, marker and return hint. Check that the second distinct airbag-speed static hit, or one at a later city stop, shows the abort notice, zero points, costs, and incident log. Drive through two cones and check that the car keeps moving and the HUD stress rises once per cone.
- [ ] Switch between a Tesla and another make. Check that the paid Supercharger Pass is selected for the other make only after booking, and that a booked pass survives a switch.
- [ ] Select the 2015 Model S and check “Supercharger gratis (Model S)” and the zero-price quote at a Tesla station.

---

## 11. Changelog

- **2026-11-23** · `559c9c5` · Added the initial architecture reference.
- **2026-11-23** · `99baa6f`, `7b9c579` · Added local build dependencies and TypeScript settings, ignored `node_modules`, and documented branch collaboration.
- **2026-11-23** · `cursor/eroadtrip-reproducible-build-459e`, upstream PR #2 (`f42c39f`) · Added CI bundle rebuilds and binary merge attributes. The esbuild script takes Phaser from `window.Phaser`.
- **2026-11-23** · `cursor/eroadtrip-planning-range-gta2-e223`, fork PR #2 (`fe1eb5a`) · Cleared preselected tariffs/stops, improved crossings and the A4 on-ramp, and added the light-blue 20→0% band (later replaced by the four-colour range ring, Package F).
- **2026-11-23** · `cursor/eroadtrip-visuals-gta2-map-210f`, fork PR #3 (`b7234f6`) · Added city lighting and wet-road effects and the baked, theme-aware pixel-art Europe map (später ersetzt: Natural Earth supplies the geographic layers).
- **2026-11-23** · `cursor/eroadtrip-planning-overview-e994`, fork PR #4 (`3a96c14`) · Package C added separate outbound/return planning, fixed roaming rates, stage speed signs, and stage-filtered charger details.
- **2026-11-23** · `cursor/eroadtrip-planning-overview-e994`, fork PR #4 (`3f80487`) · Corrected hidden and visible station modes and enabled chips to pin non-overlapping detail tiles when stations are shown.
- **2026-11-23** · `cursor/eroadtrip-package-d-79e6`, fork PR #5 (`8216074`) · Package D added city and Autohof designs (später ersetzt: the city grids became mapped scenes), surface effects, curved highway traffic, work zones, and stable pointer-driven HUD controls.
- **2026-11-24** · `cursor/eroadtrip-touch-level2-5df0`, fork PR #6 (`87a1781`) · Fixed latched touch controls and enabled the Montpellier trip with one overnight stop (später ersetzt: Level 2 ends at Montpellier and now schedules a morning rest stop; Autoroute du Soleil, Fastned, and TotalEnergies were removed earlier).
- **2026-11-24** · Fork PR #6 (`1beb9f6`, `74ff822`, `c0bcb05`) · Added highway following gaps and sectional signs, and set speed sliders to 5 km/h steps up to the vehicle limit.
- **2026-11-24** · Fork PR #6 (`2d8aacb`) · Based radar risk on actual speed and the active sign, with country-specific fines and a per-stage cap.
- **2026-11-24** · Fork PR #6 (`1a9c044`) · Package F added the four-colour active-stage ring, Reims/Nevers corridor, free Model S charging, and improvements to breaks, highway HUD, and Autohöfe.
- **2026-11-24** · Fork PR #6 (`c0d4e9d`) · Made Aachen–Köln unrestricted in both directions on routes that use it.
- **2026-11-24** · Fork PR #6 (`aad25fe`) · Removed Autoroute du Soleil and its chargers, replaced Fastned and TotalEnergies stations, and added the Messe visit, vehicle AC limits, and Autohof visitor traffic.
- **2026-11-25** · Upstream PR #3 (`826fb33`) (v0.3.0) · Merged the feature branches from fork PRs #2–#6. [Upstream PR #3](https://github.com/hunterjoeING/hunterjoeING.github.io/pull/3)
- **2026-11-25** · `codex/review-fixes` (`022a699`) · Reviews 1–4 and 16 fixed stage-local charge stops, Messe AC forecasts, tolls, reachable replanning, and Tesla tariff selection.
- **2026-11-25** · `codex/review-fixes` (`2b01e5a`) · Reviews 5–8 fixed collision footprints, city and Autohof routing, highway gaps, and the post-charge range band.
- **2026-11-25** · `codex/review-fixes` (`f7abd66`) · Reviews 9–15 and 17–20 refined parking (später ersetzt: rear-facing pose in any free bay) and braking, headlight flash, section limits and tick boundaries, hotel and charging accounting, and the mobile HUD.
- **2026-11-25** · `codex/review-fixes` (`006a1bf`) · Corrected the architecture and Handoff, documented tuning and test workflows, added Node regressions to CI, and shortened the feedback title.
- **2026-11-25** · Upstream PR #4 (`29fd861`) (v0.4.0) · Merged `codex/review-fixes` (reviews 1–20, docs, tests) into `main`; live on GitHub Pages.
- **2026-11-25** · `codex/arcade-versioning` · `fc3ad9b` · Added the topbar changelog button (später ersetzt: button in the game menu), recorded releases through v0.4.0, and added version and cache-busting checks. Follow-up commits add author and model per release, the menu link to the changelog page, and the no-tool-name test.
- **2026-11-25** · `codex/arcade-leaderboard-groups` · `0c85929` · Added Worker and Arcade support for E-Roadtrip level leaderboards (part a).
- **2026-11-25** · `codex/eroadtrip-highscores` · `888b032`, `4d6303b` · E-Roadtrip v0.5.0 submits completed drives to the level and overall boards and shows the level leaderboard and rank in results (part b).
- **2026-11-25** · Upstream PRs #6 (`f58b077`), #7 (`116a458`), #8 (`ca2c357`) (v0.5.0) · Merged versioning, Worker level boards (Worker deployed) and the v0.5.0 level leaderboards into `main`; live on GitHub Pages with real score submission.
- **2026-11-25** · `codex/eroadtrip-v0.6` · Run A `170ca90`, Run B `2950c66` (fork only, not merged) · v0.6.0 adds easier parking in any free bay, provider badges, dimmed dialogs, full remaining navigation, a one-way Montpellier finale (später ersetzt: Palavas hotel drive and prelude before the same finale), final SoC deductions (später ersetzt: Ziel-SoC-Abzug und Puffer-Poker entfernt, 2026-11-29), and tiered city damage with knock-away cones (+1 stress each), and a €20 charging-stop meal.
- **2026-11-26** · `codex/eroadtrip-v0.6` · Run C `e739d04` (fork only, not merged) · Added the live road-charge skip prompt, reserve check, and undo through the exit.
- **2026-11-26** · `codex/eroadtrip-v0.6` · orchestrator edit `f6fd294` (fork only) · Map toggle renamed to “Alle Ladestationen”, off by default; planned stops stay visible when off.
- **2026-11-26** · `codex/eroadtrip-v0.6` · Level 3 Run A · `7cfa750` · Unlocked Munich–Innsbruck with a Level 3 leaderboard, winter departure and road events, charger queues, and direct arrival results (später ersetzt: Sirmione and its castle finale).
- **2026-11-26** · `codex/eroadtrip-v0.6` · Level 3 Run B · `39103b6` · Added the Zirler Berg and Achenpass climbs (später ersetzt: Fernpass and Jaufenpass), snow chains and checks, and downhill recuperation with brake cooldown.
- **2026-11-26** · `codex/eroadtrip-v0.6` · Level 3 Run D · `015af8d` · Added north-up Munich and Innsbruck city drives with route-specific ramps, winter scenery and traffic, and the hotel parking handoff (später ersetzt: Level 3 retains the Munich drive and arrives in Sirmione).
- **2026-11-26** · `codex/eroadtrip-v0.6` · Level 3 Run C · `82abb4f` · Added the Innsbruck hotel finale (später ersetzt: Sirmione finale) and the Inntal tunnel with section control and closures. Updated the briefing and fork cache revisions and verified all three default routes against the worker score contract.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `b21ad68` · Aachen city rebuild with a shared north-up map, route-specific motorway exits and night parking in the Pontviertel.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `4ea71cd` · Replaced the remaining city grids with Hannover Messe, Köln and Hirtshals maps, including route-specific motorway guidance and the original parking and check-in triggers.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `e130a68` · Removed the Level 1 Köln city drive. The north-up Köln map is kept for the Level 5 start.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `b47c48f` · Added the north-up Montpellier arrival on all Level 2 routes, rear-first parking at the Palavas hotel, and a skippable prelude before the existing beach finale.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `e220286` · Re-read the stage size before every Phaser scale refresh so the canvas follows the driving HUD after scene changes on phones.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `74c9836` · Scheduled Level 2 as a night drive with a morning rest stop and evening arrival (später ersetzt: midday departure, longer hotel night, early-afternoon arrival and early-afternoon lighting). Montpellier’s city drive and both beach scenes now share fixed dry golden-hour lighting (später ersetzt: early-afternoon wash).
- **2026-11-26** · `codex/eroadtrip-v0.6` · `f30acf3` · Documented city world bounds, the phone stage-size refresh, cone stress, the Level 2 night departure, and Arcade v0.3.1.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `1ae937d` · Refreshed city stress on impact (später ersetzt: compact city HUD, stress shown in dialogs), clarified airbag results, kept “H hupen” together, and separated the Aachen and Köln map labels.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `dab304f` · Replaced the Europe basemap with projected Natural Earth data, projected the road and city overlays, and added priority labels and the North Coast 500.

- **2026-11-26** · `codex/eroadtrip-v0.6` · `bd76e26` · Extended Level 3 to Sirmione via three winter corridors, with Alpine lakes, seeded pass hazards, a castle arrival, and a synchronized score target.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `036d0ef` · Cleared preselected charging stops in Level 3 (später ersetzt: authored player suggestions) and retained charged reference plans for the score target.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `036d0ef` · Matched traffic lights to the entry side, added recovery after collision dialogs and traffic jams, and raised the impact thresholds.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `036d0ef` · Replaced the Level 2 night start with a 12:00 departure, a 16-hour hotel night or 14-hour rest-area sleep, early-afternoon arrival, and a 1882-minute score target.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `036d0ef` · Kept the local Autobrennero (three A22 stations) and Neogy (four stations) providers in Level 3. A planning chip now appears only when the level has a charger of that provider, so Level 3 no longer shows an EWE Go chip. A test checks that both local chips have visible stations on every route.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `036d0ef` · Local providers without a tariff and the Tesla pass no longer mix: Tesla pass prices apply only at Tesla stations, and Autobrennero and Neogy charge their own ad-hoc price (0.75 and 0.76 €/kWh). Removed the stale “vorgeschlagene Ladestopps” sentence from the Level 3 briefing.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `3d5f243` · Consumption labels always use one decimal place via `formatConsumption()`.
- **2026-11-26** · `codex/eroadtrip-v0.6` · `c1d1f29` · Added stopped city indicators and traffic-side placement at starts, previews and collision recovery.
- **2026-11-26** · `main` · `2aebc51` · Released v0.6.0 upstream via PR #10 with Arcade v0.4.1; the worker now enforces Level 2 1882 and Level 3 564 target minutes.
- **2026-11-29** · `codex/eroadtrip-ux-quick` · Quick Wins `8c0d63a` / `b2b1972`, docs `d74f43d` / `a1a4359`, Phase 2 A `24ae863`, B `7b1844e`, C `9d2faf1`, D `c456099`, docs follow-up by the orchestrator; pushed to the fork, no PR yet · v0.7.0. Added suggested and saved stops, clearer charging and forecasts, a sticky map and compact controls, Aachen departure grace and contextual winter rules. Added the pixel dealer, trade-in and budget history. The original quote deducted 5% of the purchase price per distinct level completed with that car (später ersetzt: kein Level-Abschlag mehr, 2026-11-29). Added three planning steps, single-tariff advice, a persistent start bar and Puffer-Poker arrival bands (später ersetzt: Ziel-SoC-Abzug und Puffer-Poker entfernt, 2026-11-29). Phase 2 B put per-stage speed in Auto & Abo and used a stage filter dropdown in Stopps (später ersetzt: Etappenliste mit Tempo im Schritt Stopps, 2026-11-29). Added the highway cockpit and foldaway Navi, polished the showroom using five body archetypes with per-model dimensions (später ersetzt: Fahrzeugspezifische Showroom-Geometrie, 2026-11-29), and refined cockpit padding and the mobile trade-in disclosure. Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · `2d61306`, docs follow-up by the orchestrator, pushed to the fork, no PR · Removed arrival SoC scoring and its planner, map and results indicators. Kept arrival SoC and range warnings, and added the Level 1 results preview. Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · `beb65dc` (together with the charger disclosures), pushed to the fork, no PR · Restored the outbound and return stage cards in Stopps with per-stage target speed and planned stops. Card selection drives the charger directory (später ersetzt: aufklappbare Ladepunkte je Etappe, 2026-11-29). Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · `beb65dc`, docs follow-up by the orchestrator, pushed to the fork, no PR · Moved charger directories into stage disclosures, with automatic opening for planned stops or low SoC (später ersetzt: immer eingeklappt, roter Hinweis, 2026-11-29) and manual choices retained through planner renders. Added the mixed Stopps and direct Level 3 Stopps previews. Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · `12d6c19`, docs `20c1705` / `56e29c2` by the orchestrator, pushed to the fork, no PR · Linked the planner status to exact minimum SoC, restored signed forecasts, translated weather labels and added the short Stopps preview. Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · `09cb946`, docs `57e2384` / `fc19e1e` by the orchestrator, pushed to the fork, no PR · Stage charger lists start collapsed and retain manual choices across planner edits. Adding a stop from an open list kept the list open (später ersetzt: schließt nach dem Einplanen, 2026-11-29). The summary shows a red ⚠️ charging warning below the stage reserve (später ersetzt: nur auf Etappen ohne geplanten Stopp, 2026-11-29).
  Opening a list selects the stage and focuses the map. Added the open and planned-stop variants of the mixed preview. Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · `9d73521` · Put dealer specs above the DC curve and finances, added drivetrain, comfort and integrated 10–80% charge times, and removed the level-based trade-in deduction. Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · `9d73521` · Adding a stop from the stage charger list collapses that list and updates the selected stage and map. Removing the stop preserves the list state. Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · `9a95a40`, docs follow-up by the orchestrator, pushed to the fork, no PR · Modelled all nine dealer cars from individual body sections and wheel layouts, added their light signatures and fixed-angle previews, and sped up the pixel raster. The side-view revision fits the panes to the roof frame and uses an eye-level perspective. This catalog included the VW ID.3 Pro S, pre-Juniper Tesla Model Y Long Range, VW ID.7 Tourer Pro S and Porsche Taycan Performance+ (später ersetzt: ID. Polo, Model Y Juniper, ID.7 Tourer GTX and first-generation Taycan Turbo, with new Polo and Juniper bodies and lighting, 2026-11-29). Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · SHA: `efe74b6` · Updated the four catalog variants and the Polo and Juniper dimensions. Added stock condition badges in the dealer and planner and documented the two used-car capacities. Release catalog checked (rule 10).
- **2026-11-29** · `codex/eroadtrip-ux-quick` · SHA: `efe74b6` · Reshaped the ID. Polo hatch and Model Y Juniper crossover and fitted their front and rear lights. Added raster checks for both light signatures and for glazing inside each side profile. Release catalog checked (rule 10).

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clampToIsland,
  dampScalar,
  moveWithSliding,
  projectMoveToCameraYaw,
  resolveCircleVsBox,
  resolveCircleVsCircle,
  shortestAngleDelta,
} from './physics';
import {
  applyStickDelta,
  createKeyboardRamp,
  createVirtualStick,
  getCurvedStickTarget,
  getNormalizedStick,
  isQuickRightClickDrop,
  resolveMovementIntent,
  updateKeyboardRamp,
  updateVirtualStick,
} from './inputLogic';
import * as THREE from 'three';
import { InventorySystem, SlotContainer, transferOrSwapSlots } from './inventory';
import { ITEMS } from './items';
import { CROPS, CROP_IDS } from './crops';
import { stepPlotGrowth, type FarmPlotData } from './farmField';
import { ProgressionSystem } from './progression';
import { TutorialTracker } from './tutorial';
import { deserializeSaveData, serializeSaveData, type RanchSaveData } from './saveSystem';
import { DayNightCycle, formatClock } from './timeCycle';
import { createMaterialLibrary } from './materials';
import {
  computeShadowFrustumHalfExtent,
  disposeUnsharedGeometries,
  freezeStaticHierarchy,
  snapShadowTargetToTexel,
} from './renderOpt';
import { InteractableManager } from './interactables';
import { LandManager } from './landManager';
import { parseDevCommand } from './devConsole';
import { WORLD_CATALOG, WORLD_CATALOG_IDS, resetCatalogLocks, unlockAllCatalogEntries } from './catalog';
import { CONFIG, type Collider } from './config';
import {
  ATTACHMENTS,
  ATTACHMENT_IDS,
  VEHICLES,
  VEHICLE_IDS,
  findSafeVehicleExit,
  stepTrailerHinge,
  stepVehicleKinematics,
  type VehicleKinematicsState,
} from './vehiclePhysics';
import {
  ANIMAL_IDS,
  ANIMALS,
  ANIMAL_STRUCTURES,
  STRUCTURE_IDS,
  checkBreedingEligibility,
  computeAnimalSellPrice,
  computeHerdingDirection,
  computeProductQuality,
  computeSeparationSteering,
  computeVehicleAvoidance,
  detectEnclosedPastures,
  getAnimalAgeStage,
  getQualityProductItemId,
  isFeedItemForAnimal,
  isPointInPolygon,
  stepAnimalNeeds,
  type AnimalStats,
  type FenceSegment2D,
} from './animalLogic';
import {
  ALL_BUILDING_MATERIALS,
  BUILD_CATEGORIES,
  CRAFTING_RECIPES,
  computeDemolishRefund,
  computeLinePlacementSegments,
  computeMaterialChecklist,
  computeSkipCoins,
  computeUpgradeMaterialDiff,
  evaluateStageTransform,
  planCraftMissingMaterials,
  snapWorldPosition,
} from './buildLogic';
import { BUILD_CATALOG, BUILD_CATALOG_IDS, BUILD_CATALOG_LIST, getBuildCatalogByCategory } from './buildCatalog';
import {
  applyQualityPreset,
  createDefaultSettings,
  findKeybindConflicts,
  formatKeyCode,
  recommendQualityFromFps,
  sanitizeSettings,
} from './settings';
import {
  CITY_ROAD_END_Z,
  RANCH_GATE_Z,
  clampToOrganicRanch,
  getCityRoadCenterX,
  getTerrainHeight,
} from './terrain';
import { computeStorybookOutlineColor, PALETTE } from './storybookStyle';

test('sliding collision resolves circle against box wall with skin width and preserves slide', () => {
  const house: Collider = { kind: 'box', id: 'house', x: 0, z: -8, halfW: 3, halfD: 3 };
  const out = { x: 0, z: 0 };
  const hit = moveWithSliding(0, -4.3, 1.4, -1.0, 0.58, [house], 25, out, 0.015);
  assert.equal(hit, true);
  // South face is at z = -5; pushed cleanly to -5 + 0.58 + 0.015 = -4.405 while sliding X -> 1.4
  assert.ok(Math.abs(out.z - -4.405) < 0.01, `expected z ~ -4.405, got ${out.z}`);
  assert.ok(Math.abs(out.x - 1.4) < 0.01, `expected x ~ 1.4, got ${out.x}`);
});

test('rotated box, circle colliders, and starter 46m land clamp prevent leaving boundary', () => {
  const out = { x: 0, z: 0 };
  assert.equal(
    resolveCircleVsCircle(0.8, 0, 0.58, { kind: 'circle', id: 'tree', x: 0, z: 0, radius: 0.7 }, out),
    true
  );
  assert.ok(Math.hypot(out.x, out.z) >= 1.29);

  assert.equal(
    resolveCircleVsBox(0, 0, 0.5, { kind: 'box', id: 'stall', x: 0, z: 0, halfW: 2, halfD: 1, rotationY: Math.PI / 4 }, out),
    true
  );

  assert.equal(clampToIsland(60, 0, 0.58, CONFIG.world.starterPlayableRadius, out, 0.015), true);
  assert.ok(Math.abs(out.x - (CONFIG.world.starterPlayableRadius - 0.58 - 0.015)) < 0.01);
});

test('camera-yaw-only horizontal projection keeps W strictly horizontal along -Z', () => {
  const out = { x: 0, z: 0 };
  projectMoveToCameraYaw(0, -1, 0, out);
  assert.ok(Math.abs(out.x) < 0.0001);
  assert.ok(Math.abs(out.z - -1) < 0.0001);

  // Shortest angle delta wraps cleanly across PI boundary
  const delta = shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1);
  assert.ok(Math.abs(delta - 0.2) < 0.0001);

  // Exponential damping moves smoothly toward target without snapping
  const mid = dampScalar(0, 10, 10, 0.05);
  assert.ok(mid > 2 && mid < 8);
});

test('analog virtual joystick applies deadzone, curve, low-pass smoothing, and quick right-click drop', () => {
  const stick = createVirtualStick();
  stick.active = true;
  stick.pressStartMs = 1000;

  // Tiny movement inside deadzone produces zero curved output and counts as quick drop
  applyStickDelta(stick, 2, -1, 1.0, 68);
  assert.equal(getCurvedStickTarget(stick, 68, 6, 1.45).magnitude, 0);
  assert.equal(isQuickRightClickDrop(stick, 1150, 260, 9), true);

  // Push halfway -> smooth analog curve gives gentle walk speed (< 0.5 due to exponent 1.45)
  applyStickDelta(stick, 35, 0, 1.0, 68);
  const curved = getCurvedStickTarget(stick, 68, 6, 1.45);
  assert.ok(curved.magnitude > 0.25 && curved.magnitude < 0.55);
  assert.equal(isQuickRightClickDrop(stick, 1180, 260, 9), false);

  // Low-pass smoothing updates smoothly rather than jumping instantly to target
  updateVirtualStick(stick, 0.016, 0, 18);
  const smooth = getNormalizedStick(stick);
  assert.ok(smooth.x > 0 && smooth.x < curved.x);
});

test('keyboard input ramps smoothly in and out and normalizes diagonals', () => {
  const ramp = createKeyboardRamp();
  const keys = new Set<string>(['KeyW', 'KeyD']);

  // Single 16ms frame ramps partially rather than jumping instantly to 1.0
  updateKeyboardRamp(ramp, keys, 0.016, 16);
  const mag1 = Math.hypot(ramp.x, ramp.z);
  assert.ok(mag1 > 0.1 && mag1 < 0.5);

  // After several frames, approaches unit diagonal magnitude cleanly
  for (let i = 0; i < 30; i++) updateKeyboardRamp(ramp, keys, 0.016, 16);
  const intent = resolveMovementIntent(keys, createVirtualStick(), ramp);
  assert.equal(intent.source, 'keyboard');
  assert.ok(Math.abs(Math.hypot(intent.x, intent.z) - 1) < 0.01);
  assert.ok(intent.magnitude > 0.98);
});

test('36-slot inventory starter kit, stacking, drag-and-drop swap/merge, and drop preserve state', () => {
  const inv = new InventorySystem(36, 9);
  inv.initStarterLoadout();

  assert.equal(inv.getSlot(0)?.itemId, 'hoe');
  assert.equal(inv.getSlot(1)?.itemId, 'watering_can');
  assert.equal(inv.getSlot(2)?.itemId, 'sickle');
  assert.equal(inv.getSlot(3)?.itemId, 'seed_wheat');
  assert.equal(inv.getSlot(3)?.count, 10);
  assert.equal(inv.getSlot(4)?.itemId, 'axe');
  assert.equal(inv.getSlot(5)?.itemId, 'pickaxe');

  assert.equal(inv.getSlot(6)?.itemId, 'shovel');
  // Stack merging & drag-and-drop transfer between containers
  const chest = new SlotContainer(18);
  inv.addItem('crop_wheat', 4);
  inv.addItem('crop_wheat', 3);
  assert.equal(inv.getSlot(7)?.count, 7);

  // Move crop_wheat stack into chest slot 0
  assert.equal(transferOrSwapSlots(inv, 7, chest, 0), true);
  assert.equal(inv.getSlot(7), null);
  assert.equal(chest.getSlot(0)?.count, 7);

  // Drop 1 seed from selected slot 3
  inv.selectSlot(3);
  const dropped = inv.dropSelectedOne();
  assert.equal(dropped?.itemId, 'seed_wheat');
  assert.equal(dropped?.count, 1);
  assert.equal(inv.getSlot(3)?.count, 9);
});

test('day/night cycle formats 12-hour clock and transitions smoothly between day and night', () => {
  assert.equal(formatClock(8 * 60 + 30), '08:30 AM');
  assert.equal(formatClock(21 * 60 + 5), '09:05 PM');

  const cycle = new DayNightCycle(1, 8 * 60 + 30);
  assert.equal(cycle.getState().isNight, false);
  cycle.advance(9.5 * 600 / 12 + 4.5 * 300 / 12); // 08:30 to sunset, then 22:30
  assert.equal(cycle.getState().isNight, true);
  assert.ok(cycle.getState().lanternGlow > 0.8);
});

test('LandManager starts with 25-unit starter zone only and expands on unlockZone/unlockAll', () => {
  const lm = new LandManager();
  assert.equal(lm.getPlayableRadius(), CONFIG.world.starterPlayableRadius);
  assert.equal(lm.isStarterBarrierActive(), true);
  assert.equal(lm.isZoneUnlocked('starter'), true);
  assert.equal(lm.isZoneUnlocked('meadow_ring'), false);

  lm.unlockZone('meadow_ring');
  assert.equal(lm.getPlayableRadius(), CONFIG.world.meadowPlayableRadius);
  assert.equal(lm.isStarterBarrierActive(), false);

  lm.unlockAll();
  assert.equal(lm.getPlayableRadius(), CONFIG.world.fullPlayableRadius);

  lm.reset();
  assert.equal(lm.getPlayableRadius(), CONFIG.world.starterPlayableRadius);
  assert.equal(lm.isStarterBarrierActive(), true);
});

test('WORLD_CATALOG registers all 20 required locked entries with build functions and prices', () => {
  resetCatalogLocks();
  const required = [
    'barn',
    'chicken_coop',
    'stable',
    'silo',
    'windmill',
    'garage',
    'market_stall',
    'tractor',
    'harvester',
    'truck',
    'pickup',
    'farm_plot',
    'wooden_fence',
    'stone_fence',
    'well',
    'chicken',
    'sheep',
    'cow',
    'horse',
    'pig',
  ];

  for (const id of required) {
    const entry = WORLD_CATALOG[id];
    assert.ok(entry, `missing catalog entry: ${id}`);
    assert.equal(entry.unlocked, false, `entry ${id} should start locked`);
    assert.equal(typeof entry.build, 'function');
    assert.ok(entry.price > 0);
  }

  unlockAllCatalogEntries();
  assert.equal(WORLD_CATALOG.barn.unlocked, true);
  resetCatalogLocks();
  assert.equal(WORLD_CATALOG.barn.unlocked, false);
});

test('dev console command parser handles spawn, aliases, unlock, money, clear, and invalid inputs', () => {
  assert.deepEqual(parseDevCommand('spawn barn', WORLD_CATALOG_IDS), {
    type: 'spawn',
    catalogId: 'barn',
  });
  assert.deepEqual(parseDevCommand('spawn tractor', WORLD_CATALOG_IDS), {
    type: 'spawn',
    catalogId: 'small_tractor',
  });
  assert.deepEqual(parseDevCommand('spawn red barn', WORLD_CATALOG_IDS), {
    type: 'spawn',
    catalogId: 'barn',
  });
  assert.deepEqual(parseDevCommand('unlock', WORLD_CATALOG_IDS), {
    type: 'unlock',
    zoneId: undefined,
  });
  assert.deepEqual(parseDevCommand('money 1000', WORLD_CATALOG_IDS), {
    type: 'money',
    amount: 1000,
  });
  assert.deepEqual(parseDevCommand('clear', WORLD_CATALOG_IDS), { type: 'clear' });
  assert.equal(parseDevCommand('spawn dragon', WORLD_CATALOG_IDS).type, 'error');
});

test('interactable manager selects nearest eligible target in range', () => {
  const mgr = new InteractableManager();
  mgr.register({
    id: 'item-1',
    type: 'item',
    x: 0,
    y: 1,
    z: -2,
    radius: 3.2,
    label: 'Crate',
    actionHint: 'Click to pick up',
    enabled: true,
    onInteract: () => {},
  });
  assert.equal(mgr.findNearest(0, 0, 0, -1)?.id, 'item-1');
  assert.equal(mgr.findNearest(15, 15, 0, -1), null);
});

test('shadow texel snapping quantizes target to shadow-map texel steps and adapts bounds to zoom', () => {
  const step = (28 * 2) / 1024;
  const s1 = snapShadowTargetToTexel(1.234, -3.789, 28, 1024);
  const s2 = snapShadowTargetToTexel(1.234 + step * 0.2, -3.789 + step * 0.2, 28, 1024);
  assert.equal(s1.x, s2.x);
  assert.equal(s1.z, s2.z);
  assert.ok(Math.abs(s1.x / step - Math.round(s1.x / step)) < 1e-6);

  assert.equal(computeShadowFrustumHalfExtent(13.5, 22, 34), 22);
  assert.ok(computeShadowFrustumHalfExtent(24, 22, 34) > 25 && computeShadowFrustumHalfExtent(24, 22, 34) < 28);
  assert.equal(computeShadowFrustumHalfExtent(38, 22, 34), 34);
});

test('MaterialLibrary and WORLD_CATALOG deduplicate materials and geometries across repeated spawns', () => {
  const mats = createMaterialLibrary(4);
  const m1 = mats.getFlatMaterial(0xabcdef, 0.8, 0.1);
  const m2 = mats.getFlatMaterial(0xabcdef, 0.8, 0.1);
  assert.strictEqual(m1, m2);

  // Build every catalog item once to warm cache
  for (const id of WORLD_CATALOG_IDS) {
    WORLD_CATALOG[id].build(mats);
  }
  const disposablesAfterFirstPass = mats.disposables.length;
  const geoCountAfterFirstPass = mats.geo.size;

  // Spawning 10 more chickens, 5 trucks, and 3 barns must allocate ZERO new materials or geometries
  for (let i = 0; i < 10; i++) WORLD_CATALOG.chicken.build(mats);
  for (let i = 0; i < 5; i++) WORLD_CATALOG.truck.build(mats);
  for (let i = 0; i < 3; i++) WORLD_CATALOG.barn.build(mats);

  assert.equal(mats.disposables.length, disposablesAfterFirstPass);
  assert.equal(mats.geo.size, geoCountAfterFirstPass);

  mats.geo.dispose();
  for (const d of mats.disposables) d.dispose();
});

test('freezeStaticHierarchy freezes static nodes while skipping dynamic children and protects shared geometries', () => {
  const mats = createMaterialLibrary(4);
  const mill = WORLD_CATALOG.windmill.build(mats);
  const blades = mill.userData.windmillBlades as THREE.Object3D;
  assert.ok(blades);

  freezeStaticHierarchy(mill, (obj) => obj === blades);
  assert.equal(mill.matrixAutoUpdate, false);
  assert.equal(blades.matrixAutoUpdate, true);

  // Shared geometries must survive disposeUnsharedGeometries when a spawned instance is removed
  const sampleMesh = mill.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh;
  assert.equal(sampleMesh.geometry.userData.shared, true);
  disposeUnsharedGeometries(mill);
  assert.ok(sampleMesh.geometry.getAttribute('position'));

  mats.geo.dispose();
  for (const d of mats.disposables) d.dispose();
});

test('crop growth requires water, runs at half speed at night, auto-waters in rain, and withers when dry too long', () => {
  const base = { id: 'p-1', fieldId: 'starter', row: 0, col: 0, x: 0, z: 0 };
  const plot: FarmPlotData = {
    ...base,
    state: 'seeded',
    cropId: 'wheat',
    stage: 0,
    stageProgressMinutes: 0,
    water: 0,
    dryMinutes: 0,
  };

  // Dry crop does NOT grow
  stepPlotGrowth(plot, 30, false, false);
  assert.equal(plot.stage, 0);
  assert.equal(plot.stageProgressMinutes, 0);
  assert.equal(plot.dryMinutes, 30);

  // Rain auto-waters and allows growth to advance
  stepPlotGrowth(plot, 20, false, true);
  assert.ok(plot.water > 50);
  assert.equal(plot.dryMinutes, 0);
  assert.ok(plot.stageProgressMinutes > 0);

  // Night grows at exactly half speed compared to day
  const dayPlot: FarmPlotData = {
    ...base,
    state: 'growing',
    cropId: 'wheat',
    stage: 1,
    stageProgressMinutes: 0,
    water: 100,
    dryMinutes: 0,
  };
  const nightPlot: FarmPlotData = { ...dayPlot };
  stepPlotGrowth(dayPlot, 20, false, false);
  stepPlotGrowth(nightPlot, 20, true, false);
  assert.ok(Math.abs(dayPlot.stageProgressMinutes - 20) < 0.01);
  assert.ok(Math.abs(nightPlot.stageProgressMinutes - 10) < 0.01);

  // Full growth reaches ready state
  const growing: FarmPlotData = {
    ...base,
    state: 'seeded',
    cropId: 'wheat',
    stage: 0,
    stageProgressMinutes: 0,
    water: 100,
    dryMinutes: 0,
  };
  const res = stepPlotGrowth(growing, CROPS.wheat.stageMinutes * 3 + 5, false, true);
  assert.equal(res.becameReady, true);
  assert.equal(growing.state, 'ready');
  assert.equal(growing.stage, 3);

  // Prolonged drought withers growing crop
  const parched: FarmPlotData = {
    ...base,
    state: 'growing',
    cropId: 'carrot',
    stage: 1,
    stageProgressMinutes: 0,
    water: 0,
    dryMinutes: CONFIG.farming.witherDryMinutes - 5,
  };
  const witherRes = stepPlotGrowth(parched, 10, false, false);
  assert.equal(witherRes.withered, true);
  assert.equal(parched.state, 'withered');
});

test('all 6 crops, ITEMS definitions, and ProgressionSystem level 2-5 unlocks match spec', () => {
  assert.equal(CROP_IDS.length, 6);
  assert.equal(CROPS.strawberry.regrowStage, 2);
  for (const id of CROP_IDS) {
    assert.ok(ITEMS[CROPS[id].seedItemId]);
    assert.ok(ITEMS[CROPS[id].cropItemId]);
  }

  const prog = new ProgressionSystem();
  assert.equal(prog.level, 1);
  assert.equal(prog.isCropUnlocked('wheat'), true);
  assert.equal(prog.isCropUnlocked('carrot'), false);

  // Reach Level 2 -> Carrot & Tomato
  const lv2 = prog.addXp(120);
  assert.equal(lv2.leveledUp, true);
  assert.equal(prog.level, 2);
  assert.equal(prog.isCropUnlocked('carrot'), true);
  assert.equal(prog.isCropUnlocked('tomato'), true);
  assert.equal(prog.isCropUnlocked('corn'), false);

  // Reach Level 5 -> All crops + chicken_coop & barn catalog unlocks
  prog.addXp(2000);
  assert.ok(prog.level >= 5);
  assert.equal(prog.isCropUnlocked('corn'), true);
  assert.equal(prog.isCropUnlocked('strawberry'), true);
  assert.equal(prog.isCropUnlocked('pumpkin'), true);
  const unlockedCatalog = prog.getUnlockedCatalogIds();
  assert.ok(unlockedCatalog.includes('chicken_coop'));
  assert.ok(unlockedCatalog.includes('barn'));
});

test('TutorialTracker advances through all 8 steps and supports dismiss', () => {
  const tut = new TutorialTracker();
  assert.equal(tut.getHudState().stepIndex, 0);
  tut.recordAction('plow');
  assert.equal(tut.getHudState().stepIndex, 2); // plowing auto-completes select_hoe + plow
  tut.recordAction('plant');
  tut.recordAction('water');
  tut.recordAction('crop_ready');
  tut.recordAction('harvest');
  tut.recordAction('ship');
  assert.equal(tut.getHudState().completed, true);

  tut.reset();
  tut.dismiss();
  assert.equal(tut.getHudState().dismissed, true);
});

test('save serialization round-trips coins, level, inventory, plots, and unlocked zones cleanly', () => {
  const save: RanchSaveData = {
    version: 3,
    savedAt: 1700000000000,
    coins: 940,
    level: 3,
    xp: 315,
    totalMinutes: 2 * 1440 + 610,
    playerX: -4.2,
    playerZ: 5.1,
    playerYaw: 1.2,
    waterLevel: 76,
    selectedSlot: 2,
    selectedSeedId: 'carrot',
    inventorySlots: [{ itemId: 'hoe', count: 1 }, null, { itemId: 'seed_carrot', count: 6 }],
    chestSlots: [{ itemId: 'crop_wheat', count: 12 }],
    shippingSlots: [{ itemId: 'crop_carrot', count: 4 }],
    plots: [
      { id: 'starter-0-0', state: 'growing', cropId: 'wheat', stage: 2, stageProgressMinutes: 12, water: 64, dryMinutes: 0 },
    ],
    unlockedZones: ['starter', 'meadow_ring'],
    unlockedCatalogIds: ['chicken_coop'],
    tutorialStep: 5,
    tutorialDismissed: false,
    masterVolume: 0.6,
  };

  const json = serializeSaveData(save);
  const parsed = deserializeSaveData(json);
  assert.ok(parsed);
  assert.equal(parsed.coins, 940);
  assert.equal(parsed.level, 3);
  assert.equal(parsed.inventorySlots[2]?.itemId, 'seed_carrot');
  assert.equal(parsed.plots[0].stage, 2);
  assert.deepEqual(parsed.unlockedZones, ['starter', 'meadow_ring']);
  assert.equal(deserializeSaveData('{"bad":true}'), null);
});

test('Stage 3 dev console commands parse xp, grow, rain, water, nextday, and give accurately', () => {
  assert.deepEqual(parseDevCommand('xp 500', WORLD_CATALOG_IDS), { type: 'xp', amount: 500 });
  assert.deepEqual(parseDevCommand('grow', WORLD_CATALOG_IDS), { type: 'grow' });
  assert.deepEqual(parseDevCommand('rain', WORLD_CATALOG_IDS), { type: 'rain' });
  assert.deepEqual(parseDevCommand('water', WORLD_CATALOG_IDS), { type: 'water' });
  assert.deepEqual(parseDevCommand('nextday', WORLD_CATALOG_IDS), { type: 'nextday' });
  assert.deepEqual(parseDevCommand('give crop_wheat 5', WORLD_CATALOG_IDS), {
    type: 'give',
    itemId: 'crop_wheat',
    count: 5,
  });
});

test('DayNightCycle detects 6:00 AM daily rollover and advances cleanly to next morning', () => {
  const cycle = new DayNightCycle(1, 5 * 60 + 50); // 05:50 AM
  const res = cycle.advance(10); // +25 game minutes -> 06:15 AM
  assert.equal(res.crossedSixAm, true);

  const cycle2 = new DayNightCycle(1, 14 * 60); // 2:00 PM Day 1
  const jumped = cycle2.advanceToNextMorning();
  assert.ok(jumped > 900);
  assert.equal(cycle2.getState().day, 2);
  assert.equal(cycle2.getState().timeText, '06:01 AM');
});

test('Stage 4 vehicle specs, attachments, and WORLD_CATALOG registrations are complete', () => {
  assert.equal(VEHICLE_IDS.length, 7);
  assert.equal(ATTACHMENT_IDS.length, 4);
  for (const vid of VEHICLE_IDS) {
    assert.ok(VEHICLES[vid], `missing vehicle spec ${vid}`);
    assert.ok(WORLD_CATALOG[vid], `vehicle ${vid} missing from WORLD_CATALOG`);
    assert.equal(WORLD_CATALOG[vid].category, 'vehicle');
  }
  for (const attId of ATTACHMENT_IDS) {
    assert.ok(ITEMS[ATTACHMENTS[attId].itemId], `missing item for attachment ${attId}`);
  }
  assert.ok(ITEMS.jerry_can);
});

test('stepVehicleKinematics handles smooth accel, steer-only-when-moving, reverse inversion, fuel sputter, boost, and sliding collision', () => {
  const tractor = VEHICLES.small_tractor;
  const state: VehicleKinematicsState = {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    steerAngle: 0,
    fuel: tractor.fuelTankSize,
    wheelSpinFront: 0,
    wheelSpinRear: 0,
    bodyRoll: 0,
    bodyPitch: 0,
    sputterTimer: 0,
    boosting: false,
  };

  // Stationary steering MUST NOT rotate vehicle
  stepVehicleKinematics(state, tractor, { throttle: 0, steer: 1, handbrake: false, boost: false }, 0.05, [], 25);
  assert.equal(state.yaw, 0);

  // Forward throttle accelerates smoothly and drains fuel
  for (let i = 0; i < 20; i++) {
    stepVehicleKinematics(state, tractor, { throttle: 1, steer: 0.8, handbrake: false, boost: false }, 0.05, [], 25);
  }
  assert.ok(state.speed > 4, `expected forward speed > 4, got ${state.speed}`);
  assert.ok(state.yaw < -0.1, `expected right steer to turn yaw negative, got ${state.yaw}`);
  assert.ok(state.fuel < tractor.fuelTankSize, 'expected fuel to drain while driving');

  // Empty fuel causes sputter & slows vehicle to stop
  state.fuel = 0;
  let sputtered = false;
  for (let i = 0; i < 40; i++) {
    const r = stepVehicleKinematics(state, tractor, { throttle: 1, steer: 0, handbrake: false, boost: false }, 0.05, [], 25);
    if (r.outOfFuelSputter) sputtered = true;
  }
  assert.equal(sputtered, true);
  assert.ok(state.speed < 0.5);

  // Horse cart uses zero fuel and drives cleanly
  const cart = VEHICLES.horse_cart;
  const cartState: VehicleKinematicsState = { ...state, x: 0, z: 0, yaw: 0, speed: 0, fuel: 0 };
  for (let i = 0; i < 15; i++) {
    stepVehicleKinematics(cartState, cart, { throttle: 1, steer: 0, handbrake: false, boost: false }, 0.05, [], 25);
  }
  assert.ok(cartState.speed > 3);

  // Quad bike boost exceeds standard maxSpeed
  const quad = VEHICLES.quad_bike;
  const quadState: VehicleKinematicsState = { ...state, x: 0, z: 0, yaw: 0, speed: quad.maxSpeed, fuel: quad.fuelTankSize };
  for (let i = 0; i < 20; i++) {
    stepVehicleKinematics(quadState, quad, { throttle: 1, steer: 0, handbrake: false, boost: true }, 0.05, [], 50);
  }
  assert.ok(quadState.speed > quad.maxSpeed * 1.15);
  assert.equal(quadState.boosting, true);
});

test('stepTrailerHinge follows tractor hitch and findSafeVehicleExit avoids blocked door wall', () => {
  const trailer = { x: 0, z: -4.15, yaw: 0, wheelSpin: 0 };
  stepTrailerHinge(1.2, 2.0, 0.35, -1.9, 2.15, trailer, 0.05);
  assert.ok(trailer.z > -4.15);
  assert.ok(Math.abs(trailer.yaw) > 0.01);

  // Wall directly on the preferred left door side (x = -1.9) forces safe exit to opposite side
  const wall: Collider = { kind: 'box', id: 'wall-left', x: -2.0, z: 0, halfW: 0.7, halfD: 3.0 };
  const safe = findSafeVehicleExit(0, 0, 0, { x: -1.9, y: 0, z: 0 }, 0.58, [wall], 25);
  assert.ok(safe.x > 1.0, `expected exit on clear right side (x > 1), got (${safe.x}, ${safe.z})`);
});

test('Stage 4 dev console commands and v4 save serialization round-trip vehicles & garage', () => {
  assert.deepEqual(parseDevCommand('spawn truck', WORLD_CATALOG_IDS), { type: 'spawn', catalogId: 'farm_truck' });
  assert.deepEqual(parseDevCommand('spawn combine', WORLD_CATALOG_IDS), { type: 'spawn', catalogId: 'combine_harvester' });
  assert.deepEqual(parseDevCommand('fuel full', WORLD_CATALOG_IDS), { type: 'fuel_full' });
  assert.deepEqual(parseDevCommand('unlockvehicles', WORLD_CATALOG_IDS), { type: 'unlockvehicles' });

  const saveV4: RanchSaveData = {
    version: 4,
    savedAt: 1700000100000,
    coins: 2500,
    level: 4,
    xp: 650,
    totalMinutes: 900,
    playerX: 1,
    playerZ: 2,
    playerYaw: 0,
    waterLevel: 100,
    selectedSlot: 0,
    selectedSeedId: 'wheat',
    inventorySlots: [{ itemId: 'jerry_can', count: 2 }],
    chestSlots: [],
    shippingSlots: [],
    plots: [],
    unlockedZones: ['starter'],
    unlockedCatalogIds: ['small_tractor'],
    tutorialStep: 0,
    tutorialDismissed: true,
    masterVolume: 0.75,
    garageBuilt: true,
    allVehiclesUnlocked: true,
    vehicles: [
      {
        instanceId: 'veh-small_tractor-1',
        vehicleId: 'small_tractor',
        x: -11.4,
        z: -9.5,
        yaw: 0.1,
        fuel: 42.5,
        headlightsOn: true,
        attachmentId: 'plow',
        attachmentLowered: true,
        sprayerWater: 200,
        combineTank: {},
        cargoSlots: [],
        trailerCargoSlots: [],
      },
    ],
  };

  const parsed = deserializeSaveData(serializeSaveData(saveV4));
  assert.ok(parsed);
  assert.equal(parsed.garageBuilt, true);
  assert.equal(parsed.allVehiclesUnlocked, true);
  assert.equal(parsed.vehicles?.length, 1);
  assert.equal(parsed.vehicles?.[0].attachmentId, 'plow');
  assert.equal(parsed.vehicles?.[0].fuel, 42.5);
});

test('Stage 5 animal specs, structures, items, and WORLD_CATALOG parity are complete and deduplicate geometry', () => {
  assert.equal(ANIMAL_IDS.length, 6);
  assert.equal(STRUCTURE_IDS.length, 11);

  for (const species of ANIMAL_IDS) {
    assert.ok(ANIMALS[species], `missing animal spec ${species}`);
    assert.ok(WORLD_CATALOG[species], `animal ${species} missing from WORLD_CATALOG`);
    assert.equal(WORLD_CATALOG[species].category, 'animal');
  }
  for (const structId of STRUCTURE_IDS) {
    assert.ok(ANIMAL_STRUCTURES[structId], `missing structure spec ${structId}`);
    assert.ok(WORLD_CATALOG[structId], `structure ${structId} missing from WORLD_CATALOG`);
  }

  // Verify Stage 5 tools, feeds, medicine, and quality products exist in ITEMS
  const stage5Items = [
    'shears',
    'milking_bucket',
    'feed_bucket',
    'hay',
    'grain',
    'chicken_feed',
    'veg_scraps',
    'water_bucket',
    'animal_medicine',
    'egg_normal',
    'egg_good',
    'egg_excellent',
    'wool_normal',
    'wool_good',
    'wool_excellent',
    'milk_normal',
    'milk_good',
    'milk_excellent',
    'truffle_normal',
    'truffle_good',
    'truffle_excellent',
    'cheese',
    'bacon',
  ] as const;
  for (const id of stage5Items) {
    assert.ok(ITEMS[id], `missing Stage 5 item ${id}`);
  }

  // Repeated spawns of all 6 animals and shelters reuse shared materials & geometries
  const mats = createMaterialLibrary(4);
  for (const species of ANIMAL_IDS) WORLD_CATALOG[species].build(mats);
  for (const structId of STRUCTURE_IDS) WORLD_CATALOG[structId].build(mats);
  const matsCount = mats.disposables.length;
  const geoCount = mats.geo.size;

  for (let i = 0; i < 4; i++) {
    WORLD_CATALOG.cow.build(mats);
    WORLD_CATALOG.sheep.build(mats);
    WORLD_CATALOG.dog.build(mats);
    WORLD_CATALOG.chicken_coop.build(mats);
    WORLD_CATALOG.fence_gate.build(mats);
  }
  assert.equal(mats.disposables.length, matsCount);
  assert.equal(mats.geo.size, geoCount);
  mats.geo.dispose();
  for (const d of mats.disposables) d.dispose();
});

test('Stage 5 animal needs, sickness, growth stages, product quality, feed matching, and sell pricing', () => {
  const cow = ANIMALS.cow;
  assert.equal(getAnimalAgeStage(0, cow), 'baby');
  assert.equal(getAnimalAgeStage(4, cow), 'young');
  assert.equal(getAnimalAgeStage(9, cow), 'adult');

  assert.equal(isFeedItemForAnimal('hay', 'cow'), true);
  assert.equal(isFeedItemForAnimal('chicken_feed', 'cow'), false);
  assert.equal(isFeedItemForAnimal('chicken_feed', 'chicken'), true);

  assert.equal(computeProductQuality(95, 95), 'excellent');
  assert.equal(computeProductQuality(65, 70), 'good');
  assert.equal(computeProductQuality(30, 40), 'normal');
  assert.equal(getQualityProductItemId('milk', 'excellent'), 'milk_excellent');
  assert.equal(getQualityProductItemId('wool', 'good'), 'wool_good');

  const adultHigh = computeAnimalSellPrice(cow, 'adult', 100, 100);
  const babyLow = computeAnimalSellPrice(cow, 'baby', 50, 40);
  assert.ok(adultHigh > babyLow);

  const stats: AnimalStats = {
    hunger: 30,
    thirst: 30,
    happiness: 20,
    health: 100,
    sick: false,
    cleanliness: 30,
  };
  const tick = stepAnimalNeeds(stats, cow, 120, {
    hasSpace: true,
    shelteredAtNight: false,
    isNight: true,
    sickRoll: 0.001,
  });
  assert.equal(tick.becameHungry, true);
  assert.equal(tick.becameThirsty, true);
  assert.equal(tick.becameSick, true);
  assert.equal(stats.sick, true);
  assert.ok(stats.hunger < 25 && stats.thirst < 25);
});

test('Stage 5 breeding eligibility enforces species, adult age, happiness, capacity, and cooldown', () => {
  const happyStats: AnimalStats = {
    hunger: 85,
    thirst: 85,
    happiness: 85,
    health: 100,
    sick: false,
    cleanliness: 90,
  };
  const a = { species: 'sheep' as const, ageStage: 'adult' as const, stats: happyStats, x: 0, z: 0, breedingCooldownDays: 0 };
  const b = { species: 'sheep' as const, ageStage: 'adult' as const, stats: happyStats, x: 2, z: 1, breedingCooldownDays: 0 };

  assert.equal(checkBreedingEligibility(a, b, 2, 8), true);
  assert.equal(checkBreedingEligibility(a, b, 8, 8), false); // full capacity
  assert.equal(checkBreedingEligibility(a, { ...b, ageStage: 'baby' }, 2, 8), false);
  assert.equal(checkBreedingEligibility(a, { ...b, breedingCooldownDays: 2 }, 2, 8), false);
  assert.equal(checkBreedingEligibility(a, { ...b, species: 'cow' }, 2, 8), false);
});

test('Stage 5 closed fence loop pasture detection, open gate detection, and steering behaviors', () => {
  // 4-segment closed square pasture (2.9m per segment, centered at (0,0))
  const closedSquare: FenceSegment2D[] = [
    { id: 'f1', x: 0, z: -1.45, rotationY: 0, length: 2.9 },
    { id: 'f2', x: 1.45, z: 0, rotationY: Math.PI / 2, length: 2.9 },
    { id: 'f3', x: 0, z: 1.45, rotationY: 0, length: 2.9, isGate: true, gateOpen: false },
    { id: 'f4', x: -1.45, z: 0, rotationY: Math.PI / 2, length: 2.9 },
  ];
  const pastures = detectEnclosedPastures(closedSquare, 0.8);
  assert.equal(pastures.length, 1);
  assert.equal(pastures[0].hasOpenGate, false);
  assert.equal(isPointInPolygon(0, 0, pastures[0].polygon), true);
  assert.equal(isPointInPolygon(10, 10, pastures[0].polygon), false);

  // Opening the gate flags hasOpenGate = true
  const openGateSquare = closedSquare.map((s) => (s.isGate ? { ...s, gateOpen: true } : s));
  const pasturesOpen = detectEnclosedPastures(openGateSquare, 0.8);
  assert.equal(pasturesOpen.length, 1);
  assert.equal(pasturesOpen[0].hasOpenGate, true);

  // Removing one wall breaks the loop -> 0 enclosed pastures
  assert.equal(detectEnclosedPastures(closedSquare.slice(0, 3), 0.8).length, 0);

  // Separation steering pushes overlapping animals apart
  const sepOut = { x: 0, z: 0 };
  computeSeparationSteering(0, 0, 0.7, [{ x: 0.4, z: 0, radius: 0.7 }], sepOut);
  assert.ok(sepOut.x < -0.2);

  // Herding pushes animal away from player when within range
  const herd = computeHerdingDirection(2, 0, 0, 0, 4.6);
  assert.equal(herd.active, true);
  assert.ok(herd.dx > 0.9);

  // Vehicle avoidance steers animal sideways out of oncoming tractor path
  const dodge = computeVehicleAvoidance(0.1, 3.0, [{ x: 0, z: 0, yaw: 0, speed: 6, radius: 1.4 }]);
  assert.equal(dodge.active, true);
  assert.ok(Math.abs(dodge.dx) > 0.4);
});

test('Stage 5 dev console commands and v5 save serialization round-trip animals & structures cleanly', () => {
  assert.deepEqual(parseDevCommand('spawn cow', WORLD_CATALOG_IDS), { type: 'spawn', catalogId: 'cow' });
  assert.deepEqual(parseDevCommand('spawn dog', WORLD_CATALOG_IDS), { type: 'spawn', catalogId: 'dog' });
  assert.deepEqual(parseDevCommand('spawn pigpen', WORLD_CATALOG_IDS), { type: 'spawn', catalogId: 'pig_pen' });
  assert.deepEqual(parseDevCommand('spawn gate', WORLD_CATALOG_IDS), { type: 'spawn', catalogId: 'fence_gate' });
  assert.deepEqual(parseDevCommand('hungry', WORLD_CATALOG_IDS), { type: 'hungry' });
  assert.deepEqual(parseDevCommand('feedall', WORLD_CATALOG_IDS), { type: 'feedall' });
  assert.deepEqual(parseDevCommand('unlockanimals', WORLD_CATALOG_IDS), { type: 'unlockanimals' });

  const saveV5: RanchSaveData = {
    version: 5,
    savedAt: 1700000200000,
    coins: 4200,
    level: 6,
    xp: 1200,
    totalMinutes: 1440 * 3 + 540,
    playerX: -2,
    playerZ: 4,
    playerYaw: 0.5,
    waterLevel: 90,
    selectedSlot: 0,
    selectedSeedId: 'wheat',
    inventorySlots: [{ itemId: 'shears', count: 1 }, { itemId: 'milk_excellent', count: 3 }],
    chestSlots: [],
    shippingSlots: [],
    plots: [],
    unlockedZones: ['starter', 'meadow_ring'],
    unlockedCatalogIds: ['chicken_coop', 'cow'],
    tutorialStep: 8,
    tutorialDismissed: true,
    masterVolume: 0.8,
    firstAnimalGiftGiven: true,
    allAnimalsUnlocked: true,
    animals: [
      {
        instanceId: 'animal-cow-1',
        species: 'cow',
        name: 'Hilda',
        variant: 0,
        x: 6.5,
        z: -4.2,
        yaw: 1.1,
        ageDays: 9,
        stats: { hunger: 82, thirst: 78, happiness: 92, health: 100, sick: false, cleanliness: 88 },
        homeArea: { x: 6, z: -4, radius: 6, shelterId: 'struct-barn-1', enclosed: true },
        dogStaying: false,
        woolProgress: 1,
        productTimerMinutes: 120,
        milkReady: true,
        breedingCooldownDays: 0,
        fertilizedEggDays: 0,
      },
    ],
    structures: [
      {
        instanceId: 'struct-barn-1',
        type: 'barn',
        x: 6,
        z: -4,
        rotationY: 0,
        fillLevel: 0,
        gateOpen: false,
      },
      {
        instanceId: 'struct-trough-1',
        type: 'feeding_trough',
        x: 4,
        z: -2,
        rotationY: 0.26,
        fillLevel: 0.75,
        gateOpen: false,
      },
    ],
  };

  const parsed = deserializeSaveData(serializeSaveData(saveV5));
  assert.ok(parsed);
  assert.equal(parsed.version, 7);
  assert.equal(parsed.firstAnimalGiftGiven, true);
  assert.equal(parsed.allAnimalsUnlocked, true);
  assert.equal(parsed.animals?.length, 1);
  assert.equal(parsed.animals?.[0].name, 'Hilda');
  assert.equal(parsed.structures?.length, 2);
  assert.equal(parsed.structures?.[1].fillLevel, 0.75);
});

test('Stage 6 build catalog defines all 69 pieces across 6 categories, materials, and staged 3D meshes', () => {
  assert.equal(BUILD_CATEGORIES.length, 6);
  assert.equal(ALL_BUILDING_MATERIALS.length, 14);
  assert.equal(BUILD_CATALOG_LIST.length, 69);

  // All 14 building materials + axe & pickaxe exist in ITEMS
  for (const matId of ALL_BUILDING_MATERIALS) {
    assert.ok(ITEMS[matId], `missing building material item ${matId}`);
  }
  assert.ok(ITEMS.axe);
  assert.ok(ITEMS.pickaxe);

  // Every category has items and every item has valid material requirements and WORLD_CATALOG entry
  for (const cat of BUILD_CATEGORIES) {
    const items = getBuildCatalogByCategory(cat.id);
    assert.ok(items.length >= 5, `expected >= 5 items in category ${cat.id}, got ${items.length}`);
  }

  for (const item of BUILD_CATALOG_LIST) {
    assert.ok(WORLD_CATALOG[item.worldCatalogId], `BUILD_CATALOG item ${item.id} (${item.worldCatalogId}) missing from WORLD_CATALOG`);
    assert.ok(item.materials.length > 0, `item ${item.id} has no materials`);
    for (const m of item.materials) {
      assert.ok(ITEMS[m.itemId], `unknown material ${m.itemId} in ${item.id}`);
    }
    if (item.upgradeTo) {
      assert.ok(BUILD_CATALOG[item.upgradeTo], `invalid upgradeTo ${item.upgradeTo} on ${item.id}`);
    }
  }

  // Build every staged mesh twice and confirm zero new shared geometries on second pass
  const mats = createMaterialLibrary(4);
  for (const id of BUILD_CATALOG_IDS) {
    const group = BUILD_CATALOG[id].build(mats);
    let meshCount = 0;
    const seenStages = new Set<number>();
    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        meshCount++;
        if (typeof child.userData.buildStage === 'number') {
          seenStages.add(child.userData.buildStage);
        }
      }
    });
    assert.ok(meshCount > 0, `expected meshes for ${id}`);
    assert.ok(seenStages.size >= 1, `expected staged parts for ${id}`);
  }
  const geoAfterFirst = mats.geo.size;
  for (const id of ['small_cabin', 'barn', 'paved_road', 'river_cobbles', 'twin_slabs', 'road_corner', 'wooden_fence', 'windmill', 'well']) {
    BUILD_CATALOG[id].build(mats);
  }
  assert.equal(mats.geo.size, geoAfterFirst);
  mats.geo.dispose();
  for (const d of mats.disposables) d.dispose();
});

test('Stage 6 buildLogic handles grid snap, checklists, upgrade diffs, demolish refunds, craft-missing, line drawing, and stage anim', () => {
  assert.deepEqual(snapWorldPosition(3.4, -2.6, 'normal'), { x: 3, z: -3 });
  assert.deepEqual(snapWorldPosition(3.4, -2.6, 'fine'), { x: 3.5, z: -2.5 });
  assert.deepEqual(snapWorldPosition(3.42, -2.61, 'free'), { x: 3.42, z: -2.61 });

  // Material checklist
  const check = computeMaterialChecklist(
    [
      { itemId: 'wood_plank', count: 10 },
      { itemId: 'nails', count: 5 },
    ],
    { wood_plank: 12, nails: 2 }
  );
  assert.equal(check.canAfford, false);
  assert.equal(check.missingCount, 3);
  assert.equal(check.items[0].ok, true);
  assert.equal(check.items[1].ok, false);
  assert.ok(check.totalCoinValue > 0);

  // Upgrade diff only charges the delta
  const diff = computeUpgradeMaterialDiff(
    [
      { itemId: 'wood_plank', count: 10 },
      { itemId: 'nails', count: 4 },
    ],
    [
      { itemId: 'wood_plank', count: 24 },
      { itemId: 'nails', count: 4 },
      { itemId: 'brick', count: 8 },
    ]
  );
  assert.deepEqual(diff, [
    { itemId: 'wood_plank', count: 14 },
    { itemId: 'brick', count: 8 },
  ]);

  // Demolish refund returns 65% floored
  const refund = computeDemolishRefund([{ itemId: 'wood_plank', count: 10 }], 0.65);
  assert.deepEqual(refund, [{ itemId: 'wood_plank', count: 6 }]);
  assert.ok(computeSkipCoins(20) >= 15);
  assert.equal(computeSkipCoins(0), 0);

  // Recursive craft-missing planner crafts logs -> wood_plank -> roof_shingles automatically
  assert.ok(CRAFTING_RECIPES.length >= 6);
  const plan = planCraftMissingMaterials(
    [{ itemId: 'roof_shingles', count: 4 }],
    { log: 2, nails: 2 }
  );
  assert.equal(plan.canCraftAny, true);
  assert.ok(plan.steps.some((s) => s.outputItem === 'wood_plank'));
  assert.ok(plan.steps.some((s) => s.outputItem === 'roof_shingles' && s.outputTotal >= 4));

  // Line placement: L-turn road inserts an automatic road_corner at the bend
  const roadTurn = computeLinePlacementSegments(0, 0, 8, 8, 4, 'road', 'paved_road');
  assert.ok(roadTurn.some((p) => p.buildId === 'road_corner'));
  assert.ok(roadTurn.length >= 4);

  // Line placement: fence chain spans end-to-end
  const fenceLine = computeLinePlacementSegments(0, 0, 9, 0, 3, 'fence', 'wood_fence');
  assert.equal(fenceLine.length, 3);

  // Stage animation transforms start hidden and finish near unit scale
  const hidden = evaluateStageTransform(0, 'rise');
  assert.equal(hidden.visible, false);
  const done = evaluateStageTransform(1, 'drop');
  assert.equal(done.visible, true);
  assert.ok(Math.abs(done.scaleY - 1) < 0.05);
  assert.ok(Math.abs(done.offsetY) < 0.01);
});

test('Stage 6 dev commands and v6 save serialization round-trip built structures cleanly', () => {
  assert.deepEqual(parseDevCommand('build barn', WORLD_CATALOG_IDS), {
    type: 'build',
    buildId: 'barn',
  });
  assert.deepEqual(parseDevCommand('build cabin', WORLD_CATALOG_IDS), {
    type: 'build',
    buildId: 'small_cabin',
  });
  assert.deepEqual(parseDevCommand('materials', WORLD_CATALOG_IDS), { type: 'materials' });
  assert.deepEqual(parseDevCommand('instantbuild', WORLD_CATALOG_IDS), { type: 'instantbuild' });
  assert.deepEqual(parseDevCommand('unlockbuild', WORLD_CATALOG_IDS), { type: 'unlockbuild' });

  const saveV6: RanchSaveData = {
    version: 6,
    savedAt: 1700000300000,
    coins: 6500,
    level: 5,
    xp: 900,
    totalMinutes: 1440 * 4 + 600,
    playerX: 0,
    playerZ: 5,
    playerYaw: 0,
    waterLevel: 100,
    selectedSlot: 0,
    selectedSeedId: 'wheat',
    inventorySlots: [{ itemId: 'axe', count: 1 }, { itemId: 'wood_plank', count: 25 }],
    chestSlots: [],
    shippingSlots: [],
    plots: [],
    unlockedZones: ['starter', 'meadow_ring'],
    unlockedCatalogIds: ['barn'],
    tutorialStep: 8,
    tutorialDismissed: true,
    masterVolume: 0.75,
    allBuildUnlocked: true,
    instantBuild: false,
    builtSites: [
      {
        instanceId: 'build-small_cabin-1',
        buildId: 'small_cabin',
        x: 8,
        z: -6,
        rotationY: Math.PI / 2,
        status: 'complete',
        progress: 1,
        workerCount: 2,
        wallColor: 0xd9c7a6,
        roofColor: 0x3b5870,
        gateOpen: false,
        level: 1,
        conditionPct: 100,
      },
    ],
  };

  const parsed = deserializeSaveData(serializeSaveData(saveV6));
  assert.ok(parsed);
  assert.equal(parsed.version, 7);
  assert.equal(parsed.gateOpen, false);
  assert.equal(parsed.allBuildUnlocked, true);
  assert.equal(parsed.instantBuild, false);
  assert.equal(parsed.builtSites?.length, 1);
  assert.equal(parsed.builtSites?.[0].buildId, 'small_cabin');
  assert.equal(parsed.builtSites?.[0].wallColor, 0xd9c7a6);
});

test('Stage 7 settings default to free cursor, apply presets, detect keybind conflicts, and sanitize values', () => {
  const def = createDefaultSettings();
  assert.equal(def.controls.mouseDragJoystick, false);
  assert.equal(def.controls.pointerLock, false);
  assert.equal(def.controls.clickAndHoldMove, false);

  const high = applyQualityPreset(def, 'high');
  assert.equal(high.graphics.qualityPreset, 'high');
  assert.equal(high.graphics.shadowQuality, 'high');
  assert.equal(high.graphics.drawDistance, 280);

  const low = applyQualityPreset(def, 'low');
  assert.equal(low.graphics.paperGrain, false);
  assert.equal(low.graphics.treeSway, false);

  assert.equal(recommendQualityFromFps(60), 'high');
  assert.equal(recommendQualityFromFps(40), 'medium');
  assert.equal(recommendQualityFromFps(22), 'low');

  const dup = { ...def.controls.keybinds, inventory: 'KeyB' };
  const conflicts = findKeybindConflicts(dup);
  assert.ok(conflicts.buildMenu?.includes('inventory'));
  assert.ok(conflicts.inventory?.includes('buildMenu'));
  assert.equal(formatKeyCode('ShiftLeft'), 'Shift');
  assert.equal(formatKeyCode('KeyE'), 'E');

  const clamped = sanitizeSettings({
    controls: { joystickSensitivity: 99, cameraFollowSmoothness: -5 },
    graphics: { outlineStrength: 4.5, drawDistance: 999 },
    audio: { masterVolume: -2 },
  });
  assert.equal(clamped.controls.joystickSensitivity, 2.0);
  assert.equal(clamped.controls.cameraFollowSmoothness, 3);
  assert.equal(clamped.graphics.outlineStrength, 1);
  assert.equal(clamped.graphics.drawDistance, 280);
  assert.equal(clamped.audio.masterVolume, 0);
});

test('Stage 7 organic rolling valley keeps homestead & city road flat, rises into hills, and gates the south road', () => {
  assert.equal(getTerrainHeight(0, 0), 0);
  assert.equal(getTerrainHeight(getCityRoadCenterX(60), 60), 0);
  assert.ok(getTerrainHeight(150, 0) > 4, 'expected distant foothills to rise above y = 4');

  const out = { x: 0, z: 0 };
  // Closed gate stops walking south past the gate threshold
  const blocked = clampToOrganicRanch(0, RANCH_GATE_Z + 5, 0.58, CONFIG.world.starterPlayableRadius, false, out);
  assert.equal(blocked, true);
  assert.ok(out.z <= RANCH_GATE_Z, `expected closed gate clamp z <= ${RANCH_GATE_Z}, got ${out.z}`);

  // Open gate allows walking smoothly down the curving city road
  const roadZ = 68;
  const roadX = getCityRoadCenterX(roadZ);
  const allowed = clampToOrganicRanch(roadX, roadZ, 0.58, CONFIG.world.starterPlayableRadius, true, out);
  assert.equal(allowed, false);
  assert.ok(Math.abs(out.x - roadX) < 0.01 && Math.abs(out.z - roadZ) < 0.01);

  // Road ends cleanly at the "To the city" barrier
  const endClamped = clampToOrganicRanch(getCityRoadCenterX(CITY_ROAD_END_Z), CITY_ROAD_END_Z + 5, 0.58, CONFIG.world.starterPlayableRadius, true, out);
  assert.equal(endClamped, true);
  assert.ok(out.z < CITY_ROAD_END_Z);
});

test('Stage 7 storybook outline tint stays warm darker brown rather than harsh pure black', () => {
  const leafOutline = computeStorybookOutlineColor(PALETTE.leafBright);
  const creamOutline = computeStorybookOutlineColor(PALETTE.plasterCream);
  assert.ok(leafOutline.r > 0.05 && creamOutline.r > creamOutline.b);
  assert.ok(creamOutline.getHex() !== 0x000000);
});






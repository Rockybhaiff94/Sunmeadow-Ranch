/**
 * Central tunable configuration & shared types for Sunmeadow Ranch (Stage 3: Core Farming Loop).
 * Preserves Stage 2 smooth camera/player sync, analog joystick, articulated character,
 * LandManager, and WORLD_CATALOG while adding farming, crops, inventory, economy, weather & saving.
 */

export const HOUSE_SCALE = 1.05;

import type { GameSettings } from './settings';

export const CONFIG = {
  world: {
    islandRadius: 112,
    starterPlayableRadius: 46,
    meadowPlayableRadius: 72,
    fullPlayableRadius: 98,
    terrainSize: 420,
    waterRadius: 280,
  },
  farming: {
    plotSize: 2.0,
    plotSpacing: 2.18,
    starterFieldX: -7.2,
    starterFieldZ: 4.5,
    starterFieldCols: 3,
    starterFieldRows: 3,
    plotInteractReach: 2.75,
    maxWaterCan: 100,
    waterPerPour: 12,
    plotWaterAdd: 70,
    witherDryMinutes: 420, // 7 game hours dry without water before withering
    dayRolloverHour: 6, // 06:00 AM daily shipping payout
    landExpansionPrice: 800,
  },
  weather: {
    rainWaterRatePerGameMin: 4.5,
  },
  ambientLife: {
    beesCount: 10,
    butterfliesCount: 6,
    firefliesCount: 16,
    petalsPerBlossomTree: 4,
    leavesPerSheddingTree: 2,
    scaleBySetting: {
      off: 0,
      low: 0.65,
      normal: 1.0,
    },
    beeBuzzHearRadius: 11.5,
  },
  camera: {
    fov: 58,
    overheadFov: 44,
    tiltDeg: 56,
    minOverheadTiltDeg: 40,
    maxOverheadTiltDeg: 80,
    defaultDistance: 24,
    minDistance: 13.5,
    maxDistance: 38,
    thirdPersonDefaultDistance: 5.2,
    thirdPersonMinDistance: 3.6,
    thirdPersonMaxDistance: 7.2,
    thirdPersonHeight: 2.35,
    thirdPersonShoulderOffset: 0.52,
    thirdPersonMinPitchDeg: 6,
    thirdPersonMaxPitchDeg: 55,
    firstPersonEyeHeight: 1.56,
    firstPersonMaxPitchDeg: 85,
    transitionDurationSec: 0.6,
    keyOrbitSpeedRad: 1.85,
    mouseOrbitSensitivity: 0.0055,
    orbitDamping: 11.0,
    zoomStep: 2.2,
    followDamping: 7.5,
    zoomDamping: 9.0,
    lookAheadFactor: 0.22,
    lookAheadDamping: 5.0,
    titleOrbitRadius: 28,
    titleOrbitHeight: 16.5,
    titleOrbitSpeed: 0.085,
  },
  digging: {
    chunkSize: 16,
    cellSize: 0.4,
    maxDepth: 12,
    depthStepMeters: 0.155,
    pondRequiredDepth: 2,
    digReach: 3.6,
    grassRegrowDays: 4,
    reedGrowSeconds: 30,
  },
  forestry: {
    interactReach: 3.8,
    regrowIntervalSeconds: 75,
    maxOuterRegrownTrees: 18,
    fallDurationSec: 1.35,
  },
  player: {
    spawnX: 0,
    spawnZ: 2.5,
    radius: 0.58,
    collisionSkinWidth: 0.015,
    walkSpeed: 5.8,
    runSpeed: 11.6,
    acceleration: 13.0,
    deceleration: 11.5,
    turnDamping: 11.5,
    limbResetDamping: 11.0,
    hopDuration: 0.42,
    hopHeight: 0.95,
    toolUseDuration: 0.48,
    interactReach: 3.1,
    autoPickupRadius: 1.35,
    dropDistance: 1.4,
  },
  joystick: {
    sensitivity: 0.95,
    maxRadius: 68,
    deadzone: 6,
    responseExponent: 1.45,
    lowPassDamping: 18.0,
    decayRate: 2.4,
    dropMaxDurationMs: 260,
    dropMaxDragPx: 9,
  },
  controls: {
    clickAndHoldMove: false,
    clickMoveStopRadius: 0.55,
  },
  input: {
    keyboardRampDamping: 16.0,
    longPressFSeconds: 0.6,
    maxDeltaSeconds: 0.05,
  },
  building: {
    defaultGridSnap: 1.0,
    fineGridSnap: 0.5,
    chestMaterialRadius: 22.0,
    defaultRefundPct: 0.65,
    moveFee: 35,
    skipCoinsPerSecond: 6,
    soloWorkMultiplier: 1.35,
    playerHelpBonus: 0.85,
    workerTiers: [
      { count: 0, label: 'Solo (DIY)', fee: 0, speedMultiplier: 0 },
      { count: 1, label: '1 Builder', fee: 45, speedMultiplier: 1.0 },
      { count: 2, label: '2 Builders', fee: 95, speedMultiplier: 1.75 },
      { count: 3, label: '3 Builders', fee: 160, speedMultiplier: 2.55 },
    ],
    wallSwatches: [
      { name: 'Warm Timber', hex: 0xc58d52, css: '#c58d52' },
      { name: 'Barn Red', hex: 0xb63529, css: '#b63529' },
      { name: 'Cream Plaster', hex: 0xe9ddc4, css: '#e9ddc4' },
      { name: 'Sage Green', hex: 0x6f9668, css: '#6f9668' },
      { name: 'Sky Blue', hex: 0x5c8ab5, css: '#5c8ab5' },
      { name: 'Slate Stone', hex: 0x878d94, css: '#878d94' },
    ],
    roofSwatches: [
      { name: 'Terracotta', hex: 0xb85838, css: '#b85838' },
      { name: 'Dark Cedar', hex: 0x4f3526, css: '#4f3526' },
      { name: 'Charcoal Slate', hex: 0x3b414a, css: '#3b414a' },
      { name: 'Forest Shingle', hex: 0x365b3c, css: '#365b3c' },
      { name: 'Galvanized Steel', hex: 0x7c8a96, css: '#7c8a96' },
      { name: 'Honey Thatch', hex: 0xc99c47, css: '#c99c47' },
    ],
  },
  dayNight: {
    startDay: 1,
    startMinutes: 8 * 60 + 30, // 08:30 AM cheerful morning start
    minutesPerRealSecond: 1.2,
  },
  npc: {
    walkSpeed: 1.75,
    turnDamping: 7.0,
    minPauseSec: 2.0,
    maxPauseSec: 5.5,
    interactRadius: 3.3,
  },
  economy: {
    startingCoins: 500,
    hotbarSlots: 9,
    backpackSlots: 27,
    totalInventorySlots: 36,
    chestSlots: 18,
    shippingSlots: 18,
  },
  vehicles: {
    enterRadius: 3.6,
    boardDuration: 0.4,
    exitHoldSeconds: 0.6,
    drivingZoomOffset: 5.5,
    speedZoomFactor: 0.38,
    drivingLookAhead: 0.42,
    fuelPricePerLiter: 1.5,
    jerryCanPrice: 95,
    jerryCanLiters: 40,
    garagePrice: 750,
    garageUnlockLevel: 2,
  },
  animals: {
    hoverInspectRadius: 4.2,
    interactRadius: 3.1,
    petHappinessBoost: 16,
    herdHoldRadius: 4.8,
    medicinePrice: 65,
    maxFeedItems: 5,
    soundCooldownMinSec: 5.5,
    soundCooldownMaxSec: 12.0,
    soundMaxHearDistance: 16.0,
  },
  rendering: {
    shadowMapSize: 1024,
    shadowBounds: 32,
    shadowNear: 8,
    shadowFar: 120,
    fogNear: 78,
    fogFar: 225,
    toneMappingExposure: 1.0,
  },
} as const;

export type GameMode = 'title' | 'playing' | 'paused';

export type ActiveModal =
  | 'farm_jobs'
  | null
  | 'inventory'
  | 'chest'
  | 'shop'
  | 'shipping'
  | 'summary'
  | 'land_buy'
  | 'land_map'
  | 'model_viewer'
  | 'cottage'
  | 'dealer'
  | 'trailer'
  | 'animals'
  | 'ranch_book'
  | 'rename_animal'
  | 'building_supply'
  | 'crafting'
  | 'settings';

export type BuildGridMode = 'normal' | 'fine' | 'free';
export type BuildToolMode = 'none' | 'select' | 'place' | 'demolish' | 'move' | 'rotate' | 'paint' | 'dig';

export type CropId = 'wheat' | 'carrot' | 'tomato' | 'corn' | 'strawberry' | 'pumpkin';

export type ItemId =
  | 'hoe'
  | 'watering_can'
  | 'sickle'
  | 'axe'
  | 'steel_axe'
  | 'chainsaw'
  | 'pickaxe'
  | 'shovel'
  | 'shears'
  | 'milking_bucket'
  | 'feed_bucket'
  | 'seed_wheat'
  | 'seed_carrot'
  | 'seed_tomato'
  | 'seed_corn'
  | 'seed_strawberry'
  | 'seed_pumpkin'
  | 'crop_wheat'
  | 'crop_carrot'
  | 'crop_tomato'
  | 'crop_corn'
  | 'crop_strawberry'
  | 'crop_pumpkin'
  | 'hay'
  | 'grain'
  | 'chicken_feed'
  | 'veg_scraps'
  | 'water_bucket'
  | 'animal_medicine'
  | 'egg_normal'
  | 'egg_good'
  | 'egg_excellent'
  | 'wool_normal'
  | 'wool_good'
  | 'wool_excellent'
  | 'milk_normal'
  | 'milk_good'
  | 'milk_excellent'
  | 'truffle_normal'
  | 'truffle_good'
  | 'truffle_excellent'
  | 'cheese'
  | 'bacon'
  | 'crate'
  | 'bucket'
  | 'jerry_can'
  | 'attachment_plow'
  | 'attachment_seeder'
  | 'attachment_sprayer'
  | 'attachment_trailer'
  // Stage 6 building materials
  | 'log'
  | 'wood_plank'
  | 'stone'
  | 'gravel'
  | 'sand'
  | 'brick'
  | 'cement'
  | 'asphalt'
  | 'nails'
  | 'glass'
  | 'roof_shingles'
  | 'iron_bar'
  | 'rope'
  | 'paint'
  // Stage 8 digging, forestry & rare finds
  | 'soil'
  | 'clay'
  | 'branch'
  | 'resin'
  | 'birds_nest'
  | 'old_bottle'
  | 'fossil'
  | 'worms'
  | 'tree_sapling';

export type ItemCategory =
  | 'tool'
  | 'seed'
  | 'crop'
  | 'resource'
  | 'material'
  | 'product'
  | 'attachment'
  | 'fuel'
  | 'feed'
  | 'medicine';

/** Legacy alias preserved for compatibility */
export type ItemKind = ItemId;

export type ToolAnimStyle = 'swing' | 'pour' | 'scatter' | 'slash' | 'dig' | 'chainsaw';

export type CatalogCategory =
  | 'building'
  | 'vehicle'
  | 'animal'
  | 'npc'
  | 'crop'
  | 'decoration'
  | 'machine';

export interface ItemDefinition {
  id: ItemId;
  name: string;
  type: ItemCategory;
  stackSize: number;
  sellPrice: number;
  buyPrice?: number;
  icon: ItemId;
  description: string;
  cropId?: CropId;
}

export interface ItemStack {
  itemId: ItemId;
  count: number;
}

export type PlotState = 'grass' | 'plowed' | 'seeded' | 'growing' | 'ready' | 'withered';

export interface CircleCollider {
  kind: 'circle';
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  kind: 'box';
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotationY?: number;
}

export type Collider = CircleCollider | BoxCollider;

export interface InteractableEntry {
  id: string;
  type:
    | 'npc'
    | 'item'
    | 'vehicle'
    | 'plot'
    | 'structure'
    | 'animal'
    | 'sign'
    | 'water'
    | 'chest'
    | 'shipping'
    | 'shop'
    | 'dealer'
    | 'fuel'
    | 'garage'
    | 'trailer'
    | 'animal_market'
    | 'trough'
    | 'gate'
    | 'building_supply'
    | 'sawmill'
    | 'stonecutter'
    | 'construction_site'
    | 'resource_node'
    | 'ranch_gate'
    | 'forest_tree';
  x: number;
  y: number;
  z: number;
  radius: number;
  label: string;
  actionHint: string;
  priority?: number;
  enabled: boolean;
  onInteract: () => void;
}

export interface ScreenAnchor {
  x: number;
  y: number;
  visible: boolean;
}

export interface WorldPromptState {
  id: string;
  label: string;
  actionHint: string;
  type: InteractableEntry['type'];
  screen: ScreenAnchor;
}

export interface PlotHoverHud {
  plotId: string;
  state: PlotState;
  cropName: string | null;
  growthPct: number; // 0..100
  waterPct: number; // 0..100
  isWet: boolean;
  isReady: boolean;
  isWithered: boolean;
  screen: ScreenAnchor;
}

export interface FloatingTextHud {
  id: number;
  text: string;
  color: string;
  x: number;
  y: number;
  opacity: number;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'action' | 'vehicle' | 'unlock';
}

export interface UnlockBanner {
  id: number;
  title: string;
  subtitle: string;
}

export interface ShippingSaleEntry {
  itemId: ItemId;
  name: string;
  count: number;
  unitPrice: number;
  totalPrice: number;
}

export interface DailySummaryState {
  day: number;
  entries: ShippingSaleEntry[];
  totalEarned: number;
}

export interface TutorialHudState {
  stepIndex: number;
  totalSteps: number;
  text: string;
  completed: boolean;
  dismissed: boolean;
}

export interface DebugMetrics {
  fps: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerSpeed: number;
  cameraX: number;
  cameraY: number;
  cameraZ: number;
  stickX: number;
  stickY: number;
  playableRadius: number;
  spawnedCount: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  shadowBounds: number;
}

export interface HudSnapshot {
  mode: GameMode;
  activeModal: ActiveModal;
  roomHint?: string;
  counterGoods?:{id:ItemId,name:string,price:number}[];
  indoorView?:'overhead'|'first_person'|'third_person';
  garageOptions?:{name:string,repair:number,wheels:boolean};
  animalStore?:'pets'|'livestock';
  crew?: {id:import('./farmHands').FarmJob,duty:import('./farmHands').Duty,status:string,selected:boolean}[];
  farmJobs: import('./farmHands').FarmJob[];
  coins: number;
  coinDelta: number;
  coinDeltaSeq: number;
  day: number;
  timeText: string;
  isNight: boolean;
  isRaining: boolean;
  dayFraction: number;
  level: number;
  xp: number;
  xpForNextLevel: number;
  xpProgress: number; // 0..1
  unlockedCrops: CropId[];
  waterLevel: number;
  maxWaterLevel: number;
  slots: (ItemStack | null)[]; // 36 slots (0..8 hotbar, 9..35 backpack)
  chestSlots: (ItemStack | null)[]; // 18 slots
  shippingSlots: (ItemStack | null)[]; // 18 slots
  selectedSlot: number; // 0..8
  selectedSeedId: CropId;
  pointerLocked: boolean;
  muted: boolean;
  masterVolume: number; // 0..1
  showHelp: boolean;
  showDebug: boolean;
  consoleOpen: boolean;
  consoleLog: string[];
  debug: DebugMetrics;
  stickX: number;
  stickY: number;
  stickActive: boolean;
  holdFProgress: number;
  activePrompt: WorldPromptState | null;
  plotHover: PlotHoverHud | null;
  floatingTexts: FloatingTextHud[];
  toast: ToastMessage | null;
  unlockBanner: UnlockBanner | null;
  dailySummary: DailySummaryState | null;
  tutorial: TutorialHudState;
  landExpansionPrice: number;
  landExpanded: boolean;
  hasSavedGame: boolean;
  playerX: number;
  playerZ: number;
  // Stage 4: Vehicles, Attachments, Dealer & Garage HUD state
  driving: DrivingHudState | null;
  nearbyVehiclePrompt: WorldPromptState | null;
  ownedVehicles: OwnedVehicleHudSummary[];
  allVehiclesUnlocked: boolean;
  garageBuilt: boolean;
  trailerModalTitle: string;
  trailerSlots: (ItemStack | null)[];
  // Stage 5: Farm Animals, Buildings, Placement, Ranch Book & Notification Feed
  animals: AnimalHudSummary[];
  hoveredAnimal: HoveredAnimalHud | null;
  placement: PlacementHudState | null;
  notifications: NotificationFeedItem[];
  trackedAnimalArrow: TrackArrowHud | null;
  shelterCounts: Record<string, number>;
  shelterCapacities: Record<string, number>;
  allAnimalsUnlocked: boolean;
  activeRenameAnimalId: string | null;
  activeRenameAnimalName: string;
  activeRenameAnimalIsDog: boolean;
  activeRenameAnimalStaying: boolean;
  // Stage 6: Build Menu, Construction Sites, Materials & Tools
  buildMenuOpen: boolean;
  buildToolMode: BuildToolMode;
  sprintCharge: number;
  sprintExhausted: boolean;
  buildGridMode: BuildGridMode;
  buildWorkerTier: number; // 0..3
  buildPaintWallColor: number;
  buildPaintRoofColor: number;
  buildPlacement: BuildPlacementHudState | null;
  activeConstructionSites: ConstructionSiteHud[];
  selectedBuildingInfo: BuildingInfoHud | null;
  availableMaterials: Record<string, number>; // itemId -> inventory + nearby chests count
  allBuildUnlocked: boolean;
  instantBuild: boolean;
  craftingStationKind: 'sawmill' | 'stonecutter' | 'all';
  // Stage 7: Storybook Art, Settings, Forest Gate & Villager Nameplates
  settings: GameSettings;
  gateOpen: boolean;
  npcLabels: NpcLabelHud[];
  activeQualityPreset: 'low' | 'medium' | 'high';
  // Stage 8: 3 Camera Views, Real Night Lantern, 3x3 Land Plots, Digging, Forestry & Model Viewer
  cameraMode: 'overhead' | 'third_person' | 'first_person';
  cameraViewLabel: string | null;
  lanternOn: boolean;
  nightPhaseLabel: string;
  atmosphere?:string;
  outlook?:string;
  moonPhaseName: string;
  currentLandPlot: LandPlotHudSummary | null;
  landPlots: LandPlotHudSummary[];
  treeHealthBar: TreeHealthHud | null;
  digIndicator: DigIndicatorHud | null;
  chainsawFuelPct: number;
  isTouchDevice: boolean;
}

export interface LandPlotHudSummary {
  id: string;
  row: number;
  col: number;
  name: string;
  status: 'locked' | 'for_sale' | 'owned';
  tier: 1 | 2 | 3 | 4;
  tierLabel: string;
  tierName: string;
  price: number;
  upgradePrice: number;
  unlockLevel: number;
  bonuses: string;
}

export interface TreeHealthHud {
  name: string;
  hp: number;
  maxHp: number;
  species: string;
}

export interface DigIndicatorHud {
  canDig: boolean;
  reason: string | null;
  depth: number;
}

export interface NpcLabelHud {
  id: string;
  name: string;
  role: string;
  screen: ScreenAnchor;
}

export interface BuildPlacementHudState {
  buildId: string;
  name: string;
  category: string;
  valid: boolean;
  reason: string | null;
  rotationDeg: number;
  gridMode: BuildGridMode;
  canResize?: boolean;
  blended?: boolean;
  pathSize?: {width:number; depth:number};
  isLineMode: boolean;
  lineStarted: boolean;
  linePieceCount: number;
  lineTotalMaterials: { itemId: ItemId; name: string; need: number; have: number }[];
  workerFee: number;
  cashCost: number;
  isMoving: boolean;
  scaling?: boolean;
  pinned?: boolean;
  pathLevel?: number;
  plannedPaths?: number;
  isChainShift: boolean;
  aiming: boolean;
}

export interface ConstructionSiteHud {
  instanceId: string;
  buildId: string;
  name: string;
  status: 'constructing' | 'demolishing';
  progressPct: number; // 0..100
  stageIndex: number;
  stageCount: number;
  stageLabel: string;
  workerCount: number;
  skipCostCoins: number;
  playerNear: boolean;
  screen: ScreenAnchor;
}

export interface BuildingInfoHud {
  instanceId: string;
  buildId: string;
  name: string;
  category: string;
  level: number;
  capacityLabel: string;
  conditionPct: number;
  status: 'constructing' | 'complete' | 'demolishing';
  progressPct: number;
  stageLabel: string;
  workerCount: number;
  skipCostCoins: number;
  supportsPaint: boolean;
  wallColor: number;
  roofColor: number;
  canDemolish: boolean;
  salvage?: number;
  upgradeCost?: number;
  refundSummary: { itemId: ItemId; name: string; count: number }[];
  upgradeToId: string | null;
  upgradeToName: string | null;
  upgradeDiff: { itemId: ItemId; name: string; need: number; have: number }[];
  canUpgrade: boolean;
  upgradeReason: string | null;
  moveFee: number;
}

export interface AnimalHudSummary {
  instanceId: string;
  species: 'chicken' | 'sheep' | 'cow' | 'pig' | 'horse' | 'dog' | 'goat' | 'duck';
  speciesName: string;
  name: string;
  ageStage: 'baby' | 'young' | 'adult';
  ageDays: number;
  hunger: number;
  thirst: number;
  happiness: number;
  health: number;
  maxHealth: number;
  sick: boolean;
  unenclosed: boolean;
  stateLabel: string;
  sellPrice: number;
  dogStaying: boolean;
}

export interface HoveredAnimalHud {
  instanceId: string;
  species: 'chicken' | 'sheep' | 'cow' | 'pig' | 'horse' | 'dog' | 'goat' | 'duck';
  speciesName: string;
  name: string;
  ageStage: 'baby' | 'young' | 'adult';
  hunger: number;
  thirst: number;
  happiness: number;
  health: number;
  maxHealth: number;
  sick: boolean;
  unenclosed: boolean;
  stateLabel: string;
  milkReady: boolean;
  woolPct: number;
  dogStaying: boolean;
  screen: ScreenAnchor;
}

export interface PlacementHudState {
  isMoving?: boolean;
  type: string;
  name: string;
  price: number;
  valid: boolean;
  reason: string | null;
  rotationDeg: number;
}

export interface NotificationFeedItem {
  id: number;
  text: string;
  tone: 'info' | 'happy' | 'warn' | 'product';
}

export interface TrackArrowHud {
  animalId: string;
  animalName: string;
  speciesName: string;
  distanceMeters: number;
  screenX: number;
  screenY: number;
  angleDeg: number;
}

export interface DrivingHudState {
  instanceId: string;
  vehicleId: string;
  name: string;
  speedKmh: number;
  maxSpeedKmh: number;
  speedSigned: number;
  gear: 'P' | 'N' | 'D' | 'R';
  boosting: boolean;
  allowsBoost: boolean;
  isHorseDrawn: boolean;
  fuel: number;
  maxFuel: number;
  fuelPct: number;
  headlightsOn: boolean;
  attachmentId: string | null;
  attachmentName: string | null;
  attachmentLowered: boolean;
  canAttach: boolean;
  sprayerWaterPct: number | null;
  seederSeedCount: number | null;
  seederCropName: string | null;
  combineTankCount: number;
  combineTankCapacity: number;
  canUnloadCombine: boolean;
  parkedInGarage: boolean;
  cargoCount: number;
  cargoCapacity: number;
  screen: ScreenAnchor;
}

export interface OwnedVehicleHudSummary {
  instanceId: string;
  vehicleId: string;
  name: string;
  fuelPct: number;
  isHorseDrawn: boolean;
  parkedInGarage: boolean;
  sellPrice: number;
  attachmentName: string | null;
}

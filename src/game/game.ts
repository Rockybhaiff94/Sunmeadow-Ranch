import {climate} from './climate'
import {morning} from './voices';
import { RanchBirds } from './birds';
import {layerAt,depthLabel} from './soilLayers';
import {SceneInk} from './sceneInk';
import {inActivity,isVisiting,temporaryActivity,setRanchSyncHandler,reportActivityMilestone,type RanchSyncPatch} from '../activity';
import { SprintMeter } from './sprint';
import {buildPrice,salvageCash,upgradePrice} from './buildPrices';
import { SelectionOutline, pickEditable } from './selection';
import {Frontier} from './frontier';
import {CITY_BUILDINGS,CITY_STOP} from './city';
import {WORLD_REGIONS,POI,biome,fresh,RANCH_STOP,type Point,type Marker} from './regions';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CONFIG,
  type ActiveModal,
  type AnimalHudSummary,
  type BuildGridMode,
  type BuildingInfoHud,
  type BuildPlacementHudState,
  type BuildToolMode,
  type Collider,
  type ConstructionSiteHud,
  type CropId,
  type DailySummaryState,
  type DrivingHudState,
  type FloatingTextHud,
  type GameMode,
  type HoveredAnimalHud,
  type HudSnapshot,
  type InteractableEntry,
  type ItemId,
  type NotificationFeedItem,
  type NpcLabelHud,
  type OwnedVehicleHudSummary,
  type PlacementHudState,
  type PlotHoverHud,
  type ScreenAnchor,
  type ShippingSaleEntry,
  type ToastMessage,
  type TrackArrowHud,
  type UnlockBanner,
  type WorldPromptState,
} from './config';
import { createMaterialLibrary, type MaterialLibrary } from './materials';
import { RanchWorld, type GroundItemEntity, type SpawnedWorldObject } from './world';
import { PlayerController } from './player';
import { CottageRoom } from './cottage';
import { NpcAgent, type NpcSpec } from './npc';
import { InputManager } from './input';
import {
  DEFAULT_SETTINGS,
  applyQualityPreset,
  getShadowMapSizeForQuality,
  loadSettings,
  recommendQualityFromFps,
  sanitizeSettings,
  saveSettings,
  formatKeyCode,
  type GameSettings,
  type ModelQuality,
  type QualityPreset,
} from './settings';
import { setGlobalOutlineStrength, syncOutlineFog } from './storybookStyle';
import {
  InventorySystem,
  SlotContainer,
  applyBagCommand, type BagCommand,
  type ContainerKind,
} from './inventory';
import { ITEMS, getForestryToolForItem, isSeedItem } from './items';
import { CROPS } from './crops';
import { FarmFieldManager, getPlotGrowthPercent } from './farmField';
import { FARM_JOBS, FarmHand, type FarmJob } from './farmHands';
import { Footpaths } from './footpaths';
import { WeatherSystem } from './weather';
import { ProgressionSystem, XP_REWARDS } from './progression';
import { TutorialTracker } from './tutorial';
import {
  clearSaveInStorage,
  hasSavedGameInStorage,
  readSaveFromStorage,
  writeSaveToStorage,
  type RanchSaveData,
} from './saveSystem';
import { InteractableManager } from './interactables';
import { DayNightCycle } from './timeCycle';
import { AudioEngine } from './audio';
import { ParticlePool } from './particles';
import { LAND_PLOT_BY_ID, LandManager, type LandPlotId, type LandZoneId } from './landManager';
import { CameraController } from './cameraController';
import { getTerrainHeight } from './terrain';
import { blocked, water, road } from './regions';
import { snapWorldPosition } from './buildLogic';
import type { DigCheckResult, DigValidationContext } from './digTerrain';
import {
  WORLD_CATALOG,
  WORLD_CATALOG_IDS,
  resetCatalogLocks,
  unlockAllCatalogEntries,
} from './catalog';
import { parseDevCommand } from './devConsole';
import { clampToIsland, dampScalar, moveWithSliding, projectMoveToCameraYaw } from './physics';
import {
  computeShadowFrustumHalfExtent,
  disposeUnsharedGeometries,
  snapShadowTargetToTexel,
} from './renderOpt';
import {
  ATTACHMENTS,
  VEHICLES,
  findSafeVehicleExit,
  getAttachmentIdFromItem,
  type AttachmentId,
  type VehicleId,
} from './vehiclePhysics';
import { Vehicle, VehicleManager } from './vehicles';
import {
  ANIMALS,
  ANIMAL_STRUCTURES,
  type AnimalId,
  type StructureTypeId,
  computeProductQuality,
  getFeedRestoreAmount,
  getQualityProductItemId,
  isFeedItemForAnimal,
  isFoodItemForTrough,
  isPointInPolygon,
} from './animalLogic';
import { Animal, AnimalManager, type AnimalUpdateContext } from './animals';
import { StructureManager } from './ranchStructures';
import {
  BUILD_CATALOG,
  BUILD_CATALOG_LIST,
  isBuildItemUnlocked,
} from './buildCatalog';
import {
  ALL_BUILDING_MATERIALS,
  BUILDING_SUPPLY_STOCK,
  CRAFTING_RECIPES,
  ROAD_STAGE_LABELS,
  STAGE_LABELS,
  computeDemolishRefund,
  computeMaterialChecklist,
  computeSkipCoins,
  computeUpgradeMaterialDiff,
  planCraftMissingMaterials,
  scaleMaterials,
  type MaterialRequirement,
} from './buildLogic';
import {
  ConstructionManager,
  type BuiltSite,
  type PlacementContext,
} from './construction';

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

interface FloatingWorldText {
  id: number;
  text: string;
  color: string;
  wx: number;
  wy: number;
  wz: number;
  age: number;
  life: number;
}

/**
 * Main RanchGame Engine (Stage 3: Core Farming Loop).
 * Strictly preserves Stage 2 single-clamped-dt update order:
 *   Input -> Player (once) -> World / Farm / Weather -> Camera (once)
 * while adding plowing, planting, watering, 6 multi-stage crops, rain weather,
 * 36-slot inventory + chest + shipping box, seed shop, XP/levels, land purchase & saving.
 */
export class RanchGame {
  private lastCrowDay=-1;
  private shopCall=2;
  private readonly container: HTMLElement;
  private readonly onHudChange: (snapshot: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly moonFill=new THREE.AmbientLight(0xffffff,0);
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fog: THREE.Fog;
  private readonly envRT: THREE.WebGLRenderTarget | null;

  private readonly mats: MaterialLibrary;
  private regionTint=new THREE.Color();
  readonly frontier:Frontier;
  travel=fresh();
  get mapFocus(){return this.drivingVehicle??this.player}
  get mapYaw(){return this.cameraController.yaw}
  get fleet(){return this.vehicleManager.vehicles}
  changeMap(values:Partial<typeof this.travel>){
    Object.assign(this.travel,values);if(this.mode!=='title')this.saveGame(true);this.emitHud()
  }
  private jump(p:Point){
    if(this.boarding)return
    if(this.drivingVehicle)this.forceExitDrivingVehicle()
    this.player.restoreStandingFromVehicle(p.x,p.z,0)
    this.snapCameraToPlayer();this.emitHud()
  }
  private syncServices(){
    const enabled=this.travel.legacy
    for(const name of ['static-vehicle-props','static-animal-market','legacy-supply']){
      const g=this.world.group.getObjectByName(name);if(g)g.visible=enabled
    }
    for(const id of ['fuel-pump','vehicle-dealer','animal-market','building-supply']){
      this.interactables.setEnabled('prop-'+id,enabled)
      const col=this.world.colliders.find(c=>c.id==='col-'+id)
      if(col){const saved=col as typeof col & {legacyX?:number};saved.legacyX??=col.x;col.x=enabled?saved.legacyX:10000}
    }
  }
  private readonly world: RanchWorld;
  private readonly fields: FarmFieldManager;
  private readonly hands: FarmHand[];
  private readonly trails: Footpaths;
  private readonly weather: WeatherSystem;
  private readonly player: PlayerController;
  private cottage?: CottageRoom;
  private readonly particles: ParticlePool;
  private readonly input: InputManager;
  private readonly inventory: InventorySystem;
  private readonly chest: SlotContainer;
  private readonly shippingBox: SlotContainer;
  private readonly interactables: InteractableManager;
  private readonly dayNight: DayNightCycle;
  private readonly landManager: LandManager;
  private readonly progression: ProgressionSystem;
  private readonly tutorial: TutorialTracker;
  private readonly audio: AudioEngine;
  private readonly birds=new RanchBirds();
  private readonly vehicleManager: VehicleManager;
  private readonly animalManager: AnimalManager;
  private readonly structureManager: StructureManager;
  private readonly construction: ConstructionManager;
  private readonly npcs: NpcAgent[] = [];

  private settings: GameSettings = loadSettings();
  private autoQualitySamples: number[] = [];
  private autoQualityDone = false;
  private activeShadowMapSize: number = CONFIG.rendering.shadowMapSize;

  private mode: GameMode = 'title';
  private activeModal: ActiveModal = null;
  private coins: number = CONFIG.economy.startingCoins;
  private coinDelta = 0;
  private coinDeltaSeq = 0;
  private waterLevel: number = CONFIG.farming.maxWaterCan;
  private showHelp = false;
  private showDebug = false;
  private consoleOpen = false;
  private consoleLog: string[] = [
    'Dev console ready. Try: materials | unlockbuild | instantbuild | build barn | build small_cabin | money 5000',
  ];

  // Stage 4: Active driving, smooth 0.4s boarding, vehicle cargo modal & dealer unlocks
  private drivingVehicle: Vehicle | null = null;
  private boarding: {
    vehicle: Vehicle;
    startX: number;
    startY: number;
    startZ: number;
    elapsed: number;
    duration: number;
  } | null = null;
  private activeCargoVehicle: Vehicle | null = null;
  private activeCargoKind: 'bed' | 'trailer' = 'trailer';
  private allVehiclesUnlocked = false;
  private workSoundCooldown = 0;

  // Stage 5: Animals, shelters, placement mode, notifications & tracking
  private firstAnimalGiftGiven = false;
  private allAnimalsUnlocked = false;
  private activeRenameAnimalId: string | null = null;
  private trackedAnimalId: string | null = null;
  private trackedAnimalTimer = 0;
  private notificationSeq = 0;
  private notifications: (NotificationFeedItem & { timer: number })[] = [];

  // Stage 6: Build Menu, Construction Sites, Materials & Tools
  private buildMenuOpen = false;
  private buildToolMode: BuildToolMode = 'none';
  private buildWorkerTier = 1;
  private buildPaintWallColor = 0xc58d52;
  private buildPaintRoofColor = 0x8f2d28;
  private readonly ink: SceneInk;
  private readonly selectionOutline = new SelectionOutline();

  private editableItems() {
    return [...this.construction.sites,...this.structureManager.structures,
      ...Array.from(this.world.placeables.values()).filter(item=>item.visible),
      ...this.plotTargets()];
  }

  private pointedItem(items = this.editableItems()) {
    if (this.input.pointerLocked || (this.cameraController.mode === 'first_person' && !this.isAnyBuildModeActive())) this._rayNdc.set(0,0);
    else this._rayNdc.set(this.input.pointerNdcX,this.input.pointerNdcY);
    this._raycaster.setFromCamera(this._rayNdc,this.camera);
    return pickEditable(items,this._raycaster);
  }

  private plotTargets() {
    return this.fields.plots.map(({data,root})=>({
      instanceId:data.id,mesh:root,x:data.x,z:data.z,rotationY:root.rotation.y,
      spec:{size:{width:2.12,depth:2.12,height:.2}}
    }));
  }

  private selectionTarget() {
    if (this.mode !== 'playing' || this.activeModal || this.drivingVehicle || this.buildMenuOpen ||
        this.consoleOpen || this.construction.activeBuildId || this.structureManager.activePlacement || this.buildToolMode==='dig' || this.buildToolMode==='none') return null;
    const items = this.editableItems();
    if(this.selectedBuildingId)return items.find(s=>s.instanceId===this.selectedBuildingId)??null;
    return this.pointedItem(items);
  }

  private selectedBuildingId: string | null = null;
  private allBuildUnlocked = false;
  private instantBuild = false;
  private craftingStationKind: 'sawmill' | 'stonecutter' | 'all' = 'all';
  private soloWorkSfxTimer = 0;
  private lastBuildPlacementHud: BuildPlacementHudState | null = null;
  private elapsedSimSec = 0;

  // Stage 8: CameraController, Handheld Lantern, Forestry, Digging & Land Plots
  private readonly cameraController: CameraController;
  private lanternOn = false;
  private readonly flashlight = new THREE.SpotLight(0xffefc8, 68, 17, 0.46, 0.68, 1.6);
  private chainsawFuel = 100;
  private pendingPenDigKey: string | null = null;
  private lastDigCheck: DigCheckResult | null = null;
  private treeHarvesterCooldown = 0;
  private readonly _lanternWorldPos = new THREE.Vector3();

  // Camera state (kept for shadow bounds & compatibility)
  private targetZoom: number = CONFIG.camera.defaultDistance;
  private currentZoom: number = CONFIG.camera.defaultDistance;
  private camFollowX: number = CONFIG.player.spawnX;
  private camFollowZ: number = CONFIG.player.spawnZ;
  private camLookAheadX = 0;
  private camLookAheadZ = 0;
  private titleOrbitAngle = 0.72;

  private toastSeq = 0;
  private activeToast: (ToastMessage & { timer: number }) | null = null;
  private unlockBannerSeq = 0;
  private activeUnlockBanner: (UnlockBanner & { timer: number }) | null = null;
  private dailySummary: DailySummaryState | null = null;

  private floatingTextSeq = 0;
  private readonly floatingTexts: FloatingWorldText[] = [];

  private frameId = 0;
  private disposed = false;
  private lastTickMs = 0;
  private shadowFrameMs = -Infinity;
  private hudEmitAccum = 0;
  private autoSaveAccum = 0;
  private smoothedFps = 60;
  private activeShadowBounds: number = CONFIG.rendering.shadowBounds;
  private lastDrawCalls = 0;
  private lastTriangles = 0;
  private lastGeometries = 0;

  // Pre-allocated scratch helpers (zero per-frame heap allocations)
  private readonly _projVec = new THREE.Vector3();
  private readonly sprint = new SprintMeter();
  private readonly _moveDir = { x: 0, z: 0 };
  private readonly _dropOut = { x: 0, z: 0 };
  private readonly _spawnPos = { x: 0, z: 0 };
  private readonly _snappedShadow = { x: 0, z: 0 };
  private readonly _colliderScratch: Collider[] = [];
  private readonly _vehVecA = new THREE.Vector3();
  private readonly _vehVecB = new THREE.Vector3();
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _rayNdc = new THREE.Vector2();
  private readonly _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly _rayHit = new THREE.Vector3();
  private readonly _plotCenterScratch: { x: number; z: number }[] = [];
  private readonly _vehicleAvoidScratch: { x: number; z: number; yaw: number; speed: number; radius: number }[] = [];
  private readonly _troughCtxScratch: AnimalUpdateContext['troughs'][number][] = [];
  private readonly _shelterCtxScratch: AnimalUpdateContext['shelters'][number][] = [];

  constructor(container: HTMLElement, onHudChange: (snapshot: HudSnapshot) => void, autostart = false) {
    this.container = container;
    this.onHudChange = onHudChange;
    this.isSoftwareGl = detectSoftwareWebGL();

    // 1. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.ink = new SceneInk(this.renderer);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = CONFIG.rendering.toneMappingExposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 0.75 : Math.min(window.devicePixelRatio, inActivity() ? 1 : 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    if(inActivity()) this.renderer.shadowMap.autoUpdate=false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'ranch-canvas';

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Environment Reflections & Horizon Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8acff9);
    this.fog = new THREE.Fog(0x8acff9, CONFIG.rendering.fogNear, CONFIG.rendering.fogFar);
    this.scene.fog = this.fog;

    if (!this.isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0;
      pmrem.dispose();
    } else {
      this.envRT = null;
    }

    // 3. Camera (near=0.1 so First-person viewmodel hands & tools never clip)
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, width / height, 0.1, 340);
    this.flashlight.visible = false;
    this.scene.add(this.camera, this.flashlight, this.flashlight.target);
    this.renderer.setSize(width, height, false);

    // 4. Warm Sun Directional Light + Cool Sky/Ground Hemisphere Fill
    this.hemiLight = new THREE.HemisphereLight(0xa8e0ff, 0x6b8a52, 0.55);
    this.scene.add(this.hemiLight,this.moonFill);

    this.sunLight = new THREE.DirectionalLight(0xfff5db, 1.3);
    this.sunLight.position.set(24, 38, 20);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = CONFIG.rendering.shadowMapSize;
    this.sunLight.shadow.mapSize.height = CONFIG.rendering.shadowMapSize;
    this.sunLight.shadow.camera.near = CONFIG.rendering.shadowNear;
    this.sunLight.shadow.camera.far = CONFIG.rendering.shadowFar;
    const sb = CONFIG.rendering.shadowBounds;
    this.activeShadowBounds = sb;
    this.sunLight.shadow.camera.left = -sb;
    this.sunLight.shadow.camera.right = sb;
    this.sunLight.shadow.camera.top = sb;
    this.sunLight.shadow.camera.bottom = -sb;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 5. Modular Subsystems
    this.mats = createMaterialLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.cameraController = new CameraController(this.camera, this.mats);
    this.landManager = new LandManager();
    this.world = new RanchWorld(this.mats);
    this.fields = new FarmFieldManager(this.mats);
    this.trails = new Footpaths(this.mats,this.world.pondPos);
    this.scene.add(this.trails.mesh);
    this.hands = FARM_JOBS.map(j => new FarmHand(j.id,this.mats));
    for (const hand of this.hands) this.scene.add(hand.rig.root);
    this.weather = new WeatherSystem();
    this.player = new PlayerController(this.mats);
    this.particles = new ParticlePool(this.mats, 160);
    this.inventory = new InventorySystem(
      CONFIG.economy.totalInventorySlots,
      CONFIG.economy.hotbarSlots
    );
    this.chest = new SlotContainer(CONFIG.economy.chestSlots);
    this.shippingBox = new SlotContainer(CONFIG.economy.shippingSlots);
    this.interactables = new InteractableManager();
    this.dayNight = new DayNightCycle();
    this.progression = new ProgressionSystem();
    this.tutorial = new TutorialTracker();
    this.audio = new AudioEngine();
    this.weather.clock=this.dayNight
    this.weather.air.thunder=d=>this.audio.thunder(d)
    this.weather.motes.height=getTerrainHeight
    this.scene.add(this.weather.motes.mesh)
    this.vehicleManager = new VehicleManager(this.mats);
    this.animalManager = new AnimalManager(this.mats);
    this.structureManager = new StructureManager(this.mats);
    this.construction = new ConstructionManager(this.mats, this.particles, this.audio, {
      onSiteCompleted: (site) => {
        this.assignAnimalHomeAreas();
        this.pushNotification(`${site.def.name} construction complete!`, 'happy');
        this.addFloatingText(`${site.def.name} Ready!`, '#ffe478', site.x, Math.max(2.0, site.def.size.height * 0.7), site.z);
        this.grantXp(Math.max(12, Math.round(site.def.buildTime * 0.8)));
        this.saveGame(true);
        this.emitHud();
      },
      onSiteDemolished: (site) => {
        this.trails.invalidate();
        this.addCoins(salvageCash(buildPrice(site.def)));
        const refund = computeDemolishRefund(site.def.materials, CONFIG.building.defaultRefundPct);
        for (const r of refund) {
          this.giveOrDropItem(r.itemId, r.count, site.x, site.z);
        }
        if (this.selectedBuildingId === site.instanceId) {
          this.selectedBuildingId = null;
        }
        this.assignAnimalHomeAreas();
        this.pushNotification(`Demolished ${site.def.name} · +$${salvageCash(buildPrice(site.def))} and recovered materials.`, 'info');
        this.saveGame(true);
        this.emitHud();
      },
    });

    // Starter 3x3 Farm Field in front of farmhouse + cuttable tall grass patches
    this.fields.createField(
      'starter',
      CONFIG.farming.starterFieldX,
      CONFIG.farming.starterFieldZ,
      CONFIG.farming.starterFieldCols,
      CONFIG.farming.starterFieldRows
    );
    this.fields.buildTallGrassPatches();

    this.frontier=new Frontier(this.mats,this.world.digTerrain.surface)
    this.frontier.city.animalAudio=this.audio;
    this.scene.add(this.world.group,this.frontier.group,this.birds.group);
    this.birds.start();
    this.scene.add(this.fields.group);
    this.scene.add(this.structureManager.group);
    this.scene.add(this.construction.root);
    this.scene.add(this.vehicleManager.group);
    this.scene.add(this.animalManager.group);
    this.weather.surfaces.bind(this.mats);
    this.fields.bindWeather(this.weather.surfaces);
    this.weather.surfaces.animate(this.frontier.foliage);
    this.construction.wetSurfaces=this.weather.surfaces;
    this.weather.field.impact=p=>{
      const {x,z}=p;
      for(const site of this.construction.sites){
        if(!site.def.isRoad||site.status!=='complete')continue;
        const dx=x-site.x,dz=z-site.z,{width,depth}=site.def.size;
        if(Math.abs(dx)+Math.abs(dz)>width+depth)continue;
        const c=Math.cos(site.rotationY),s=Math.sin(site.rotationY);
        if(Math.abs(dx*c-dz*s)>width/2||Math.abs(dx*s+dz*c)>depth/2)continue;
        const bridge=site.buildId==='road_bridge';
        p.y=site.root.position.y+site.modelGroup.position.y+(bridge?.50:.14);
        return bridge?'wood':site.buildId==='dirt_path'?'soil':'stone';
      }
      const dig=this.world.digTerrain;
      const u=x-this.world.pondPos.x,v=z-this.world.pondPos.z;
      if(u*u+v*v<3.75**2){p.y=.105;return 'water'}
      if(u>=3&&u<=17.6&&Math.abs(v-1.45*Math.sin((u-3.6)*.265))<.94+.11*Math.sin(u*1.65)){
        p.y=.081;return 'water';
      }
      if(water(x,z)&&p.y<-.4){p.y=-.42;return 'water'}
      if(dig.isPondWaterAt(x,z)){p.y-=.105;return 'water'}
      const depth=dig.surface.depth(x,z);
      if(depth>0){p.y-=depth;return 'soil'}
      for(const plot of this.fields.plots){
        if(Math.abs(x-plot.data.x)<.6&&Math.abs(z-plot.data.z)<.6){p.y+=.1;return 'soil'}
      }
      return 'grass';
    };
    this.scene.add(this.weather.field.group);
    this.scene.add(this.player.root);
    this.scene.add(this.particles.mesh);

    this.inventory.initStarterLoadout();
    this.spawnStorybookVillagers();
    this.registerStarterInteractables();
    this.syncServices();
    this.spawnStarterGroundProps();

    // Automatically restore saved ranch if present (unless ?fresh=1)
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const existingSave=inActivity() || params?.get('fresh') !== '1' ? readSaveFromStorage() : null;
    if(existingSave)this.applySaveData(existingSave);
    else this.construction.seedPaving();
    this.world.rebuildLandBoundaries(this.landManager, this.progression.level);
    this.interactables.setEnabled('locked-land-sign-south', false);
    this.interactables.setEnabled('locked-land-sign-east', false);
    this.syncHeldVisual();

    this.input = new InputManager(
      () => this.mode === 'playing',
      () => this.consoleOpen,
      () => this.activeModal !== null,
      () => {
        if (
          this.mode === 'playing' &&
          !this.consoleOpen &&
          this.activeModal === null &&
          !this.isAnyBuildModeActive() &&
          !this.buildMenuOpen &&
          !this.selectedBuildingId
        ) {
          this.pauseGame();
        }
      },
      () => this.isAnyBuildModeActive(),
      () => this.buildMenuOpen || this.selectedBuildingId !== null,
      () => this.cameraController.mode === 'first_person'
    );
    this.input.pathEditing=()=>this.construction.canBlend && !this.activeModal && !this.buildMenuOpen;
    this.input.pathWheel=(axis,delta)=>{
      if(axis==='height'){
        this.construction.setLevel(this.construction.level+delta);
        this.updateStage6PlacementCursor();
        this.emitHud();
      }else if(this.construction.canResize)this.resizeBuildPath(axis,delta/10);
    };
    this.input.resizeBlueprint=(axis,step)=>{
      if(!this.construction.canResize || this.activeModal || this.buildMenuOpen)return false;
      this.resizeBuildPath(axis,step);
      return true;
    };
    this.input.isWalkingView = () => this.activeModal === 'cottage'
      ? !!this.cottage?.immersive : this.cameraController.mode !== 'overhead';
    this.input.attach(this.renderer.domElement);
    this.applyAllSettings(this.settings, false);

    setRanchSyncHandler((patch) => this.applyBotSyncPatch(patch));

    window.addEventListener('resize', this.onResize);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    window.addEventListener('pagehide', this.onBeforeUnload);
    document.addEventListener('visibilitychange',this.onActivityVisibility);
    window.addEventListener('click',this.audio.startFromClick,{once:true,capture:true});

    this.applyDayNightLighting();
    if (autostart) {
      this.mode = 'playing';
      this.snapCameraToPlayer();
      document.body.dataset.state = 'playing';
    } else {
      this.mode = 'title';
      this.updateTitleCamera(0);
      document.body.dataset.state = 'title';
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderFrame();
    this.emitHud();
    this.lastTickMs = performance.now();
    this.scheduleNextFrame();
  }

  private spawnStorybookVillagers(): void {
    const specs: NpcSpec[] = [
      {
        id: 'clara',
        name: 'Clara',
        role: 'Seed & Herb Grower',
        shirtColor: 0xd98068,
        hatColor: 0xe6ca83,
        skinIndex: 0,
        homeX: -1.2,
        homeZ: 9.2,
        wanderRadius: 5.5,
        accessory: 'sun_hat',
        idleActivity: 'wave',
        hairColor: 0x734628,
        hasApron: true,
        lines: [
          'Clara: Morning! Water your plowed rows daily so the carrots grow crisp and sweet.',
          'Clara: Try planting berries near the cottage — the bees love the blossoms!',
          'Clara: The forest road south leads toward the city once the bridge opens.',
        ],
      },
      {
        id: 'barnaby',
        name: 'Barnaby',
        role: 'Old Ranch Hand',
        shirtColor: 0x7490b3,
        hatColor: 0x8f623d,
        skinIndex: 2,
        homeX: 1.2,
        homeZ: 22.0,
        wanderRadius: 6.5,
        accessory: 'cap',
        idleActivity: 'whistle',
        hairColor: 0xc9c2b8,
        hasApron: false,
        lines: [
          'Barnaby: Open the wooden entrance gate down south with E if you want to stroll the forest road!',
          'Barnaby: Those big oaks along the clearing edge will make fine timber once we get our logging saws.',
          'Barnaby: Press B anytime to lay out barns, fences, and cozy sheds across the meadow.',
        ],
      },
      {
        id: 'pip',
        name: 'Pip',
        role: 'Orchard Keeper',
        shirtColor: 0x7ca869,
        hatColor: 0xc95b54,
        skinIndex: 1,
        homeX: -8.4,
        homeZ: -2,
        wanderRadius: 5.2,
        accessory: 'bandana',
        idleActivity: 'stretch',
        hairColor: 0x4f3220,
        hasApron: true,
        lines: [
          'Pip: Did you spot the fireflies by the pond after sunset? Best view in the whole valley!',
          'Pip: Happy animals drop gold-star wool, milk, and eggs. Give them a pet with E!',
          'Pip: You can tune outlines, paper grain, and controls anytime in the Settings menu.',
        ],
      },
    ];

    specs.forEach((spec, idx) => {
      let conversations=0;
      const npc = new NpcAgent(spec, this.mats, idx + 1);
      this.npcs.push(npc);
      this.scene.add(npc.root);
      this.interactables.register({
        id: `npc-${npc.id}`,
        type: 'npc',
        x: npc.x,
        y: 2.15,
        z: npc.z,
        radius: 3.2,
        label: `${npc.name} (${npc.role})`,
        actionHint: 'Press E · Chat',
        priority: 2.15,
        enabled: true,
        onInteract: () => {
          const greeting=npc.talkTo(this.player.x,this.player.z);
          const time=this.dayNight.getState();
          const hungry=this.birds.visitors.find(v=>v.phase==='feeding' && v.plan?.crop?.cropId);
          const thirsty=this.fields.plots.filter(v=>v.data.cropId && v.data.water<5 && v.data.state==='growing').length;
          const lines:Record<string,string[]>={
            clara:[
              this.weather.isRaining?'Hear that tapping on the leaves? The rain’s watering the rows for us.':
                thirsty?'The soil’s gone pale under those seedlings. They could use some water.':'I checked the rows. The seedlings have enough water for now.',
              time.minutesOfDay<720?'The meadow still smells of dew. I’d plant before the sun gets high.':'I keep my last carrot for the walk home. Sweetest one of the day.'
            ],
            pip:[
              this.birds.grain?'Stand back from the grain. Watch how the little ones hop in first.':
                'I scatter one wheat seed with J, then step back. The pigeons do the rest.',
              time.isNight?'Listen by the pond. The birds have settled down for the night.':'See the sparrows in the dust? That’s their idea of a bath.'
            ],
            barnaby:[
              hungry?'There’s a bird in the rows! Walk up to it before it gets a bite.':
                'A scarecrow covers about seven metres. Put it between the rows to cover both sides.',
              'I filled a trench yesterday. Give it four days and the grass will cover it again.'
            ]
          };
          const turn=conversations++%3;
          const line=lines[npc.id]?.[turn];
          this.audio.playTalk();
          this.showToast(line?npc.name+': '+line:greeting,'info');
        },
      });
    });
  }

  private spawnStarterGroundProps(): void {
    // Preplaced props start at rest with no pickup delay.
    for (const [id, x, z] of [['crate', -2.8, -2.5], ['bucket', 2.7, -2.6]] as const) {
      this.world.spawnGroundItem(id, 1, x, z, this.interactables, (g) => this.pickupGroundItem(g), 0, 0);
    }
  }

  private registerStarterInteractables(): void {
    // 1. Stone Water Well (refills watering can)
    this.interactables.register({
      id: 'prop-well',
      type: 'water',
      x: this.world.wellPos.x,
      y: 2.3,
      z: this.world.wellPos.z,
      radius: 3.3,
      label: 'Stone Well',
      actionHint: 'Click to refill',
      priority: 2.0,
      enabled: true,
      onInteract: () => this.refillWateringCan(this.world.wellPos.x, this.world.wellPos.z),
    });

    // 2. Small Ranch Pond (refills watering can)
    this.interactables.register({
      id: 'prop-pond',
      type: 'water',
      x: this.world.pondPos.x,
      y: 1.3,
      z: this.world.pondPos.z,
      radius: 5.9,
      label: 'Ranch Pond',
      actionHint: 'E · Splash & refill',
      priority: 1.6,
      enabled: true,
      onInteract: () => this.refillWateringCan(this.world.pondPos.x, this.world.pondPos.z),
    });

    // 3. Wooden Shipping Box
    this.interactables.register({
      id: 'prop-shipping-box',
      type: 'shipping',
      x: this.world.shippingBoxPos.x,
      y: 1.5,
      z: this.world.shippingBoxPos.z,
      radius: 3.2,
      label: 'Shipping Box',
      actionHint: 'Press E · Ship Crops (Sells at 6 AM)',
      priority: 2.1,
      enabled: true,
      onInteract: () => this.openModal('shipping'),
    });

    // 4. Storage Chest
    this.interactables.register({
      id: 'prop-storage-chest',
      type: 'chest',
      x: this.world.storageChestPos.x,
      y: 1.4,
      z: this.world.storageChestPos.z,
      radius: 3.2,
      label: 'Storage Chest',
      actionHint: 'Press E · Open Storage',
      priority: 2.1,
      enabled: true,
      onInteract: () => this.openModal('chest'),
    });

    // 5. Seed Shop Crate
    this.interactables.register({
      id: 'prop-seed-shop',
      type: 'shop',
      x: this.world.seedShopPos.x,
      y: 2.5,
      z: this.world.seedShopPos.z,
      radius: 3.4,
      label: 'Seed Shop',
      actionHint: 'Press E · Buy Seeds',
      priority: 2.2,
      enabled: true,
      onInteract: () => this.openModal('shop'),
    });

    // 6. Fuel Pump (refuels nearby vehicles for coins)
    this.interactables.register({
      id: 'prop-fuel-pump',
      type: 'fuel',
      x: this.world.fuelPumpPos.x,
      y: 2.35,
      z: this.world.fuelPumpPos.z,
      radius: 4.2,
      label: 'Ranch Fuel Pump',
      actionHint: 'Press E · Refuel Nearby Vehicle',
      priority: 2.25,
      enabled: true,
      onInteract: () => this.refuelNearestVehicle(false),
    });

    // 7. Vehicle Dealer Stand (buy/sell vehicles, attachments, jerry cans & garage)
    this.interactables.register({
      id: 'prop-vehicle-dealer',
      type: 'dealer',
      x: this.world.dealerPos.x,
      y: 2.65,
      z: this.world.dealerPos.z,
      radius: 3.8,
      label: 'Vehicle Dealer',
      actionHint: 'Press E · Vehicles & Machinery',
      priority: 2.3,
      enabled: true,
      onInteract: () => this.openModal('dealer'),
    });

    // 7b. Animal Market Stall (buy livestock, shelters, pens, troughs, feed & medicine)
    this.interactables.register({
      id: 'prop-animal-market',
      type: 'animal_market',
      x: this.world.animalMarketPos.x,
      y: 2.55,
      z: this.world.animalMarketPos.z,
      radius: 3.6,
      label: 'Animal Market',
      actionHint: 'Press E · Livestock, Pens & Feed',
      priority: 2.35,
      enabled: true,
      onInteract: () => this.openModal('animals'),
    });

    // 7c. Stage 6 Construction Stations: Building Supply Stall, Sawmill & Stonecutter
    this.interactables.register({
      id: 'prop-building-supply',
      type: 'building_supply',
      x: this.world.buildingSupplyPos.x,
      y: 2.5,
      z: this.world.buildingSupplyPos.z,
      radius: 3.6,
      label: 'Building Supply Stall',
      actionHint: 'Press E · Buy Lumber, Brick & Materials',
      priority: 2.38,
      enabled: true,
      onInteract: () => this.openModal('building_supply'),
    });

    this.interactables.register({
      id: 'prop-sawmill-bench',
      type: 'sawmill',
      x: this.world.sawmillPos.x,
      y: 1.7,
      z: this.world.sawmillPos.z,
      radius: 3.3,
      label: 'Sawmill Workbench',
      actionHint: 'Press E · Craft Planks & Shingles',
      priority: 2.32,
      enabled: true,
      onInteract: () => {
        this.craftingStationKind = 'sawmill';
        this.openModal('crafting');
      },
    });

    this.interactables.register({
      id: 'prop-stonecutter-bench',
      type: 'stonecutter',
      x: this.world.stonecutterPos.x,
      y: 1.7,
      z: this.world.stonecutterPos.z,
      radius: 3.3,
      label: 'Stonecutter Bench',
      actionHint: 'Press E · Craft Gravel, Brick & Cement',
      priority: 2.32,
      enabled: true,
      onInteract: () => {
        this.craftingStationKind = 'stonecutter';
        this.openModal('crafting');
      },
    });

    // 8. Purchasable Land Expansion Signs
    const signR = CONFIG.world.starterPlayableRadius - 0.2;
    this.interactables.register({
      id: 'locked-land-sign-south',
      type: 'sign',
      x: 11.5,
      y: 2.6,
      z: signR - 3.0,
      radius: 4.2,
      label: `Meadow Expansion ($${CONFIG.farming.landExpansionPrice})`,
      actionHint: 'Press E · Buy Second Land Zone',
      priority: 1.8,
      enabled: true,
      onInteract: () => this.openModal('land_buy'),
    });
    this.interactables.register({
      id: 'locked-land-sign-east',
      type: 'sign',
      x: signR - 1.5,
      y: 2.6,
      z: 2.5,
      radius: 4.2,
      label: `Meadow Expansion ($${CONFIG.farming.landExpansionPrice})`,
      actionHint: 'Press E · Buy Second Land Zone',
      priority: 1.8,
      enabled: true,
      onInteract: () => this.openModal('land_buy'),
    });

    // 9. Stage 7: Wooden Ranch Entrance Gate (swings smoothly open/closed with E)
    this.interactables.register({
      id: 'prop-ranch-gate',
      type: 'ranch_gate',
      x: this.world.gatePos.x,
      y: 2.6,
      z: this.world.gatePos.z,
      radius: 5.0,
      label: 'Ranch Entrance Gate',
      actionHint: 'Press E · Open Ranch Gate',
      priority: 2.5,
      enabled: true,
      onInteract: () => {
        const isOpen = this.world.toggleRanchGate();
        this.audio.playGateCreak();
        const gateEntry = this.interactables.get('prop-ranch-gate');
        if (gateEntry) {
          gateEntry.actionHint = isOpen ? 'Press E · Close Ranch Gate' : 'Press E · Open Ranch Gate';
        }
        this.showToast(
          isOpen
            ? 'Ranch gate opened — stroll south along the road toward the city!'
            : 'Ranch gate closed.',
          'action'
        );
        this.emitHud();
      },
    });

    this.interactables.register({
      id:'starter-cottage', type:'sign', x:0,y:2.2,z:-4.1,radius:2,priority:4,
      label:'Ranch house',actionHint:'Walk into the door',enabled:true,
      onInteract:()=>this.enterRoom()
    });
    for(const d of CITY_BUILDINGS){
      this.interactables.register({id:'city-'+d.id,type:'sign',x:d.doorX,z:d.doorZ,y:2.5,radius:3.3,priority:2,
        label:d.name,actionHint:d.interiorId?'Walk into the door':'Interior coming soon',enabled:true,
        onInteract:()=>d.interiorId?this.enterRoom(d):this.showToast('Interior coming soon','info')})
      if(d.service){
        const service=d.service
        this.interactables.register({id:'counter-'+d.id,type:'sign',x:d.doorX+3.4,z:d.doorZ+d.face*3.4,y:2,radius:3,priority:2.2,
          label:d.name+' · Outside counter',actionHint:'Press E · Service',enabled:true,onInteract:()=>{
            if(service==='fuel')this.refuelNearestVehicle()
            else this.openModal(service==='supply'?'building_supply':service,service==='animals'?'livestock':undefined)
          }})
      }
    }
    for(const stop of [RANCH_STOP,CITY_STOP]){
      const home=stop===RANCH_STOP
      this.interactables.register({id:'bus-'+home,type:'sign',...stop,y:2.5,radius:3.5,priority:3,
        label:'Bellwater Express',actionHint:'Press E · '+(home?'Bellwater':'Ranch'),enabled:true,onInteract:()=>{
          if(!this.travel.fast){this.showToast('Visit Bellwater first to unlock the bus.','info');return}
          const to=home?CITY_STOP:RANCH_STOP;this.jump({x:to.x+1.5,z:to.z});this.saveGame(true)
        }})
    }

    // 11. Stage 7: Near-border chop-ready forest trees (first 12 closest to paths)
    const sampleTrees = this.world.forestBorderTrees.slice(0, 12);
    for (const ft of sampleTrees) {
      this.interactables.register({
        id: `forest-tree-${ft.id}`,
        type: 'forest_tree',
        x: ft.x,
        y: 2.5,
        z: ft.z,
        radius: 3.4,
        label: ft.displayName,
        actionHint: 'Press E · Inspect Tree',
        priority: 1.0,
        enabled: true,
        onInteract: () => {
          this.audio.playUiClick();
          this.showToast(
            `${ft.displayName} — Tree chopping & stump removal arrive in the next stage!`,
            'info'
          );
        },
      });
    }
  }

  // --- Farming Loop Actions ---

  private handlePrimaryLeftClick(): void {
    if(this.buildMenuOpen || this.inspectHand(true)) return;
    const selected = this.inventory.getSelectedStack();
    const itemId = selected?.itemId ?? null;
    const facing = this.player.getFacingVector();
    const nearest = this.interactables.findNearest(
      this.player.x,
      this.player.z,
      facing.x,
      facing.z
    );

    // 0a. Stage 6 Build Placement confirmation takes top priority on left-click!
    if (this.construction.activeBuildId !== null) {
      this.confirmStage6Placement();
      return;
    }

    // 0b. Stage 6/8 Active Build Tools (Demolish / Move / Rotate / Paint / Dig)
    if (this.buildToolMode === 'dig') {
      const hit = this.raycastPointerToGround();
      if (hit) {
        this.performDigAction(hit.x, hit.z);
      }
      return;
    }
    if (this.buildToolMode !== 'none' && this.buildToolMode !== 'place') {
      this.handleStage6ToolClick();
      return;
    }

    // 0c. Stage 5 Placement Mode confirmation
    if (this.structureManager.isPlacementActive()) {
      this.confirmStructurePlacement();
      return;
    }

    // 0d-1. Stage 8 Shovel: removes tree stumps OR digs deformable ground cells
    if (itemId === 'shovel') {
      const targetPt = this.raycastPointerToGround() ?? this.getAimedGroundPoint(3.4);
      // First check if a cut stump is nearby / aimed at
      const aimedStump =
        this.cameraController.mode === 'first_person'
          ? this.world.forestry.findTreeAlongRay(this.getCenterCrosshairRay(), 4.2, true)
          : this.world.forestry.findNearestTree(targetPt.x, targetPt.z, 2.2, true) ??
            this.world.forestry.findNearestTree(this.player.x, this.player.z, 2.8, true);
      if (aimedStump && aimedStump.state === 'stump') {
        this.player.triggerToolUse('dig');
        const rem = this.world.forestry.removeStump(aimedStump.id, (x, z) =>
          this.landManager.isPointOwned(x, z)
        );
        if (rem.ok) {
          this.audio.playShovelDig();
          this.particles.burst(rem.x, 0.45, rem.z, 12, 0x7c5837, 2.4, 0.5);
          for (const d of rem.drops) {
            this.giveOrDropItem(d.itemId, d.count, rem.x, rem.z);
          }
          this.addFloatingText('Stump Cleared! +Wood +Soil', '#e5c17d', rem.x, 1.3, rem.z);
          this.grantXp(XP_REWARDS.gatherResource);
          this.emitHud();
        } else if (rem.reason) {
          this.showToast(rem.reason, 'info');
        }
        return;
      }
      this.performDigAction(targetPt.x, targetPt.z);
      return;
    }

    // 0d-2. Stage 8 Soil refills dug holes; Tree Sapling plants new trees in dug or owned soil
    if (itemId === 'soil') {
      const targetPt = this.raycastPointerToGround() ?? this.getAimedGroundPoint(3.4);
      if (this.world.digTerrain.isDugCell(targetPt.x, targetPt.z)) {
        const res = this.world.digTerrain.fillAt(targetPt.x, targetPt.z);
        if (res.ok) {
          this.inventory.removeAt(this.inventory.selectedSlot, 1);
          this.player.triggerToolUse('dig');
          this.audio.playSoilFill();
          this.particles.burst(res.centerX, 0.35, res.centerZ, 10, 0x85603e, 2.0, 0.45);
          this.addFloatingText(this.world.digTerrain.isDugCell(res.centerX,res.centerZ)?'Backfilled one layer':'Hole Filled', '#c9a473', res.centerX, 1.15, res.centerZ);
          this.syncHeldVisual();
          this.emitHud();
          return;
        }
      }
    }
    if (itemId === 'tree_sapling') {
      const targetPt = this.getAimedGroundPoint(3.4);
      if (this.landManager.isPointOwned(targetPt.x, targetPt.z)) {
        const dug = this.world.digTerrain.isDugCell(targetPt.x, targetPt.z);
        if (dug) {
          if(this.world.digTerrain.getDepthAt(targetPt.x,targetPt.z)>1){this.showToast('Backfill to one layer before planting','info');return;}
          this.world.digTerrain.fillAt(targetPt.x, targetPt.z);
        }
        const speciesPool = ['oak', 'apple', 'blossom', 'birch', 'pine'] as const;
        const chosen = speciesPool[Math.floor(Math.random() * speciesPool.length)];
        this.world.forestry.plantSapling(targetPt.x, targetPt.z, chosen);
        this.inventory.removeAt(this.inventory.selectedSlot, 1);
        this.player.triggerToolUse('scatter');
        this.audio.playSoilFill();
        this.particles.burst(targetPt.x, 0.5, targetPt.z, 10, 0x7bc96f, 2.0, 0.5);
        this.addFloatingText('Sapling Planted!', '#9ae67e', targetPt.x, 1.3, targetPt.z);
        this.grantXp(XP_REWARDS.gatherResource);
        this.syncHeldVisual();
        this.emitHud();
        return;
      } else {
        this.showToast('You can only plant trees on owned land!', 'info');
        return;
      }
    }

    // 0d-3. Stage 8 Pour Watering Can or Water Bucket into a deep dug hole (>= 2) to form a new small pond!
    if (itemId === 'watering_can' || itemId === 'water_bucket') {
      const targetPt = this.getAimedGroundPoint(3.4);
      const cellDepth = this.world.digTerrain.getDepthAt(targetPt.x, targetPt.z);
      if (cellDepth >= 2 && !this.world.digTerrain.isPondWaterAt(targetPt.x, targetPt.z)) {
        if (itemId === 'watering_can' && this.waterLevel < 25) {
          this.showToast('Need at least 25% water in your can to fill a pond hole!', 'info');
          return;
        }
        const poured = this.world.digTerrain.pourWaterAt(targetPt.x, targetPt.z);
        if (poured.ok) {
          if (itemId === 'water_bucket') {
            this.inventory.removeAt(this.inventory.selectedSlot, 1);
          } else {
            this.waterLevel = Math.max(0, this.waterLevel - 25);
          }
          this.player.triggerToolUse('pour');
          this.audio.playWaterSplash();
          this.particles.burst(poured.centerX, 0.5, poured.centerZ, 16, 0x5bc5e8, 2.6, 0.6);
          this.addFloatingText('New Pond Formed!', '#7ee0ff', poured.centerX, 1.5, poured.centerZ);
          this.showToast('You created a new pond! Reeds and lily pads will sprout over time.', 'action');
          this.grantXp(XP_REWARDS.gatherResource * 2);
          this.syncHeldVisual();
          this.emitHud();
          return;
        }
      }
    }

    // 0d-4. Stage 8 Unified Forestry Tools (Wood Axe, Steel Axe, Chainsaw) chop ANY tree in the valley!
    const forestryTool = itemId ? getForestryToolForItem(itemId) : null;
    if (forestryTool) {
      if (forestryTool.fuelPerUse > 0 && this.chainsawFuel <= 0) {
        this.showToast('Chainsaw out of fuel! Refuel at the Fuel Pump or carry a Jerry Can.', 'info');
        return;
      }
      this.player.triggerToolUse(forestryTool.id === 'chainsaw' ? 'chainsaw' : 'swing');
      const reach = CONFIG.forestry.interactReach;
      const targetTree =
        this.cameraController.mode === 'first_person'
          ? this.world.forestry.findTreeAlongRay(this.getCenterCrosshairRay(), reach + 1.2, false)
          : this.world.forestry.findNearestTree(
              this.player.x + facing.x * 1.4,
              this.player.z + facing.z * 1.4,
              reach,
              false
            ) ?? this.world.forestry.findNearestTree(this.player.x, this.player.z, reach, false);

      if (forestryTool.id === 'chainsaw') {
        this.audio.playChainsawBuzz();
      } else {
        this.audio.playAxeChop();
      }

      if (targetTree) {
        if (forestryTool.fuelPerUse > 0) {
          this.chainsawFuel = Math.max(0, this.chainsawFuel - forestryTool.fuelPerUse);
        }
        const hit = this.world.forestry.hitTree(
          targetTree.id,
          forestryTool.damagePerHit,
          this.player.x,
          this.player.z,
          (x, z) => this.landManager.isPointOwned(x, z)
        );
        if (!hit.ok) {
          if (hit.reason) this.showToast(hit.reason, 'info');
          return;
        }
        this.particles.burst(hit.x, hit.y, hit.z, 12, 0x9c6b3b, 2.6, 0.5);
        if (hit.felled) {
          this.audio.playTreeFallCrash();
          this.particles.burst(hit.x, hit.y + 1.5, hit.z, 18, 0x6ba84f, 3.2, 0.72);
          for (const d of hit.drops) {
            this.giveOrDropItem(d.itemId, d.count, hit.x, hit.z);
          }
          this.addFloatingText(`${hit.treeName} Felled!`, '#f7d57c', hit.x, hit.y + 1.2, hit.z);
          this.grantXp(XP_REWARDS.gatherResource * 2);
        } else {
          this.addFloatingText(
            `-${forestryTool.damagePerHit} (${Math.ceil(hit.hp)}/${hit.maxHp})`,
            '#f2c98a',
            hit.x,
            hit.y + 0.8,
            hit.z
          );
        }
        this.emitHud();
      }
      return;
    }

    // 0d-5. Pickaxe mines rocks -> Stone & Gravel
    if (itemId === 'pickaxe') {
      let hitNode = null;
      let bestDist = 3.4;
      for (const n of this.world.resourceNodes) {
        if (n.depleted || n.kind !== 'rock') continue;
        const d = Math.hypot(n.x - this.player.x, n.z - this.player.z);
        if (d < bestDist) {
          bestDist = d;
          hitNode = n;
        }
      }
      this.player.triggerToolUse('swing');
      this.audio.playPickaxeMine();
      if (hitNode) {
        const res = this.world.hitResourceNode(hitNode.id);
        if (res.hit) {
          this.particles.burst(hitNode.x, 0.65, hitNode.z, 10, 0x9ca3af, 2.5, 0.45);
          const qty = res.depletedNow ? 3 : 1;
          this.giveOrDropItem('stone', qty, hitNode.x, hitNode.z);
          if (res.depletedNow) {
            this.giveOrDropItem('gravel', 2, hitNode.x, hitNode.z);
            this.addFloatingText('+3 Stone +2 Gravel', '#cbd5e1', hitNode.x, 1.45, hitNode.z);
          } else {
            this.addFloatingText('+1 Stone', '#cbd5e1', hitNode.x, 1.35, hitNode.z);
          }
          this.grantXp(XP_REWARDS.gatherResource);
          this.emitHud();
        }
      }
      return;
    }

    // 0e. Clicking near an active construction site swings hammer to build/help!
    const nearSite = this.construction.findNearestConstructingSite(this.player.x, this.player.z, 4.6);
    if (nearSite && !this.buildMenuOpen) {
      this.player.triggerToolUse('swing');
      this.audio.playHammerKnock();
      this.particles.burst(nearSite.x, 1.0, nearSite.z, 8, 0xe5b878, 2.0, 0.42);
      this.construction.applyPlayerWork(nearSite.instanceId, 0.75, nearSite.workerCount === 0);
      this.grantXp(XP_REWARDS.buildHelp);
      this.addFloatingText(
        nearSite.workerCount === 0 ? 'Building…' : 'Helping Crew +XP',
        '#fde047',
        nearSite.x,
        1.8,
        nearSite.z
      );
      this.emitHud();
      return;
    }

    // 1. Watering Can refill takes top priority when standing near Well or Pond
    if (itemId === 'watering_can' && nearest && nearest.type === 'water') {
      nearest.onInteract();
      return;
    }

    // 1a. Refill nearby Animal Trough / Feeder / Hay Rack / Water Trough
    const nearTrough = this.structureManager.findNearestTrough(this.player.x, this.player.z, 2.9);
    if (nearTrough && itemId) {
      if (nearTrough.type === 'water_trough' && (itemId === 'water_bucket' || itemId === 'watering_can')) {
        if (itemId === 'watering_can' && this.waterLevel <= 0) {
          this.showToast('Watering can is empty! Refill at the Well or Pond.', 'info');
          return;
        }
        if (nearTrough.fillLevel >= 98) {
          this.showToast('Water Trough is already full!', 'info');
          return;
        }
        if (itemId === 'water_bucket') {
          this.inventory.removeAt(this.inventory.selectedSlot, 1);
        } else {
          this.waterLevel = Math.max(0, this.waterLevel - 20);
        }
        nearTrough.fillLevel = 100;
        this.structureManager.syncTroughVisual(nearTrough);
        this.player.triggerToolUse('pour');
        this.audio.playWaterSplash();
        this.particles.burst(nearTrough.x, 0.75, nearTrough.z, 12, 0x5ccdff, 2.2, 0.48);
        this.addFloatingText('Trough Filled!', '#7cd8ff', nearTrough.x, 1.35, nearTrough.z);
        this.grantXp(XP_REWARDS.fillTrough);
        this.syncHeldVisual();
        this.emitHud();
        return;
      }
      if (
        (nearTrough.spec.troughKind &&
          nearTrough.spec.troughKind !== 'water' &&
          isFoodItemForTrough(itemId, nearTrough.spec.troughKind)) ||
        (nearTrough.type !== 'water_trough' && itemId === 'feed_bucket')
      ) {
        if (nearTrough.fillLevel >= 98) {
          this.showToast(`${nearTrough.spec.name} is already full!`, 'info');
          return;
        }
        if (itemId !== 'feed_bucket') {
          this.inventory.removeAt(this.inventory.selectedSlot, 1);
          nearTrough.fillLevel = 100;
        } else {
          nearTrough.fillLevel = Math.min(100, nearTrough.fillLevel + 45);
        }
        this.structureManager.syncTroughVisual(nearTrough);
        this.player.triggerToolUse('scatter');
        this.audio.playSeedScatter();
        this.particles.burst(nearTrough.x, 0.75, nearTrough.z, 10, 0xe8c45e, 2.0, 0.45);
        this.addFloatingText('Refilled Feed!', '#ffe478', nearTrough.x, 1.35, nearTrough.z);
        this.grantXp(XP_REWARDS.fillTrough);
        this.syncHeldVisual();
        this.emitHud();
        return;
      }
    }

    // 1a2. Care / Feed / Shear / Milk / Heal nearest animal on left-click
    const nearAnimal = this.animalManager.findNearestAnimal(this.player.x, this.player.z, 2.9);
    if (nearAnimal && itemId) {
      if (itemId === 'shears' && nearAnimal.species === 'sheep') {
        this.player.triggerToolUse('slash');
        if (nearAnimal.ageStage !== 'adult') {
          this.showToast(`${nearAnimal.name} is too young to shear yet.`, 'info');
          return;
        }
        if (nearAnimal.woolProgress < 0.95) {
          this.showToast(`${nearAnimal.name}'s wool is still growing (${Math.round(nearAnimal.woolProgress * 100)}%).`, 'info');
          return;
        }
        const q = computeProductQuality(nearAnimal.stats.happiness, nearAnimal.stats.health);
        const woolItem = getQualityProductItemId('wool', q);
        nearAnimal.woolProgress = 0;
        nearAnimal.syncWoolVisual();
        nearAnimal.stats.happiness = Math.min(100, nearAnimal.stats.happiness + 4);
        nearAnimal.triggerPetBounce();
        this.audio.playShearSnip();
        this.audio.playAnimalSound('sheep', this.player.x, this.player.z, nearAnimal.x, nearAnimal.z, nearAnimal);
        this.particles.burst(nearAnimal.x, 0.85, nearAnimal.z, 14, 0xf7f2e4, 2.4, 0.55);
        this.giveOrDropItem(woolItem, 1, nearAnimal.x, nearAnimal.z);
        this.addFloatingText(`+1 ${ITEMS[woolItem].name}`, '#fff5dc', nearAnimal.x, 1.5, nearAnimal.z);
        this.pushNotification(`Sheared ${nearAnimal.name} for ${ITEMS[woolItem].name}!`, 'product');
        this.grantXp(XP_REWARDS.shearWool);
        this.emitHud();
        return;
      }

      if (itemId === 'milking_bucket' && (nearAnimal.species === 'cow'||nearAnimal.species==='goat')) {
        if(nearAnimal.spec.productItem!=='milk'){this.showToast(nearAnimal.name+' cannot be milked. Choose an adult cow or doe.', 'info');return;}
        this.player.triggerToolUse('pour');
        if (nearAnimal.ageStage !== 'adult') {
          this.showToast(`${nearAnimal.name} is still growing and cannot be milked yet.`, 'info');
          return;
        }
        if (!nearAnimal.milkReady) {
          this.showToast(`${nearAnimal.name} has already been milked recently.`, 'info');
          return;
        }
        const q = computeProductQuality(nearAnimal.stats.happiness, nearAnimal.stats.health);
        const milkItem = getQualityProductItemId('milk', q);
        nearAnimal.milkReady = false;
        nearAnimal.productTimerMinutes = 0;
        nearAnimal.stats.happiness = Math.min(100, nearAnimal.stats.happiness + 5);
        nearAnimal.triggerPetBounce();
        this.audio.playMilkSplash();
        this.audio.playAnimalSound(nearAnimal.species, this.player.x, this.player.z, nearAnimal.x, nearAnimal.z, nearAnimal);
        this.particles.burst(nearAnimal.x, 0.9, nearAnimal.z, 12, 0xffffff, 2.2, 0.48);
        this.giveOrDropItem(milkItem, 1, nearAnimal.x, nearAnimal.z);
        this.addFloatingText(`+1 ${ITEMS[milkItem].name}`, '#e6f7ff', nearAnimal.x, 1.65, nearAnimal.z);
        this.pushNotification(`Milked ${nearAnimal.name} for ${ITEMS[milkItem].name}!`, 'product');
        this.grantXp(XP_REWARDS.milkCow);
        this.emitHud();
        return;
      }

      if (itemId === 'animal_medicine') {
        if (!nearAnimal.stats.sick && nearAnimal.stats.health >= nearAnimal.spec.maxHealth - 2) {
          this.showToast(`${nearAnimal.name} is already healthy!`, 'info');
          return;
        }
        this.inventory.removeAt(this.inventory.selectedSlot, 1);
        nearAnimal.stats.sick = false;
        nearAnimal.stats.health = nearAnimal.spec.maxHealth;
        nearAnimal.stats.happiness = Math.min(100, nearAnimal.stats.happiness + 14);
        nearAnimal.triggerPetBounce();
        this.player.triggerToolUse('pour');
        this.audio.playHeartChime();
        this.particles.burst(nearAnimal.x, 1.0, nearAnimal.z, 14, 0x7df08d, 2.4, 0.55);
        this.addFloatingText(`Healed ${nearAnimal.name}!`, '#98f5a6', nearAnimal.x, 1.6, nearAnimal.z);
        this.pushNotification(`${nearAnimal.name} is feeling healthy again!`, 'happy');
        this.grantXp(XP_REWARDS.healAnimal);
        this.syncHeldVisual();
        this.emitHud();
        return;
      }

      if (itemId === 'water_bucket' || itemId === 'watering_can') {
        if (itemId === 'watering_can' && this.waterLevel <= 0) {
          this.showToast('Watering can is empty! Refill at the Well or Pond.', 'info');
          return;
        }
        if (itemId === 'water_bucket') {
          this.inventory.removeAt(this.inventory.selectedSlot, 1);
        } else {
          this.waterLevel = Math.max(0, this.waterLevel - 15);
        }
        nearAnimal.stats.thirst = Math.min(100, nearAnimal.stats.thirst + 55);
        nearAnimal.stats.happiness = Math.min(100, nearAnimal.stats.happiness + 6);
        nearAnimal.triggerPetBounce();
        this.player.triggerToolUse('pour');
        this.audio.playWaterSplash();
        this.particles.burst(nearAnimal.x, 0.85, nearAnimal.z, 10, 0x62ccff, 2.1, 0.45);
        this.addFloatingText(`Hydrated ${nearAnimal.name}`, '#7cd8ff', nearAnimal.x, 1.5, nearAnimal.z);
        this.syncHeldVisual();
        this.emitHud();
        return;
      }

      if (isFeedItemForAnimal(itemId, nearAnimal.species) || itemId === 'feed_bucket') {
        const restore =
          itemId === 'feed_bucket'
            ? { hunger: 32, happiness: 8 }
            : getFeedRestoreAmount(itemId, nearAnimal.spec);
        const isFav = nearAnimal.spec.favouriteFood.includes(itemId);
        if (itemId !== 'feed_bucket') {
          this.inventory.removeAt(this.inventory.selectedSlot, 1);
        }
        nearAnimal.stats.hunger = Math.min(100, nearAnimal.stats.hunger + restore.hunger);
        nearAnimal.stats.happiness = Math.min(100, nearAnimal.stats.happiness + restore.happiness);
        nearAnimal.triggerPetBounce();
        this.player.triggerToolUse('scatter');
        this.audio.playHeartChime();
        this.audio.playAnimalSound(nearAnimal.species, this.player.x, this.player.z, nearAnimal.x, nearAnimal.z, nearAnimal);
        this.particles.burst(nearAnimal.x, 1.0, nearAnimal.z, 10, 0xff7ea8, 2.2, 0.52);
        this.addFloatingText(
          isFav ? `Loved it! ♥` : `Fed ${nearAnimal.name}`,
          '#ff9ec0',
          nearAnimal.x,
          1.55,
          nearAnimal.z
        );
        this.grantXp(XP_REWARDS.feedAnimal);
        this.syncHeldVisual();
        this.emitHud();
        return;
      }
    }

    // 1b. Jerry Can refuels the nearest motorized vehicle on foot
    if (itemId === 'jerry_can') {
      const targetVeh = this.vehicleManager.findNearestVehicle(this.player.x, this.player.z, 3.8);
      if (!targetVeh) {
        this.audio.playUiClick();
        this.showToast('Stand right next to a vehicle to pour the Jerry Can.', 'info');
        return;
      }
      if (targetVeh.spec.isHorseDrawn || targetVeh.spec.fuelTankSize <= 0) {
        this.showToast(`${targetVeh.spec.name} does not use fuel!`, 'info');
        return;
      }
      if (targetVeh.kinematics.fuel >= targetVeh.spec.fuelTankSize - 0.5) {
        this.showToast(`${targetVeh.spec.name} tank is already full!`, 'info');
        return;
      }
      this.inventory.removeAt(this.inventory.selectedSlot, 1);
      const added = Math.min(
        CONFIG.vehicles.jerryCanLiters,
        targetVeh.spec.fuelTankSize - targetVeh.kinematics.fuel
      );
      targetVeh.kinematics.fuel = Math.min(
        targetVeh.spec.fuelTankSize,
        targetVeh.kinematics.fuel + CONFIG.vehicles.jerryCanLiters
      );
      this.player.triggerToolUse('pour');
      this.audio.playRefuelGlug();
      this.particles.burst(targetVeh.x, 1.35, targetVeh.z, 12, 0xffb648, 2.3, 0.5);
      this.addFloatingText(`+${Math.round(added)}L Fuel`, '#ffd166', targetVeh.x, 2.0, targetVeh.z);
      this.showToast(`Refueled ${targetVeh.spec.name} with Jerry Can (+${Math.round(added)}L)`, 'action');
      this.syncHeldVisual();
      this.emitHud();
      return;
    }

    // 1c. Left-clicking near an attached Farm Trailer opens its cargo inventory
    const isFarmTool =
      itemId === 'hoe' ||
      itemId === 'watering_can' ||
      itemId === 'sickle' ||
      (itemId !== null && isSeedItem(itemId));
    if (!isFarmTool) {
      const trailerOwner = this.vehicleManager.findNearestTrailer(this.player.x, this.player.z, 3.3);
      if (trailerOwner) {
        this.openVehicleCargoModal(trailerOwner, 'trailer');
        return;
      }
      const cargoVeh = this.vehicleManager.findNearestVehicle(this.player.x, this.player.z, 3.3);
      if (cargoVeh && cargoVeh.spec.cargoSlots > 0) {
        this.openVehicleCargoModal(cargoVeh, 'bed');
        return;
      }
    }

    // 2. Farming tools & seeds act on the highlighted farm plot
    const plot = this.fields.getHighlightedPlot();

    if (itemId === 'hoe') {
      this.player.triggerToolUse('swing');
      if (!plot) {
        this.audio.playHoeThud();
        return;
      }
      if (plot.state === 'grass' || plot.state === 'withered') {
        plot.state = 'plowed';
        plot.cropId = null;
        plot.stage = 0;
        plot.stageProgressMinutes = 0;
        plot.dryMinutes = 0;
        this.fields.syncPlotVisual(plot.id);
        this.fields.triggerPlotBounce(plot.id);
        this.particles.burst(plot.x, getTerrainHeight(plot.x, plot.z) + 0.25, plot.z, 12, 0x6b4326, 2.5, 0.45);
        this.audio.playHoeThud();
        this.addFloatingText('+5 XP', '#ffe478', plot.x, getTerrainHeight(plot.x, plot.z) + 1.0, plot.z);
        this.grantXp(XP_REWARDS.plow);
        this.tutorial.recordAction('plow');
        this.emitHud();
      } else {
        this.audio.playUiClick();
        this.showToast('This plot is already plowed!', 'info');
      }
      return;
    }

    if (itemId && isSeedItem(itemId)) {
      const cropId = ITEMS[itemId].cropId as CropId;
      this.player.triggerToolUse('scatter');
      if (!plot) {
        this.showToast('Stand near a plowed plot to plant seeds', 'info');
        return;
      }
      if (plot.state !== 'plowed') {
        this.audio.playUiClick();
        this.showToast(
          plot.state === 'grass'
            ? 'Plow this grass plot with your Hoe (Key 1) first!'
            : 'This plot already has a crop planted.',
          'info'
        );
        return;
      }
      const removed = this.inventory.removeAt(this.inventory.selectedSlot, 1);
      if (!removed) return;
      plot.state = 'seeded';
      plot.cropId = cropId;
      plot.stage = 0;
      plot.stageProgressMinutes = 0;
      plot.dryMinutes = 0;
      this.fields.syncPlotVisual(plot.id);
      this.fields.triggerPlotBounce(plot.id);
      this.particles.burst(plot.x, getTerrainHeight(plot.x, plot.z) + 0.35, plot.z, 10, CROPS[cropId].colors.seedTint, 2.1, 0.44);
      this.audio.playSeedScatter();
      this.addFloatingText(`Planted ${CROPS[cropId].name}`, '#a7f3a0', plot.x, getTerrainHeight(plot.x, plot.z) + 1.15, plot.z);
      this.grantXp(XP_REWARDS.plant);
      this.tutorial.recordAction('plant');
      this.syncHeldVisual();
      this.emitHud();
      return;
    }

    if (itemId === 'watering_can') {
      if (this.waterLevel <= 0) {
        this.audio.playUiClick();
        this.showToast('Watering can is empty! Refill at the Well or Pond.', 'info');
        return;
      }
      this.player.triggerToolUse('pour');
      if (!plot) {
        this.audio.playWaterSplash();
        return;
      }
      if (plot.state === 'grass') {
        this.audio.playUiClick();
        this.showToast('Plow & plant a plot before watering it.', 'info');
        return;
      }
      this.waterLevel = Math.max(0, this.waterLevel - CONFIG.farming.waterPerPour);
      plot.water = Math.min(100, plot.water + CONFIG.farming.plotWaterAdd);
      plot.dryMinutes = 0;
      this.fields.syncPlotVisual(plot.id);
      this.fields.triggerPlotBounce(plot.id);
      this.particles.burst(plot.x, getTerrainHeight(plot.x, plot.z) + 0.5, plot.z, 14, 0x5bc8fa, 2.4, 0.48);
      this.audio.playWaterSplash();
      this.addFloatingText('Watered', '#7cd8ff', plot.x, getTerrainHeight(plot.x, plot.z) + 1.1, plot.z);
      this.grantXp(XP_REWARDS.water);
      this.tutorial.recordAction('water');
      this.emitHud();
      return;
    }

    if (itemId === 'sickle') {
      this.player.triggerToolUse('slash');
      if (plot && plot.state === 'ready' && plot.cropId) {
        this.harvestPlot(plot);
        return;
      }
      if (plot && plot.state === 'withered') {
        plot.state = 'plowed';
        plot.cropId = null;
        plot.stage = 0;
        plot.dryMinutes = 0;
        this.fields.syncPlotVisual(plot.id);
        this.particles.burst(plot.x, getTerrainHeight(plot.x, plot.z) + 0.3, plot.z, 10, 0x9c8256, 2.3, 0.42);
        this.audio.playSickleHarvest();
        this.showToast('Cleared withered stalks', 'info');
        this.emitHud();
        return;
      }
      // Cut nearby tall grass for hay!
      const grass = this.fields.findNearestTallGrass(this.player.x, this.player.z);
      if (grass) {
        grass.cut = true;
        grass.mesh.visible = false;
        this.particles.burst(grass.x, 0.35, grass.z, 12, 0x76c94b, 2.5, 0.48);
        this.audio.playSickleHarvest();
        this.giveOrDropItem('hay', 1, grass.x, grass.z);
        this.addFloatingText('+1 Fresh Hay', '#ffe97d', grass.x, 1.05, grass.z);
        this.grantXp(XP_REWARDS.cutGrass);
        this.emitHud();
        return;
      }
      this.audio.playSickleHarvest();
      return;
    }


    if (nearest && nearest.type !== 'vehicle') {
      nearest.onInteract();
    }
  }

  private harvestPlot(plot: {
    id: string;
    x: number;
    z: number;
    state: string;
    cropId: CropId | null;
    stage: number;
    stageProgressMinutes: number;
    dryMinutes: number;
  }): void {
    if (!plot.cropId) return;
    const crop = CROPS[plot.cropId];
    const qty = crop.harvestYield;

    this.particles.burst(plot.x, getTerrainHeight(plot.x, plot.z) + 0.55, plot.z, 16, crop.colors.primary, 2.9, 0.55);
    this.particles.burst(plot.x, getTerrainHeight(plot.x, plot.z) + 0.4, plot.z, 8, crop.colors.leaf, 2.2, 0.48);
    this.audio.playSickleHarvest();

    // Multi-harvest crops (like Strawberry) return to regrowStage; others return to plowed soil
    if (crop.regrowStage !== null) {
      plot.state = 'growing';
      plot.stage = crop.regrowStage;
      plot.stageProgressMinutes = 0;
    } else {
      plot.state = 'plowed';
      plot.cropId = null;
      plot.stage = 0;
      plot.stageProgressMinutes = 0;
    }
    plot.dryMinutes = 0;
    this.fields.syncPlotVisual(plot.id);
    this.fields.triggerPlotBounce(plot.id);

    this.giveOrDropItem(crop.cropItemId, qty, plot.x, plot.z);
    this.addFloatingText(`+${qty} ${crop.name}`, crop.colors.uiHex, plot.x, getTerrainHeight(plot.x, plot.z) + 1.3, plot.z);
    this.grantXp(crop.xpOnHarvest);
    this.tutorial.recordAction('harvest');
    this.emitHud();
  }

  private refillWateringCan(wx: number, wz: number): void {
    if(wx===this.world.pondPos.x && wz===this.world.pondPos.z){
      const angle=Math.atan2(this.player.z-wz,this.player.x-wx);
      wx+=Math.cos(angle)*3.1;wz+=Math.sin(angle)*3.1;
      this.world.pondSplash(wx,wz);
    }
    this.waterLevel = CONFIG.farming.maxWaterCan;
    this.player.triggerToolUse('pour');
    this.particles.burst(wx, 0.9, wz, 16, 0x5ccdff, 2.8, 0.52);
    this.audio.playWaterSplash();
    this.addFloatingText('Water Refilled!', '#7cd8ff', this.player.x, 1.7, this.player.z);
    this.showToast('Watering can refilled to 100%!', 'action');
    this.emitHud();
  }

  private giveOrDropItem(itemId: ItemId, count: number, x: number, z: number): void {
    const res = this.inventory.addItem(itemId, count);
    if (res.remainder > 0) {
      this.world.spawnGroundItem(
        itemId,
        res.remainder,
        x + (Math.random() - 0.5) * 0.5,
        z + (Math.random() - 0.5) * 0.5,
        this.interactables,
        (g) => this.pickupGroundItem(g),
        0.5
      );
      this.showToast('Inventory full — extra items dropped on the ground!', 'info');
    }
    this.syncHeldVisual();
  }

  private grantXp(amount: number): void {
    const res = this.progression.addXp(amount);
    if (res.leveledUp) {
      this.audio.playLevelUpFanfare();
      this.particles.burst(this.player.x, 1.2, this.player.z, 24, 0xffe066, 3.8, 0.65);

      for (const reward of res.unlockedRewards) {
        for (const catId of reward.catalogIds) {
          if (WORLD_CATALOG[catId]) {
            WORLD_CATALOG[catId].unlocked = true;
          }
        }
        this.unlockBannerSeq += 1;
        this.activeUnlockBanner = {
          id: this.unlockBannerSeq,
          title: reward.headline,
          subtitle: reward.summary,
          timer: 5.2,
        };
      }

      if (res.unlockedRewards.length === 0) {
        this.unlockBannerSeq += 1;
        this.activeUnlockBanner = {
          id: this.unlockBannerSeq,
          title: `Level ${res.newLevel} Reached!`,
          subtitle: 'Keep tending your crops to grow Sunmeadow Ranch!',
          timer: 4.0,
        };
      }
      reportActivityMilestone(
        `level_${res.newLevel}`,
        `Reached Ranch Level ${res.newLevel}`,
        `Earned ${this.progression.xp} total XP`
      );
    }
  }

  private addCoins(delta: number): void {
    if (delta === 0) return;
    this.coins = Math.max(0, Math.round(this.coins + delta));
    this.coinDelta = delta;
    this.coinDeltaSeq += 1;
    if (delta > 0) {
      this.audio.playCoinChime();
    }
  }

  private addFloatingText(text: string, color: string, wx: number, wy: number, wz: number): void {
    if (!this.settings.gameplay.damageNumbers) return;
    this.floatingTextSeq += 1;
    this.floatingTexts.push({
      id: this.floatingTextSeq,
      text,
      color,
      wx,
      wy,
      wz,
      age: 0,
      life: 1.35,
    });
    if (this.floatingTexts.length > 10) {
      this.floatingTexts.shift();
    }
  }

  // --- 6:00 AM Daily Shipping Box Settlement ---

  private processMorningRollover(): void {
    this.fields.regrowTallGrass();
    this.trails.invalidate();
    this.world.regrowDailyResources();

    // Daily animal breeding & egg hatching check
    const shelters = this.structureManager.structures
      .filter((s) => s.spec.category === 'shelter')
      .map((s) => ({ id: s.instanceId, kind: s.type, capacity: s.spec.capacity }));
    this.animalManager.processDailyBreeding(shelters, (baby, message) => {
      this.particles.burst(baby.x, 0.85, baby.z, 12, 0xff9ec8, 2.3, 0.55);
      this.audio.playHeartChime();
      this.pushNotification(message, 'happy');
    });
    this.assignAnimalHomeAreas();

    const byItem = new Map<ItemId, number>();
    for (let i = 0; i < this.shippingBox.length; i++) {
      const s = this.shippingBox.getSlot(i);
      if (s && s.count > 0) {
        byItem.set(s.itemId, (byItem.get(s.itemId) ?? 0) + s.count);
      }
    }

    if (byItem.size === 0) {
      this.showToast(`Good morning! Day ${this.dayNight.getState().day} has begun.`, 'info');
      return;
    }

    this.shippingBox.clear();
    const entries: ShippingSaleEntry[] = [];
    let totalEarned = 0;

    for (const [itemId, count] of byItem.entries()) {
      const def = ITEMS[itemId];
      const unitPrice = Math.max(1, def.sellPrice);
      const totalPrice = unitPrice * count;
      totalEarned += totalPrice;
      entries.push({
        itemId,
        name: def.name,
        count,
        unitPrice,
        totalPrice,
      });
    }

    this.addCoins(totalEarned);
    const saleXp = Math.max(5, Math.floor(totalEarned / 10) * XP_REWARDS.shipPerTenCoins);
    this.grantXp(saleXp);

    this.dailySummary = {
      day: this.dayNight.getState().day,
      entries,
      totalEarned,
    };
    this.openModal('summary');
    this.saveGame(true);
  }

  // --- Modal, Shop, Chest, Shipping & Land Purchase Public Actions ---

  private selectedHand?:FarmJob;
  private inspectHand(click:boolean){
    if(!this.hands?.some(h=>h.hired) || this.activeModal || this.buildMenuOpen || this.isAnyBuildModeActive() || this.drivingVehicle)return false;
    const near=this.hands.filter(h=>h.hired&&h.rig.root.visible&&Math.hypot(h.rig.root.position.x-this.player.x,h.rig.root.position.z-this.player.z)<3.2);
    if(!near.length)return false;
    if(this.input.pointerLocked||this.cameraController.mode==='first_person')this._rayNdc.set(0,0);
    else this._rayNdc.set(this.input.pointerNdcX,this.input.pointerNdcY);
    this._raycaster.setFromCamera(this._rayNdc,this.camera);
    const hit=near.find(h=>this._raycaster.intersectObject(h.rig.root,true).some(r=>r.object.visible));
    const dist=(h:FarmHand)=>Math.hypot(h.rig.root.position.x-this.player.x,h.rig.root.position.z-this.player.z);
    const hand=hit??(!click?near.sort((a,b)=>dist(a)-dist(b))[0]:undefined);
    if(!hand)return false;
    this.selectedHand=hand.job;
    this.openModal('farm_jobs');
    return true;
  }
  public assignHand(id:FarmJob,duty:import('./farmHands').Duty){
    const hand=this.hands.find(h=>h.job===id&&h.hired);
    if(!hand||this.activeModal!=='farm_jobs')return;
    hand.assign(duty);
    this.selectedHand=id;
    this.audio.playUiClick();this.saveGame(true);this.emitHud();
  }

  public hireFarmHand(id: FarmJob): void {
    if (this.activeModal !== 'farm_jobs') return;
    const job = FARM_JOBS.find(j => j.id === id);
    const hand = this.hands.find(h => h.job === id);
    if (!hand || !job || hand.hired || this.coins < job.fee) return;
    hand.reset(true);
    this.addCoins(-job.fee);
    this.audio.playUiClick();
    this.showToast(job.name + ' joined your farm!', 'action');
    this.saveGame(true);
    this.emitHud();
  }

  private animalStore?:'pets'|'livestock';
  public openModal(modal: ActiveModal, market?:'pets'|'livestock'): void {
    if (modal !== 'settings' && this.mode !== 'playing') return;
    this.animalStore=modal==='animals'?market:undefined;
    this.activeModal = modal;
    this.consoleOpen = false;
    this.input.clearHeldState();
    this.input.exitPointerLock();
    this.audio.playUiClick();
    this.emitHud();
  }

  public openSettings(): void {
    this.openModal('settings');
  }

  public updateSettings(next: GameSettings): void {
    this.settings = sanitizeSettings(next);
    saveSettings(this.settings);
    this.applyAllSettings(this.settings, true);
    this.emitHud();
  }

  public applyGraphicsPreset(preset: QualityPreset): void {
    this.updateSettings(applyQualityPreset(this.settings, preset));
  }

  public resetSettings(): void {
    const fresh: GameSettings = sanitizeSettings({
      ...DEFAULT_SETTINGS,
      autoDetectedPreset: this.settings.autoDetectedPreset,
    });
    this.updateSettings(fresh);
    this.showToast('Settings restored to defaults.', 'info');
  }

  private applyAllSettings(s: GameSettings, updateShadowMap: boolean): void {
    setGlobalOutlineStrength(s.graphics.outlineStrength);

    const drawFar = Math.max(115, Math.min(280, s.graphics.drawDistance));
    this.fog.near = Math.max(46, drawFar * 0.42);
    this.fog.far = drawFar;
    this.camera.far = Math.max(360, drawFar + 180);
    this.camera.updateProjectionMatrix();
    syncOutlineFog(this.fog.color, this.fog.near, this.fog.far);

    if (updateShadowMap && !this.isSoftwareGl) {
      const targetSize = getShadowMapSizeForQuality(s.graphics.shadowQuality);
      if (targetSize !== this.activeShadowMapSize) {
        this.activeShadowMapSize = targetSize;
        this.sunLight.shadow.mapSize.width = targetSize;
        this.sunLight.shadow.mapSize.height = targetSize;
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
        this.sunLight.shadow.needsUpdate = true;
      }
    }

    this.world.setGrassDensity(s.graphics.grassDensity);
    this.world.setParticlesEnabled(s.graphics.particles);
    this.world.wildlifeSystem.setAmbientLifeLevel(s.graphics.ambientLife);
    this.world.forestry.setModelQuality(s.graphics.modelQuality);
    this.weather.configure(s.graphics.rain);
    this.weather.setParticlesEnabled(s.graphics.showRain);
    // Ignore legacy view preferences while immersive cameras are hidden.
    this.cameraController.applySettings({...s.camera, mode:'overhead'}, false);
    this.audio.applySettings(s.audio);
    this.input.applySettings(s.controls, s.camera.pointerLockFirstPerson);
  }

  private fade?:HTMLDivElement;
  private counterGoods(){
    if(this.activeModal!=='cottage'||!this.cottage?.atCounter())return;
    const id=this.cottage.shop?.id;
    const goods:ItemId[]=id==='supermarket'?['crop_carrot','egg_normal','milk_normal','cheese']:
      id==='farm_supply'?['hay']:[];
    return goods.map(id=>({id,name:ITEMS[id].name,price:Math.ceil(ITEMS[id].sellPrice*1.5)}));
  }
  public buyCounterItem(id:ItemId){
    const offer=this.counterGoods()?.find(g=>g.id===id);
    if(!offer)return;
    if(this.coins<offer.price){this.showToast('Not enough cash','info');return}
    if(!this.inventory.addItem(id,1).addedCount){this.showToast('Backpack full','info');return}
    this.addCoins(-offer.price);this.audio.playUiClick();this.emitHud();
  }
  private garageVehicle(){
    if(this.activeModal!=='cottage'||this.cottage?.shop?.id!=='garage'||!this.cottage.atCounter())return;
    const v=this.vehicleManager.findNearestVehicle(this.player.x,this.player.z,14);
    return v&&!v.spec.isHorseDrawn?v:undefined;
  }
  private garageOptions(){
    const v=this.garageVehicle();
    if(v)return {name:v.spec.name,repair:Math.ceil((100-v.condition)*2),wheels:v.roadWheels};
  }
  public garageService(kind:'repair'|'wheels'){
    const v=this.garageVehicle(),offer=this.garageOptions();
    if(!v||!offer)return;
    const cost=kind==='repair'?offer.repair:offer.wheels?0:120;
    if(!cost)return;
    if(this.coins<cost){this.showToast('Not enough cash','info');return}
    if(kind==='repair')v.condition=100;else v.fitRoadWheels();
    this.addCoins(-cost);this.emitHud();
  }
  private resting = false;
  private resumeRoom = false;
  private sleepUntilMorning(){
    this.transition('Sleeping until morning…', () => {
      const minutes = this.dayNight.advanceToNextMorning();
      this.weather.update(0,minutes,this.player.x,this.player.z);
      this.world.digTerrain.update(0, minutes);
      this.fields.stepAllPlots(.016, minutes, true, this.weather.isRaining);
      this.applyDayNightLighting();
      this.input.clearHeldState();
      this.processMorningRollover();
      if (this.dailySummary) this.resumeRoom = true;
      else this.saveGame(true);
      this.emitHud();
    });
  }
  private resumeShop=false;
  private transition(title:string,change:()=>void,blackout=false){
    if(this.fade)return;
    const panel=this.fade=document.createElement('div');
    panel.style.cssText='position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:#19141d;color:#fff0ce;font:bold 24px Georgia';
    if(blackout)panel.style.background='#000';
    panel.textContent=title;
    document.body.appendChild(panel);
    const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?1:230;
    panel.animate([{opacity:0},{opacity:1}],duration).onfinish=()=>{
      if(this.fade!==panel)return;
      change();
      panel.animate([{opacity:1},{opacity:0}],{duration,delay:90,fill:'both'}).onfinish=()=>{
        panel.remove();
        this.fade=undefined;
      };
    };
  }

  private enterRoom(shop?:import('./city').CityBuilding){
    if(this.activeModal || this.isAnyBuildModeActive() || this.buildMenuOpen || this.drivingVehicle || this.consoleOpen)return;
    this.transition(shop?.name??'Ranch house',()=>{
      this.cottage??=new CottageRoom(this.mats);
      this.cottage.enter(shop);
      this.shopCall=2;
      this.input.insideCottage=()=>this.activeModal==='cottage';
      this.openModal('cottage');
    });
  }

  public closeModal():void{
    this.selectedHand=undefined;
    if(this.activeModal==='cottage'){
      if(this.cottage?.stairCommitted)return;
      this.resting = false;
      this.transition(this.cottage?.shop?'City streets':'Sunmeadow Ranch',()=>this.finishClose());
    }else if(this.resumeRoom){
      this.resumeRoom = false;
      this.dailySummary = null;
      this.openModal('cottage');
    }else if(this.resumeShop){
      this.resumeShop=false;
      this.openModal('cottage');
    }else this.finishClose();
  }

  private finishClose(): void {
    if (this.activeModal === null) return;
    if (this.activeModal === 'summary') {
      this.dailySummary = null;
    }
    if (this.activeModal === 'trailer') {
      this.activeCargoVehicle = null;
    }
    if (this.activeModal === 'rename_animal') {
      this.activeRenameAnimalId = null;
    }
    this.activeModal = null;
    this.input.clearHeldState();
    this.audio.playUiClick();
    if (this.mode === 'playing' && !this.structureManager.isPlacementActive()) {
      this.input.requestPointerLock();
    }
    this.emitHud();
  }

  public toggleInventory(): void {
    if (this.mode !== 'playing') return;
    if (this.activeModal === 'inventory') {
      this.closeModal();
    } else {
      this.openModal('inventory');
    }
  }

  public toggleRanchBook(): void {
    if (this.mode !== 'playing') return;
    if (this.activeModal === 'ranch_book') {
      this.closeModal();
    } else {
      this.openModal('ranch_book');
    }
  }

  public openVehicleCargoModal(vehicle: Vehicle, kind: 'bed' | 'trailer'): void {
    if (this.mode !== 'playing') return;
    this.activeCargoVehicle = vehicle;
    this.activeCargoKind = kind;
    this.openModal('trailer');
  }

  private getContainer(kind: ContainerKind): SlotContainer {
    if (kind === 'chest') return this.chest;
    if (kind === 'shipping') return this.shippingBox;
    if (kind === 'trailer' && this.activeCargoVehicle) {
      return this.activeCargoKind === 'trailer'
        ? this.activeCargoVehicle.trailerCargo
        : this.activeCargoVehicle.cargo;
    }
    return this.inventory;
  }

  public organize(cmd:BagCommand):string {
    const open=this.activeModal;
    if(open!=='inventory'&&open!=='chest'&&open!=='shipping'&&open!=='trailer')return 'Storage closed';
    if(open==='trailer'&&!this.activeCargoVehicle)return 'Cargo unavailable';
    const result=applyBagCommand(this.inventory,open,this.getContainer(open),cmd);
    if(/^(Moved|Swapped|Stacked|Split off|Sorted)/.test(result)){
      if(cmd.action!=='sort'&&cmd.to.kind==='shipping')this.tutorial.recordAction('ship');
      if(open==='trailer')this.activeCargoVehicle?.syncCargoVisuals();
      this.inventory.selectSlot(this.inventory.selectedSlot);
      this.audio.playUiClick();
      this.syncHeldVisual();
      this.emitHud();
    }
    return result;
  }

  public selectSeedCrop(cropId: CropId): void {
    this.inventory.selectSeedCrop(cropId);
    this.syncHeldVisual();
    this.audio.playUiClick();
    this.tutorial.recordAction('select_seed');
    this.emitHud();
  }

  public buySeed(cropId: CropId, quantity = 1): void {
    const crop = CROPS[cropId];
    if (!crop) return;
    if (!this.progression.isCropUnlocked(cropId)) {
      this.showToast(`Reach Level ${crop.unlockLevel} to unlock ${crop.name} seeds!`, 'info');
      return;
    }
    const cost = crop.seedPrice * quantity;
    if (this.coins < cost) {
      this.audio.playUiClick();
      this.showToast(`Need $${cost} (you have ${this.coins})`, 'info');
      return;
    }
    const added = this.inventory.addItem(crop.seedItemId, quantity);
    if (added.addedCount <= 0) {
      this.showToast('Inventory is full! Store items in your chest.', 'info');
      return;
    }
    const actualCost = crop.seedPrice * added.addedCount;
    this.addCoins(-actualCost);
    this.audio.playCoinChime();
    this.syncHeldVisual();
    this.showToast(`Bought ${crop.name} Seeds x${added.addedCount} (-$${actualCost})`, 'action');
    this.emitHud();
  }

  public confirmLandExpansionPurchase(): void {
    if (!this.landManager.isStarterBarrierActive()) {
      this.closeModal();
      return;
    }
    const price = CONFIG.farming.landExpansionPrice;
    if (this.coins < price) {
      this.audio.playUiClick();
      this.showToast(`Need $${price} to expand your ranch!`, 'info');
      return;
    }
    this.addCoins(-price);
    this.unlockZone('meadow_ring');
    this.audio.playLevelUpFanfare();
    // Celebratory particle bursts along the old south/east barrier line
    const r = CONFIG.world.starterPlayableRadius;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.particles.burst(Math.cos(a) * r, 1.0, Math.sin(a) * r, 8, 0xffe066, 3.6, 0.7);
    }
    this.unlockBannerSeq += 1;
    this.activeUnlockBanner = {
      id: this.unlockBannerSeq,
      title: 'Meadow Ring Unlocked!',
      subtitle: 'The starter barrier is removed — your ranch is now 38m wide!',
      timer: 5.0,
    };
    this.closeModal();
    this.saveGame(true);
  }

  public dismissTutorial(): void {
    this.tutorial.dismiss();
    this.audio.playUiClick();
    this.emitHud();
  }

  public setMasterVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.audio.setMasterVolume(clamped);
    this.settings = {
      ...this.settings,
      audio: { ...this.settings.audio, masterVolume: clamped },
    };
    saveSettings(this.settings);
    this.emitHud();
  }

  // --- Stage 4: Vehicle Dealer, Garage, Fuel Pump & Fleet Actions ---

  private findClearVehicleSpawn(
    originX: number,
    originZ: number,
    radius: number,
    preferredYaw = 0,
    preferNearOrigin = false
  ): { x: number; z: number; yaw: number } {
    const maxR = originZ>250?3000:Math.max(4, this.landManager.getPlayableRadius() - radius - 0.8);
    const colliders = this.buildAllColliders(null);

    const isClear = (cx: number, cz: number): boolean => {
      if (Math.hypot(cx, cz) > maxR) return false;
      if (Math.hypot(cx - this.player.x, cz - this.player.z) < radius + 0.9) return false;
      for (const c of colliders) {
        if (c.kind === 'circle') {
          if (Math.hypot(cx - c.x, cz - c.z) < radius + c.radius + 0.35) return false;
        } else {
          const approx = Math.hypot(c.halfW, c.halfD) * 0.88;
          if (Math.hypot(cx - c.x, cz - c.z) < radius + approx + 0.3) return false;
        }
      }
      return true;
    };

    const angleOffsets = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.75, -2.75, Math.PI];

    if (preferNearOrigin) {
      const nearDists = [radius + 1.15, radius + 2.0, radius + 3.4, radius + 5.4, radius + 8.0];
      for (const d of nearDists) {
        for (const a of angleOffsets) {
          const ang = preferredYaw + a;
          const cx = originX + Math.sin(ang) * d;
          const cz = originZ + Math.cos(ang) * d;
          if (isClear(cx, cz)) return { x: cx, z: cz, yaw: preferredYaw };
        }
      }
    }

    // Preferred ranch delivery spots (garage bay if empty, open yard near dealer, south driveway)
    const presetSpots: [number, number, number][] = [
      ...(this.world.isGarageBuilt()
        ? ([[this.world.garagePos.x, this.world.garagePos.z + 0.2, 0]] as [number, number, number][])
        : []),
      [originX + 4.2, originZ - 0.8, 0],
      [originX - 4.4, originZ - 1.2, 0],
      [2.8, 9.6, 0],
      [-8.5, 11.4, 0],
      [7.8, 10.2, 0],
      [0, 12.2, 0],
    ];
    for (const [px, pz, pyaw] of presetSpots) {
      if (isClear(px, pz)) return { x: px, z: pz, yaw: pyaw };
    }

    const dists = [4.2, 6.8, 9.6, 13.0, 16.5];
    for (const d of dists) {
      for (const a of angleOffsets) {
        const ang = preferredYaw + a;
        const cx = originX + Math.sin(ang) * d;
        const cz = originZ + Math.cos(ang) * d;
        if (isClear(cx, cz)) return { x: cx, z: cz, yaw: preferredYaw };
      }
    }

    clampToIsland(originX + 3.2, originZ, radius, this.landManager.getPlayableRadius(), this._spawnPos, 0.5);
    return { x: this._spawnPos.x, z: this._spawnPos.z, yaw: preferredYaw };
  }

  public buyVehicle(vehicleId: VehicleId): boolean {
    const spec = VEHICLES[vehicleId];
    if (!spec) return false;
    if (!this.allVehiclesUnlocked && this.progression.level < spec.unlockLevel) {
      this.audio.playUiClick();
      this.showToast(`Reach Level ${spec.unlockLevel} to unlock ${spec.name}!`, 'info');
      return false;
    }
    if (this.coins < spec.price) {
      this.audio.playUiClick();
      this.showToast(`Need $${spec.price} (you have ${this.coins})`, 'info');
      return false;
    }
    const dealer=CITY_BUILDINGS.find(b=>b.service==='dealer')!;
    const spot = biome(this.player.x,this.player.z).id==='city'
      ?this.findClearVehicleSpawn(dealer.x,dealer.street,spec.collisionRadius,Math.PI,true)
      :this.findClearVehicleSpawn(this.world.dealerPos.x, this.world.dealerPos.z, spec.collisionRadius, 0);
    const v = this.vehicleManager.spawnVehicle(vehicleId, spot.x, spot.z, spot.yaw);
    v.parkedInGarage = this.world.isInsideGarage(v.x, v.z);
    this.addCoins(-spec.price);
    this.audio.playLevelUpFanfare();
    this.particles.burst(v.x, 1.1, v.z, 18, 0xffe478, 3.4, 0.62);
    this.addFloatingText(`Delivered ${spec.name}!`, '#ffe478', v.x, 2.2, v.z);
    this.showToast(`Purchased ${spec.name}! Walk up and press F to drive.`, 'vehicle');
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public sellVehicle(instanceId: string): boolean {
    const v = this.vehicleManager.vehicles.find((veh) => veh.instanceId === instanceId);
    if (!v) return false;
    if (this.drivingVehicle === v || this.boarding?.vehicle === v) {
      this.showToast('Exit the vehicle before selling it!', 'info');
      return false;
    }
    // Return attached implement to inventory if attached
    if (v.attachmentId) {
      const attItem = ATTACHMENTS[v.attachmentId].itemId;
      this.giveOrDropItem(attItem, 1, v.x, v.z);
    }
    const refund = Math.round(v.spec.price * v.spec.sellRefundRatio);
    this.particles.burst(v.x, 1.0, v.z, 14, 0xffe066, 3.0, 0.52);
    this.vehicleManager.removeVehicle(v);
    if (this.activeCargoVehicle === v) {
      this.activeCargoVehicle = null;
    }
    this.addCoins(refund);
    this.showToast(`Sold ${v.spec.name} for +$${refund}`, 'action');
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public buyAttachment(attachmentId: AttachmentId): boolean {
    const att = ATTACHMENTS[attachmentId];
    if (!att) return false;
    if (!this.allVehiclesUnlocked && this.progression.level < att.unlockLevel) {
      this.audio.playUiClick();
      this.showToast(`Reach Level ${att.unlockLevel} to unlock ${att.name}!`, 'info');
      return false;
    }
    if (this.coins < att.price) {
      this.audio.playUiClick();
      this.showToast(`Need $${att.price} (you have ${this.coins})`, 'info');
      return false;
    }
    const res = this.inventory.addItem(att.itemId, 1);
    if (res.addedCount <= 0) {
      this.showToast('Inventory is full! Store items in your chest first.', 'info');
      return false;
    }
    this.addCoins(-att.price);
    this.audio.playCoinChime();
    this.syncHeldVisual();
    this.showToast(`Bought ${att.name}! Drive a tractor and press G to attach.`, 'action');
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public buyJerryCan(): boolean {
    const price = CONFIG.vehicles.jerryCanPrice;
    if (this.coins < price) {
      this.audio.playUiClick();
      this.showToast(`Need $${price} for a Fuel Jerry Can.`, 'info');
      return false;
    }
    const res = this.inventory.addItem('jerry_can', 1);
    if (res.addedCount <= 0) {
      this.showToast('Inventory is full!', 'info');
      return false;
    }
    this.addCoins(-price);
    this.audio.playCoinChime();
    this.syncHeldVisual();
    this.showToast('Bought Fuel Jerry Can! Equip it and left-click next to a vehicle.', 'action');
    this.emitHud();
    return true;
  }

  public buildGarage(): boolean {
    if (this.world.isGarageBuilt()) {
      this.showToast('Your Ranch Garage is already built!', 'info');
      return false;
    }
    if (!this.allVehiclesUnlocked && this.progression.level < CONFIG.vehicles.garageUnlockLevel) {
      this.audio.playUiClick();
      this.showToast(`Reach Level ${CONFIG.vehicles.garageUnlockLevel} to build the Garage!`, 'info');
      return false;
    }
    if (this.coins < CONFIG.vehicles.garagePrice) {
      this.audio.playUiClick();
      this.showToast(`Need $${CONFIG.vehicles.garagePrice} to build the Garage.`, 'info');
      return false;
    }
    this.addCoins(-CONFIG.vehicles.garagePrice);
    this.world.setGarageBuilt(true);
    for (const v of this.vehicleManager.vehicles) {
      v.parkedInGarage = this.world.isInsideGarage(v.x, v.z);
    }
    this.audio.playLevelUpFanfare();
    this.particles.burst(this.world.garagePos.x, 1.8, this.world.garagePos.z, 26, 0xffe478, 4.4, 0.72);
    this.unlockBannerSeq += 1;
    this.activeUnlockBanner = {
      id: this.unlockBannerSeq,
      title: 'Ranch Garage Built!',
      subtitle: 'Drive straight into the open bay west of the farmhouse for protected parking.',
      timer: 5.0,
    };
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public refuelNearestVehicle(free = false): boolean {
    let target: Vehicle | null = this.drivingVehicle;
    if (!target) {
      target = this.vehicleManager.findNearestVehicle(
        this.player.x,
        this.player.z,
        7.5
      );
    }
    if (!target) {
      target = this.vehicleManager.findNearestVehicle(this.player.x, this.player.z, 5.0);
    }
    if (!target) {
      this.audio.playUiClick();
      this.showToast('Park a vehicle near the Fuel Pump to refuel it.', 'info');
      return false;
    }
    if (target.spec.isHorseDrawn || target.spec.fuelTankSize <= 0) {
      this.showToast(`${target.spec.name} is horse-drawn and never needs fuel!`, 'info');
      return false;
    }
    const missing = target.spec.fuelTankSize - target.kinematics.fuel;
    if (missing <= 0.4) {
      this.showToast(`${target.spec.name} fuel tank is already full!`, 'info');
      return false;
    }
    const cost = free ? 0 : Math.max(2, Math.ceil(missing * CONFIG.vehicles.fuelPricePerLiter));
    if (!free && this.coins < cost) {
      // Partial refuel with remaining coins if player has at least 2 coins
      if (this.coins < 2) {
        this.audio.playUiClick();
        this.showToast(`Need $${cost} to fill the tank!`, 'info');
        return false;
      }
      const affordableLiters = this.coins / CONFIG.vehicles.fuelPricePerLiter;
      const spent = this.coins;
      target.kinematics.fuel = Math.min(target.spec.fuelTankSize, target.kinematics.fuel + affordableLiters);
      this.addCoins(-spent);
      this.audio.playRefuelGlug();
      this.particles.burst(target.x, 1.4, target.z, 14, 0xffb84d, 2.6, 0.5);
      this.addFloatingText(`+${Math.round(affordableLiters)}L Fuel`, '#ffd166', target.x, 2.2, target.z);
      this.showToast(`Partially refueled ${target.spec.name} (-$${spent})`, 'action');
      this.emitHud();
      return true;
    }
    target.kinematics.fuel = target.spec.fuelTankSize;
    if (cost > 0) this.addCoins(-cost);
    this.audio.playRefuelGlug();
    this.particles.burst(target.x, 1.4, target.z, 16, 0xffc14d, 2.7, 0.55);
    this.addFloatingText('Tank Full!', '#ffd166', target.x, 2.2, target.z);
    this.showToast(
      cost > 0
        ? `Refueled ${target.spec.name} to 100% (-$${cost})`
        : `Refueled ${target.spec.name} to 100%!`,
      'action'
    );
    this.emitHud();
    return true;
  }

  // --- Stage 5: Animals, Shelters, Pens, Placement Mode & Ranch Book Actions ---

  private pushNotification(text: string, tone: NotificationFeedItem['tone'] = 'info'): void {
    this.notificationSeq += 1;
    this.notifications.push({
      id: this.notificationSeq,
      text,
      tone,
      timer: 7.5,
    });
    if (this.notifications.length > 3) {
      this.notifications.shift();
    }
    this.emitHud();
  }

  private assignAnimalHomeAreas(): void {
    this.structureManager.recomputePastures(this.construction.getFenceSegments());
    const shelters = this.structureManager.structures.filter((s) => s.spec.category === 'shelter');
    const pastures = this.structureManager.pastures;

    for (const a of this.animalManager.animals) {
      if (a.species === 'dog') {
        a.unenclosedWarning = false;
        a.homeArea.enclosed = true;
        continue;
      }

      // 1. Check if animal sits inside a closed fence pasture (no open gate)
      const containingPasture = pastures.find(
        (p) => !p.hasOpenGate && isPointInPolygon(a.x, a.z, p.polygon)
      );
      // 2. Find matching shelter
      const matchingShelter =
        shelters.find((s) => s.instanceId === a.homeArea.shelterId) ??
        shelters.find((s) => a.spec.shelterType !== 'none' && s.spec.shelterKind === a.spec.shelterType) ??
        null;

      if (containingPasture) {
        a.homeArea = {
          x: containingPasture.centerX,
          z: containingPasture.centerZ,
          radius: Math.max(4.0, Math.sqrt(containingPasture.area / Math.PI)),
          shelterId: matchingShelter ? matchingShelter.instanceId : null,
          enclosed: true,
          polygon: containingPasture.polygon,
        };
        a.unenclosedWarning = false;
      } else if (matchingShelter) {
        const door = this.structureManager.getShelterDoorWorld(matchingShelter);
        a.homeArea = {
          x: door.x,
          z: door.z,
          radius: 6.5,
          shelterId: matchingShelter.instanceId,
          enclosed: true,
        };
        a.unenclosedWarning = false;
      } else {
        a.homeArea.enclosed = false;
        a.homeArea.polygon = undefined;
        a.homeArea.shelterId = null;
        a.unenclosedWarning = true;
      }
    }
  }

  private findClearAnimalSpawn(originX: number, originZ: number, radius: number): { x: number; z: number } {
    const maxR = Math.max(4, this.landManager.getPlayableRadius() - radius - 0.8);
    const colliders = this.buildAllColliders(null);
    const isClear = (cx: number, cz: number): boolean => {
      if (Math.hypot(cx, cz) > maxR) return false;
      for (const c of colliders) {
        const r = c.kind === 'circle' ? c.radius : Math.hypot(c.halfW, c.halfD) * 0.82;
        if (Math.hypot(cx - c.x, cz - c.z) < radius + r + 0.25) return false;
      }
      for (const a of this.animalManager.animals) {
        if (Math.hypot(cx - a.x, cz - a.z) < radius + a.effectiveRadius + 0.85) return false;
      }
      return true;
    };
    const angles = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI];
    for (const dist of [1.8, 3.0, 4.5, 6.5]) {
      for (const ang of angles) {
        const cx = originX + Math.cos(ang) * dist;
        const cz = originZ + Math.sin(ang) * dist;
        if (isClear(cx, cz)) return { x: cx, z: cz };
      }
    }
    clampToIsland(originX, originZ + 2.2, radius, this.landManager.getPlayableRadius(), this._spawnPos, 0.5);
    return { x: this._spawnPos.x, z: this._spawnPos.z };
  }

  private grantFirstAnimalGiftTools(): void {
    if (this.firstAnimalGiftGiven) return;
    this.firstAnimalGiftGiven = true;
    this.giveOrDropItem('feed_bucket', 1, this.player.x, this.player.z);
    this.giveOrDropItem('shears', 1, this.player.x, this.player.z);
    this.giveOrDropItem('milking_bucket', 1, this.player.x, this.player.z);
    this.unlockBannerSeq += 1;
    this.activeUnlockBanner = {
      id: this.unlockBannerSeq,
      title: 'Rancher Starter Kit Gifted!',
      subtitle: 'Received Feed Bucket, Wool Shears & Milking Bucket for your first animal!',
      timer: 5.0,
    };
  }

  public buyAnimal(species: AnimalId,livestockVariant=0): boolean {
    if(this.activeModal==='animals'&&this.animalStore&&(species==='dog')!==(this.animalStore==='pets'))return false;
    const spec = ANIMALS[species];
    if (!spec) return false;
    if (!this.allAnimalsUnlocked && this.progression.level < spec.unlockLevel) {
      this.audio.playUiClick();
      this.showToast(`Reach Level ${spec.unlockLevel} to unlock ${spec.name}!`, 'info');
      return false;
    }
    if (this.coins < spec.buyPrice) {
      this.audio.playUiClick();
      this.showToast(`Need $${spec.buyPrice} (you have ${this.coins})`, 'info');
      return false;
    }

    // Check matching shelters for spawn location & capacity
    const matchingShelters =
      spec.shelterType !== 'none'
        ? this.structureManager.structures.filter(
            (s) => s.spec.category === 'shelter' && s.spec.shelterKind === spec.shelterType
          )
        : [];
    let spawnOriginX = this.world.animalMarketPos.x;
    let spawnOriginZ = this.world.animalMarketPos.z + 2.4;
    let chosenShelterId: string | null = null;

    if (matchingShelters.length > 0) {
      const totalCap = matchingShelters.reduce((acc, s) => acc + s.spec.capacity, 0);
      const currentCount = this.animalManager.animals.filter(
        (a) => a.spec.shelterType === spec.shelterType
      ).length;
      if (currentCount >= totalCap) {
        this.audio.playUiClick();
        this.showToast(
          `Your ${matchingShelters[0].spec.name} is at full capacity (${currentCount}/${totalCap})! Build another shelter.`,
          'info'
        );
        return false;
      }
      const shelter = matchingShelters[0];
      const door = this.structureManager.getShelterDoorWorld(shelter);
      spawnOriginX = door.x;
      spawnOriginZ = door.z;
      chosenShelterId = shelter.instanceId;
    } else if (this.structureManager.pastures.length > 0) {
      const p = this.structureManager.pastures[0];
      spawnOriginX = p.centerX;
      spawnOriginZ = p.centerZ;
    }

    const spot = this.findClearAnimalSpawn(spawnOriginX, spawnOriginZ, spec.collisionRadius);
    const animal = this.animalManager.spawnAnimal(species, spot.x, spot.z, {
      variant:species==='horse'?undefined:livestockVariant,
      homeArea: {
        x: spawnOriginX,
        z: spawnOriginZ,
        radius: 6.5,
        shelterId: chosenShelterId,
        enclosed: Boolean(chosenShelterId || species === 'dog'),
      },
    });
    this.assignAnimalHomeAreas();
    this.addCoins(-spec.buyPrice);
    this.grantFirstAnimalGiftTools();
    this.audio.playAnimalSound(species, this.player.x, this.player.z, animal.x, animal.z, animal);
    this.particles.burst(animal.x, 0.9, animal.z, 16, 0xffe478, 3.0, 0.58);
    this.addFloatingText(`Welcome ${animal.name}!`, '#ffe478', animal.x, 1.8, animal.z);
    this.pushNotification(
      animal.unenclosedWarning
        ? `${animal.name} arrived! Build a shelter/fence or hold Shift to herd.`
        : `${animal.name} the ${animal.spec.name} joined your ranch!`,
      'happy'
    );
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public sellAnimal(instanceId: string): boolean {
    const a = this.animalManager.animals.find((x) => x.instanceId === instanceId);
    if (!a) return false;
    const price = a.getSellPrice();
    this.particles.burst(a.x, 0.9, a.z, 12, 0xffe066, 2.8, 0.5);
    this.animalManager.removeAnimal(a);
    if (this.trackedAnimalId === instanceId) {
      this.trackedAnimalId = null;
      this.trackedAnimalTimer = 0;
    }
    this.addCoins(price);
    this.showToast(`Sold ${a.name} (${a.spec.name}) for +$${price}`, 'action');
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public startStructurePlacement(type: StructureTypeId): boolean {
    const spec = ANIMAL_STRUCTURES[type];
    if (!spec) return false;
    if (!this.allAnimalsUnlocked && this.progression.level < spec.unlockLevel) {
      this.audio.playUiClick();
      this.showToast(`Reach Level ${spec.unlockLevel} to unlock ${spec.name}!`, 'info');
      return false;
    }
    if (this.coins < spec.price) {
      this.audio.playUiClick();
      this.showToast(`Need $${spec.price} (you have ${this.coins})`, 'info');
      return false;
    }
    this.activeModal = null;
    this.consoleOpen = false;
    this.input.clearHeldState();
    this.input.exitPointerLock();
    const facing = this.player.getFacingVector();
    this.structureManager.startPlacement(
      type,
      this.player.x + facing.x * 5.0,
      this.player.z + facing.z * 5.0
    );
    this.updatePlacementPreviewFromCursor();
    this.audio.playUiClick();
    this.emitHud();
    return true;
  }

  public cancelStructurePlacement(): void {
    if (!this.structureManager.isPlacementActive()) return;
    this.structureManager.cancelPlacement();
    this.audio.playUiClick();
    this.showToast('Placement cancelled', 'info');
    this.emitHud();
  }

  private updatePlacementPreviewFromCursor(): void {
    if (!this.structureManager.isPlacementActive()) return;
    const hit=this.raycastPointerToGround();
    const tx=hit?.x ?? this.player.x;
    const tz=hit?.z ?? this.player.z+4.5;
    this._plotCenterScratch.length = 0;
    for (let i = 0; i < this.fields.plots.length; i++) {
      const p = this.fields.plots[i].data;
      this._plotCenterScratch.push({ x: p.x, z: p.z });
    }
    const colliders = this.buildAllColliders(null);
    this.structureManager.updatePlacementPosition(
      tx,
      tz,
      this.structureManager.activePlacement?.moving ? Infinity : this.landManager.getPlayableRadius(),
      colliders,
      this._plotCenterScratch
    );
  }

  private confirmStructurePlacement(): void {
    const active = this.structureManager.activePlacement;
    if (!active) return;
    this.updatePlacementPreviewFromCursor();
    if (!active.valid) {
      this.audio.playUiClick();
      this.showToast(active.reason ?? 'Cannot place here!', 'info');
      return;
    }
    const price=active.moving ? CONFIG.building.moveFee : active.spec.price;
    if(this.coins<price) {
      this.showToast('Need '+price+' cash to place this structure.', 'info');
      this.structureManager.cancelPlacement();
      this.emitHud();
      return;
    }
    const { type, spec, x, z, rotationY } = active;
    this.structureManager.cancelPlacement();
    if(active.moving) this.structureManager.relocate(active.moving,x,z,rotationY);
    else this.structureManager.placeStructure(type,x,z,rotationY);
    this.addCoins(-price);
    this.assignAnimalHomeAreas();
    this.audio.playDrop();
    this.particles.burst(x, 0.7, z, 18, 0xffe478, 3.2, 0.58);
    this.addFloatingText(`Built ${spec.name}!`, '#ffe478', x, 2.0, z);
    this.pushNotification(`Placed ${spec.name} on your ranch!`, 'happy');
    this.saveGame(true);
    this.emitHud();
  }

  public buyAnimalSupply(itemId: ItemId, qty = 1): boolean {
    const def = ITEMS[itemId];
    const unitPrice = def?.buyPrice ?? 0;
    if (!def || unitPrice <= 0) return false;
    const cost = unitPrice * qty;
    if (this.coins < cost) {
      this.audio.playUiClick();
      this.showToast(`Need $${cost} (you have ${this.coins})`, 'info');
      return false;
    }
    const res = this.inventory.addItem(itemId, qty);
    if (res.addedCount <= 0) {
      this.showToast('Inventory is full! Store items in your chest first.', 'info');
      return false;
    }
    const actualCost = unitPrice * res.addedCount;
    this.addCoins(-actualCost);
    this.audio.playCoinChime();
    this.syncHeldVisual();
    this.showToast(`Bought ${def.name} x${res.addedCount} (-$${actualCost})`, 'action');
    this.emitHud();
    return true;
  }

  public openRenameAnimal(instanceId: string): void {
    const a = this.animalManager.animals.find((x) => x.instanceId === instanceId);
    if (!a) return;
    this.activeRenameAnimalId = instanceId;
    this.openModal('rename_animal');
  }

  public renameAnimal(instanceId: string, newName: string): void {
    const a = this.animalManager.animals.find((x) => x.instanceId === instanceId);
    if (!a) return;
    const cleaned = newName.trim().slice(0, 20);
    if (cleaned.length > 0) {
      a.name = cleaned;
      this.showToast(`Renamed to ${cleaned}!`, 'action');
      this.saveGame(true);
    }
    if (this.activeModal === 'rename_animal') {
      this.closeModal();
    } else {
      this.emitHud();
    }
  }

  public toggleDogStay(instanceId: string): void {
    const a = this.animalManager.animals.find((x) => x.instanceId === instanceId && x.species === 'dog');
    if (!a) return;
    a.dogStaying = !a.dogStaying;
    a.triggerPetBounce();
    this.audio.playAnimalSound('dog', this.player.x, this.player.z, a.x, a.z, a);
    this.showToast(a.dogStaying ? `${a.name} will Stay here.` : `${a.name} is Following you!`, 'action');
    this.emitHud();
  }

  public trackAnimal(instanceId: string): void {
    const a = this.animalManager.animals.find((x) => x.instanceId === instanceId);
    if (!a) return;
    this.trackedAnimalId = instanceId;
    this.trackedAnimalTimer = 9.5;
    if (this.activeModal !== null) {
      this.closeModal();
    }
    this.showToast(`Tracking ${a.name} — follow the golden arrow!`, 'info');
    this.emitHud();
  }

  private petAnimalInWorld(animal: Animal): void {
    // Second quick E press while already bouncing opens quick Rename / Dog Stay dialog!
    if (animal.petBounceTimer > 0.05) {
      this.openRenameAnimal(animal.instanceId);
      return;
    }
    animal.stats.happiness = Math.min(100, animal.stats.happiness + 12);
    animal.triggerPetBounce();
    this.audio.playHeartChime();
    this.audio.playAnimalSound(animal.species, this.player.x, this.player.z, animal.x, animal.z, animal);
    this.particles.burst(animal.x, 1.05, animal.z, 10, 0xff7aa8, 2.3, 0.56);
    this.addFloatingText(`${animal.name} ♥`, '#ff94bb', animal.x, 1.6, animal.z);
    this.grantXp(XP_REWARDS.petAnimal);
    this.emitHud();
  }

  // --- Stage 6: Build Menu, Construction, Materials, Crafting & Building Tools ---

  public isAnyBuildModeActive(): boolean {
    return (
      this.structureManager.isPlacementActive() ||
      this.construction.activeBuildId !== null ||
      (this.buildToolMode !== 'none' && this.buildToolMode !== 'place')
    );
  }

  private getCenterCrosshairRay(): THREE.Ray {
    this._rayNdc.set(0, 0);
    this._raycaster.setFromCamera(this._rayNdc, this.camera);
    return this._raycaster.ray;
  }

  private raycastPointerToGround(): { x: number; z: number } | null {
    if (this.input.pointerLocked || (this.cameraController.mode === 'first_person' && !this.isAnyBuildModeActive())) {
      this._rayNdc.set(0, 0);
    } else {
      this._rayNdc.set(this.input.pointerNdcX, this.input.pointerNdcY);
    }
    this._raycaster.setFromCamera(this._rayNdc, this.camera);
    if (this._raycaster.ray.intersectPlane(this._groundPlane, this._rayHit)) {
      if (this.construction.activeBuildId || this.buildToolMode !== 'none' || this.structureManager.activePlacement || this.inventory.getSelectedStack()?.itemId==='shovel') {
        const ray = this._raycaster.ray;
        if (ray.direction.y >= -0.04) return null;
        for (let i = 0; i < 6; i++) {
          const y = getTerrainHeight(this._rayHit.x, this._rayHit.z);
          if (Math.abs(y - this._rayHit.y) < 0.01) break;
          ray.at((y - ray.origin.y) / ray.direction.y, this._rayHit);
        }
      }
      return { x: this._rayHit.x, z: this._rayHit.z };
    }
    return null;
  }

  private getAimedGroundPoint(maxReach: number): { x: number; z: number } {
    const hit = this.raycastPointerToGround();
    if (hit) {
      const dist = Math.hypot(hit.x - this.player.x, hit.z - this.player.z);
      if (dist <= maxReach + 1.5) return hit;
    }
    const facing = this.player.getFacingVector();
    return {
      x: this.player.x + facing.x * 1.9,
      z: this.player.z + facing.z * 1.9,
    };
  }

  private buildDigValidationContext(): DigValidationContext {
    const animalPenZones = this.structureManager.structures
      .filter((s) => s.spec.category === 'shelter')
      .map((s) => ({ x: s.x, z: s.z, radius: 7.5 }));
    return {
      isPointOwned: (x, z) => this.landManager.isPointOwned(x, z),
      paved:(x,z)=>this.construction.pavedAt(x,z,.5),
      occupiedByField: (x,z) => this.fields.plots.some(({data:p}) =>
        Math.abs(p.x-x) < 1.06 + .56 && Math.abs(p.z-z) < 1.06 + .56),
      colliders: this.buildAllColliders(null),
      animalPenZones,
    };
  }

  private stroke?:{x:number,z:number,time:number};
  private nextScoop=0;
  private performDigAction(wx: number, wz: number): void {
    if(this.elapsedSimSec<this.nextScoop)return;
    this.stroke=undefined;
    const ctx = this.buildDigValidationContext();
    const check = this.world.digTerrain.checkCell(wx, wz, ctx);
    const cellKey = `${check.gx},${check.gz}`;
    const confirmedPen = this.pendingPenDigKey === cellKey;
    if (check.canDig && check.needsPenConfirm && !confirmedPen) {
      this.pendingPenDigKey = cellKey;
      this.audio.playUiClick();
      this.showToast('This ground is inside an animal pen — click again to confirm digging!', 'info');
      this.emitHud();
      return;
    }
    this.pendingPenDigKey = null;

    const plot = this.landManager.getPlotAt(wx, wz);
    const biome = plot?.biome ?? 'meadow';
    const res = this.world.digTerrain.digAt(wx, wz, biome, ctx, confirmedPen);
    this.player.triggerToolUse('dig');
    if (!res.ok) {
      this.audio.playUiClick();
      if (res.reason) this.showToast(res.reason, 'info');
      return;
    }

    this.nextScoop=this.elapsedSimSec+layerAt(res.newDepth).seconds;
    this.stroke={x:res.centerX,z:res.centerZ,time:this.elapsedSimSec};
    this.audio.playShovelDig();
    this.particles.burst(res.centerX, getTerrainHeight(res.centerX,res.centerZ)+.18, res.centerZ, 12, 0x7c5837, 2.5, 0.5);
    for (const d of res.drops) {
      if (d.itemId && d.count) {
        this.giveOrDropItem(d.itemId, d.count, res.centerX, res.centerZ);
      }
      if (d.bonusCoins) {
        this.addCoins(d.bonusCoins);
        this.audio.playCoinChime();
      }
      if (d.rareLabel) {
        this.showToast(d.rareLabel, 'action');
        this.addFloatingText(d.rareLabel, '#ffe478', res.centerX, 1.65, res.centerZ);
      }
    }
    if (res.createdPond) {
      this.audio.playWaterSplash();
      this.particles.burst(res.centerX, 0.5, res.centerZ, 14, 0x5bc5e8, 2.5, 0.55);
      this.showToast('Groundwater seeped in — a new pond formed!', 'action');
      this.addFloatingText('Pond Created!', '#7ee0ff', res.centerX, 1.55, res.centerZ);
    } else {
      this.addFloatingText(depthLabel(res.newDepth), '#d8b482', res.centerX, 1.2, res.centerZ);
    }
    this.grantXp(XP_REWARDS.gatherResource);
    this.emitHud();
  }

  private isWithinAnyStorageChestRange(): boolean {
    const r = CONFIG.building.chestMaterialRadius;
    if (Math.hypot(this.player.x - this.world.storageChestPos.x, this.player.z - this.world.storageChestPos.z) <= r) {
      return true;
    }
    for (const s of this.construction.sites) {
      if (
        s.status === 'complete' &&
        (s.def.isUtility === 'storage_chest' || s.buildId === 'storage_chest' || s.buildId === 'storage_shed')
      ) {
        if (Math.hypot(this.player.x - s.x, this.player.z - s.z) <= r) return true;
      }
    }
    return false;
  }

  public getAvailableMaterials(): Record<string, number> {
    const counts: Record<string, number> = {};
    const includeChest = this.isWithinAnyStorageChestRange();
    for (const id of ALL_BUILDING_MATERIALS) {
      let total = this.inventory.countOf(id);
      if (includeChest) {
        total += this.chest.countOf(id);
      }
      counts[id] = total;
    }
    return counts;
  }

  private consumeMaterials(reqs: readonly MaterialRequirement[]): void {
    const includeChest = this.isWithinAnyStorageChestRange();
    for (const req of reqs) {
      let remaining = req.count;
      const inInv = Math.min(remaining, this.inventory.countOf(req.itemId));
      if (inInv > 0) {
        this.inventory.removeItem(req.itemId, inInv);
        remaining -= inInv;
      }
      if (remaining > 0 && includeChest) {
        this.chest.removeItem(req.itemId, remaining);
      }
    }
    this.syncHeldVisual();
  }

  private isOutdoorPlacement(): boolean {
    const def = this.construction.placementDefinition;
    return !!((this.construction.movingSiteId && !this.world.placeables.has(this.construction.movingSiteId)) || def?.isRoad || def?.isFence || def?.id === 'farm_plot' || def?.id === 'scarecrow');
  }

  private getPlacementContext(def=this.construction.placementDefinition, moving=this.construction.movingSiteId): PlacementContext {
    const tier = CONFIG.building.workerTiers[this.buildWorkerTier] ?? CONFIG.building.workerTiers[1];
    const fixture=this.world.placeables.get(moving??'');
    const plot = def?.id === 'farm_plot';
    const outdoor = !!((moving && !fixture) || def?.isRoad || def?.isFence || plot || def?.id==='scarecrow');
    return {
      playableRadius: outdoor ? Infinity : this.landManager.getPlayableRadius(),
      snapPlot: (x,z) => {
        const aligned = this.fields.snapPlot(x,z);
        return aligned ?? snapWorldPosition(x,z,this.construction.gridMode);
      },
      isOnWater: (x, z) => {
        const dPond = Math.hypot(x - this.world.pondPos.x, z - this.world.pondPos.z);
        return dPond < (plot ? 4.6 : 3.4) || water(x,z) || this.world.digTerrain.isPondWaterAt(x,z);
      },
      isBlockedByWorld: (x, z, halfW, halfD) => {
        if (outdoor) {
          if (plot && this.world.digTerrain.isDugCell(x,z)) return 'Fill this hole before planting';
          if (Math.abs(x)+halfW > 756 || z-halfD < -372 || z+halfD > 1860) return 'Outside the map';
          if (!def?.allowWater && blocked(x,z,Math.max(halfW,halfD))) return 'Outside dry land';
          if (biome(x,z).id === 'city' || (z > 94 && z < 305 && Math.abs(x-road(z)) < 6 + halfW))
            return 'Keep city streets and the highway clear';
          for (const c of this.frontier.colliders) {
            const w = c.kind === 'circle' ? c.radius : c.halfW;
            const d = c.kind === 'circle' ? c.radius : c.halfD;
            if (Math.abs(x-c.x) < halfW+w && Math.abs(z-c.z) < halfD+d) return 'Blocked by scenery';
          }
        }
        if(moving && !def?.isRoad && !def?.isFence){
          const ground=getTerrainHeight(x,z);
          for(const dx of [-halfW,0,halfW])for(const dz of [-halfD,0,halfD]){
            if(this.world.digTerrain.isDugCell(x+dx,z+dz) ||
              Math.abs(getTerrainHeight(x+dx,z+dz)-ground)>.6 ||
              water(x+dx,z+dz) || this.world.digTerrain.isPondWaterAt(x+dx,z+dz))
              return 'Choose solid, level ground';
          }
          if(Math.abs(x-this.player.x)<halfW+.3 && Math.abs(z-this.player.z)<halfD+.3)
            return 'Move away from the placement area';
        }
        for(const other of this.world.placeables.values()){
          if(other===fixture || !other.visible)continue;
          const {width,depth}=other.spec.size;
          const cos=Math.abs(Math.cos(other.rotationY)),sin=Math.abs(Math.sin(other.rotationY));
          if(Math.abs(x-other.x)<halfW+(width*cos+depth*sin)*.48 &&
             Math.abs(z-other.z)<halfD+(depth*cos+width*sin)*.48)return 'Overlaps '+other.spec.name;
        }
        // Check overlap with static world colliders & Stage 5 structures
        for (const c of this.world.colliders) {
          if(fixture && (fixture.colliderId===c.id || (fixture.key==='garage' && c.id.startsWith('col-garage-'))))continue;
          const cw = c.kind === 'circle' ? c.radius : c.halfW;
          const cd = c.kind === 'circle' ? c.radius : c.halfD;
          if (Math.abs(x - c.x) < halfW + cw - 0.15 && Math.abs(z - c.z) < halfD + cd - 0.15) {
            return 'Blocked by existing ranch structure';
          }
        }
        for (const st of this.structureManager.structures) {
          if(st.instanceId===moving)continue;
          const c=Math.abs(Math.cos(st.rotationY)),s=Math.abs(Math.sin(st.rotationY));
          const sw=(st.spec.size.width*c+st.spec.size.depth*s)*.48;
          const sd=(st.spec.size.depth*c+st.spec.size.width*s)*.48;
          if (Math.abs(x - st.x) < halfW + sw && Math.abs(z - st.z) < halfD + sd) {
            return `Overlaps ${st.spec.name}`;
          }
        }
        // Avoid covering active crop plots (except roads/fences edges)
        if (def && def.id !== 'scarecrow') {
          for (const p of this.fields.plots) {
            if(plot && p.data.id===moving) continue;
            if (Math.abs(x - p.data.x) < (plot ? 2.12 : halfW + 0.85) && Math.abs(z - p.data.z) < (plot ? 2.12 : halfD + 0.85)) {
              return 'Cannot build directly over farm plots';
            }
          }
        }
        return null;
      },
      availableMaterials: this.getAvailableMaterials(),
      workerFee: this.instantBuild || plot ? 0 : tier.fee,
      playerCoins: this.coins,
      instantBuild: this.instantBuild,
    };
  }

  private updateStage6PlacementCursor(): void {
    if (!this.construction.activeBuildId) {
      this.lastBuildPlacementHud = null;
      return;
    }
    const hit = this.raycastPointerToGround();
    const tx = hit ? hit.x : this.player.x;
    const tz = hit ? hit.z : this.player.z + 5.0;
    this.lastBuildPlacementHud = this.construction.updatePlacementCursor(
      tx,
      tz,
      this.getPlacementContext(),
      this.input.isShiftHeld(),
      !!hit && this.cameraController.mode !== 'first_person' &&
        this.lastBuildPlacementHud?.buildId === this.construction.activeBuildId && this.input.isControlHeld()
    );
  }

  public feedBirds(){
    if(this.activeModal || this.mode!=='playing' || this.isAnyBuildModeActive() || this.buildMenuOpen || this.drivingVehicle || this.consoleOpen)return;
    const {x,z}=this.player;
    const message=this.birds.grain?'There’s still grain on the ground.':
      this.dayNight.getState().isNight || this.weather.isRaining?'Birds shelter at night and in the rain.':
      !this.birds.visitors.some(v=>v.phase!=='escaping')?'Wait for the birds to return.':
      this.world.digTerrain.surface.depth(x,z)>.05?'Scatter grain on level ground.':
      !this.inventory.countOf('seed_wheat')?'You need one wheat seed to feed birds.':'';
    if(message){this.showToast(message,'info');return}
    if(!this.birds.scatter(x,z)){this.showToast('Wait for the flock to move on.','info');return}
    this.inventory.removeItem('seed_wheat',1);
    this.showToast('Grain scattered! Step back three metres to let the flock land.','info');
    this.emitHud();
  }

  public toggleBuildMenu(): void {
    if (this.mode !== 'playing' || this.drivingVehicle || this.boarding) return;
    if (this.buildMenuOpen || this.construction.activeBuildId || this.buildToolMode!=='none')return;
    {
      this.activeModal = null;
      this.consoleOpen = false;
      this.selectedBuildingId = null;
      this.structureManager.cancelPlacement();
      this.input.exitPointerLock();
      this.buildMenuOpen = true;
      this.audio.playUiClick();
      this.emitHud();
    }
  }

  private closeBuildMenu(): void {
    this.selectedBuildingId=null;
    if (!this.buildMenuOpen && !this.construction.activeBuildId && this.buildToolMode === 'none') return;
    this.buildMenuOpen = false;
    this.buildToolMode = 'none';
    this.construction.cancelPlacement();
    this.lastBuildPlacementHud = null;
    this.audio.playUiClick();
    this.emitHud();
  }

  public setBuildToolMode(mode: BuildToolMode): void {
    if (this.mode !== 'playing') return;
    this.input.exitPointerLock();
    this.structureManager.cancelPlacement();
    this.construction.cancelPlacement();
    this.lastBuildPlacementHud = null;
    this.selectedBuildingId = null;
    this.buildToolMode = this.buildToolMode === mode ? 'none' : mode;
    this.buildMenuOpen=this.buildToolMode==='none';
    if (this.buildToolMode !== 'none') {
      // Minimize menu dock so player has full view of the ranch when demolishing/moving/painting
      this.buildMenuOpen = false;
    }
    this.audio.playUiClick();
    this.emitHud();
  }

  public setBuildWorkerTier(tier: number): void {
    this.buildWorkerTier = Math.max(0, Math.min(3, Math.floor(tier)));
    this.audio.playUiClick();
    this.emitHud();
  }

  public setBuildPaintColors(wallHex: number, roofHex: number): void {
    this.buildPaintWallColor = wallHex;
    this.buildPaintRoofColor = roofHex;
    this.audio.playUiClick();
    this.emitHud();
  }

  public undoPath(){
    this.construction.undoStamp();
    this.updateStage6PlacementCursor();
    this.emitHud();
  }

  public resetBlueprint(){
    this.construction.stamps.length=0;
    if(!this.construction.blueprint)return;
    this.construction.blueprint=null;
    this.construction.lineStart=null;
    this.updateStage6PlacementCursor();
    this.emitHud();
  }

  public buildPinnedBlueprint(){
    if(this.construction.blueprint && !this.activeModal && !this.buildMenuOpen)this.confirmStage6Placement(true);
  }

  public applyPathScale() {
    if(this.lastBuildPlacementHud?.scaling) this.confirmStage6Placement();
  }

  public setRoadFinish(blended:boolean){
    if(!this.construction.canBlend)return;
    this.construction.setLevel(blended?-2:3);
    this.updateStage6PlacementCursor();
    this.emitHud();
  }

  public resizeBuildPath(axis:'width'|'depth', step:number): void {
    this.construction.resizePath(axis,step);
    this.updateStage6PlacementCursor();
    this.emitHud();
  }

  public cycleBuildGridMode(): void {
    const next = this.construction.cycleGridMode();
    this.audio.playUiClick();
    this.showToast(`Grid Snap: ${next.toUpperCase()}`, 'info');
    this.emitHud();
  }

  public selectBuildBlueprint(buildId: string): boolean {
    const def = BUILD_CATALOG[buildId];
    if (!def) return false;
    if (!isBuildItemUnlocked(def, this.progression.level, this.allBuildUnlocked)) {
      this.audio.playUiClick();
      this.showToast(`Unlock ${def.name} at Ranch Level ${def.unlockLevel}!`, 'info');
      return false;
    }
    this.structureManager.cancelPlacement();
    this.activeModal = null;
    this.selectedBuildingId = null;
    this.buildMenuOpen = false;
    this.buildToolMode = 'place';
    this.construction.startPlacement(buildId, null);
    this.updateStage6PlacementCursor();
    this.audio.playUiClick();
    this.emitHud();
    return true;
  }

  public cancelBuildMode(): void {
    this.selectedBuildingId=null;
    let changed = false;
    if (this.construction.activeBuildId !== null) {
      if (!this.construction.blueprint && this.construction.lineStart !== null) {
        // First right-click cancels current line drag, stays in placement mode
        this.construction.lineStart = null;
        this.updateStage6PlacementCursor();
        this.audio.playUiClick();
        this.emitHud();
        return;
      }
      this.construction.cancelPlacement();
      this.lastBuildPlacementHud = null;
      changed = true;
    }
    if (this.buildToolMode !== 'none') {
      this.buildToolMode = 'none';
      changed = true;
    }
    if (changed) {
      this.buildMenuOpen=true;
      this.audio.playUiClick();
      this.emitHud();
    }
  }

  private confirmStage6Placement(commit=false): void {
    const buildId = this.construction.activeBuildId;
    if (!buildId) return;
    const def = this.construction.placementDefinition;
    if (!def) return;

    this.updateStage6PlacementCursor();

    if (buildId === 'farm_plot') {
      const {cursorX, cursorZ, rotationY, placementValid, placementReason} = this.construction;
      const id=this.construction.movingSiteId;
      if(id) {
        if(!placementValid || !this.fields.transformPlot(id,cursorX,cursorZ,Math.abs(Math.sin(rotationY))>.5)){
          this.showToast(placementReason ?? 'Choose an empty square','info');
          return;
        }
        this.addCoins(-CONFIG.building.moveFee);
        this.trails.invalidate();
        this.cancelBuildMode();
        this.saveGame(true);
        this.emitHud();
        return;
      }
      if (!placementValid || !this.fields.addPlot(cursorX, cursorZ, Math.abs(Math.sin(rotationY)) > 0.5)) {
        this.showToast(placementReason ?? 'Choose an empty square', 'info');
        return;
      }
      this.consumeMaterials(def.materials);
      this.addCoins(-buildPrice(def));
      this.trails.invalidate();
      this.audio.playHoeThud();
      this.saveGame(true);
      this.updateStage6PlacementCursor();
      this.emitHud();
      return;
    }

    // Moving an existing building
    if (this.construction.movingSiteId) {
      if (!this.construction.placementValid) {
        this.audio.playUiClick();
        this.showToast(this.construction.placementReason ?? 'Cannot move building here!', 'info');
        return;
      }
      if (this.coins < CONFIG.building.moveFee) {
        this.showToast(`Need $${CONFIG.building.moveFee} to relocate building.`, 'info');
        return;
      }
      const movingId = this.construction.movingSiteId;
      const nx = this.construction.cursorX;
      const nz = this.construction.cursorZ;
      const nrot = this.construction.rotationY;
      const {pathSize,level} = this.construction;
      const blended=this.construction.canBlend?this.construction.blended:undefined;
      const extra = this.construction.moveMaterials(def);
      const moveCost=this.construction.placementCost(def,1,0);
      this.construction.cancelPlacement();
      this.lastBuildPlacementHud = null;
      this.buildToolMode = 'none';
      this.buildMenuOpen=true;
      const fixture=this.world.placeables.get(movingId);
      if(fixture)this.world.applyPose(fixture,{instanceId:movingId,x:nx,z:nz,rotationY:nrot},this.interactables);
      if (fixture || this.construction.relocateSite(movingId, nx, nz, nrot, pathSize,blended,level)) {
        this.consumeMaterials(extra);
        this.trails.invalidate();
        this.addCoins(-moveCost);
        this.assignAnimalHomeAreas();
        this.audio.playDrop();
        this.showToast(`Moved ${def.name} (-$${moveCost})`, 'action');
        this.saveGame(true);
      }
      this.emitHud();
      return;
    }

    // World clicks edit the draft. Only the HUD can commit its validated footprint.
    const plan=this.construction;
    if(!commit && plan.painting){
      if(!plan.stamp())this.showToast(plan.stamps.length>=128?'Build these 128 pieces first':'Choose a clear edge or an open spot','info');
      if(this.input.pointerLocked)this.input.exitPointerLock();
      this.updateStage6PlacementCursor();
      this.emitHud();
      return;
    }
    if(!commit){
      plan.blueprint=null;
      this.updateStage6PlacementCursor();
      const point={x:plan.cursorX,z:plan.cursorZ};
      if(def.placementStyle==='road_line'||def.placementStyle==='fence_line'){
        plan.lineStart??=point;
      }
      plan.blueprint=point;
      if(this.input.pointerLocked)this.input.exitPointerLock();
      this.updateStage6PlacementCursor();
      this.emitHud();
      return;
    }
    if(!plan.blueprint)return;
    if (!this.construction.placementValid) {
      this.audio.playUiClick();
      this.showToast(this.construction.placementReason ?? 'Cannot place here!', 'info');
      return;
    }

    const segments = [...this.construction.lineSegments];
    const totalReq = plan.requirements(def,segments.length);
    const tier = CONFIG.building.workerTiers[this.buildWorkerTier] ?? CONFIG.building.workerTiers[1];
    const workerFee = this.instantBuild ? 0 : tier.fee;

    this.consumeMaterials(totalReq);
    this.trails.invalidate();
    this.addCoins(-this.construction.placementCost(def,segments.length,workerFee));

    for (const [index,seg] of segments.entries()) {
      const stamp=plan.stamps[index];
      this.construction.spawnSite(seg.buildId, seg.x, seg.z, seg.rotationY, {
        pathSize: stamp?{width:stamp.def.size.width,depth:stamp.def.size.depth}:plan.pathSize,
        pathLevel:stamp?.level,
        blended: stamp?stamp.level<0:plan.canBlend?plan.blended:undefined,
        workerCount: this.buildWorkerTier,
        instant: this.instantBuild,
      });
    }

    this.audio.playHammerKnock();
    this.particles.burst(segments[0].x, 0.7, segments[0].z, 14, 0xd8c39e, 2.4, 0.5);
    this.showToast(
      this.instantBuild
        ? `Built ${def.name}${segments.length > 1 ? ` x${segments.length}` : ''}!`
        : this.buildWorkerTier === 0
          ? `Ranch crew queued for ${def.name} · Daylight shifts · Hold click nearby to help`
          : `Construction started: ${def.name}${segments.length > 1 ? ` x${segments.length}` : ''}!`,
      'action'
    );

    if (this.instantBuild) {
      this.assignAnimalHomeAreas();
    }

    // Hold Shift to keep placing multiple copies!
    const keepChaining = !plan.painting && this.input.isShiftHeld();
    if (keepChaining) {
      this.construction.blueprint=null;
      this.construction.lineStart = null;
      this.updateStage6PlacementCursor();
    } else {
      this.construction.cancelPlacement();
      this.lastBuildPlacementHud = null;
      this.buildToolMode = 'none';
      this.buildMenuOpen=true;
    }
    this.saveGame(true);
    this.emitHud();
  }

  private handleStage6ToolClick(): void {
    const site=this.pointedItem();
    if(this.buildToolMode==='select'){
      this.selectBuildingInfo(site?.instanceId ?? null);
      return;
    }
    if (site && 'mesh' in site) {
      if(this.buildToolMode==='demolish' && this.world.placeables.has(site.instanceId)){
        this.showToast('Original ranch fixtures can be moved but cannot be demolished.','info');
        return;
      }
      if(this.buildToolMode==='paint') {
        this.showToast('This structure cannot be repainted.', 'info');
        return;
      }
      this.selectedBuildingId=site.instanceId;
      if(this.buildToolMode==='move') this.moveSelectedBuilding();
      else if(this.buildToolMode==='rotate') this.rotateSelectedBuilding();
      else if(this.buildToolMode==='demolish') this.demolishSelectedBuilding();
      this.selectedBuildingId=null;
      this.emitHud();
      return;
    }
    if (!site || site.status === 'demolishing') {
      this.audio.playUiClick();
      this.showToast('Click directly on a player-built structure.', 'info');
      return;
    }

    if (this.buildToolMode === 'demolish') {
      this.construction.startDemolish(site.instanceId);
      this.showToast(`Demolishing ${site.def.name}…`, 'info');
      this.emitHud();
    } else if (this.buildToolMode === 'rotate') {
      this.selectedBuildingId=site.instanceId;
      this.rotateSelectedBuilding();
      this.selectedBuildingId=null;
      this.emitHud();
    } else if (this.buildToolMode === 'paint') {
      if (!site.def.supportsPaint) {
        this.showToast(`${site.def.name} cannot be repainted.`, 'info');
        return;
      }
      this.construction.paintSite(site.instanceId, this.buildPaintWallColor, this.buildPaintRoofColor);
      this.showToast(`Repainted ${site.def.name}!`, 'action');
      this.saveGame(true);
      this.emitHud();
    } else if (this.buildToolMode === 'move') {
      if (this.coins < CONFIG.building.moveFee) {
        this.showToast(`Need $${CONFIG.building.moveFee} to move ${site.def.name}.`, 'info');
        return;
      }
      this.buildToolMode = 'place';
      this.construction.rotationY = site.rotationY;
      this.construction.startPlacement(site.buildId, site.instanceId);
      this.updateStage6PlacementCursor();
      this.audio.playUiClick();
      this.emitHud();
    }
  }

  public skipConstructionSite(instanceId: string): boolean {
    const site = this.construction.sites.find((s) => s.instanceId === instanceId);
    if (!site || site.status !== 'constructing') return false;
    const remainSec = (1 - site.progress) * site.buildTime;
    const cost = computeSkipCoins(remainSec);
    if (this.coins < cost) {
      this.audio.playUiClick();
      this.showToast(`Need $${cost} to finish instantly.`, 'info');
      return false;
    }
    this.addCoins(-cost);
    this.construction.skipSiteConstruction(instanceId);
    this.emitHud();
    return true;
  }

  public selectBuildingInfo(instanceId: string | null): void {
    if(this.buildToolMode!=="select") return;
    this.selectedBuildingId = instanceId;
    if(instanceId) this.input.exitPointerLock();
    this.emitHud();
  }

  public closeBuildingInfo(): void {
    if (!this.selectedBuildingId) return;
    this.selectedBuildingId = null;
    this.audio.playUiClick();
    this.emitHud();
  }

  public upgradeSelectedBuilding(): boolean {
    if (!this.selectedBuildingId) return false;
    const site = this.construction.sites.find((s) => s.instanceId === this.selectedBuildingId);
    if (!site || site.status !== 'complete' || !site.def.upgradeTo) return false;
    const targetDef = BUILD_CATALOG[site.def.upgradeTo];
    if (!targetDef) return false;
    if (!isBuildItemUnlocked(targetDef, this.progression.level, this.allBuildUnlocked)) {
      this.showToast(`Reach Level ${targetDef.unlockLevel} to upgrade to ${targetDef.name}!`, 'info');
      return false;
    }
    const diff = computeUpgradeMaterialDiff(site.def.materials, targetDef.materials);
    const checklist = computeMaterialChecklist(diff, this.getAvailableMaterials());
    if (!checklist.canAfford) {
      this.audio.playUiClick();
      this.showToast('Missing materials needed for this upgrade.', 'info');
      return false;
    }
    const cost=upgradePrice(site.def,targetDef);
    if(this.coins<cost){ this.showToast('Need $'+cost+' to upgrade','info'); return false; }
    const upgraded = this.construction.upgradeSite(
      site.instanceId,
      targetDef.id,
      Math.max(1, this.buildWorkerTier),
      this.instantBuild
    );
    if (upgraded) {
      this.consumeMaterials(diff);
      this.addCoins(-cost);
      this.selectedBuildingId = upgraded.instanceId;
      this.audio.playHammerKnock();
      this.showToast(`Upgrading to ${targetDef.name}!`, 'action');
      this.saveGame(true);
      this.emitHud();
      return true;
    }
    return false;
  }

  public paintSelectedBuilding(wallHex: number, roofHex: number): void {
    if (!this.selectedBuildingId) return;
    this.buildPaintWallColor = wallHex;
    this.buildPaintRoofColor = roofHex;
    if (this.construction.paintSite(this.selectedBuildingId, wallHex, roofHex)) {
      this.saveGame(true);
      this.emitHud();
    }
  }

  public moveSelectedBuilding(scale = false): void {
    const fixture=this.world.placeables.get(this.selectedBuildingId??'');
    if(fixture){
      if(this.coins<CONFIG.building.moveFee){this.showToast('Not enough cash to relocate.','info');return}
      this.selectedBuildingId=null;
      this.buildToolMode='place';
      this.construction.startPlacement(fixture.spec.id,fixture.instanceId,fixture.spec);
      this.construction.rotationY=fixture.rotationY;
      this.updateStage6PlacementCursor();
      this.emitHud();
      return;
    }
    const plot=this.fields.plots.find(p=>p.data.id===this.selectedBuildingId);
    if(plot){
      if(this.coins<CONFIG.building.moveFee) {this.showToast('Not enough cash to move this plot','info');return;}
      this.selectedBuildingId=null;
      this.buildToolMode='place';
      this.construction.startPlacement('farm_plot',plot.data.id);
      this.construction.rotationY=plot.root.rotation.y;
      this.updateStage6PlacementCursor();
      this.emitHud();
      return;
    }
    if (!this.selectedBuildingId) return;
    const old=this.structureManager.structures.find(s=>s.instanceId===this.selectedBuildingId);
    if(old){
      if(this.coins<CONFIG.building.moveFee) {
        this.showToast('Not enough cash to relocate.', 'info');
        return;
      }
      this.selectedBuildingId=null;
      this.buildToolMode='none';
      this.structureManager.startPlacement(old.type,old.x,old.z,old);
      this.updatePlacementPreviewFromCursor();
      this.emitHud();
      return;
    }
    const site = this.construction.sites.find((s) => s.instanceId === this.selectedBuildingId);
    if (!site || site.status === 'demolishing') return;
    if (this.coins < CONFIG.building.moveFee) {
      this.showToast(`Need $${CONFIG.building.moveFee} to relocate building.`, 'info');
      return;
    }
    this.selectedBuildingId = null;
    this.buildToolMode = 'place';
    this.construction.rotationY = site.rotationY;
    this.construction.startPlacement(site.buildId, site.instanceId);
    if(scale) this.construction.pinPathForScaling();
    this.updateStage6PlacementCursor();
    this.audio.playUiClick();
    this.emitHud();
  }

  public rotateSelectedBuilding(): void {
    const id=this.selectedBuildingId;
    if(!id)return;
    const fixture=this.world.placeables.get(id);
    const built=this.construction.sites.find(s=>s.instanceId===id);
    const source=fixture??built;
    if(source){
      const def=fixture?.spec??built!.def;
      const rotationY=source.rotationY+Math.PI/2;
      const reason=this.construction.validateSingleSpot(def,source.x,source.z,rotationY,this.getPlacementContext(def,id),id);
      if(reason){this.showToast(reason,'info');return}
      if(fixture){
        this.world.applyPose(fixture,{...fixture.pose(),rotationY},this.interactables);
        this.saveGame(true);
        this.emitHud();
        return;
      }
    }
    const plot=this.fields.plots.find(p=>p.data.id===this.selectedBuildingId);
    if(plot){
      const {id,x,z}=plot.data;
      this.fields.transformPlot(id,x,z,plot.root.rotation.y===0);
      this.saveGame(true);
      this.emitHud();
      return;
    }
    if (!this.selectedBuildingId) return;
    const old=this.structureManager.structures.find(s=>s.instanceId===this.selectedBuildingId);
    if(old) this.structureManager.relocate(old,old.x,old.z,old.rotationY+Math.PI/2);
    if (old || this.construction.rotateSite(this.selectedBuildingId, 90)) {
      this.assignAnimalHomeAreas();
      this.saveGame(true);
      this.emitHud();
    }
  }

  public demolishSelectedBuilding(): void {
    const plot=this.fields.plots.find(p=>p.data.id===this.selectedBuildingId);
    if(plot){
      const {id,fieldId,x,z}=plot.data;
      if(!this.fields.removePlot(id)){this.showToast('Clear the crop before removing this square.','info');return;}
      this.selectedBuildingId=null;
      if(fieldId.startsWith('placed-')) this.addCoins(salvageCash(buildPrice(BUILD_CATALOG.farm_plot)));
      this.giveOrDropItem('log',1,x,z);
      this.trails.invalidate();
      this.saveGame(true);
      this.showToast('Plot removed','action');
      this.emitHud();
      return;
    }
    if (!this.selectedBuildingId) return;
    const id = this.selectedBuildingId;
    this.selectedBuildingId = null;
    const old=this.structureManager.structures.find(s=>s.instanceId===id);
    if(old) {
      this.structureManager.removePlaced(old);
      this.addCoins(salvageCash(old.spec.price));
      this.assignAnimalHomeAreas();
      this.audio.playDemolishCrumble();
      this.saveGame(true);
      this.showToast('Removed '+old.spec.name,'action');
      this.emitHud();
      return;
    }
    const started = this.construction.startDemolish(id);
    if (started) {
      this.showToast(`Demolishing ${started.def.name}…`, 'info');
      this.emitHud();
    }
  }

  public buyBuildingSupply(itemId: ItemId, qty = 1): boolean {
    if (!BUILDING_SUPPLY_STOCK.includes(itemId)) return false;
    const def = ITEMS[itemId];
    if (!def) return false;
    const unitPrice = def.buyPrice ?? 10;
    const cost = unitPrice * qty;
    if (this.coins < cost) {
      this.audio.playUiClick();
      this.showToast(`Need $${cost} (you have ${this.coins})`, 'info');
      return false;
    }
    const res = this.inventory.addItem(itemId, qty);
    if (res.addedCount <= 0) {
      this.showToast('Inventory is full! Store extra materials in your chest.', 'info');
      return false;
    }
    const actualCost = unitPrice * res.addedCount;
    this.addCoins(-actualCost);
    this.audio.playCoinChime();
    this.syncHeldVisual();
    this.showToast(`Bought ${def.name} x${res.addedCount} (-$${actualCost})`, 'action');
    this.emitHud();
    return true;
  }

  public craftRecipe(recipeId: string): boolean {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    const avail = this.getAvailableMaterials();
    const check = computeMaterialChecklist(recipe.inputs, avail);
    if (!check.canAfford) {
      this.audio.playUiClick();
      this.showToast('Not enough raw materials to craft this recipe.', 'info');
      return false;
    }
    this.consumeMaterials(recipe.inputs);
    this.giveOrDropItem(recipe.outputItem, recipe.outputCount, this.player.x, this.player.z);
    this.audio.playSawRasp();
    this.grantXp(XP_REWARDS.craftMaterial);
    this.showToast(`Crafted ${ITEMS[recipe.outputItem].name} x${recipe.outputCount}!`, 'action');
    this.emitHud();
    return true;
  }

  public craftMissingForBlueprint(buildId: string): boolean {
    const def = BUILD_CATALOG[buildId];
    if (!def) return false;
    const plan = planCraftMissingMaterials(def.materials, this.getAvailableMaterials());
    if (plan.steps.length === 0) {
      this.audio.playUiClick();
      this.showToast('No missing materials can be crafted from current stock.', 'info');
      return false;
    }
    let craftedTotal = 0;
    for (const step of plan.steps) {
      for (let i = 0; i < step.batches; i++) {
        const recipe = CRAFTING_RECIPES.find((r) => r.id === step.recipeId);
        if (!recipe) continue;
        this.consumeMaterials(recipe.inputs);
        this.giveOrDropItem(recipe.outputItem, recipe.outputCount, this.player.x, this.player.z);
        craftedTotal += recipe.outputCount;
      }
    }
    this.audio.playSawRasp();
    this.grantXp(XP_REWARDS.craftMaterial * Math.min(4, plan.steps.length));
    this.showToast(`Crafted ${craftedTotal} missing building materials!`, 'action');
    this.emitHud();
    return true;
  }

  private buildSelectedBuildingInfoHud(): BuildingInfoHud | null {
    if (!this.selectedBuildingId) return null;
    const old=this.structureManager.structures.find(s=>s.instanceId===this.selectedBuildingId);
    const plot=this.fields.plots.find(p=>p.data.id===this.selectedBuildingId)?.data;
    const fixture=this.world.placeables.get(this.selectedBuildingId);
    if(fixture)return {
      instanceId:fixture.instanceId,buildId:fixture.spec.id,name:fixture.spec.name,category:fixture.spec.category,
      level:1,capacityLabel:fixture.spec.name,conditionPct:100,status:'complete',progressPct:100,
      stageLabel:'Ready',workerCount:0,skipCostCoins:0,supportsPaint:false,wallColor:0,roofColor:0,
      canDemolish:false,salvage:0,refundSummary:[],upgradeToId:null,upgradeToName:null,upgradeDiff:[],
      canUpgrade:false,upgradeReason:null,moveFee:CONFIG.building.moveFee
    };
    if(plot) return {
      instanceId:plot.id,buildId:'farm_plot',name:'Farming Plot',category:'farm_buildings',
      level:1,capacityLabel:plot.cropId?'Clear the crop before demolition':'Garden square',conditionPct:100,
      status:'complete',progressPct:100,stageLabel:'Ready',workerCount:0,skipCostCoins:0,
      supportsPaint:false,wallColor:0,roofColor:0,canDemolish:!plot.cropId,
      salvage:plot.fieldId.startsWith('placed-')?salvageCash(buildPrice(BUILD_CATALOG.farm_plot)):0,
      refundSummary:[{itemId:'log',name:'Log',count:1}],
      upgradeToId:null,upgradeToName:null,upgradeDiff:[],canUpgrade:false,upgradeReason:null,moveFee:CONFIG.building.moveFee
    };
    if(old) return {
      instanceId:old.instanceId,buildId:old.type,name:old.spec.name,category:old.spec.category,
      level:1,capacityLabel:old.spec.name,conditionPct:100,status:'complete',progressPct:100,
      stageLabel:'Completed',workerCount:0,skipCostCoins:0,supportsPaint:false,wallColor:0,roofColor:0,
      canDemolish:true,salvage:salvageCash(old.spec.price),refundSummary:[],upgradeToId:null,upgradeToName:null,upgradeDiff:[],
      canUpgrade:false,upgradeReason:null,moveFee:CONFIG.building.moveFee
    };
    const site = this.construction.sites.find((s) => s.instanceId === this.selectedBuildingId);
    if (!site) return null;

    const labels = site.def.isRoad ? ROAD_STAGE_LABELS : STAGE_LABELS;
    const stageIdx = Math.min(site.stageCount - 1, Math.floor(site.progress * site.stageCount));
    const stageLabel =
      site.status === 'complete'
        ? 'Completed'
        : site.status === 'demolishing'
          ? 'Demolishing…'
          : labels[Math.min(labels.length - 1, stageIdx)] ?? 'Building…';
    const remainSec = (1 - site.progress) * site.buildTime;
    const refund = computeDemolishRefund(site.def.materials, CONFIG.building.defaultRefundPct);
    const avail = this.getAvailableMaterials();

    let upgradeToId: string | null = null;
    let upgradeToName: string | null = null;
    let upgradeDiff: { itemId: ItemId; name: string; need: number; have: number }[] = [];
    let canUpgrade = false;
    let upgradeReason: string | null = null;

    if (site.status === 'complete' && site.def.upgradeTo && BUILD_CATALOG[site.def.upgradeTo]) {
      const target = BUILD_CATALOG[site.def.upgradeTo];
      upgradeToId = target.id;
      upgradeToName = target.name;
      const diff = computeUpgradeMaterialDiff(site.def.materials, target.materials);
      const check = computeMaterialChecklist(diff, avail);
      upgradeDiff = check.items.map((i) => ({
        itemId: i.itemId,
        name: i.name,
        need: i.need,
        have: i.have,
      }));
      const unlocked = isBuildItemUnlocked(target, this.progression.level, this.allBuildUnlocked);
      if (!unlocked) {
        upgradeReason = `Requires Level ${target.unlockLevel}`;
      } else if(this.coins<upgradePrice(site.def,target)) {
        upgradeReason='Need $'+upgradePrice(site.def,target);
      } else if(!check.canAfford) {
        upgradeReason='Missing upgrade materials';
      } else {
        canUpgrade = true;
      }
    }

    const capacityLabel = site.def.shelterCapacity
      ? `Holds up to ${site.def.shelterCapacity} animals`
      : site.def.isUtility === 'garage'
        ? 'Protects parked vehicles'
        : site.def.isUtility === 'storage_chest'
          ? 'Expands build material range'
          : site.def.category === 'houses'
            ? `Homestead Level ${site.level}`
            : site.def.description;

    return {
      instanceId: site.instanceId,
      buildId: site.buildId,
      name: site.def.name,
      category: site.def.category,
      level: site.level,
      capacityLabel,
      conditionPct: Math.round(site.conditionPct),
      status: site.status,
      progressPct: Math.round(site.progress * 100),
      stageLabel,
      workerCount: site.workerCount,
      skipCostCoins: computeSkipCoins(remainSec),
      supportsPaint: Boolean(site.def.supportsPaint),
      wallColor: site.wallColor,
      roofColor: site.roofColor,
      canDemolish: site.status !== 'demolishing',
      salvage:salvageCash(buildPrice(site.def)),
      upgradeCost:upgradeToId?upgradePrice(site.def,BUILD_CATALOG[upgradeToId]):0,
      refundSummary: refund.map((r) => ({
        itemId: r.itemId,
        name: ITEMS[r.itemId]?.name ?? r.itemId,
        count: r.count,
      })),
      upgradeToId,
      upgradeToName,
      upgradeDiff,
      canUpgrade,
      upgradeReason,
      moveFee: CONFIG.building.moveFee,
    };
  }

  // --- Saving & Loading (localStorage) ---

  public buildSaveData(): RanchSaveData {
    return {
      version: 8,
      savedAt: Date.now(),
      coins: this.coins,
      level: this.progression.level,
      xp: this.progression.xp,
      totalMinutes: this.dayNight.totalMinutes,
      playerX: this.player.x,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      waterLevel: this.waterLevel,
      selectedSlot: this.inventory.selectedSlot,
      selectedSeedId: this.inventory.selectedSeedId,
      inventorySlots: this.inventory.cloneSlots(),
      chestSlots: this.chest.cloneSlots(),
      shippingSlots: this.shippingBox.cloneSlots(),
      plots: this.fields.serializePlots(),
      trails: this.trails.serialize(),
      farmDuties:Object.fromEntries(this.hands.filter(h=>h.hired).map(h=>[h.job,h.assignment])),
      farmJobs: this.hands.filter(h=>h.hired).map(h=>h.job),
      unlockedZones: this.landManager.getUnlockedZoneIds(),
      unlockedCatalogIds: WORLD_CATALOG_IDS.filter((id) => WORLD_CATALOG[id].unlocked),
      tutorialStep: this.tutorial.stepIndex,
      tutorialDismissed: this.tutorial.dismissed,
      masterVolume: this.audio.masterVolume,
      vehicles: this.vehicleManager.serializeAll(),
      allVehiclesUnlocked: this.allVehiclesUnlocked,
      garageBuilt: this.world.isGarageBuilt(),
      animals: this.animalManager.serializeAll(),
      structures: this.structureManager.serializeAll(),
      firstAnimalGiftGiven: this.firstAnimalGiftGiven,
      allAnimalsUnlocked: this.allAnimalsUnlocked,
      starterPaving:true,
      climate:this.weather.snapshot(),
      placements: Array.from(this.world.placeables.values(),item=>item.pose()),
      builtSites: this.construction.serialize(),
      instantBuild: this.instantBuild,
      allBuildUnlocked: this.allBuildUnlocked,
      gateOpen: this.world.isRanchGateOpen(),
      landPlots: this.landManager.serializePlots(),
      digTerrain: this.world.digTerrain.serialize(),
      forestry: this.world.forestry.serialize(),
      lanternOn: this.lanternOn,
      cityCenterZ:450,
      travel:this.travel,
      chainsawFuel: this.chainsawFuel,
    };
  }

  private applySaveData(data: RanchSaveData): void {
    this.travel={...fresh(),legacy:!data.travel,...data.travel};this.syncServices()
    this.drivingVehicle = null;
    this.boarding = null;
    this.activeCargoVehicle = null;
    this.structureManager.cancelPlacement();
    this.construction.cancelPlacement();
    this.buildMenuOpen = false;
    this.buildToolMode = 'none';
    this.selectedBuildingId = null;
    this.audio.updateEngine(false, 0, 0, 0, false);

    this.coins = data.coins;
    this.progression.load(data.level, data.xp);
    this.dayNight.setTotalMinutes(data.totalMinutes);this.weather.restore(data.climate);
    const arrival=this.frontier.city.clearArrival(data.playerX,data.playerZ,.47);
    this.player.restoreStandingFromVehicle(arrival.x,arrival.z,data.playerYaw);
    const pin=this.travel.waypoint;
    if(pin&&Math.abs(pin.x)<150&&pin.z>=300&&pin.z<600){
      const aliases:Record<string,string>={'Paws & Whiskers':'pet_shop','Livestock Mart':'animal_market','Oak Clinic':'clinic','Grain Mill':'grain_mill','Willow Park':'playground'};
      const address=CITY_BUILDINGS.find(b=>b.name===pin.name||b.id===aliases[pin.name]);
      if(address)this.travel.waypoint={...pin,x:address.doorX,z:address.doorZ,name:address.name};
    }
    this.waterLevel = Math.max(0, Math.min(CONFIG.farming.maxWaterCan, data.waterLevel));
    this.inventory.loadSlots(data.inventorySlots);
    this.inventory.selectSlot(data.selectedSlot);
    this.inventory.selectedSeedId = data.selectedSeedId;
    this.chest.loadSlots(data.chestSlots);
    this.shippingBox.loadSlots(data.shippingSlots);
    this.fields.loadPlots(data.plots);
    this.trails.load(data.trails);
    for(const h of this.hands){
      h.reset(data.farmJobs?.includes(h.job)??false);
      h.assign(data.farmDuties?.[h.job]??h.job);
    }

    this.landManager.loadUnlockedZones(data.unlockedZones);
    if (data.landPlots) {
      this.landManager.loadPlots(data.landPlots);
    }
    this.world.rebuildLandBoundaries(this.landManager, this.progression.level);
    this.nextScoop=0;this.stroke=undefined;
    this.world.digTerrain.loadState(data.digTerrain);
    this.world.forestry.populateValleyTrees();
    this.world.forestry.loadState(data.forestry);
    this.lanternOn = Boolean(data.lanternOn);
    this.player.setLanternOn(this.lanternOn);
    this.chainsawFuel = typeof data.chainsawFuel === 'number' ? data.chainsawFuel : 100;

    this.world.setStarterBarrierVisible(false);
    this.interactables.setEnabled('locked-land-sign-south', false);
    this.interactables.setEnabled('locked-land-sign-east', false);

    const savedGateOpen = Boolean(data.gateOpen);
    this.world.setRanchGateOpen(savedGateOpen);
    const gateEntry = this.interactables.get('prop-ranch-gate');
    if (gateEntry) {
      gateEntry.actionHint = savedGateOpen
        ? 'Press E · Close Ranch Gate'
        : 'Press E · Open Ranch Gate';
    }

    this.allVehiclesUnlocked = Boolean(data.allVehiclesUnlocked);
    this.world.setGarageBuilt(Boolean(data.garageBuilt));
    this.vehicleManager.loadAll((data.vehicles ?? []).map(v=>({...v,
      ...this.frontier.city.clearArrival(v.x,v.z,VEHICLES[v.vehicleId]?.collisionRadius??1.5)})));

    this.firstAnimalGiftGiven = Boolean(data.firstAnimalGiftGiven);
    this.allAnimalsUnlocked = Boolean(data.allAnimalsUnlocked);
    this.structureManager.loadAll(data.structures ?? []);
    this.animalManager.loadAll(data.animals ?? []);

    this.instantBuild = Boolean(data.instantBuild);
    this.allBuildUnlocked = Boolean(data.allBuildUnlocked);
    this.world.restorePlacements(data.placements??[],this.interactables);
    this.construction.deserialize(data.builtSites ?? []);
    if(!data.starterPaving){
      const cuts=Array.from(this.world.digTerrain.marks());
      this.construction.seedPaving((x,z,w,d)=>
        this.fields.plots.some(({data:p})=>Math.abs(p.x-x)<w/2+1 && Math.abs(p.z-z)<d/2+1) ||
        cuts.some(p=>Math.abs(p.x-x)<w/2+.5 && Math.abs(p.z-z)<d/2+.5) ||
        this.structureManager.structures.some(p=>Math.abs(p.x-x)<(w+p.spec.size.width)/2 &&
          Math.abs(p.z-z)<(d+p.spec.size.depth)/2));
    }

    for (const v of this.vehicleManager.vehicles) {
      v.parkedInGarage =
        this.world.isInsideGarage(v.x, v.z) || this.construction.isInsideBuiltGarage(v.x, v.z);
    }
    this.assignAnimalHomeAreas();

    resetCatalogLocks();
    for (const id of data.unlockedCatalogIds) {
      if (WORLD_CATALOG[id]) WORLD_CATALOG[id].unlocked = true;
    }
    for (const id of this.progression.getUnlockedCatalogIds()) {
      if (WORLD_CATALOG[id]) WORLD_CATALOG[id].unlocked = true;
    }

    this.tutorial.load(data.tutorialStep, data.tutorialDismissed);
    this.audio.applySettings(this.settings.audio);
    this.syncHeldVisual();
    this.snapCameraToPlayer();
  }

  public saveGame(silent = false): boolean {
    if(isVisiting()){
      if(!silent) this.showToast('Visits are temporary.', 'info');
      return false;
    }
    const ok = writeSaveToStorage(this.buildSaveData());
    if (!silent) {
      this.audio.playUiClick();
      if (!ok) this.showToast('Could not save ranch.', 'action');
      this.emitHud();
    }
    return ok;
  }

  public loadGame(): boolean {
    const saved = readSaveFromStorage();
    if (!saved) {
      this.showToast('No saved ranch found yet.', 'info');
      return false;
    }
    this.applySaveData(saved);
    this.audio.playPickup();
    this.activeModal = null;
    this.mode = 'playing';
    this.input.clearHeldState();
    document.body.dataset.state = 'playing';
    this.showToast('Saved ranch loaded!', 'action');
    this.emitHud();
    return true;
  }

  private onActivityVisibility = (): void => {
    this.lastTickMs=performance.now()
    this.audio.setHidden(document.hidden)
    if(inActivity() && document.hidden && this.mode==='playing') this.saveGame(true);
  };

  private onBeforeUnload = (): void => {
    if (this.mode !== 'title') {
      writeSaveToStorage(this.buildSaveData());
    }
  };

  private applyBotSyncPatch(patch: RanchSyncPatch): void {
    if (this.disposed || isVisiting()) return;
    const localPendingDelta = this.coins - patch.baseCoinsSent;
    const nextCoins = Math.max(0, Math.round(patch.serverCoins + localPendingDelta));
    let changed = false;

    if (nextCoins !== this.coins) {
      const diff = nextCoins - this.coins;
      this.coins = nextCoins;
      if (diff > 0) this.audio.playCoinChime();
      changed = true;
    }

    for (const deliv of patch.appliedDeliveries) {
      const p = deliv.payload;
      if (deliv.kind === 'farm_job' && (p.jobId === 'water' || p.jobId === 'harvest')) {
        const jobId = p.jobId;
        const hand = this.hands.find((h) => h.job === jobId);
        if (hand && !hand.hired) {
          hand.reset(true);
          const workerLabel = FARM_JOBS.find((j) => j.id === jobId)?.name ?? jobId;
          this.showToast(`${workerLabel} reported for duty via Discord!`, 'action');
          changed = true;
        }
      } else if (deliv.kind === 'item' && typeof p.itemId === 'string') {
        const itemId = p.itemId as ItemId;
        const count = Math.max(1, Math.floor(Number(p.count ?? 1)));
        if (ITEMS[itemId]) {
          this.chest.addItem(itemId, count);
          this.showToast(`Discord delivery: ${count}x ${ITEMS[itemId].name} placed in Chest.`, 'action');
          changed = true;
        }
      } else if (deliv.kind === 'animal' && typeof p.species === 'string' && p.species in ANIMALS) {
        const species = p.species as AnimalId;
        const instanceId = typeof p.instanceId === 'string' ? p.instanceId : `bot-animal-${deliv.id}`;
        if (!this.animalManager.animals.some((a) => a.instanceId === instanceId)) {
          const spec = ANIMALS[species];
          const matchingShelters =
            spec.shelterType !== 'none'
              ? this.structureManager.structures.filter(
                  (s) => s.spec.category === 'shelter' && s.spec.shelterKind === spec.shelterType
                )
              : [];
          let spawnX = this.world.animalMarketPos.x;
          let spawnZ = this.world.animalMarketPos.z + 2.4;
          let chosenShelterId: string | null = null;
          if (matchingShelters.length > 0) {
            const door = this.structureManager.getShelterDoorWorld(matchingShelters[0]);
            spawnX = door.x;
            spawnZ = door.z;
            chosenShelterId = matchingShelters[0].instanceId;
          } else if (this.structureManager.pastures.length > 0) {
            spawnX = this.structureManager.pastures[0].centerX;
            spawnZ = this.structureManager.pastures[0].centerZ;
          }
          const spot = this.findClearAnimalSpawn(spawnX, spawnZ, spec.collisionRadius);
          this.animalManager.spawnAnimal(species, spot.x, spot.z, {
            name: typeof p.name === 'string' ? p.name : undefined,
            variant: typeof p.variant === 'number' ? p.variant : undefined,
            ageDays: typeof p.ageDays === 'number' ? p.ageDays : 0,
            forcedInstanceId: instanceId,
            homeArea: {
              x: spawnX,
              z: spawnZ,
              radius: 6.5,
              shelterId: chosenShelterId,
              enclosed: Boolean(chosenShelterId || species === 'dog'),
            },
          });
          this.assignAnimalHomeAreas();
          this.showToast(`Auction winner delivered to ranch: ${spec.name}!`, 'action');
          changed = true;
        }
      }
    }

    if (patch.pendingDeliveryCount > 0) {
      this.showToast(
        `${patch.pendingDeliveryCount} Discord delivery awaiting shelter space on your ranch.`,
        'info'
      );
    }

    if (changed) {
      this.emitHud();
    }
  }

  // --- Data-Driven World Spawner & Land Expansion API ---

  public spawnFromCatalog(
    catalogId: string,
    position: { x: number; y?: number; z: number },
    rotationY = 0
  ): SpawnedWorldObject | null {
    const obj = this.world.spawnFromCatalog(
      catalogId,
      position,
      rotationY,
      this.interactables,
      (spawned, category) => {
        if (category === 'vehicle') {
          this.player.triggerHop();
          this.particles.burst(this.player.x, 0.3, this.player.z, 10, 0xfff0a6, 2.6, 0.48);
          this.audio.playHop();
          this.showToast('Driving coming in the next stage', 'vehicle');
        } else if (category === 'animal') {
          this.particles.burst(spawned.x, 1.0, spawned.z, 7, 0xffb3c8, 2.0, 0.45);
          this.audio.playTalk();
          this.showToast(`${spawned.displayName} seems happy!`, 'action');
        } else {
          this.audio.playUiClick();
          this.showToast(`${spawned.displayName} placed on your ranch`, 'info');
        }
      }
    );

    if (obj) {
      this.particles.burst(position.x, 0.4, position.z, 12, 0xffe484, 3.0, 0.5);
      this.audio.playPickup();
      this.emitHud();
    }
    return obj;
  }

  public removeFromWorld(obj: SpawnedWorldObject): boolean {
    const removed = this.world.removeFromWorld(obj, this.interactables);
    if (removed) this.emitHud();
    return removed;
  }

  public unlockZone(zoneId: LandZoneId): boolean {
    const changed = this.landManager.unlockZone(zoneId);
    if (changed) this.world.rebuildLandBoundaries(this.landManager, this.progression.level);
    const barrierActive = this.landManager.isStarterBarrierActive();
    this.world.setStarterBarrierVisible(barrierActive);
    this.interactables.setEnabled('locked-land-sign-south', barrierActive);
    this.interactables.setEnabled('locked-land-sign-east', barrierActive);
    if (changed) {
      this.audio.playPickup();
      this.emitHud();
    }
    return changed;
  }

  public unlockAllLandAndCatalog(): void {
    this.landManager.unlockAll();
    this.world.rebuildLandBoundaries(this.landManager, this.progression.level);
    unlockAllCatalogEntries();
    this.world.setStarterBarrierVisible(false);
    this.interactables.setEnabled('locked-land-sign-south', false);
    this.interactables.setEnabled('locked-land-sign-east', false);
    this.audio.playPickup();
    this.emitHud();
  }

  // --- Developer Console Command Runner (Backtick Key) ---

  public executeDevCommand(rawInput: string): void {
    const cmd=rawInput.trim().toLowerCase()
    if(cmd==='weather'||cmd.startsWith('weather ')){
      this.consoleLog=[...this.consoleLog.slice(-6),this.weather.command(cmd,this.dayNight)]
      this.emitHud();return
    }
    if(cmd.startsWith('teleport ')||['reveal map','fog on','fog off'].includes(cmd)){
      const key=cmd.slice(9)
      const r=WORLD_REGIONS.find(r=>r.id===key||r.name.toLowerCase()===key)
      let msg=cmd
      if(cmd==='reveal map'){this.travel.visited=WORLD_REGIONS.map(r=>r.id);this.travel.found=POI.map(p=>p.name)}
      else if(cmd.startsWith('fog '))this.travel.fog=cmd==='fog on'
      else if(r)this.jump(key==='ranch'?{x:0,z:2}:r.id==='city'?{x:0,z:312}:{x:r.x+7,z:r.z-7})
      else msg='Regions: '+WORLD_REGIONS.map(r=>r.id).join(', ')
      this.consoleLog=[...this.consoleLog.slice(-6),msg];this.emitHud();return
    }
    const action = parseDevCommand(rawInput, WORLD_CATALOG_IDS);
    const pushLog = (line: string) => {
      this.consoleLog = [...this.consoleLog.slice(-6), line];
    };

    if (action.type === 'error') {
      pushLog(`! ${action.message}`);
      this.emitHud();
      return;
    }

    if (action.type === 'help') {
      pushLog('Build: build <id> | materials | instantbuild | unlockbuild');
      pushLog('Ranch: spawn cow|tractor | hungry | feedall | grow | unlockanimals | unlockvehicles | money <n> | xp <n> | give <item> [n] | rain [light|moderate|heavy|off] | water | nextday | unlock | clear');
      this.emitHud();
      return;
    }

    if (action.type === 'materials') {
      for (const matId of ALL_BUILDING_MATERIALS) {
        const res = this.inventory.addItem(matId, 500);
        if (res.remainder > 0) {
          this.chest.addItem(matId, res.remainder);
        }
      }
      this.syncHeldVisual();
      this.audio.playLevelUpFanfare();
      pushLog('> Added +500 of all 14 building materials (inventory + storage chest)!');
      this.showToast('Added +500 of all building materials!', 'action');
      this.emitHud();
      return;
    }

    if (action.type === 'instantbuild') {
      this.instantBuild = !this.instantBuild;
      this.audio.playUiClick();
      pushLog(`> Instant Build mode ${this.instantBuild ? 'ENABLED' : 'DISABLED'}`);
      this.showToast(`Instant Build ${this.instantBuild ? 'ON' : 'OFF'}`, 'action');
      this.emitHud();
      return;
    }

    if (action.type === 'unlockbuild') {
      this.allBuildUnlocked = true;
      for (const b of BUILD_CATALOG_LIST) {
        if (WORLD_CATALOG[b.id]) WORLD_CATALOG[b.id].unlocked = true;
      }
      this.audio.playLevelUpFanfare();
      pushLog(`> Unlocked all ${BUILD_CATALOG_LIST.length} Build Menu blueprints!`);
      this.showToast(`All ${BUILD_CATALOG_LIST.length} Build Menu blueprints unlocked!`, 'unlock');
      this.emitHud();
      return;
    }

    if (action.type === 'build') {
      if (action.buildId === 'farm_plot') {
        this.consoleOpen = false;
        this.selectBuildBlueprint('farm_plot');
        return;
      }
      const def = BUILD_CATALOG[action.buildId];
      if (!def) {
        pushLog(`! Unknown build id "${action.buildId}". Try: build barn, build small_cabin, build paved_road, build windmill`);
        this.emitHud();
        return;
      }
      const facing = this.player.getFacingVector();
      const dist = Math.max(4.5, Math.max(def.size.width, def.size.depth) * 0.65 + 2.2);
      clampToIsland(
        this.player.x + facing.x * dist,
        this.player.z + facing.z * dist,
        Math.max(def.size.width, def.size.depth) * 0.5,
        this.landManager.getPlayableRadius(),
        this._spawnPos,
        0.5
      );
      const site = this.construction.spawnSite(def.id, this._spawnPos.x, this._spawnPos.z, this.player.yaw, {
        workerCount: 1,
        instant: true,
      });
      if (site) {
        this.assignAnimalHomeAreas();
        this.audio.playBuildCompleteBell();
        this.particles.burst(site.x, 1.4, site.z, 18, 0xfde047, 3.0, 0.65);
        pushLog(`> Built instant ${def.name} at (${site.x.toFixed(1)}, ${site.z.toFixed(1)})`);
        this.showToast(`Built ${def.name}!`, 'action');
        this.saveGame(true);
      }
      this.emitHud();
      return;
    }

    if (action.type === 'unlockvehicles') {
      this.allVehiclesUnlocked = true;
      for (const id of WORLD_CATALOG_IDS) {
        if (WORLD_CATALOG[id].category === 'vehicle' || id === 'garage') {
          WORLD_CATALOG[id].unlocked = true;
        }
      }
      this.audio.playLevelUpFanfare();
      pushLog('> All vehicles, attachments & garage unlocked at the Vehicle Dealer!');
      this.showToast('All vehicles & attachments unlocked!', 'unlock');
      this.emitHud();
      return;
    }

    if (action.type === 'unlockanimals') {
      this.allAnimalsUnlocked = true;
      for (const id of WORLD_CATALOG_IDS) {
        if (WORLD_CATALOG[id].category === 'animal' || id in ANIMAL_STRUCTURES) {
          WORLD_CATALOG[id].unlocked = true;
        }
      }
      this.audio.playLevelUpFanfare();
      pushLog('> All livestock, barns, pens, troughs & fences unlocked at the Animal Market!');
      this.showToast('All farm animals & buildings unlocked!', 'unlock');
      this.emitHud();
      return;
    }

    if (action.type === 'hungry') {
      const count = this.animalManager.setAllHungry();
      pushLog(`> Made ${count} animal${count === 1 ? '' : 's'} hungry & thirsty`);
      this.showToast(count > 0 ? `Made ${count} animal${count === 1 ? '' : 's'} hungry!` : 'Spawn or buy an animal first!', 'info');
      if (count > 0) {
        const first = this.animalManager.animals[0];
        this.pushNotification(`${first.name} the ${first.spec.name} is hungry!`, 'warn');
      }
      this.emitHud();
      return;
    }

    if (action.type === 'feedall') {
      const count = this.animalManager.feedAndHydrateAll();
      this.audio.playHeartChime();
      pushLog(`> Fed, hydrated & healed ${count} animal${count === 1 ? '' : 's'} to 100%`);
      this.showToast(count > 0 ? `Fed & hydrated all ${count} animals!` : 'No animals to feed yet!', 'action');
      this.emitHud();
      return;
    }

    if (action.type === 'fuel_full') {
      let count = 0;
      for (const v of this.vehicleManager.vehicles) {
        if (v.spec.fuelTankSize > 0) {
          v.kinematics.fuel = v.spec.fuelTankSize;
          count++;
        }
        if (v.attachmentId === 'sprayer') {
          v.sprayerWater = ATTACHMENTS.sprayer.tankCapacity;
        }
      }
      this.audio.playRefuelGlug();
      pushLog(`> Refilled fuel tanks on ${count} vehicle${count === 1 ? '' : 's'} to 100%`);
      this.showToast(
        count > 0 ? `Refilled ${count} vehicle tank${count === 1 ? '' : 's'} to 100%!` : 'Spawn or buy a vehicle first!',
        'action'
      );
      this.emitHud();
      return;
    }

    if (action.type === 'grow') {
      const cropCount = this.fields.growAllPlantedCrops();
      const animalCount = this.animalManager.growAllAnimals();
      if (cropCount > 0) {
        this.tutorial.recordAction('crop_ready');
      }
      if (cropCount > 0 || animalCount > 0) {
        this.audio.playPickup();
      }
      pushLog(`> Grew ${cropCount} crop${cropCount === 1 ? '' : 's'} & matured/replenished ${animalCount} animal${animalCount === 1 ? '' : 's'}!`);
      this.showToast(
        cropCount + animalCount > 0
          ? `Grew ${cropCount} crops & ${animalCount} animals!`
          : 'Plant a crop or raise an animal to grow!',
        'action'
      );
      this.emitHud();
      return;
    }

    if (action.type === 'water') {
      this.waterLevel = CONFIG.farming.maxWaterCan;
      const n = this.fields.waterAllPlots();
      this.audio.playWaterSplash();
      pushLog(`> Refilled watering can & watered ${n} plot${n === 1 ? '' : 's'}`);
      this.showToast(`Watered ${n} plot${n === 1 ? '' : 's'} & refilled can!`, 'action');
      this.emitHud();
      return;
    }

    if (action.type === 'dig') {
      const f = this.player.getFacingVector();
      const tx = this.player.x + f.x * 2.0;
      const tz = this.player.z + f.z * 2.0;
      const res = this.world.digTerrain.devDigAt(tx, tz, action.depth ?? 2);
      this.audio.playShovelDig();
      this.particles.burst(res.centerX, 0.35, res.centerZ, 12, 0x7c5837, 2.4, 0.5);
      pushLog(`> Dug cell at (${res.centerX.toFixed(1)}, ${res.centerZ.toFixed(1)}) to depth ${action.depth ?? 2}`);
      this.emitHud();
      return;
    }

    if (action.type === 'fill') {
      const f = this.player.getFacingVector();
      const ok = this.world.digTerrain.devFillAt(this.player.x + f.x * 2.0, this.player.z + f.z * 2.0);
      if (ok) this.audio.playSoilFill();
      pushLog(ok ? '> Filled dug cell in front of player' : '> No dug cell directly in front');
      this.emitHud();
      return;
    }

    if (action.type === 'chop' || action.type === 'fell') {
      const nearest = this.world.forestry.findNearestTree(this.player.x, this.player.z, 9.0, false);
      if (!nearest) {
        pushLog('> No standing tree within 9m');
        return;
      }
      const dmg = action.type === 'fell' ? nearest.maxHp + 10 : 35;
      const hit = this.world.forestry.hitTree(nearest.id, dmg, this.player.x, this.player.z, () => true);
      if (hit.ok) {
        if (hit.felled) {
          this.audio.playTreeFallCrash();
          for (const d of hit.drops) this.giveOrDropItem(d.itemId, d.count, hit.x, hit.z);
          pushLog(`> Felled ${hit.treeName}!`);
        } else {
          this.audio.playAxeChop();
          pushLog(`> Chopped ${hit.treeName} (${Math.ceil(hit.hp)}/${hit.maxHp} HP)`);
        }
      }
      this.emitHud();
      return;
    }

    if (action.type === 'rain') {
      if(action.strength===undefined)this.weather.toggleRain();
      else this.weather.setRaining(action.strength>0,150,action.strength);
      const nowRain=this.weather.isRaining;
      pushLog(`> Rain weather ${nowRain ? 'STARTED' : 'STOPPED'}`);
      this.showToast(nowRain ? 'Rain shower started — plots auto-watering!' : 'Skies cleared up!', 'info');
      this.emitHud();
      return;
    }

    if (action.type === 'nextday') {
      const elapsed = this.dayNight.advanceToNextMorning();
      this.weather.update(0,elapsed,this.player.x,this.player.z);
      this.world.digTerrain.update(0,elapsed);
      this.fields.stepAllPlots(0.016, elapsed, true, this.weather.isRaining);
      this.applyDayNightLighting();
      pushLog(`> Advanced to Day ${this.dayNight.getState().day}, 06:01 AM`);
      this.consoleOpen = false;
      this.processMorningRollover();
      this.emitHud();
      return;
    }

    if (action.type === 'xp') {
      const beforeLv = this.progression.level;
      this.grantXp(action.amount);
      pushLog(`> Added +${action.amount} XP (Level ${beforeLv} -> ${this.progression.level}, total ${this.progression.xp} XP)`);
      this.showToast(`+${action.amount} XP (Level ${this.progression.level})`, 'action');
      this.emitHud();
      return;
    }

    if (action.type === 'give') {
      const res = this.inventory.addItem(action.itemId, action.count);
      this.syncHeldVisual();
      this.audio.playPickup();
      pushLog(`> Gave ${ITEMS[action.itemId].name} x${res.addedCount}`);
      this.showToast(`Added ${ITEMS[action.itemId].name} x${res.addedCount}`, 'action');
      this.emitHud();
      return;
    }

    if (action.type === 'money') {
      this.coins = action.amount;
      pushLog(`> Cash set to ${this.coins}`);
      this.showToast(`Cash set to ${this.coins}`, 'action');
      this.emitHud();
      return;
    }

    if (action.type === 'unlock') {
      if (action.zoneId === 'meadow_ring' || action.zoneId === 'full_island') {
        this.unlockZone(action.zoneId);
        pushLog(`> Unlocked land zone "${action.zoneId}" (radius ${this.landManager.getPlayableRadius()}m)`);
        this.showToast(`Land expanded (${this.landManager.getPlayableRadius()}m radius)!`, 'action');
      } else {
        this.unlockAllLandAndCatalog();
        this.allVehiclesUnlocked = true;
        this.allAnimalsUnlocked = true;
        this.allBuildUnlocked = true;
        pushLog(`> Unlocked all land (${this.landManager.getPlayableRadius()}m), catalog, blueprints, vehicles & animals`);
        this.showToast('All land, blueprints, vehicles & animals unlocked!', 'action');
      }
      this.emitHud();
      return;
    }

    if (action.type === 'clear') {
      if (this.drivingVehicle) {
        this.forceExitDrivingVehicle();
      }
      const removedWorld = this.world.clearSpawnedObjects(this.interactables);
      const removedVeh = this.vehicleManager.vehicles.length;
      const removedAnimals = this.animalManager.animals.length;
      const removedStructs = this.structureManager.structures.length;
      const removedBuilt = this.construction.sites.length;
      this.vehicleManager.clearAll();
      this.animalManager.clearAll();
      this.structureManager.clearAll();
      this.construction.clearAll();
      this.selectedBuildingId = null;
      const total = removedWorld + removedVeh + removedAnimals + removedStructs + removedBuilt;
      this.audio.playDrop();
      pushLog(`> Cleared ${total} spawned objects, vehicles, animals & buildings`);
      this.showToast(`Cleared ${total} ranch entities`, 'info');
      this.emitHud();
      return;
    }

    if (action.type === 'spawn') {
      // Special case: garage builds the functional drive-in garage shed
      if (action.catalogId === 'garage') {
        this.world.setGarageBuilt(true);
        this.audio.playLevelUpFanfare();
        this.particles.burst(this.world.garagePos.x, 1.8, this.world.garagePos.z, 20, 0xffe478, 3.8, 0.65);
        pushLog(`> Built drive-in Ranch Garage at (${this.world.garagePos.x.toFixed(1)}, ${this.world.garagePos.z.toFixed(1)})`);
        this.showToast('Ranch Garage built west of the farmhouse!', 'action');
        this.emitHud();
        return;
      }

      // Stage 5: Spawn real living animated Animal instances!
      if (action.catalogId in ANIMALS) {
        const species = action.catalogId as AnimalId;
        const spec = ANIMALS[species];
        const facing = this.player.getFacingVector();
        const spot = this.findClearAnimalSpawn(
          this.player.x + facing.x * 2.8,
          this.player.z + facing.z * 2.8,
          spec.collisionRadius
        );
        const animal = this.animalManager.spawnAnimal(species, spot.x, spot.z);
        this.assignAnimalHomeAreas();
        this.particles.burst(animal.x, 0.85, animal.z, 14, 0xffe484, 2.8, 0.52);
        this.audio.playAnimalSound(species, this.player.x, this.player.z, animal.x, animal.z, animal);
        pushLog(`> Spawned ${animal.name} (${spec.name}) at (${animal.x.toFixed(1)}, ${animal.z.toFixed(1)})`);
        this.showToast(`Spawned ${animal.name} the ${spec.name}!`, 'action');
        this.emitHud();
        return;
      }

      // Stage 5: Spawn real functional Structures (coop, barn, pig_pen, stable, troughs, fences, gates)!
      if (action.catalogId in ANIMAL_STRUCTURES) {
        const structType = action.catalogId as StructureTypeId;
        const spec = ANIMAL_STRUCTURES[structType];
        const facing = this.player.getFacingVector();
        const spot = this.findClearAnimalSpawn(
          this.player.x + facing.x * (spec.colliderRadius + 2.6),
          this.player.z + facing.z * (spec.colliderRadius + 2.6),
          spec.colliderRadius
        );
        const placed = this.structureManager.placeStructure(structType, spot.x, spot.z, this.player.yaw);
        this.assignAnimalHomeAreas();
        this.particles.burst(placed.x, 0.9, placed.z, 16, 0xffe484, 3.0, 0.55);
        this.audio.playDrop();
        pushLog(`> Placed functional ${spec.name} at (${placed.x.toFixed(1)}, ${placed.z.toFixed(1)})`);
        this.showToast(`Placed ${spec.name}!`, 'action');
        this.emitHud();
        return;
      }

      const entry = WORLD_CATALOG[action.catalogId];
      // Spawn real drivable Vehicle instances for all vehicle catalog entries!
      if (entry.category === 'vehicle') {
        const aliasMap: Record<string, VehicleId> = {
          tractor: 'small_tractor',
          harvester: 'combine_harvester',
          truck: 'farm_truck',
        };
        const vehId = (aliasMap[action.catalogId] ?? action.catalogId) as VehicleId;
        if (VEHICLES[vehId]) {
          const spec = VEHICLES[vehId];
          const spot = this.findClearVehicleSpawn(
            this.player.x,
            this.player.z,
            spec.collisionRadius,
            this.player.yaw,
            true
          );
          const v = this.vehicleManager.spawnVehicle(vehId, spot.x, spot.z, spot.yaw);
          v.parkedInGarage = this.world.isInsideGarage(v.x, v.z);
          this.particles.burst(v.x, 0.8, v.z, 14, 0xffe484, 3.1, 0.55);
          this.audio.playPickup();
          pushLog(`> Spawned drivable ${spec.name} at (${v.x.toFixed(1)}, ${v.z.toFixed(1)}) — press F to drive!`);
          this.showToast(`Spawned ${spec.name} — press F to drive!`, 'vehicle');
          this.emitHud();
          return;
        }
      }

      const spawnFootprintRadius = Math.max(entry.size.width, entry.size.depth) * 0.52 + 0.7;
      const baseDist = Math.max(3.8, spawnFootprintRadius + 1.8);
      const maxR = Math.max(4, this.landManager.getPlayableRadius() - spawnFootprintRadius - 0.5);

      const isClear = (cx: number, cz: number): boolean => {
        if (Math.hypot(cx, cz) > maxR) return false;
        if (Math.hypot(cx - this.player.x, cz - this.player.z) < spawnFootprintRadius + 0.9) return false;
        for (const col of this.world.colliders) {
          if (col.kind === 'circle') {
            if (Math.hypot(cx - col.x, cz - col.z) < spawnFootprintRadius + col.radius) return false;
          } else {
            const boxApproxR = Math.hypot(col.halfW, col.halfD) * 0.85;
            if (Math.hypot(cx - col.x, cz - col.z) < spawnFootprintRadius + boxApproxR) return false;
          }
        }
        return true;
      };

      const angleOffsets = [0, 0.75, -0.75, 1.45, -1.45, 2.1, -2.1, 2.75, -2.75, Math.PI];
      const distSteps = [baseDist, baseDist + 4.5, baseDist + 9.0, baseDist + 14.0];
      let chosenX = this.player.x;
      let chosenZ = this.player.z;
      let foundClear = false;

      for (const dist of distSteps) {
        for (const offset of angleOffsets) {
          const ang = this.player.yaw + offset;
          const cx = this.player.x + Math.sin(ang) * dist;
          const cz = this.player.z + Math.cos(ang) * dist;
          if (isClear(cx, cz)) {
            chosenX = cx;
            chosenZ = cz;
            foundClear = true;
            break;
          }
        }
        if (foundClear) break;
      }

      if (!foundClear) {
        const facing = this.player.getFacingVector();
        clampToIsland(
          this.player.x + facing.x * baseDist,
          this.player.z + facing.z * baseDist,
          1.5,
          this.landManager.getPlayableRadius(),
          this._spawnPos,
          0.2
        );
        chosenX = this._spawnPos.x;
        chosenZ = this._spawnPos.z;
      }

      const spawned = this.spawnFromCatalog(
        action.catalogId,
        { x: chosenX, y: 0, z: chosenZ },
        this.player.yaw
      );
      if (spawned) {
        pushLog(`> Spawned ${entry.displayName} at (${spawned.x.toFixed(1)}, ${spawned.z.toFixed(1)})`);
        this.showToast(`Spawned ${entry.displayName}`, 'action');
      }
      this.emitHud();
    }
  }

  public toggleConsole(): void {
    this.consoleOpen = !this.consoleOpen;
    if (this.consoleOpen) {
      this.activeModal = null;
      this.input.clearHeldState();
      this.input.exitPointerLock();
    }
    this.emitHud();
  }

  public closeConsole(): void {
    if (!this.consoleOpen) return;
    this.consoleOpen = false;
    this.input.clearHeldState();
    this.emitHud();
  }

  public toggleDebug(): void {
    this.showDebug = !this.showDebug;
    this.emitHud();
  }

  // --- World Item Pickup & Drop ---

  private pickupGroundItem(ground: GroundItemEntity): void {
    if (ground.pickedUp) return;
    const res = this.inventory.addItem(ground.itemId, ground.count);
    if (res.addedCount <= 0) {
      this.showToast('Inventory is full! Open chest (E) or press I to organize.', 'info');
      return;
    }
    const def = ITEMS[ground.itemId];
    if (res.remainder > 0) {
      ground.count = res.remainder;
    } else {
      this.world.markGroundItemPickedUp(ground, this.interactables);
    }
    this.syncHeldVisual();
    this.particles.burst(ground.x, 0.45, ground.z, 8, 0xffe478, 2.4, 0.45);
    this.audio.playPickup();
    this.addFloatingText(`+${res.addedCount} ${def.name}`, '#ffe785', ground.x, 1.0, ground.z);
    this.emitHud();
  }

  private dropHeldItem(): void {
    const selected = this.inventory.getSelectedStack();
    if (!selected) return;
    if (ITEMS[selected.itemId].type === 'tool') {
      this.showToast('Keep your farming tools safe — store extra items in the chest!', 'info');
      return;
    }
    const dropped = this.inventory.dropSelectedOne();
    if (!dropped) return;

    const facing = this.player.getFacingVector();
    moveWithSliding(
      this.player.x,
      this.player.z,
      facing.x * CONFIG.player.dropDistance,
      facing.z * CONFIG.player.dropDistance,
      0.45,
      this.buildAllColliders(null),
      3000,
      this._dropOut
    );

    this.world.spawnGroundItem(
      dropped.itemId,
      dropped.count,
      this._dropOut.x,
      this._dropOut.z,
      this.interactables,
      (g) => this.pickupGroundItem(g),
      1.2 // 1.2s cooldown before walking-over auto-pickup grabs it back
    );

    this.syncHeldVisual();
    this.particles.burst(this._dropOut.x, 0.25, this._dropOut.z, 7, 0xd8b88a, 2.0, 0.42);
    this.audio.playDrop();
    this.showToast(`Dropped ${ITEMS[dropped.itemId].name}`, 'info');
    this.emitHud();
  }

  private syncHeldVisual(): void {
    const held = this.inventory.getSelectedStack();
    this.player.setHeldItem(held ? held.itemId : null);
  }

  private showToast(text: string, tone: ToastMessage['tone'] = 'info'): void {
    this.toastSeq += 1;
    this.activeToast = {
      id: this.toastSeq,
      text,
      tone,
      timer: Math.max(3.1,Math.min(7,text.length/16)),
    };
    this.emitHud();
  }

  // --- Public UI Controls ---

  public startGame(): void {
    this.audio.playUiClick();
    this.mode = 'playing';
    this.consoleOpen = false;
    this.activeModal = null;
    this.input.clearHeldState();
    this.snapCameraToPlayer();
    this.input.requestPointerLock();
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  // --- Stage 8 Public UI Controls (Camera, Lantern, Land Map, Model Viewer, Quality) ---

  public toggleLantern(): void {
    this.lanternOn = !this.lanternOn;
    this.player.setLanternOn(this.lanternOn);
    this.audio.playUiClick();
    this.showToast(this.lanternOn ? 'Flashlight on' : 'Flashlight off', 'info');
    this.emitHud();
  }

  public toggleLandMap(): void {
    if (this.mode !== 'playing') return;
    if (this.activeModal === 'land_map') {
      this.closeModal();
    } else {
      this.openModal('land_map');
    }
  }

  public toggleModelViewer(): void {
    if (this.mode !== 'playing') return;
    if (this.activeModal === 'model_viewer') {
      this.closeModal();
    } else {
      this.openModal('model_viewer');
    }
  }

  public setModelQuality(quality: ModelQuality): void {
    this.settings = sanitizeSettings({
      ...this.settings,
      graphics: { ...this.settings.graphics, modelQuality: quality },
    });
    saveSettings(this.settings);
    this.world.forestry.setModelQuality(quality);
    this.emitHud();
  }

  public buyLandPlot(plotId: LandPlotId): boolean {
    const res = this.landManager.buyPlot(plotId, this.coins, this.progression.level);
    if (!res.ok) {
      this.audio.playUiClick();
      if (res.reason) this.showToast(res.reason, 'info');
      return false;
    }
    this.addCoins(-res.cost);
    this.audio.playLandBuyFanfare();
    const def = LAND_PLOT_BY_ID[plotId];
    this.world.rebuildLandBoundaries(this.landManager, this.progression.level);
    if (def) {
      this.world.landVisuals.triggerPurchaseCelebration(def);
    }
    this.unlockBannerSeq += 1;
    this.activeUnlockBanner = {
      id: this.unlockBannerSeq,
      title: `${res.plotName ?? 'New Plot'} Purchased!`,
      subtitle: 'Boundary fences expanded — you can now build, dig, and chop trees here.',
      timer: 4.5,
    };
    this.grantXp(45);
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public upgradeLandPlot(plotId: LandPlotId): boolean {
    const res = this.landManager.upgradePlot(plotId, this.coins);
    if (!res.ok) {
      this.audio.playUiClick();
      if (res.reason) this.showToast(res.reason, 'info');
      return false;
    }
    this.addCoins(-res.cost);
    this.audio.playLevelUpFanfare();
    this.world.rebuildLandBoundaries(this.landManager, this.progression.level);
    this.showToast(`${res.plotName} upgraded to Tier ${res.newTier}!`, 'action');
    this.grantXp(30);
    this.saveGame(true);
    this.emitHud();
    return true;
  }

  public pauseGame(): void {
    if (this.mode !== 'playing') return;
    if(inActivity()) this.saveGame(true);
    this.mode = 'paused';
    this.consoleOpen = false;
    this.activeModal = null;
    this.input.clearHeldState();
    this.input.exitPointerLock();
    this.audio.updateAmbience(false, 0);
    this.audio.updateEngine(false, 0, 0, 0, false);
    document.body.dataset.state = 'paused';
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.mode !== 'paused') return;
    this.audio.playUiClick();
    this.mode = 'playing';
    this.input.clearHeldState();
    this.input.requestPointerLock();
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  public returnToTitle(): void {
    if(isVisiting()) { location.reload(); return; }
    this.audio.playUiClick();
    this.saveGame(true);
    this.mode = 'title';
    this.consoleOpen = false;
    this.activeModal = null;
    this.input.clearHeldState();
    this.input.exitPointerLock();
    this.audio.updateAmbience(false, 0);
    this.audio.updateEngine(false, 0, 0, 0, false);
    this.activeToast = null;
    document.body.dataset.state = 'title';
    this.emitHud();
  }

  public restartRanch(): void {
    if(isVisiting()) return;
    this.audio.playUiClick();
    clearSaveInStorage();
    this.drivingVehicle = null;
    this.boarding = null;
    this.activeCargoVehicle = null;
    this.allVehiclesUnlocked = false;
    this.allAnimalsUnlocked = false;
    this.allBuildUnlocked = false;
    this.instantBuild = false;
    this.buildMenuOpen = false;
    this.buildToolMode = 'none';
    this.selectedBuildingId = null;
    this.lastBuildPlacementHud = null;
    this.firstAnimalGiftGiven = false;
    this.activeRenameAnimalId = null;
    this.trackedAnimalId = null;
    this.trackedAnimalTimer = 0;
    this.notifications = [];
    this.audio.updateEngine(false, 0, 0, 0, false);
    this.vehicleManager.clearAll();
    this.animalManager.clearAll();
    this.structureManager.clearAll();
    this.construction.clearAll();
    this.nextScoop=0;this.stroke=undefined;
    this.world.digTerrain.reset();
    this.construction.seedPaving();
    this.world.regrowDailyResources();
    this.world.setGarageBuilt(false);
    this.inventory.initStarterLoadout();
    this.chest.clear();
    this.shippingBox.clear();
    this.fields.resetAllPlots();
    this.trails.load();
    for (const h of this.hands) h.reset(false);
    this.weather.reset();
    this.progression.reset();
    this.tutorial.reset();
    this.syncHeldVisual();
    this.player.restoreStandingFromVehicle(CONFIG.player.spawnX, CONFIG.player.spawnZ, 0);
    this.dayNight.reset();
    this.travel=fresh();this.syncServices();
    this.world.restorePlacements([],this.interactables);
    this.landManager.reset();
    this.world.rebuildLandBoundaries(this.landManager, this.progression.level);
    resetCatalogLocks();
    this.world.clearSpawnedObjects(this.interactables);
    this.world.clearGroundItems(this.interactables);
    this.spawnStarterGroundProps();
    this.world.setStarterBarrierVisible(false);
    this.world.setRanchGateOpen(false);
    const gateEntry = this.interactables.get('prop-ranch-gate');
    if (gateEntry) gateEntry.actionHint = 'Press E · Open Ranch Gate';
    this.interactables.setEnabled('locked-land-sign-south', false);
    this.interactables.setEnabled('locked-land-sign-east', false);
    this.coins = CONFIG.economy.startingCoins;
    this.waterLevel = CONFIG.farming.maxWaterCan;
    this.activeToast = null;
    this.activeUnlockBanner = null;
    this.dailySummary = null;
    this.activeModal = null;
    this.consoleOpen = false;

    this.targetZoom = CONFIG.camera.defaultDistance;
    this.currentZoom = CONFIG.camera.defaultDistance;
    this.snapCameraToPlayer();
    this.mode = 'playing';
    this.input.clearHeldState();
    this.input.requestPointerLock();
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  public selectHotbarSlot(index: number): void {
    if (this.inventory.selectSlot(index)) {
      this.syncHeldVisual();
      this.audio.playUiClick();
      const stack = this.inventory.getSelectedStack();
      if (stack?.itemId === 'hoe') this.tutorial.recordAction('select_hoe');
      if (stack && isSeedItem(stack.itemId)) this.tutorial.recordAction('select_seed');
      this.emitHud();
    }
  }

  public toggleHelp(): void {
    this.showHelp = !this.showHelp;
    this.audio.playUiClick();
    this.emitHud();
  }

  public toggleMute(): void {
    const muted = this.audio.toggleMute();
    this.settings = {
      ...this.settings,
      audio: { ...this.settings.audio, muted },
    };
    saveSettings(this.settings);
    this.emitHud();
  }

  // --- Camera Rig (Strict Single-Pass Update After Player) ---

  private snapCameraToPlayer(): void {
    this.camFollowX = this.player.x;
    this.camFollowZ = this.player.z;
    this.camLookAheadX = 0;
    this.camLookAheadZ = 0;
    const py = getTerrainHeight(this.player.x, this.player.z);
    this.cameraController.snapToTarget(this.player.x, py, this.player.z);
    if (this.cameraController.mode === 'overhead') {
      this.applyGameplayCamera();
    } else {
      const heldStack = this.inventory.getSelectedStack();
      this.cameraController.update({
        dt: 0.016,
        elapsed: this.elapsedSimSec,
        targetX: this.player.x,
        targetY: py,
        targetZ: this.player.z,
        targetVelX: 0,
        targetVelZ: 0,
        targetYaw: this.player.yaw,
        targetSpeed: 0,
        isDriving: Boolean(this.drivingVehicle),
        drivingSpeedKmh: 0,
        drivingMaxSpeedKmh: 1,
        followSmoothness: this.settings.controls.cameraFollowSmoothness,
        wheelDelta: 0,
        orbitDx: 0,
        orbitDy: 0,
        orbitKeyDir: 0,
        obstacleMeshes: [],
        groundHeightAt: getTerrainHeight,
        heldItem: heldStack ? heldStack.itemId : null,
        toolAnimProgress: -1,
        toolAnimStyle: 'swing',
        lanternOn: this.lanternOn,
      });
    }
  }

  private applyGameplayCamera(): void {
    // Kept as immediate snap helper for startup/load; live frames use cameraController.update()
    const focusX = this.camFollowX + this.camLookAheadX;
    const focusZ = this.camFollowZ + this.camLookAheadZ;
    const tiltRad = THREE.MathUtils.degToRad(this.cameraController.overheadPitchDeg);
    const camY = Math.sin(tiltRad) * this.currentZoom;
    const camZOffset = Math.cos(tiltRad) * this.currentZoom;
    this.camera.position.set(focusX, camY, focusZ + camZOffset);
    this.camera.lookAt(focusX, 0.9, focusZ - 1.2);
  }

  private updateTitleCamera(dt: number): void {
    this.titleOrbitAngle += dt * CONFIG.camera.titleOrbitSpeed;
    this.cameraController.updateTitleOrbit(dt, this.titleOrbitAngle / Math.max(0.01, CONFIG.camera.titleOrbitSpeed), 0, -4.5);
  }

  private applyDayNightLighting(): void {
    const light = this.dayNight.getState(this.settings.graphics.nightDarkness);
    const air=this.weather.air,rain=air.cover
    const heat=Math.max(0,Math.min(1,(air.temperature-26)/11))

    // Standard materials sample the studio reflection map even when the sun is down.
    // Fade that fill out at the horizon so moonlight and local lamps determine night color.
    const daylight = THREE.MathUtils.smoothstep(light.sunElevation, 0, 0.62);
    this.scene.environmentIntensity = 0.14 * daylight * (1 - rain * 0.55);

    // Darken and cool sky/sun slightly during rain showers
    const skyR = light.skyColor.r * (1 - rain * 0.34) + 0.32 * rain * 0.34;
    const skyG = light.skyColor.g * (1 - rain * 0.28) + 0.38 * rain * 0.28;
    const skyB = light.skyColor.b * (1 - rain * 0.2) + 0.48 * rain * 0.2;

    (this.scene.background as THREE.Color).setRGB(skyR, skyG, skyB);
    this.fog.color.setRGB(skyR, skyG, skyB).lerp(this.regionTint.set(0xeac088),air.dust*.55*daylight)
    const art=climate.art,night=light.nightBlend
    const gloom=air.darkFog*air.fog
    const snow=air.snow,wet=this.weather.rainBlend
    this.fog.color.lerp(this.regionTint.set(art.mist),air.fog*.68).lerp(this.regionTint.set(art.snow),snow*.75)
    this.fog.color.lerp(this.regionTint.set(0x39485e),Math.min(1,gloom+air.storm*.72))
    this.fog.color.multiplyScalar(1-.65*rain*light.nightBlend).addScalar(air.flash*.35)
    const area=biome(this.mapFocus.x,this.mapFocus.z)
    if(area.id!=='ranch')this.fog.color.lerp(this.regionTint.set(area.color),.16*(1-light.nightBlend))
    syncOutlineFog(this.fog.color, this.fog.near, this.fog.far);

    const desiredBounds = computeShadowFrustumHalfExtent(this.currentZoom, 22, 34);
    if (Math.abs(desiredBounds - this.activeShadowBounds) > 0.75) {
      this.activeShadowBounds = desiredBounds;
      const sc = this.sunLight.shadow.camera;
      sc.left = -desiredBounds;
      sc.right = desiredBounds;
      sc.top = desiredBounds;
      sc.bottom = -desiredBounds;
      sc.updateProjectionMatrix();
    }

    const anchorX = this.mode === 'title' ? 0 : this.player.x;
    const anchorZ = this.mode === 'title' ? -4 : this.player.z;
    snapShadowTargetToTexel(
      anchorX,
      anchorZ,
      this.activeShadowBounds,
      this.activeShadowMapSize,
      this._snappedShadow
    );

    this.sunLight.position.set(
      this._snappedShadow.x + light.lightDir.x,
      light.lightDir.y,
      this._snappedShadow.z + light.lightDir.z
    );
    this.sunLight.target.position.set(this._snappedShadow.x, 0, this._snappedShadow.z);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.color.setRGB(light.sunColor.r, light.sunColor.g, light.sunColor.b);
    this.sunLight.intensity = light.sunIntensity * (.06+.94*air.sun)+air.flash*2;
    this.sunLight.color.g*=1-.055*heat;this.sunLight.color.b*=1-.17*heat
    this.sunLight.shadow.radius=1+rain*art.shadowSoftness
    this.sunLight.color.lerp(this.regionTint.set(art.warm),air.sun*daylight*.45)
    this.sunLight.intensity*=1-air.fog*.68

    this.hemiLight.color.setRGB(light.hemiSkyColor.r, light.hemiSkyColor.g, light.hemiSkyColor.b);
    this.hemiLight.groundColor.setRGB(
      light.hemiGroundColor.r,
      light.hemiGroundColor.g,
      light.hemiGroundColor.b
    );
    // Retain soft sky light beneath tree canopies as the daylight environment fades.
    const sky=light.ambientColor;
    this.moonFill.color.setRGB(.23+sky.r,.31+sky.g,.48+sky.b);
    this.moonFill.intensity=light.ambientIntensity*light.nightBlend*5*(1-rain*.12)*(1-air.storm*art.nightStormLoss);
    // A shared wash for the sky and ground bounce preserves the original ink and lamp colours.
    const wash=this.regionTint.set(art.cloud).lerp(this.moonFill.color,night*.64)
    const strength=Math.min(.88,.43*air.cloudShade+.38*wet+.33*snow+.18*air.fog)
    this.hemiLight.color.lerp(wash,strength*.42)
    this.hemiLight.groundColor.lerp(wash,strength*.53)
    wash.set(art.rain).lerp(this.fog.color,.22)
    this.hemiLight.color.lerp(wash,.38*wet).lerp(wash.set(art.storm),air.storm*.54)
    this.hemiLight.color.lerp(wash.set(art.snow),snow*.56)
    this.hemiLight.groundColor.lerp(wash,snow*.45)
    this.hemiLight.intensity =
      air.flash*2+light.hemiIntensity * (1 + rain*.24 - art.cloudLoss*air.cloudShade - wet*art.rainLoss - gloom*.31 - air.storm*(.17+.05*night) + snow*art.snowBounce) * (this.isSoftwareGl ? 1.28 : 1.0);
  }

  private projectToScreen(wx: number, wy: number, wz: number): ScreenAnchor {
    this._projVec.set(wx, wy, wz);
    this._projVec.project(this.camera);

    const visible = this._projVec.z >= -1 && this._projVec.z <= 1;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const sx = (this._projVec.x * 0.5 + 0.5) * w;
    const sy = (-this._projVec.y * 0.5 + 0.5) * h;

    return {
      x: Math.max(48, Math.min(w - 48, sx)),
      y: Math.max(48, Math.min(h - 48, sy)),
      visible: visible && sx >= -40 && sx <= w + 40 && sy >= -40 && sy <= h + 40,
    };
  }

  // --- Stage 4: Vehicle Helpers (Colliders, Boarding, Exiting, Attachments, Combine) ---

  private buildAllColliders(excludeVehicle: Vehicle | null, focus?:{x:number,z:number}): Collider[] {
    this._colliderScratch.length = 0;
    for (let i = 0; i < this.world.colliders.length; i++) {
      this._colliderScratch.push(this.world.colliders[i]);
    }
    if(this.frontier)for(const c of this.frontier.colliders){
      if(focus && c.kind==='box' && (Math.abs(c.x-focus.x)>c.halfW+16 || Math.abs(c.z-focus.z)>c.halfD+16))continue;
      this._colliderScratch.push(c);
    }
    if(this.frontier) for(const c of this.frontier.city.mobile) this._colliderScratch.push(c);
    const resCols = this.world.getActiveResourceColliders();
    for (let i = 0; i < resCols.length; i++) {
      this._colliderScratch.push(resCols[i]);
    }
    const treeCols = this.world.forestry.getActiveColliders();
    for (let i = 0; i < treeCols.length; i++) {
      this._colliderScratch.push(treeCols[i]);
    }
    for (let i = 0; i < this.structureManager.structures.length; i++) {
      const sCols = this.structureManager.structures[i].colliders;
      for (let j = 0; j < sCols.length; j++) {
        this._colliderScratch.push(sCols[j]);
      }
    }
    const builtCols = this.construction.getColliders();
    for (let i = 0; i < builtCols.length; i++) {
      this._colliderScratch.push(builtCols[i]);
    }
    for (let i = 0; i < this.vehicleManager.vehicles.length; i++) {
      const v = this.vehicleManager.vehicles[i];
      if (v === excludeVehicle) continue;
      this._colliderScratch.push(v.getCollider());
    }
    return this._colliderScratch;
  }

  private startBoardingVehicle(vehicle: Vehicle): void {
    this.boarding = {
      vehicle,
      startX: this.player.x,
      startY: this.player.y,
      startZ: this.player.z,
      elapsed: 0,
      duration: CONFIG.vehicles.boardDuration,
    };
    this.input.clearHeldState();
    if (vehicle.spec.isHorseDrawn) {
      this.audio.playHorseHoof();
    } else if (vehicle.kinematics.fuel > 0.01) {
      this.audio.playEngineStart(vehicle.spec.engineBasePitch);
    } else {
      this.audio.playEngineSputter();
    }
    this.showToast(`Boarding ${vehicle.spec.name}…`, 'vehicle');
    this.emitHud();
  }

  private forceExitDrivingVehicle(): void {
    const v = this.drivingVehicle;
    if (!v) return;
    const colliders = this.buildAllColliders(null);
    const exitPos = findSafeVehicleExit(
      v.x,
      v.z,
      v.yaw,
      v.spec.exitOffset,
      CONFIG.player.radius,
      colliders,
      3000,
      this.world.isRanchGateOpen()
    );
    v.kinematics.speed = 0;
    v.kinematics.boosting = false;
    v.parkedInGarage =
      this.world.isInsideGarage(v.x, v.z) || this.construction.isInsideBuiltGarage(v.x, v.z);
    this.drivingVehicle = null;
    this.vehicleManager.disableHeadlights();
    this.audio.updateEngine(false, 0, 0, 0, false);
    if (!v.spec.isHorseDrawn) {
      this.audio.playEngineStop(v.spec.engineBasePitch);
    }
    this.player.restoreStandingFromVehicle(exitPos.x, exitPos.z, v.yaw + Math.PI * 0.5);
    this.syncHeldVisual();
    this.showToast(
      v.parkedInGarage ? `Parked ${v.spec.name} safely in your Garage!` : `Stepped out of ${v.spec.name}`,
      'vehicle'
    );
    this.emitHud();
  }

  private handleToggleAttachment(v: Vehicle): void {
    if (v.spec.attachmentSlot === 'none') {
      this.audio.playUiClick();
      this.showToast(`${v.spec.name} does not have a rear hitch for attachments.`, 'info');
      return;
    }

    // If already attached -> detach and return to inventory (warn if trailer has cargo)
    if (v.attachmentId) {
      if (v.attachmentId === 'trailer') {
        const hasCargo = v.trailerCargo.slots.some((s) => s !== null && s.count > 0);
        if (hasCargo) {
          this.audio.playUiClick();
          this.showToast('Unload the Farm Trailer before detaching it!', 'info');
          return;
        }
      }
      const prev = v.detachImplement();
      if (prev) {
        const item = ATTACHMENTS[prev].itemId;
        this.giveOrDropItem(item, 1, v.x, v.z);
        this.audio.playAttachClank();
        this.showToast(`Detached ${ATTACHMENTS[prev].name}`, 'action');
        this.emitHud();
      }
      return;
    }

    // Check currently selected hotbar slot first, otherwise scan inventory for an attachment item
    let foundSlot = -1;
    let foundAtt: AttachmentId | null = null;
    const held = this.inventory.getSelectedStack();
    if (held) {
      const maybe = getAttachmentIdFromItem(held.itemId);
      if (maybe) {
        foundSlot = this.inventory.selectedSlot;
        foundAtt = maybe;
      }
    }
    if (!foundAtt) {
      for (let i = 0; i < this.inventory.length; i++) {
        const s = this.inventory.getSlot(i);
        if (!s) continue;
        const maybe = getAttachmentIdFromItem(s.itemId);
        if (maybe) {
          foundSlot = i;
          foundAtt = maybe;
          break;
        }
      }
    }

    if (!foundAtt || foundSlot < 0) {
      this.audio.playUiClick();
      this.showToast('Buy a Plow, Seeder, Sprayer, or Trailer at the Vehicle Dealer first!', 'info');
      return;
    }

    this.inventory.removeAt(foundSlot, 1);
    v.attachImplement(foundAtt);
    this.audio.playAttachClank();
    this.particles.burst(v.x, 0.7, v.z, 10, 0xffe07a, 2.3, 0.45);
    this.showToast(
      foundAtt === 'trailer'
        ? `Hitched ${ATTACHMENTS[foundAtt].name}! Step out & left-click it to load cargo.`
        : `Attached ${ATTACHMENTS[foundAtt].name}! Press R to lower and work.`,
      'action'
    );
    this.syncHeldVisual();
    this.emitHud();
  }

  private getCombineUnloadTarget(v: Vehicle): { kind: 'shipping' | 'trailer' | 'bed' | 'inventory'; targetVehicle?: Vehicle } | null {
    if (v.getCombineTankCount() <= 0) return null;
    // 1. Shipping Box within 6.2m
    if (Math.hypot(v.x - this.world.shippingBoxPos.x, v.z - this.world.shippingBoxPos.z) < 6.4) {
      return { kind: 'shipping' };
    }
    // 2. Nearby Trailer within 6.0m
    const trailerOwner = this.vehicleManager.findNearestTrailer(v.x, v.z, 6.2);
    if (trailerOwner && trailerOwner !== v) {
      return { kind: 'trailer', targetVehicle: trailerOwner };
    }
    // 3. Nearby Pickup, Farm Truck, or Horse Cart within 6.2m
    for (const other of this.vehicleManager.vehicles) {
      if (other === v || other.spec.cargoSlots <= 0) continue;
      if (Math.hypot(other.x - v.x, other.z - v.z) < 6.4) {
        return { kind: 'bed', targetVehicle: other };
      }
    }
    return null;
  }

  private unloadCombineTank(v: Vehicle): boolean {
    const count = v.getCombineTankCount();
    if (count <= 0) {
      this.showToast('Combine grain tank is empty.', 'info');
      return false;
    }
    const target = this.getCombineUnloadTarget(v);
    if (!target) {
      this.audio.playUiClick();
      this.showToast('Drive next to the Shipping Box, a Farm Trailer, or a Truck to unload!', 'info');
      return false;
    }

    const dstContainer =
      target.kind === 'shipping'
        ? this.shippingBox
        : target.kind === 'trailer' && target.targetVehicle
        ? target.targetVehicle.trailerCargo
        : target.targetVehicle
        ? target.targetVehicle.cargo
        : this.inventory;

    let movedTotal = 0;
    for (const key of Object.keys(v.combineTank) as CropId[]) {
      const qty = v.combineTank[key] ?? 0;
      if (qty <= 0) continue;
      const cropItem = CROPS[key].cropItemId;
      const res = dstContainer.addItem(cropItem, qty);
      if (res.addedCount > 0) {
        movedTotal += res.addedCount;
        const left = qty - res.addedCount;
        if (left <= 0) delete v.combineTank[key];
        else v.combineTank[key] = left;
      }
    }

    if (movedTotal <= 0) {
      this.showToast('Target container is full!', 'info');
      return false;
    }

    if (target.targetVehicle) target.targetVehicle.syncCargoVisuals();
    if (target.kind === 'shipping') this.tutorial.recordAction('ship');

    const destLabel =
      target.kind === 'shipping'
        ? 'Shipping Box'
        : target.kind === 'trailer'
        ? 'Farm Trailer'
        : target.targetVehicle?.spec.name ?? 'Cargo Bed';

    this.audio.playPickup();
    this.particles.burst(v.x, 2.2, v.z, 16, 0xffdc66, 3.2, 0.58);
    this.addFloatingText(`Unloaded ${movedTotal} crops`, '#ffe478', v.x, 3.1, v.z);
    this.showToast(`Unloaded ${movedTotal} crops into ${destLabel}!`, 'action');
    this.emitHud();
    return true;
  }

  private getSeedCountForSelected(): number {
    const seedId = CROPS[this.inventory.selectedSeedId].seedItemId;
    let total = 0;
    for (let i = 0; i < this.inventory.length; i++) {
      const s = this.inventory.getSlot(i);
      if (s && s.itemId === seedId) total += s.count;
    }
    return total;
  }

  private consumeSeedForSeeder(): CropId | null {
    const preferredCrop = this.inventory.selectedSeedId;
    const preferredItem = CROPS[preferredCrop].seedItemId;
    for (let i = 0; i < this.inventory.length; i++) {
      const s = this.inventory.getSlot(i);
      if (s && s.itemId === preferredItem && s.count > 0) {
        this.inventory.removeAt(i, 1);
        return preferredCrop;
      }
    }
    return null;
  }

  private stepVehicleWorkModes(v: Vehicle, dt: number): void {
    this.workSoundCooldown = Math.max(0, this.workSoundCooldown - dt);

    // 1. Auto-refill Sprayer Tank when driving next to Stone Well or Pond
    if (v.attachmentId === 'sprayer' && v.sprayerWater < ATTACHMENTS.sprayer.tankCapacity) {
      const nearWell = Math.hypot(v.x - this.world.wellPos.x, v.z - this.world.wellPos.z) < 5.6;
      const nearPond = Math.hypot(v.x - this.world.pondPos.x, v.z - this.world.pondPos.z) < 6.4;
      if (nearWell || nearPond) {
        const before = v.sprayerWater;
        v.sprayerWater = Math.min(ATTACHMENTS.sprayer.tankCapacity, v.sprayerWater + 70 * dt);
        if (Math.floor(before / 25) !== Math.floor(v.sprayerWater / 25)) {
          this.particles.burst(v.x, 1.2, v.z, 6, 0x5ccdff, 2.0, 0.42);
        }
        if (v.sprayerWater >= ATTACHMENTS.sprayer.tankCapacity && before < ATTACHMENTS.sprayer.tankCapacity) {
          this.audio.playWaterSplash();
          this.showToast('Sprayer Water Tank refilled to 100%!', 'action');
        }
      }
    }

    // 2. Tractor rear implement work mode (Plow, Seeder, Sprayer) while lowered & moving
    if (
      v.attachmentId &&
      v.attachmentId !== 'trailer' &&
      v.attachmentLowered &&
      v.attachmentLift < 0.35 &&
      Math.abs(v.speed) > 0.25
    ) {
      const att = ATTACHMENTS[v.attachmentId];
      v.localToWorld(0, 0.2, att.workOffsetZ, this._vehVecA);
      const reach = att.workWidth * 0.52 + 0.52;

      if (v.attachmentId === 'sprayer' && v.sprayerWater > 0.2) {
        v.mistAccum += dt * 14;
        if (v.mistAccum >= 1) {
          v.mistAccum -= 1;
          for (const bx of [-1.2, 0, 1.2]) {
            v.localToWorld(bx, 0.65, att.workOffsetZ, this._vehVecB);
            this.particles.burst(this._vehVecB.x, this._vehVecB.y, this._vehVecB.z, 2, 0x7ad8ff, 1.4, 0.35);
          }
        }
      }

      for (const pv of this.fields.plots) {
        const p = pv.data;
        if (Math.hypot(p.x - this._vehVecA.x, p.z - this._vehVecA.z) > reach) continue;

        if (v.attachmentId === 'plow' && (p.state === 'grass' || p.state === 'withered')) {
          p.state = 'plowed';
          p.cropId = null;
          p.stage = 0;
          p.stageProgressMinutes = 0;
          p.dryMinutes = 0;
          this.fields.syncPlotVisual(p.id);
          this.fields.triggerPlotBounce(p.id);
          this.particles.burst(p.x, getTerrainHeight(p.x, p.z) + 0.28, p.z, 8, 0x6b4326, 2.2, 0.42);
          if (this.workSoundCooldown <= 0) {
            this.audio.playHoeThud();
            this.workSoundCooldown = 0.22;
          }
          this.grantXp(XP_REWARDS.plow);
          this.tutorial.recordAction('plow');
        } else if (v.attachmentId === 'seeder' && p.state === 'plowed') {
          const plantedCrop = this.consumeSeedForSeeder();
          if (plantedCrop) {
            p.state = 'seeded';
            p.cropId = plantedCrop;
            p.stage = 0;
            p.stageProgressMinutes = 0;
            p.dryMinutes = 0;
            this.fields.syncPlotVisual(p.id);
            this.fields.triggerPlotBounce(p.id);
            this.particles.burst(p.x, getTerrainHeight(p.x, p.z) + 0.35, p.z, 7, CROPS[plantedCrop].colors.seedTint, 1.9, 0.4);
            if (this.workSoundCooldown <= 0) {
              this.audio.playSeedScatter();
              this.workSoundCooldown = 0.2;
            }
            this.grantXp(XP_REWARDS.plant);
            this.tutorial.recordAction('plant');
          }
        } else if (
          v.attachmentId === 'sprayer' &&
          p.state !== 'grass' &&
          p.water < 86 &&
          v.sprayerWater > 0.2
        ) {
          p.water = Math.min(100, p.water + 75);
          p.dryMinutes = 0;
          v.sprayerWater = Math.max(0, v.sprayerWater - 6);
          this.fields.syncPlotVisual(p.id);
          this.fields.triggerPlotBounce(p.id);
          if (this.workSoundCooldown <= 0) {
            this.audio.playWaterSplash();
            this.workSoundCooldown = 0.28;
          }
          this.grantXp(XP_REWARDS.water);
          this.tutorial.recordAction('water');
        }
      }
    }

    // 3. Combine Harvester automatic front-header harvesting into built-in grain tank
    if (v.spec.id === 'combine_harvester' && Math.abs(v.speed) > 0.2) {
      const currentTank = v.getCombineTankCount();
      if (currentTank < v.spec.combineTankCapacity) {
        v.localToWorld(0, 0.4, 2.55, this._vehVecA);
        for (const pv of this.fields.plots) {
          const p = pv.data;
          if (p.state !== 'ready' || !p.cropId) continue;
          if (Math.hypot(p.x - this._vehVecA.x, p.z - this._vehVecA.z) > 2.45) continue;
          const crop = CROPS[p.cropId];
          const space = v.spec.combineTankCapacity - v.getCombineTankCount();
          if (space <= 0) break;
          const qty = Math.min(space, crop.harvestYield);
          v.combineTank[p.cropId] = (v.combineTank[p.cropId] ?? 0) + qty;

          if (crop.regrowStage !== null) {
            p.state = 'growing';
            p.stage = crop.regrowStage;
            p.stageProgressMinutes = 0;
          } else {
            p.state = 'plowed';
            p.cropId = null;
            p.stage = 0;
            p.stageProgressMinutes = 0;
          }
          p.dryMinutes = 0;
          this.fields.syncPlotVisual(p.id);
          this.fields.triggerPlotBounce(p.id);
          this.particles.burst(p.x, getTerrainHeight(p.x, p.z) + 0.65, p.z, 12, crop.colors.primary, 2.8, 0.52);
          if (this.workSoundCooldown <= 0) {
            this.audio.playSickleHarvest();
            this.workSoundCooldown = 0.2;
          }
          this.addFloatingText(`+${qty} ${crop.name} (Tank)`, crop.colors.uiHex, p.x, getTerrainHeight(p.x, p.z) + 1.6, p.z);
          this.grantXp(crop.xpOnHarvest);
          this.tutorial.recordAction('harvest');
        }
      }
    }
  }

  private isOverSoftSoil(x: number, z: number): boolean {
    if (this.weather.isRaining) return true;
    if(this.construction.pavedAt(x,z))return false;
    if(this.world.digTerrain.isDugCell(x,z))return true;
    for (const pv of this.fields.plots) {
      if (pv.data.state !== 'grass' && Math.hypot(pv.data.x - x, pv.data.z - z) < 1.45) {
        return true;
      }
    }
    return false;
  }

  private getNearestInteractable(): InteractableEntry | null {
    if (this.mode !== 'playing' || this.activeModal !== null || this.drivingVehicle || this.boarding) {
      return null;
    }
    const facing = this.player.getFacingVector();
    let target = this.interactables.findNearest(this.player.x, this.player.z, facing.x, facing.z);
    let distance = target ? Math.hypot(target.x-this.player.x, target.z-this.player.z) : Infinity;
    for (const site of this.construction.sites) {
      const utility = site.def.isUtility;
      if (site.status !== 'complete' || (utility !== 'workbench' && utility !== 'crafting_table')) continue;
      const range = Math.max(site.def.size.width, site.def.size.depth) * .55 + 2.2;
      const d = Math.hypot(site.x-this.player.x, site.z-this.player.z);
      if (d >= range || d >= distance) continue;
      distance = d;
      const type = utility === 'workbench' ? 'sawmill' : 'stonecutter';
      target = {
        id: site.instanceId, type, label: site.def.name, x: site.x, z: site.z,
        y: getTerrainHeight(site.x,site.z) + site.def.size.height + .35,
        radius: range, enabled: true, priority: 2.32, actionHint: '',
        onInteract: () => {
          this.craftingStationKind = type;
          this.openModal('crafting');
        }
      };
    }
    if (target && (target.type === 'sawmill' || target.type === 'stonecutter')) {
      return {...target, actionHint: formatKeyCode(this.settings.controls.keybinds.interact) + ' · Use crafting station'};
    }
    return target;
  }

  private emitHud(): void {
    const cycle = this.dayNight.getState();
    const stick = this.input.getNormalizedStick();

    let activePrompt: WorldPromptState | null = null;
    const nearest = this.getNearestInteractable();
    if (nearest) {
      activePrompt = {
        id: nearest.id,
        label: nearest.label,
        actionHint: nearest.actionHint,
        type: nearest.type,
        screen: this.projectToScreen(nearest.x, nearest.y, nearest.z),
      };
    }

    // Floating "Hold F to drive" prompt above the nearest vehicle's door side when on foot
    let nearbyVehiclePrompt: WorldPromptState | null = null;
    if (this.mode === 'playing' && this.activeModal === null && !this.drivingVehicle && !this.boarding) {
      const nearVeh = this.vehicleManager.findNearestVehicle(
        this.player.x,
        this.player.z,
        CONFIG.vehicles.enterRadius
      );
      if (nearVeh) {
        nearVeh.localToWorld(
          nearVeh.spec.exitOffset.x * 0.6,
          2.25,
          nearVeh.spec.exitOffset.z,
          this._vehVecA
        );
        nearbyVehiclePrompt = {
          id: nearVeh.instanceId,
          label: nearVeh.spec.name,
          actionHint:
            nearVeh.spec.cargoSlots > 0
              ? 'Hold F to drive · Click bed for cargo'
              : 'Hold F to drive',
          type: 'vehicle',
          screen: this.projectToScreen(this._vehVecA.x, this._vehVecA.y, this._vehVecA.z),
        };
      }
    }

    // Driving HUD state (ONLY populated while seated & driving)
    let driving: DrivingHudState | null = null;
    if (this.drivingVehicle) {
      const v = this.drivingVehicle;
      const absSpeed = Math.abs(v.speed);
      const maxKmh = Math.round(v.spec.maxSpeed * (v.spec.allowsBoost ? v.spec.boostMultiplier : 1) * 3.6);
      const gear: DrivingHudState['gear'] =
        absSpeed < 0.15 ? 'P' : v.speed < -0.15 ? 'R' : 'D';
      const fuelPct =
        v.spec.isHorseDrawn || v.spec.fuelTankSize <= 0
          ? 100
          : Math.round((v.kinematics.fuel / v.spec.fuelTankSize) * 100);
      const attSpec = v.attachmentId ? ATTACHMENTS[v.attachmentId] : null;
      let cargoCount = 0;
      const cargoContainer = v.attachmentId === 'trailer' ? v.trailerCargo : v.cargo;
      for (const s of cargoContainer.slots) {
        if (s && s.count > 0) cargoCount += s.count;
      }

      driving = {
        instanceId: v.instanceId,
        vehicleId: v.spec.id,
        name: v.spec.name,
        speedKmh: Math.round(absSpeed * 3.6),
        maxSpeedKmh: Math.max(20, maxKmh),
        speedSigned: v.speed,
        gear,
        boosting: v.kinematics.boosting,
        allowsBoost: v.spec.allowsBoost,
        isHorseDrawn: v.spec.isHorseDrawn,
        fuel: Math.round(v.kinematics.fuel),
        maxFuel: v.spec.fuelTankSize,
        fuelPct,
        headlightsOn: v.headlightsOn || cycle.isNight,
        attachmentId: v.attachmentId,
        attachmentName: attSpec ? attSpec.name : null,
        attachmentLowered: v.attachmentLowered,
        canAttach: v.spec.attachmentSlot !== 'none',
        sprayerWaterPct:
          v.attachmentId === 'sprayer'
            ? Math.round((v.sprayerWater / ATTACHMENTS.sprayer.tankCapacity) * 100)
            : null,
        seederSeedCount: v.attachmentId === 'seeder' ? this.getSeedCountForSelected() : null,
        seederCropName: v.attachmentId === 'seeder' ? CROPS[this.inventory.selectedSeedId].name : null,
        combineTankCount: v.getCombineTankCount(),
        combineTankCapacity: v.spec.combineTankCapacity,
        canUnloadCombine: v.spec.id === 'combine_harvester' && this.getCombineUnloadTarget(v) !== null,
        parkedInGarage: v.parkedInGarage,
        cargoCount,
        cargoCapacity: cargoContainer.length,
        screen: this.projectToScreen(v.x, 2.55, v.z),
      };
    }

    const ownedVehicles: OwnedVehicleHudSummary[] = this.vehicleManager.vehicles.map((v) => ({
      instanceId: v.instanceId,
      vehicleId: v.spec.id,
      name: v.spec.name,
      fuelPct:
        v.spec.isHorseDrawn || v.spec.fuelTankSize <= 0
          ? 100
          : Math.round((v.kinematics.fuel / v.spec.fuelTankSize) * 100),
      isHorseDrawn: v.spec.isHorseDrawn,
      parkedInGarage: v.parkedInGarage,
      sellPrice: Math.round(v.spec.price * v.spec.sellRefundRatio),
      attachmentName: v.attachmentId ? ATTACHMENTS[v.attachmentId].name : null,
    }));

    const trailerModalTitle = this.activeCargoVehicle
      ? this.activeCargoKind === 'trailer'
        ? `${this.activeCargoVehicle.spec.name} · Farm Trailer`
        : `${this.activeCargoVehicle.spec.name} · Cargo Bed`
      : 'Vehicle Cargo';
    const trailerSlots = this.activeCargoVehicle
      ? this.activeCargoKind === 'trailer'
        ? this.activeCargoVehicle.trailerCargo.cloneSlots()
        : this.activeCargoVehicle.cargo.cloneSlots()
      : [];

    // Floating growth & water indicator above the highlighted plot when close (on foot)
    let plotHover: PlotHoverHud | null = null;
    if (this.mode === 'playing' && this.activeModal === null && !this.drivingVehicle) {
      const plot = this.fields.getHighlightedPlot();
      if (plot && plot.state !== 'grass') {
        plotHover = {
          plotId: plot.id,
          state: plot.state,
          cropName: plot.cropId ? CROPS[plot.cropId].name : null,
          growthPct: getPlotGrowthPercent(plot),
          waterPct: Math.round(plot.water),
          isWet: plot.water > 4,
          isReady: plot.state === 'ready',
          isWithered: plot.state === 'withered',
          screen: this.projectToScreen(plot.x, getTerrainHeight(plot.x, plot.z) + 1.45, plot.z),
        };
      }
    }

    const floatingHud: FloatingTextHud[] = [];
    for (const ft of this.floatingTexts) {
      const t = ft.age / ft.life;
      const scr = this.projectToScreen(ft.wx, ft.wy + t * 1.15, ft.wz);
      if (scr.visible) {
        floatingHud.push({
          id: ft.id,
          text: ft.text,
          color: ft.color,
          x: scr.x,
          y: scr.y,
          opacity: Math.max(0, 1 - t * t),
        });
      }
    }

    // Stage 5: Floating Animal Inspector when walking close on foot
    let hoveredAnimal: HoveredAnimalHud | null = null;
    if (
      this.mode === 'playing' &&
      this.activeModal === null &&
      !this.drivingVehicle &&
      !this.structureManager.isPlacementActive()
    ) {
      const nearA = this.animalManager.findNearestAnimal(
        this.player.x,
        this.player.z,
        CONFIG.animals.hoverInspectRadius
      );
      if (nearA) {
        hoveredAnimal = {
          instanceId: nearA.instanceId,
          species: nearA.species,
          speciesName: nearA.spec.name,
          name: nearA.name,
          ageStage: nearA.ageStage,
          hunger: Math.round(nearA.stats.hunger),
          thirst: Math.round(nearA.stats.thirst),
          happiness: Math.round(nearA.stats.happiness),
          health: Math.round(nearA.stats.health),
          maxHealth: nearA.spec.maxHealth,
          sick: nearA.stats.sick,
          unenclosed: nearA.unenclosedWarning,
          stateLabel: nearA.getStateLabel(),
          milkReady: nearA.ageStage==='adult' && nearA.milkReady,
          woolPct: Math.round(nearA.woolProgress * 100),
          dogStaying: nearA.dogStaying,
          screen: this.projectToScreen(nearA.x, 1.75, nearA.z),
        };
      }
    }

    // Stage 5: All owned animals for Ranch Book (K)
    const animals: AnimalHudSummary[] = this.animalManager.animals.map((a) => ({
      instanceId: a.instanceId,
      species: a.species,
      speciesName: a.spec.name,
      name: a.name,
      ageStage: a.ageStage,
      ageDays: Math.floor(a.ageDays),
      hunger: Math.round(a.stats.hunger),
      thirst: Math.round(a.stats.thirst),
      happiness: Math.round(a.stats.happiness),
      health: Math.round(a.stats.health),
      maxHealth: a.spec.maxHealth,
      sick: a.stats.sick,
      unenclosed: a.unenclosedWarning,
      stateLabel: a.getStateLabel(),
      sellPrice: a.getSellPrice(),
      dogStaying: a.dogStaying,
    }));

    // Stage 5 + Stage 6: Shelter counts & capacities for Animal Market
    const shelterCounts: Record<string, number> = {};
    const shelterCapacities: Record<string, number> = {};
    for (const s of this.structureManager.structures) {
      shelterCounts[s.type] = (shelterCounts[s.type] ?? 0) + 1;
      if (s.spec.capacity > 0) {
        shelterCapacities[s.type] = (shelterCapacities[s.type] ?? 0) + s.spec.capacity;
      }
    }
    const builtCaps = this.construction.getShelterCapacities();
    if (builtCaps.chicken > 0) {
      shelterCapacities.chicken_coop = (shelterCapacities.chicken_coop ?? 0) + builtCaps.chicken;
    }
    if (builtCaps.cow > 0 || builtCaps.sheep > 0) {
      shelterCapacities.barn = (shelterCapacities.barn ?? 0) + Math.max(builtCaps.cow, builtCaps.sheep);
    }
    if (builtCaps.pig > 0) {
      shelterCapacities.pig_pen = (shelterCapacities.pig_pen ?? 0) + builtCaps.pig;
    }
    if (builtCaps.horse > 0) {
      shelterCapacities.stable = (shelterCapacities.stable ?? 0) + builtCaps.horse;
    }

    // Stage 5: Placement mode HUD banner
    const activePlace = this.structureManager.activePlacement;
    const placement: PlacementHudState | null = activePlace
      ? {
          isMoving:!!activePlace.moving,
          type: activePlace.type,
          name: activePlace.spec.name,
          price: activePlace.moving ? CONFIG.building.moveFee : activePlace.spec.price,
          valid: activePlace.valid,
          reason: activePlace.reason,
          rotationDeg: Math.round(((activePlace.rotationY * 180) / Math.PI) % 360),
        }
      : null;

    // Stage 5: Tracking arrow for Ranch Book "Find" button
    let trackedAnimalArrow: TrackArrowHud | null = null;
    if (this.trackedAnimalId && this.trackedAnimalTimer > 0) {
      const targetA = this.animalManager.animals.find((x) => x.instanceId === this.trackedAnimalId);
      if (targetA) {
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        this._projVec.set(targetA.x, 1.3, targetA.z).project(this.camera);
        let sx = (this._projVec.x * 0.5 + 0.5) * w;
        let sy = (-this._projVec.y * 0.5 + 0.5) * h;
        if (this._projVec.z > 1) {
          sx = w - sx;
          sy = h - sy;
        }
        const cx = w * 0.5;
        const cy = h * 0.5;
        const angleRad = Math.atan2(sy - cy, sx - cx);
        const pad = 54;
        const clampedX = Math.max(pad, Math.min(w - pad, sx));
        const clampedY = Math.max(pad + 36, Math.min(h - pad - 56, sy));
        trackedAnimalArrow = {
          animalId: targetA.instanceId,
          animalName: targetA.name,
          speciesName: targetA.spec.name,
          distanceMeters: Math.round(Math.hypot(targetA.x - this.player.x, targetA.z - this.player.z)),
          screenX: clampedX,
          screenY: clampedY,
          angleDeg: (angleRad * 180) / Math.PI,
        };
      }
    }

    const renameAnimalTarget = this.activeRenameAnimalId
      ? this.animalManager.animals.find((x) => x.instanceId === this.activeRenameAnimalId) ?? null
      : null;

    document.body.dataset.state = this.mode;
    document.body.dataset.modal = this.activeModal ?? 'none';
    document.body.dataset.playerX = this.player.x.toFixed(2);
    document.body.dataset.playerZ = this.player.z.toFixed(2);
    const held = this.inventory.getSelectedStack();
    document.body.dataset.heldItem = held ? held.itemId : 'none';
    document.body.dataset.coins = String(this.coins);
    document.body.dataset.level = String(this.progression.level);
    document.body.dataset.playableRadius = String(this.landManager.getPlayableRadius());
    document.body.dataset.spawnedCount = String(this.world.spawnedObjects.length);
    document.body.dataset.driving = this.drivingVehicle ? this.drivingVehicle.spec.id : 'none';
    document.body.dataset.vehicleCount = String(this.vehicleManager.vehicles.length);
    document.body.dataset.garageBuilt =
      this.world.isGarageBuilt() || this.construction.hasCompletedGarage() ? '1' : '0';
    document.body.dataset.animalCount = String(this.animalManager.animals.length);
    document.body.dataset.structureCount = String(this.structureManager.structures.length);
    document.body.dataset.builtCount = String(
      this.construction.sites.filter((s) => s.status === 'complete').length
    );
    document.body.dataset.constructingCount = String(
      this.construction.sites.filter((s) => s.status === 'constructing').length
    );
    document.body.dataset.buildMenuOpen = this.buildMenuOpen ? '1' : '0';
    document.body.dataset.buildToolMode = this.buildToolMode;
    document.body.dataset.instantBuild = this.instantBuild ? '1' : '0';
    document.body.dataset.placementMode =
      this.construction.activeBuildId ??
      (this.structureManager.activePlacement ? this.structureManager.activePlacement.type : 'none');
    document.body.dataset.drawCalls = String(this.lastDrawCalls);
    document.body.dataset.geometries = String(this.lastGeometries);
    document.body.dataset.gateOpen = this.world.isRanchGateOpen() ? '1' : '0';

    const gateEntry = this.interactables.get('prop-ranch-gate');
    if (gateEntry) {
      gateEntry.actionHint = this.world.isRanchGateOpen()
        ? 'Press E · Close Ranch Gate'
        : 'Press E · Open Ranch Gate';
    }

    const npcLabels: NpcLabelHud[] = [];
    if (this.mode === 'playing' && this.activeModal === null) {
      for (const npc of this.npcs) {
        if(npc.isIndoors) continue;
        if (Math.hypot(npc.x - this.player.x, npc.z - this.player.z) < 18) {
          const scr = this.projectToScreen(npc.x, 2.25, npc.z);
          if (scr.visible) {
            npcLabels.push({
              id: npc.id,
              name: npc.name,
              role: npc.role,
              screen: scr,
            });
          }
        }
      }
    }

    const activeConstructionSites: ConstructionSiteHud[] =
      this.mode === 'playing'
        ? this.construction.getConstructionHudList(this.player.x, this.player.z, (v) =>
            this.projectToScreen(v.x, v.y, v.z)
          )
        : [];
    const selectedBuildingInfo = this.buildSelectedBuildingInfoHud();
    const availableMaterials = this.getAvailableMaterials();

    this.onHudChange({
      mode: this.mode,
      activeModal: this.activeModal,
      indoorView:this.cottage?.view,
      counterGoods:this.counterGoods(),
      garageOptions:this.garageOptions(),
      animalStore:this.activeModal==='animals'?this.animalStore:undefined,
      roomHint:this.activeModal==='cottage'?(this.cottage?.shop?
        this.cottage.hint():
        this.cottage?.hint() ? this.cottage.hint() : this.cottage?.atBed() ? cycle.timeText + ' · ' + formatKeyCode(this.settings.controls.keybinds.interact) +
          (this.resting ? ' · Stop resting' : cycle.isNight ? ' · Sleep until morning' : ' · Rest (12× time)') :
        this.cottage?.upstairs?'Upstairs · Walk to the bed or stairs':'Walk up the stairs or out the door'):undefined,
      farmJobs: this.hands.filter(h=>h.hired).map(h=>h.job),
      crew:this.activeModal==='farm_jobs'?this.hands.filter(h=>h.hired).map(h=>{
        const status=h.action!=='idle'?h.action:
          h.assignment==='plant'?(Object.values(CROPS).some(c=>this.chest.countOf(c.seedItemId))?'Waiting for tilled soil':'Needs seeds in ranch chest'):
          h.assignment==='water'?'Waiting for crops below 40% water':
          h.assignment==='harvest'?(this.fields.plots.some(p=>p.data.state==='ready')?'Check chest space or assigned plots':'Waiting for ripe crops'):
          h.assignment==='build'?'Waiting for construction':'Checking available jobs';
        return {id:h.job,duty:h.assignment,status,selected:h.job===this.selectedHand};
      }):undefined,
      coins: this.coins,
      coinDelta: this.coinDelta,
      coinDeltaSeq: this.coinDeltaSeq,
      day: cycle.day,
      timeText: cycle.timeText,
      isNight: cycle.isNight,
      isRaining: this.weather.isRaining,
      dayFraction: cycle.dayFraction,
      level: this.progression.level,
      xp: this.progression.xp,
      xpForNextLevel: this.progression.getXpForNextLevel(),
      xpProgress: this.progression.getProgressToNextLevel(),
      unlockedCrops: this.progression.getUnlockedCrops(),
      waterLevel: Math.round(this.waterLevel),
      maxWaterLevel: CONFIG.farming.maxWaterCan,
      slots: this.inventory.cloneSlots(),
      chestSlots: this.chest.cloneSlots(),
      shippingSlots: this.shippingBox.cloneSlots(),
      selectedSlot: this.inventory.selectedSlot,
      selectedSeedId: this.inventory.selectedSeedId,
      pointerLocked: this.input.pointerLocked,
      muted: this.audio.muted,
      masterVolume: this.audio.masterVolume,
      showHelp: this.showHelp,
      showDebug: this.showDebug,
      consoleOpen: this.consoleOpen,
      consoleLog: this.consoleLog,
      debug: {
        fps: Math.round(this.smoothedFps),
        playerX: this.player.x,
        playerY: this.player.y,
        playerZ: this.player.z,
        playerSpeed: this.drivingVehicle ? Math.abs(this.drivingVehicle.speed) : this.player.speed,
        cameraX: this.camera.position.x,
        cameraY: this.camera.position.y,
        cameraZ: this.camera.position.z,
        stickX: stick.x,
        stickY: stick.y,
        playableRadius: this.landManager.getPlayableRadius(),
        spawnedCount:
          this.world.spawnedObjects.length +
          this.vehicleManager.vehicles.length +
          this.animalManager.animals.length +
          this.structureManager.structures.length,
        drawCalls: this.lastDrawCalls,
        triangles: this.lastTriangles,
        geometries: this.lastGeometries,
        shadowBounds: Math.round(this.activeShadowBounds),
      },
      stickX: stick.x,
      stickY: stick.y,
      stickActive: stick.active,
      holdFProgress: this.input.holdFProgress,
      activePrompt,
      plotHover,
      floatingTexts: floatingHud,
      toast: this.activeToast
        ? { id: this.activeToast.id, text: this.activeToast.text, tone: this.activeToast.tone }
        : null,
      unlockBanner: this.activeUnlockBanner
        ? {
            id: this.activeUnlockBanner.id,
            title: this.activeUnlockBanner.title,
            subtitle: this.activeUnlockBanner.subtitle,
          }
        : null,
      dailySummary: this.dailySummary,
      tutorial: this.tutorial.getHudState(),
      landExpansionPrice: CONFIG.farming.landExpansionPrice,
      landExpanded: !this.landManager.isStarterBarrierActive(),
      hasSavedGame: hasSavedGameInStorage(),
      playerX: this.player.x,
      playerZ: this.player.z,
      driving,
      nearbyVehiclePrompt,
      ownedVehicles,
      allVehiclesUnlocked: this.allVehiclesUnlocked,
      garageBuilt: this.world.isGarageBuilt() || this.construction.hasCompletedGarage(),
      trailerModalTitle,
      trailerSlots,
      animals,
      hoveredAnimal,
      placement,
      notifications: this.notifications.map((n) => ({ id: n.id, text: n.text, tone: n.tone })),
      trackedAnimalArrow,
      shelterCounts,
      shelterCapacities,
      allAnimalsUnlocked: this.allAnimalsUnlocked,
      activeRenameAnimalId: renameAnimalTarget ? renameAnimalTarget.instanceId : null,
      activeRenameAnimalName: renameAnimalTarget ? renameAnimalTarget.name : '',
      activeRenameAnimalIsDog: renameAnimalTarget ? renameAnimalTarget.species === 'dog' : false,
      activeRenameAnimalStaying: renameAnimalTarget ? renameAnimalTarget.dogStaying : false,
      buildMenuOpen: this.buildMenuOpen,
      buildToolMode: this.buildToolMode,
      sprintCharge: this.sprint.charge,
      sprintExhausted: this.sprint.exhausted,
      buildGridMode: this.construction.gridMode,
      buildWorkerTier: this.buildWorkerTier,
      buildPaintWallColor: this.buildPaintWallColor,
      buildPaintRoofColor: this.buildPaintRoofColor,
      buildPlacement: this.lastBuildPlacementHud,
      activeConstructionSites,
      selectedBuildingInfo,
      availableMaterials,
      allBuildUnlocked: this.allBuildUnlocked,
      instantBuild: this.instantBuild,
      craftingStationKind: this.craftingStationKind,
      settings: this.settings,
      gateOpen: this.world.isRanchGateOpen(),
      npcLabels,
      activeQualityPreset: this.settings.graphics.qualityPreset,
      // Stage 8 HUD snapshot fields
      cameraMode: this.cameraController.mode,
      cameraViewLabel: this.cameraController.viewLabelText,
      lanternOn: this.lanternOn,
      nightPhaseLabel: cycle.phaseLabel,
      atmosphere:this.weather.description,outlook:this.weather.outlook,
      moonPhaseName: cycle.moonPhaseName,
      currentLandPlot: this.landManager.getPlotSummaryAt(
        this.player.x,
        this.player.z,
        this.progression.level
      ),
      landPlots: this.landManager.getPlotSummaries(this.progression.level),
      treeHealthBar: this.world.forestry.getActiveHealthBar(),
      digIndicator: this.lastDigCheck
        ? {
            canDig: this.lastDigCheck.canDig,
            reason: this.lastDigCheck.reason,
            depth: this.lastDigCheck.currentDepth,
          }
        : null,
      chainsawFuelPct: Math.round(this.chainsawFuel),
      isTouchDevice: this.input.isTouchDevice,
    });
  }

  private stepSimulation(dt: number,realDt=dt): void {
    const events = this.input.consumeEvents();
    if(this.fade)return;
    if(this.activeModal==='cottage' && this.cottage){
      const room=this.cottage;
      if (events.toggleInventory && !room.stairTime) {
        this.resting = false;
        this.resumeRoom = true;
        this.openModal('inventory');
        return;
      }
      if (this.resting) {
        this.input.update(dt);
        if (events.closeActiveUi || events.interactE || this.input.getMovementIntent().magnitude > .005 || !room.atBed()) {
          this.resting = false;
          this.emitHud();
          return;
        }
        const before = Math.floor(this.dayNight.totalMinutes);
        const {dtGameMinutes, crossedSixAm} = this.dayNight.advance(realDt * 12);
        this.world.digTerrain.update(dt, dtGameMinutes);
        this.weather.update(realDt, dtGameMinutes, this.player.x, this.player.z);
        this.fields.stepAllPlots(dt, dtGameMinutes, false, this.weather.isRaining);
        this.applyDayNightLighting();
        if (this.dayNight.getState().isNight) this.resting = false;
        if (crossedSixAm) {
          this.processMorningRollover();
          if (this.dailySummary) {
            this.resumeRoom = true;
            this.resting = false;
          }
        }
        if (!this.resting || Math.floor(this.dayNight.totalMinutes) !== before) this.emitHud();
        return;
      }
      if (events.interactE && room.atBed()) {
        if (this.dayNight.getState().isNight) this.sleepUntilMorning();
        else {
          this.resting = true;
          this.input.clearHeldState();
          this.emitHud();
        }
        return;
      }
      if(events.wheelDelta)room.zoomBy(events.wheelDelta * this.settings.camera.zoomSpeed);
      const sensitivity = CONFIG.camera.mouseOrbitSensitivity * this.settings.camera.rotationSpeed;
      room.turn(this.input.getCameraKeyOrbitDir()*dt*2.4 + events.orbitDx*sensitivity,
        events.orbitDy*.22*Math.PI/180*this.settings.camera.rotationSpeed*(this.settings.camera.invertY ? -1 : 1),dt);
      if(events.closeActiveUi || (events.interactE && room.atDoor())){
        this.closeModal();
        return;
      }
      if(room.stairTime){
        this.input.update(dt);
        const move=this.input.getMovementIntent();
        const forward=room.walkCamDirection(move.x,move.z)*move.magnitude;
        if(room.climb(dt,forward))this.audio.playFootstep(false);
        if(!room.stairTime)this.emitHud();
        else if(room.stairTime>=1){
          if(room.stairCommitted){
            room.finishStairs();
            this.input.clearHeldState();
            this.emitHud();
          }else this.transition(room.upstairs?'Downstairs':'Upstairs',()=>{
            room.crossStairThreshold();
            this.input.clearHeldState();
            this.emitHud();
          },true);
        }
        return;
      }
      const shopId=room.shop?.id;
      const service=room.shop?.service??(shopId==='town_hall'?'farm_jobs':shopId==='pet_shop'?'animals':
        shopId==='farm_supply'?'shop':undefined);
      if(events.interactE && room.atCounter()){
        if(shopId==='garage'&&!this.garageVehicle()){this.showToast('Park a motor vehicle within 14 m of the garage door','info');return}
        room.talk();this.audio.playTalk();this.emitHud();
        if(!service)return;
        if(service==='fuel')this.refuelNearestVehicle();
        else {
          this.resumeShop=true;
          this.openModal(service==='supply'?'building_supply':service,shopId==='pet_shop'?'pets':'livestock');
        }
        return;
      }
      this.input.update(dt);
      const intent=this.input.getMovementIntent();
      const run=this.sprint.step(dt,intent.magnitude>.005 && this.input.isShiftHeld());
      const previousHint=room.hint(),wasAtCounter=room.atCounter(),wasAtBed=room.atBed();
      if((room.shop?.id==='pet_shop'||room.shop?.id==='animal_market') && (this.shopCall-=dt)<=0){
        const dog=room.shop.id==='pet_shop';
        this.audio.playAnimalSound(dog?'dog':'cow',room.actor.x,room.actor.z,dog?-2.3:2.3,-.6,
          {instanceId:room.shop.id,variant:0,ageStage:'adult'},'idle',true);
        this.shopCall=6+Math.random()*7;
      }
      if(room.step(dt,intent.x,intent.z,intent.magnitude,run)) this.audio.playFootstep(run);
      if(wasAtBed!==room.atBed()||previousHint!==room.hint()||wasAtCounter!==room.atCounter())this.emitHud();
      if(intent.magnitude>.005 || (events.interactE && room.nearStairs())){
        const forward=-room.walkCamDirection(intent.x,intent.z);
        if(room.atDoor() && room.actor.z>(room.shop?2.48:1.68) && forward<-.4)this.closeModal();
        else if(events.interactE && room.nearStairs())room.startStairs(room.upstairs?1:-1);
        else room.startStairs(forward);
      }
      return;
    }

    if (events.toggleDebug) this.toggleDebug();
    if (events.toggleConsole) this.toggleConsole();
    if (events.toggleInventory) this.toggleInventory();
    if (events.toggleRanchBook) this.toggleRanchBook();
    if (events.toggleBuildMenu) this.toggleBuildMenu();
    if (events.toggleLandMap) this.toggleLandMap();
    if (events.toggleModelViewer) this.toggleModelViewer();
    if (events.cycleGridSnap && (this.construction.activeBuildId !== null || this.buildMenuOpen)) {
      this.cycleBuildGridMode();
    }
    if (events.rightClickCancel) {
      if(this.construction.stamps.length)this.undoPath();
      else if(this.construction.blueprint)this.resetBlueprint();
      else if(this.structureManager.isPlacementActive())this.cancelStructurePlacement();
    }
    if (events.closeActiveUi) {
      if (this.construction.activeBuildId !== null || this.buildToolMode !== 'none') {
        this.closeBuildMenu();
      } else if (this.structureManager.isPlacementActive()) {
        this.cancelStructurePlacement();
      } else if (this.selectedBuildingId) {
        this.closeBuildingInfo();
      } else if (this.buildMenuOpen) {
        this.closeBuildMenu();
      } else {
        this.closeModal();
      }
    }
    if (events.dismissTutorial) this.dismissTutorial();
    if(events.feedBirds)this.feedBirds();
    if (events.toggleHelp) this.toggleHelp();
    if (events.toggleMute) this.toggleMute();
    if (events.togglePause) {
      if (this.mode === 'playing') this.pauseGame();
      else if (this.mode === 'paused') this.resumeGame();
    }

    if (this.mode === 'title') {
      const light = this.dayNight.getState(this.settings.graphics.nightDarkness);
      this.world.update(
        dt,
        light.lanternGlow,
        light,
        0,
        0,
        this.weather.rainBlend,
        this.settings.graphics.treeSway,this.weather.air
      );
      this.updateTitleCamera(dt);
      return;
    }

    if (this.mode === 'paused') {
      return;
    }

    const map=this.travel,focus=this.mapFocus
    if(this.activeModal==='land_map'){
      if(map.pause)return
      dt*=.12
    }
    const area=biome(focus.x,focus.z)
    if(!map.visited.includes(area.id)){map.visited.push(area.id);this.showToast('Discovered '+area.name,'unlock')}
    if(area.id==='city'&&!map.fast){map.fast=true;this.showToast('Bellwater Express unlocked!','unlock')}
    for(const p of POI)if(Math.hypot(p.x-focus.x,p.z-focus.z)<30&&!map.found.includes(p.name)){
      map.found.push(p.name);this.showToast('Discovered '+p.name,'unlock')
    }
    this.audio.region=area.id
    this.audio.cityWater=area.id==='city'?Math.max(0,1-Math.min(Math.abs(focus.z-578),Math.hypot(focus.x+30,focus.z-423))/22):0
    const lastTile = this.frontier.last;
    this.frontier.update(dt,focus.x,focus.z,this.dayNight.getState().nightBlend,map,this.dayNight.totalMinutes,this.weather.air)
    if (lastTile !== this.frontier.last) this.trails.invalidate();
    this.fog.far=Math.min(this.settings.graphics.drawDistance,map.range)*(area.id==='marsh'||area.id==='pine'?.68:1)
    const haze=Math.min(1,this.weather.air.fog+.38*this.weather.air.dust+climate.art.snowHaze*this.weather.air.snow)
    const clearRange=this.fog.far
    this.fog.far+=(this.currentZoom+22-clearRange)*haze
    this.fog.near=clearRange*.4*(1-haze)+Math.max(1,this.currentZoom-10)*haze
    // 1. Update input smoothing, day/night cycle, weather & ambience
    this.input.update(dt);
    const { dtGameMinutes, crossedSixAm } = this.dayNight.advance(realDt);
    this.world.digTerrain.update(dt,dtGameMinutes);
    const weatherRes = this.weather.update(realDt, dtGameMinutes, this.player.x, this.player.z);
    if (weatherRes.weatherChanged) {
      this.showToast(
        this.weather.isRaining
          ? 'Rain started! All farm plots are getting watered.'
          : 'The rain has cleared.',
        'info'
      );
    }
    this.applyDayNightLighting();
    const light = this.dayNight.getState(this.settings.graphics.nightDarkness);
    const nearestBeeDist = this.world.wildlifeSystem.getNearestBeeDistance(
      this.player.x,
      this.player.z
    );
    this.audio.updateAmbience(true, this.weather.rainBlend, dt, light.isNight, nearestBeeDist,this.weather.air.wind,this.weather.air.dust,this.weather.air.snow,this.weather.air.leaves);

    if (crossedSixAm) {
      this.processMorningRollover();
    }

    // 2. Alt + wheel zoom is independent of placement and hotbar scrolling
    const cameraWheelDelta = events.wheelDelta;
    const placing = this.construction.activeBuildId !== null || this.structureManager.isPlacementActive();
    this.flashlight.visible = false;
    if (placing && events.slotWheelDelta !== 0) {
      if (this.construction.activeBuildId !== null) {
        if(!this.construction.canBlend)this.construction.rotatePlacement(
          events.slotWheelDelta > 0 ? 1 : -1,
          this.input.isAltOrCtrlHeld()
        );
        this.updateStage6PlacementCursor();
        this.emitHud();
      } else if (this.structureManager.isPlacementActive()) {
        this.structureManager.rotatePlacementStep(events.slotWheelDelta);
        this.updatePlacementPreviewFromCursor();
        this.emitHud();
      }
    }
    if (events.raiseLowerR && this.construction.activeBuildId !== null && !this.drivingVehicle) {
      this.construction.rotatePlacement(1, this.input.isAltOrCtrlHeld());
      this.updateStage6PlacementCursor();
      this.emitHud();
    } else if(events.raiseLowerR && !this.drivingVehicle && !this.activeModal) {
      if(this.selectedBuildingId) this.rotateSelectedBuilding();
      else if(this.structureManager.activePlacement) this.structureManager.rotatePlacementStep(1);
    }
    if (!placing && events.slotWheelDelta !== 0) {
      this.inventory.cycleHotbarSlot(events.slotWheelDelta);
      this.syncHeldVisual();
      this.audio.playUiClick();
      this.emitHud();
    }
    if (events.slotSelect !== null) {
      this.selectHotbarSlot(events.slotSelect);
    }

    // 3 & 4. Update Player OR Boarding OR Driven Vehicle FIRST (single clamped dt, zero W-key stutter!)
    let focusTargetX = this.player.x;
    let focusTargetZ = this.player.z;
    let focusVelX = 0;
    let focusVelZ = 0;
    let desiredCameraZoom = this.targetZoom;
    let desiredLookAheadFactor: number = CONFIG.camera.lookAheadFactor;

    if (this.boarding) {
      const b = this.boarding;
      b.elapsed += dt;
      const t = Math.min(1, b.elapsed / b.duration);
      const ease = 1 - (1 - t) * (1 - t);
      const s = b.vehicle.spec.seatOffset;
      b.vehicle.localToWorld(s.x, s.y, s.z, this._vehVecA);
      const bx = b.startX + (this._vehVecA.x - b.startX) * ease;
      const by = b.startY + (this._vehVecA.y - b.startY) * ease + Math.sin(t * Math.PI) * 0.35;
      const bz = b.startZ + (this._vehVecA.z - b.startZ) * ease;
      this.player.setBoardingPose(dt, bx, by, bz, b.vehicle.yaw, ease);

      focusTargetX = b.vehicle.x;
      focusTargetZ = b.vehicle.z;
      desiredCameraZoom = this.targetZoom + CONFIG.vehicles.drivingZoomOffset * ease;

      if (t >= 1) {
        this.drivingVehicle = b.vehicle;
        this.boarding = null;
        this.player.setSeatedInVehicle(
          dt,
          this._vehVecA.x,
          this._vehVecA.y,
          this._vehVecA.z,
          b.vehicle.yaw,
          b.vehicle.kinematics.steerAngle,
          b.vehicle.kinematics.bodyRoll,
          b.vehicle.spec.openCab
        );
        this.emitHud();
      }
    } else if (this.drivingVehicle) {
      const v = this.drivingVehicle;
      const controls = this.input.getVehicleControls();
      const vehicleColliders = this.buildAllColliders(v,v);
      const effectiveHeadlights = v.headlightsOn || light.isNight;

      const res = v.step(
        dt,
        controls,
        vehicleColliders,
        3000,
        effectiveHeadlights,
        this.world.isRanchGateOpen()
      );
      v.parkedInGarage =
        this.world.isInsideGarage(v.x, v.z) || this.construction.isInsideBuiltGarage(v.x, v.z);

      // Keep farmer seated cleanly in cab with arms following steering wheel
      const seat = v.spec.seatOffset;
      v.localToWorld(seat.x, seat.y, seat.z, this._vehVecA);
      this.player.setSeatedInVehicle(
        dt,
        this._vehVecA.x,
        this._vehVecA.y,
        this._vehVecA.z,
        v.yaw,
        v.kinematics.steerAngle,
        v.kinematics.bodyRoll,
        v.spec.openCab
      );

      // Shared dynamic headlights strictly on the driven vehicle + night ground pool
      this.player.setFirstPersonHidden(false);
      this.world.nightLights.removeEmitter('player_lantern');
      this.lastDigCheck = null;
      this.world.digTerrain.updateCursor(false, null, this.elapsedSimSec);
      this.vehicleManager.updateActiveHeadlights(v, light.isNight);
      if (effectiveHeadlights) {
        v.localToWorld(0, 1.15, v.spec.halfD + 4.4, this._vehVecB);
        this.world.nightLights.setDynamicEmitter(
          'vehicle_headlights',
          true,
          this._vehVecB.x,
          this._vehVecB.y,
          this._vehVecB.z,
          0xfff0c4,
          2.6,
          15,
          14,
          true
        );
      } else {
        this.world.nightLights.removeEmitter('vehicle_headlights');
      }

      // Engine / Horse audio
      if (v.spec.isHorseDrawn) {
        this.audio.updateEngine(false, 0, 0, 0, false);
        if (v.hoofStepAccum >= 1.15) {
          v.hoofStepAccum -= 1.15;
          this.audio.playHorseHoof(Math.abs(v.speed)>3);
        }
      } else {
        const hasFuel = v.spec.fuelTankSize <= 0 || v.kinematics.fuel > 0.01;
        this.audio.updateEngine(
          true,
          Math.abs(v.speed) / Math.max(1, v.spec.maxSpeed),
          res.throttleIntensity,
          v.spec.engineBasePitch,
          hasFuel
        );
        if (res.outOfFuelSputter) {
          this.audio.playEngineSputter();
          this.showToast('Out of fuel! Refuel at the Fuel Pump or carry a Jerry Can.', 'vehicle');
        }
      }

      // Exhaust smoke puffs
      if (v.spec.exhaustPosition && v.kinematics.fuel > 0.01) {
        v.exhaustAccum += dt * (1.6 + res.throttleIntensity * 5.0);
        if (v.exhaustAccum >= 1) {
          v.exhaustAccum -= 1;
          const ex = v.spec.exhaustPosition;
          v.localToWorld(ex.x, ex.y, ex.z, this._vehVecB);
          this.particles.burst(this._vehVecB.x, this._vehVecB.y, this._vehVecB.z, 2, 0xc7ced4, 1.15, 0.55);
        }
      }

      // Wheel dust puffs at speed
      const absSpeed = Math.abs(v.speed);
      if (absSpeed > 2.2) {
        v.dustAccum += dt * absSpeed * 0.45;
        if (v.dustAccum >= 1) {
          v.dustAccum -= 1;
          v.localToWorld(0, 0.2, -v.spec.halfD * 0.85, this._vehVecB);
          this.particles.burst(this._vehVecB.x, 0.2, this._vehVecB.z, 2, 0xd8c39b, 1.5, 0.42);
        }
      }

      // Muddy tire tracks on soil / dirt / rain
      if (absSpeed > 0.4) {
        v.trackAccum += res.distanceMoved;
        if (v.trackAccum >= 0.68) {
          v.trackAccum -= 0.68;
          if (this.isOverSoftSoil(v.x, v.z)) {
            const halfTrack = Math.max(0.55, v.spec.halfW * 0.78);
            const tw = v.spec.id === 'large_tractor' || v.spec.id === 'combine_harvester' ? 0.52 : 0.36;
            v.localToWorld(-halfTrack, 0, -v.spec.halfD * 0.55, this._vehVecB);
            this.vehicleManager.tracks.stamp(this._vehVecB.x, this._vehVecB.z, v.yaw, tw);
            v.localToWorld(halfTrack, 0, -v.spec.halfD * 0.55, this._vehVecB);
            this.vehicleManager.tracks.stamp(this._vehVecB.x, this._vehVecB.z, v.yaw, tw);
          }
        }
      }

      // Attachments (Plow / Seeder / Sprayer) & Combine auto-harvesting
      this.stepVehicleWorkModes(v, dt);

      // Forestry Tree Harvester: auto-fells standing trees in front of its saw boom on owned land
      if (v.spec.id === 'tree_cutter_machine') {
        this.treeHarvesterCooldown = Math.max(0, this.treeHarvesterCooldown - dt);
        if (v.speed > 0.35 && this.treeHarvesterCooldown <= 0 && v.kinematics.fuel > 0.05) {
          v.localToWorld(0, 0.9, v.spec.halfD + 1.85, this._vehVecB);
          const nearTree = this.world.forestry.findNearestTree(this._vehVecB.x, this._vehVecB.z, 2.9, false);
          if (nearTree) {
            const hitRes = this.world.forestry.hitTree(
              nearTree.id,
              42,
              v.x,
              v.z,
              (tx, tz) => this.landManager.isPointOwned(tx, tz)
            );
            this.treeHarvesterCooldown = 0.28;
            if (hitRes.ok) {
              this.audio.playChainsawBuzz();
              this.particles.burst(hitRes.x, 1.3, hitRes.z, 9, 0xd8a86a, 2.6, 0.42);
              if (hitRes.felled) {
                for (const drop of hitRes.drops) {
                  const addRes = v.cargo.addItem(drop.itemId, drop.count);
                  if (addRes.remainder > 0) {
                    this.world.spawnGroundItem(
                      drop.itemId,
                      addRes.remainder,
                      hitRes.x + (Math.random() - 0.5) * 2.0,
                      hitRes.z + (Math.random() - 0.5) * 2.0,
                      this.interactables,
                      (g) => this.pickupGroundItem(g),
                      0.25
                    );
                  }
                }
                this.grantXp(16);
                this.addFloatingText(`Felled ${hitRes.treeName}!`, '#f3d07a', hitRes.x, 2.6, hitRes.z);
              }
            } else if (hitRes.reason) {
              this.showToast(hitRes.reason, 'info');
              this.treeHarvesterCooldown = 1.6;
            }
          }
        }
      }

      // Driving one-shot keys
      if (this.activeModal === null && !this.consoleOpen) {
        if (events.hornQ) {
          if (v.spec.isHorseDrawn) {
            this.audio.playTalk();
            this.addFloatingText('NEIGH!', '#ffe478', v.x, 2.5, v.z);
          } else {
            const pitch =
              v.spec.id === 'farm_truck' || v.spec.id === 'combine_harvester'
                ? 0.72
                : v.spec.id === 'quad_bike'
                ? 1.38
                : 1.0;
            this.audio.playHorn(pitch);
            this.addFloatingText('HONK!', '#ffe478', v.x, 2.5, v.z);
          }
        }
        if (events.headlightsL) {
          v.headlightsOn = !v.headlightsOn;
          this.audio.playUiClick();
          this.showToast(`Headlights ${v.headlightsOn ? 'ON' : 'OFF'}`, 'info');
          this.emitHud();
        }
        if (events.attachG) {
          this.handleToggleAttachment(v);
        }
        if (events.raiseLowerR) {
          if (v.attachmentId && v.attachmentId !== 'trailer') {
            const lowered = v.toggleAttachmentLowered();
            this.audio.playAttachClank();
            this.showToast(
              `${lowered ? 'Lowered' : 'Raised'} ${ATTACHMENTS[v.attachmentId].name}`,
              'action'
            );
            this.emitHud();
          } else {
            this.audio.playUiClick();
            this.showToast('Attach a Plow, Seeder, or Sprayer (G) first to lower it.', 'info');
          }
        }
        if (events.interactE) {
          if (v.spec.id === 'combine_harvester' && v.getCombineTankCount() > 0) {
            this.unloadCombineTank(v);
          } else if ((this.travel.legacy&&Math.hypot(v.x-this.world.fuelPumpPos.x,v.z-this.world.fuelPumpPos.z)<6.4)||CITY_BUILDINGS.some(d=>d.service==='fuel'&&Math.hypot(d.doorX-v.x,d.doorZ-v.z)<8)) {
            this.refuelNearestVehicle(false);
          } else if (
            v.attachmentId === 'sprayer' &&
            (Math.hypot(v.x - this.world.wellPos.x, v.z - this.world.wellPos.z) < 6.2 ||
              Math.hypot(v.x - this.world.pondPos.x, v.z - this.world.pondPos.z) < 7.0)
          ) {
            v.sprayerWater = ATTACHMENTS.sprayer.tankCapacity;
            this.audio.playWaterSplash();
            this.showToast('Sprayer Tank refilled to 100%!', 'action');
            this.emitHud();
          }
        }
        // Long press F (0.6s) exits vehicle safely; short tap F while driving does nothing!
        if (events.longPressF) {
          this.forceExitDrivingVehicle();
        }
      }

      focusTargetX = this.drivingVehicle ? this.drivingVehicle.x : this.player.x;
      focusTargetZ = this.drivingVehicle ? this.drivingVehicle.z : this.player.z;
      if (this.drivingVehicle) {
        focusVelX = Math.sin(this.drivingVehicle.yaw) * this.drivingVehicle.speed;
        focusVelZ = Math.cos(this.drivingVehicle.yaw) * this.drivingVehicle.speed;
        desiredCameraZoom =
          this.targetZoom +
          CONFIG.vehicles.drivingZoomOffset +
          Math.abs(this.drivingVehicle.speed) * CONFIG.vehicles.speedZoomFactor;
        desiredLookAheadFactor = CONFIG.vehicles.drivingLookAhead;
      }
    } else {
      // On-foot walking
      this.audio.updateEngine(false, 0, 0, 0, false);
      this.vehicleManager.disableHeadlights();
      this.world.nightLights.removeEmitter('vehicle_headlights');

      const intent = this.input.getMovementIntent();
      let moveInX = intent.x;
      let moveInZ = intent.z;
      let moveMag = intent.magnitude;
      let moveIsWorldSpace = false;

      // Stage 6: Hold LMB near a construction site -> Solo DIY / Player-Help hammering!
      // Otherwise, optional LMB click-and-hold on open ground walks smoothly toward cursor!
      const canWorldHold =
        this.activeModal === null &&
        !this.consoleOpen &&
        !this.buildMenuOpen &&
        !this.isAnyBuildModeActive() &&
        this.inventory.getSelectedStack()?.itemId !== "shovel" &&
        this.input.leftMouseHeldOnWorld &&
        this.input.leftMouseHoldDuration > 0.16;

      if (canWorldHold) {
        const nearConstruct = this.construction.findNearestConstructingSite(this.player.x, this.player.z, 4.6);
        if (nearConstruct) {
          this.construction.applyPlayerWork(nearConstruct.instanceId, dt, nearConstruct.workerCount === 0);
          this.soloWorkSfxTimer -= dt;
          if (this.soloWorkSfxTimer <= 0) {
            this.soloWorkSfxTimer = 0.42;
            this.player.triggerToolUse('swing');
            this.audio.playHammerKnock();
            this.particles.burst(nearConstruct.x, 1.0, nearConstruct.z, 5, 0xe5b878, 1.8, 0.38);
          }
        } else if (this.settings.controls.clickAndHoldMove && this.input.leftMouseHoldDuration >= 0.45 && moveMag === 0) {
          const hit = this.raycastPointerToGround();
          if (hit) {
            const dx = hit.x - this.player.x;
            const dz = hit.z - this.player.z;
            const d = Math.hypot(dx, dz);
            if (d > CONFIG.controls.clickMoveStopRadius) {
              moveInX = dx / d;
              moveInZ = dz / d;
              moveMag = Math.min(1, (d - CONFIG.controls.clickMoveStopRadius) / 1.4);
              moveIsWorldSpace = true;
            }
          }
        }
      } else {
        this.soloWorkSfxTimer = 0;
      }

      const activeCamYaw = this.cameraController.getCameraYaw();
      if (moveIsWorldSpace) {
        this._moveDir.x = moveInX;
        this._moveDir.z = moveInZ;
      } else {
        projectMoveToCameraYaw(moveInX, moveInZ, activeCamYaw, this._moveDir);
      }

      const walkColliders = this.buildAllColliders(null,this.player);
      const sprinting = this.sprint.step(dt, moveMag > 0.005 && this.input.isShiftHeld());
      const stepped = this.player.update(
        dt,
        this._moveDir.x,
        this._moveDir.z,
        moveMag,
        sprinting,
        walkColliders,
        3000,
        this.world.isRanchGateOpen()
      );
      if(moveMag>.01 && Math.abs(this._moveDir.z)>.45){
        const {x,z}=this.player;
        if(this.world.facingCottage(x,z,this._moveDir.x,this._moveDir.z))this.enterRoom();
        else if(z>300){
          const door=CITY_BUILDINGS.find(d=>d.interiorId && Math.abs(x-d.doorX)<1.1 &&
            this._moveDir.z*d.face<0 && (z-d.doorZ)*d.face>=-.65 && (z-d.doorZ)*d.face<.35);
          if(door)this.enterRoom(door);
        }
      }
      this.player.root.position.y=this.construction.walkingHeight(this.player.x,this.player.z,
        this.player.root.position.y-this.world.digTerrain.surface.depth(this.player.x,this.player.z));
      if (stepped) {
        this.audio.playFootstep(sprinting);
      }

      // First-person view: hide head/hat and keep player facing aligned with camera look yaw
      const isFp = this.cameraController.mode === 'first_person';
      this.player.setFirstPersonHidden(isFp);
      if (isFp) {
        this.player.yaw = activeCamYaw + Math.PI;
      }

      // Handheld player lantern warm dynamic night light
      if (this.lanternOn) {
        this.player.getLanternWorldPosition(this._lanternWorldPos);
        const dir = this.player.getFacingVector();
        const tx = this.player.x + dir.x * 7, tz = this.player.z + dir.z * 7;
        this.flashlight.visible = true;
        this.flashlight.position.copy(this._lanternWorldPos);
        this.flashlight.target.position.set(tx, getTerrainHeight(tx, tz), tz);
        this.world.nightLights.setDynamicEmitter(
          'player_lantern',
          true,
          this._lanternWorldPos.x,
          this._lanternWorldPos.y,
          this._lanternWorldPos.z,
          0xffc86a,
          2.35,
          13.5,
          12,
          true
        );
      } else {
        this.world.nightLights.removeEmitter('player_lantern');
      }

      // Dig cursor highlight when holding Shovel or in Build Menu Dig tool
      const heldItemId = this.inventory.getSelectedStack()?.itemId ?? null;
      const showDigPreview =
        this.activeModal === null &&
        !this.consoleOpen &&
        ((heldItemId === 'shovel' && !this.isAnyBuildModeActive()) || this.buildToolMode === 'dig');
      if(!showDigPreview || !this.input.leftMouseHeldOnWorld || this.buildMenuOpen)this.stroke=undefined;
      if (showDigPreview) {
        const pt = this.raycastPointerToGround() ?? this.getAimedGroundPoint(3.4);
        const start=this.stroke;
        if(start && this.elapsedSimSec>=this.nextScoop){
          const dx=pt.x-start.x,dz=pt.z-start.z,len=Math.hypot(dx,dz);
          if(len<.24 && this.elapsedSimSec-start.time>=Math.max(.55,layerAt(this.world.digTerrain.getDepthAt(start.x,start.z)+1).seconds)){
            this.performDigAction(start.x,start.z);
          } else if(len>=8)this.stroke=undefined;
          else if(len>.57)this.performDigAction(start.x+dx*.57/len,start.z+dz*.57/len);
        }
        this.lastDigCheck = this.world.digTerrain.checkCell(
          pt.x,
          pt.z,
          this.buildDigValidationContext()
        );
        this.world.digTerrain.updateCursor(true, this.lastDigCheck, this.elapsedSimSec);
      } else {
        this.lastDigCheck = null;
        this.world.digTerrain.updateCursor(false, null, this.elapsedSimSec);
      }

      const facing = this.player.getFacingVector();
      const highlighted = this.fields.updateHighlightedPlot(this.player.x, this.player.z, facing.x, facing.z);
      if (highlighted && heldItemId === 'hoe') {
        this.tutorial.recordAction('select_hoe');
      }

      // Walk-close auto-pickup for ground items
      if (this.activeModal === null && this.settings.gameplay.autoPickup) {
        for (const g of this.world.groundItems) {
          if (g.pickedUp || g.dropCooldown > 0) continue;
          const d = Math.hypot(g.x - this.player.x, g.z - this.player.z);
          if (d <= CONFIG.player.autoPickupRadius) {
            this.pickupGroundItem(g);
          }
        }
      }

      // On-foot one-shot actions
      if (this.activeModal === null && !this.consoleOpen) {
        if (events.headlightsL || events.tapF) {
          this.toggleLantern();
        }
        if (events.leftClick) {
          this.handlePrimaryLeftClick();
        }
        if (events.quickRightDrop) {
          this.dropHeldItem();
        }
        if (events.interactE && !this.inspectHand(false)) {
          const nearGate = this.structureManager.findNearestGate(this.player.x, this.player.z, 2.9);
          // Check nearby built Stage 6 interactive gate or utility building
          const nearBuiltSite = this.construction.sites.find(
            (s) =>
              s.status === 'complete' &&
              (s.def.isGate || Boolean(s.def.isUtility)) &&
              Math.hypot(s.x - this.player.x, s.z - this.player.z) <
                Math.max(s.def.size.width, s.def.size.depth) * 0.55 + 2.2
          );
          const target = this.getNearestInteractable();
          const greeting=!target&&this.frontier.city.greet(this.player.x,this.player.z);
          if(greeting){this.audio.playTalk();this.showToast(greeting,'info')}
          else if (nearGate) {
            const isOpen = this.structureManager.toggleGate(nearGate);
            this.audio.playGateCreak();
            this.assignAnimalHomeAreas();
            this.showToast(isOpen ? 'Fence Gate opened' : 'Fence Gate closed', 'info');
            this.emitHud();
          } else if (nearBuiltSite && nearBuiltSite.def.isGate) {
            const isOpen = this.construction.toggleGate(nearBuiltSite.instanceId);
            this.assignAnimalHomeAreas();
            this.showToast(isOpen ? `${nearBuiltSite.def.name} opened` : `${nearBuiltSite.def.name} closed`, 'info');
            this.emitHud();
          } else if (target) {
            target.onInteract();
          } else if (nearBuiltSite && nearBuiltSite.def.isUtility) {
            const u = nearBuiltSite.def.isUtility;
            if (u === 'storage_chest') this.openModal('chest');
            else if (u === 'shipping_box') this.openModal('shipping');
            else if (u === 'workbench') {
              this.craftingStationKind = 'sawmill';
              this.openModal('crafting');
            } else if (u === 'crafting_table') {
              this.craftingStationKind = 'stonecutter';
              this.openModal('crafting');
            } else if (u === 'fuel_pump') this.refuelNearestVehicle(false);
            else if (u === 'well') this.refillWateringCan(nearBuiltSite.x, nearBuiltSite.z);
          } else {
            const nearA = this.animalManager.findNearestAnimal(this.player.x, this.player.z, 2.9);
            if (nearA) {
              this.petAnimalInWorld(nearA);
            } else {
              const trailerOwner = this.vehicleManager.findNearestTrailer(this.player.x, this.player.z, 3.3);
              if (trailerOwner) {
                this.openVehicleCargoModal(trailerOwner, 'trailer');
              } else {
                const cargoVeh = this.vehicleManager.findNearestVehicle(this.player.x, this.player.z, 3.3);
                if (cargoVeh && cargoVeh.spec.cargoSlots > 0) {
                  this.openVehicleCargoModal(cargoVeh, 'bed');
                }
              }
            }
          }
        }
        if (events.longPressF) {
          const nearVeh = this.vehicleManager.findNearestVehicle(
            this.player.x,
            this.player.z,
            CONFIG.vehicles.enterRadius
          );
          if (nearVeh) {
            this.startBoardingVehicle(nearVeh);
          } else {
            this.showToast('No vehicle nearby — visit Bell Motors in Bellwater!', 'info');
          }
        }
      }

      focusTargetX = this.player.x;
      focusTargetZ = this.player.z;
      focusVelX = this.player.vx;
      focusVelZ = this.player.vz;
    }

    // 5. Update farm plots, placed structures, living animals, tire tracks, world props & particles
    this.birds.update(dt,{player:this.player,fields:this.fields,sites:this.construction.sites,
      quiet:light.isNight||this.weather.isRaining,minutes:light.minutesOfDay,audio:this.audio,
      notify:msg=>this.showToast(msg,'info'),rocks:this.world.pondRocks,
      dogs:this.animalManager.animals.filter(a=>a.species==='dog' && a.rig.root.visible),
      blocked:(x,z)=>this.world.digTerrain.surface.depth(x,z)>.03 || this.world.colliders.some(c=>c.kind==='box'?
        Math.abs(c.x-x)<c.halfW+1 && Math.abs(c.z-z)<c.halfD+1:Math.hypot(c.x-x,c.z-z)<c.radius+1)});
    this.fields.wind=this.weather.air
    const farmStep = this.fields.stepAllPlots(dt, dtGameMinutes, light.isNight, this.weather.isRaining);
    if (farmStep.readyCount > 0) {
      this.tutorial.recordAction('crop_ready');
    }

    this.elapsedSimSec += dt;
    if (this.structureManager.isPlacementActive()) {
      this.updatePlacementPreviewFromCursor();
    }
    this.structureManager.update(dt);

    // Stage 6 Construction Sites, Locked Land Ring, Placement Ghost & Build Tool Hover
    this.construction.setLockedRingVisible(
      !this.isOutdoorPlacement() && (this.buildMenuOpen || this.construction.activeBuildId !== null || this.buildToolMode !== 'none'),
      this.landManager.getPlayableRadius()
    );
    if (this.construction.activeBuildId !== null) {
      this.updateStage6PlacementCursor();
      const plan=this.construction;
      if(plan.painting && plan.stamps.length && this.input.leftMouseHeldOnWorld &&
          this.input.pathDrag && !this.activeModal && !this.consoleOpen){
        const hit=this.raycastPointerToGround();
        if(hit && plan.dragTo(hit.x,hit.z,this.getPlacementContext())){
          this.updateStage6PlacementCursor();
          this.emitHud();
        }
      }
    }

    this.construction.update(dt, this.elapsedSimSec, this.player.x, this.player.z);

    // Build zero-allocation animal AI context
    this._vehicleAvoidScratch.length = 0;
    for (let i = 0; i < this.vehicleManager.vehicles.length; i++) {
      const v = this.vehicleManager.vehicles[i];
      this._vehicleAvoidScratch.push({
        x: v.x,
        z: v.z,
        yaw: v.yaw,
        speed: v.speed,
        radius: v.spec.collisionRadius,
      });
    }
    this._troughCtxScratch.length = 0;
    this._shelterCtxScratch.length = 0;
    for (let i = 0; i < this.structureManager.structures.length; i++) {
      const s = this.structureManager.structures[i];
      if (s.spec.category === 'trough') {
        const kind =
          s.type === 'water_trough'
            ? 'water'
            : s.type === 'chicken_feeder'
              ? 'chicken_food'
              : s.type === 'hay_rack'
                ? 'hay'
                : 'food';
        this._troughCtxScratch.push({
          id: s.instanceId,
          kind,
          x: s.x,
          z: s.z,
          fillLevel: s.fillLevel,
          consume: (amount: number) => {
            const actual = Math.min(s.fillLevel, Math.max(0, amount));
            s.fillLevel = Math.max(0, s.fillLevel - actual);
            this.structureManager.syncTroughVisual(s);
            return actual;
          },
        });
      } else if (s.spec.category === 'shelter') {
        const door = this.structureManager.getShelterDoorWorld(s);
        this._shelterCtxScratch.push({
          id: s.instanceId,
          kind: s.type as 'chicken_coop' | 'barn' | 'stable' | 'pig_pen',
          x: s.x,
          z: s.z,
          doorX: door.x,
          doorZ: door.z,
          capacity: s.spec.capacity,
          nestPositions: s.nestPositions,
        });
      }
    }

    const animalColliders = this.buildAllColliders(null);
    this.trails.update(dt,this.fields,this.construction.sites,
      [...this.world.forestSystem.groundPlants,...this.frontier.groundPlants],this.world.digTerrain);
    const claimed=new Set<string>();
    for(const h of this.hands)h.update(dt,light.isNight,this.fields,this.chest,animalColliders,this.trails.paths,this.construction,this.world.wellPos,this.animalManager.animals,this.world.sawmillPos,claimed);
    const dawn=morning(this.dayNight.totalMinutes);
    if(dawn>=0 && this.lastCrowDay!==dawn){
      const rooster=this.animalManager.animals.find(a=>a.species==='chicken'&&a.variant>=3&&a.ageStage==='adult'&&
        Math.hypot(a.x-this.player.x,a.z-this.player.z)<32);
      if(rooster && this.audio.playAnimalSound('chicken',this.player.x,this.player.z,rooster.x,rooster.z,rooster,'dawn'))
        this.lastCrowDay=dawn;
    }
    this.animalManager.updateAll({
      dt,
      dtGameMinutes,
      dayFraction: light.dayFraction,
      isNight: light.isNight,
      playerX: this.player.x,
      playerZ: this.player.z,
      playerHerding: !this.drivingVehicle && !this.boarding && this.input.isShiftHeld(),
      colliders: animalColliders,
      playableRadius: this.landManager.getPlayableRadius(),
      vehicles: this._vehicleAvoidScratch,
      troughs: this._troughCtxScratch,
      shelters: this._shelterCtxScratch,
      onHoof:(a,running)=>this.audio.hoofAt(this.player.x,this.player.z,a.x,a.z,a.instanceId,running),
      onPlaySound: (species, ax, az,animal,mood) => {
        this.audio.playAnimalSound(species, this.player.x, this.player.z, ax, az,animal,mood,true);
      },
      onDropProduct: (itemId, px, pz, animalName) => {
        this.world.spawnGroundItem(
          itemId,
          1,
          px,
          pz,
          this.interactables,
          (g) => this.pickupGroundItem(g),
          0.35
        );
        const def = ITEMS[itemId];
        this.pushNotification(
          itemId.startsWith('egg_')
            ? `${animalName} laid a ${def.name}!`
            : `${animalName} dug up a ${def.name}!`,
          'product'
        );
      },
      onNotify: (text, tone) => this.pushNotification(text, tone),
      onHeartBurst: (hx, hy, hz) => this.particles.burst(hx, hy, hz, 7, 0xff7ea8, 2.0, 0.5),
    });

    // Update charming storybook villagers (retreat indoors at night) & keep interactables synced
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      npc.update(dt, animalColliders, this.player.x, this.player.z, light.isNight,this.trails.paths,this.construction);
      if(!npc.isIndoors)npc.root.position.y=this.construction.walkingHeight(npc.x,npc.z,getTerrainHeight(npc.x,npc.z));
      this.interactables.setEnabled(`npc-${npc.id}`,!npc.isIndoors);
      this.interactables.updatePosition(`npc-${npc.id}`, npc.x, 2.15, npc.z);
    }

    if (!this.drivingVehicle) this.trails.walk(this.player,this.player.x,this.player.z);
    for (const npc of this.npcs) if (!npc.isIndoors) this.trails.walk(npc,npc.x,npc.z);
    for (const a of this.animalManager.animals) this.trails.walk(a,a.x,a.z);
    for (const h of this.hands) if (h.rig.root.visible) {
      const {x,z} = h.rig.root.position;
      h.rig.root.position.y=this.construction.walkingHeight(x,z,getTerrainHeight(x,z));
      this.trails.walk(h,x,z);
    }


    // Update Land Visuals build-mode red hatch overlay & Forestry falling trees / regrowth
    this.world.landVisuals.setBuildModeActive(!this.isOutdoorPlacement() &&
      (this.buildMenuOpen || this.construction.activeBuildId !== null || this.buildToolMode !== 'none'));
    this.world.forestry.update(dt, (tx, tz) => {
      this.audio.playTreeFallCrash();
      this.particles.burst(tx, 1.0, tz, 14, 0x6ba84f, 3.0, 0.65);
    });

    this.vehicleManager.tracks.update(dt);
    this.world.update(
      dt,
      light.lanternGlow,
      light,
      focusTargetX,
      focusTargetZ,
      this.weather.rainBlend,
      this.settings.graphics.treeSway,this.weather.air
    );
    this.particles.update(dt);

    // First-run automatic quality preset detection based on early real frame rate
    if (!this.settings.autoDetectedPreset && !this.autoQualityDone) {
      this.autoQualitySamples.push(this.smoothedFps);
      if (this.autoQualitySamples.length >= 90) {
        this.autoQualityDone = true;
        const avg =
          this.autoQualitySamples.reduce((acc, v) => acc + v, 0) /
          Math.max(1, this.autoQualitySamples.length);
        const rec: QualityPreset = this.isSoftwareGl ? 'low' : recommendQualityFromFps(avg);
        this.settings = sanitizeSettings({
          ...applyQualityPreset(this.settings, rec),
          autoDetectedPreset: true,
        });
        saveSettings(this.settings);
        this.applyAllSettings(this.settings, true);
      }
    }

    // 7. Timers (toasts, unlock banners, notifications, tracking arrow, floating texts, 60-second auto-save)
    if (this.activeToast) {
      this.activeToast.timer -= dt;
      if (this.activeToast.timer <= 0) this.activeToast = null;
    }
    if (this.activeUnlockBanner) {
      this.activeUnlockBanner.timer -= dt;
      if (this.activeUnlockBanner.timer <= 0) this.activeUnlockBanner = null;
    }
    for (let i = this.notifications.length - 1; i >= 0; i--) {
      this.notifications[i].timer -= dt;
      if (this.notifications[i].timer <= 0) {
        this.notifications.splice(i, 1);
      }
    }
    if (this.trackedAnimalTimer > 0) {
      this.trackedAnimalTimer -= dt;
      if (this.trackedAnimalTimer <= 0) {
        this.trackedAnimalTimer = 0;
        this.trackedAnimalId = null;
      }
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].age += dt;
      if (this.floatingTexts[i].age >= this.floatingTexts[i].life) {
        this.floatingTexts.splice(i, 1);
      }
    }
    this.autoSaveAccum += dt;
    if (this.autoSaveAccum >= (inActivity() ? 15 : 60)) {
      this.autoSaveAccum = 0;
      this.saveGame(true);
    }

    if(this.drivingVehicle)this.player.root.visible=this.drivingVehicle.spec.openCab;
    // 8. Update CameraController ONCE per frame immediately AFTER player/vehicle position is finalized
    const animState = this.player.getToolAnimState();
    const heldStack = this.inventory.getSelectedStack();
    this.cameraController.update({
      dt,
      elapsed: this.elapsedSimSec,
      targetX: focusTargetX,
      targetY: getTerrainHeight(focusTargetX, focusTargetZ),
      targetZ: focusTargetZ,
      targetVelX: focusVelX,
      targetVelZ: focusVelZ,
      targetYaw: this.drivingVehicle ? this.drivingVehicle.yaw : this.player.yaw,
      targetSpeed: this.drivingVehicle ? Math.abs(this.drivingVehicle.speed) : this.player.speed,
      isDriving: Boolean(this.drivingVehicle),
      drivingSpeedKmh: this.drivingVehicle ? Math.abs(this.drivingVehicle.speed) * 3.6 : 0,
      drivingMaxSpeedKmh: this.drivingVehicle ? Math.max(1, this.drivingVehicle.spec.maxSpeed * 3.6) : 1,
      followSmoothness: this.settings.controls.cameraFollowSmoothness,
      wheelDelta: cameraWheelDelta,
      orbitDx: events.orbitDx,
      orbitDy: events.orbitDy,
      orbitKeyDir: this.input.getCameraKeyOrbitDir(),
      obstacleMeshes: [this.world.group, this.construction.root, this.structureManager.group],
      cityWalls: this.frontier.city.group.visible ? this.frontier.city.cameraWalls : undefined,
      groundHeightAt: getTerrainHeight,
      heldItem: heldStack ? heldStack.itemId : null,
      toolAnimProgress: animState.progress,
      toolAnimStyle: animState.style,
      lanternOn: this.lanternOn,
    });
    this.camFollowX = focusTargetX;
    this.camFollowZ = focusTargetZ;
    this.currentZoom = this.cameraController.overheadDistance;

    // 9. Throttled HUD updates (~15Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= (inActivity() ? 0.1 : 0.066)) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 16);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 32);
      return;
    }
    gl.flush();
    const startMs = performance.now();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED && performance.now() - startMs < 120) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 55);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private renderFrame(): void {
    if(this.activeModal==='cottage' && this.cottage){
      this.cottage.fit(this.camera.aspect);
      this.cottage.updateWindows(this.renderer,this.scene,this.player.root);
      const indoor=this.cottage.viewCamera(this.dayNight.getState().nightBlend);
      if(!this.cottage.shop && indoor instanceof THREE.PerspectiveCamera)
        this.ink.render(this.renderer,this.cottage.scene,indoor,this.settings.graphics.outlineStrength);
      else this.renderer.render(this.cottage.scene,indoor);
      return;
    }
    if(inActivity() && performance.now()-this.shadowFrameMs>=32){
      this.renderer.shadowMap.needsUpdate=true;
      this.shadowFrameMs=performance.now();
    }
    if(this.weather.field.group.visible)
      this.weather.field.view(this.camera,getTerrainHeight(this.mapFocus.x,this.mapFocus.z),this.renderer.domElement.height);
    this.ink.render(this.renderer,this.scene,this.camera,this.settings.graphics.outlineStrength);
    this.lastDrawCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;
    this.lastGeometries = this.renderer.info.memory.geometries;
    if(this.selectedBuildingId && this.input.pointerLocked) this.input.exitPointerLock();
    const target=this.selectionTarget();
    if(target) this.selectionOutline.render(this.renderer,this.camera,target,!!this.selectedBuildingId);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    if(document.hidden){this.lastTickMs=now;this.scheduleNextFrame();return}
    const rawDt = Math.max(0.0001, (now - this.lastTickMs) / 1000);
    if(inActivity() && this.mode!=='playing' && rawDt<0.032){
      this.scheduleNextFrame();
      return;
    }
    this.lastTickMs = now;

    const instFps = Math.min(240, 1 / rawDt);
    this.smoothedFps = this.smoothedFps * 0.9 + instFps * 0.1;

    const dt = Math.min(rawDt, CONFIG.input.maxDeltaSeconds);
    try {
      this.stepSimulation(dt,Math.min(rawDt,1));
      this.renderFrame();
    } catch (err) {
      console.error('[RanchGame] Frame update error:', err);
    } finally {
      this.scheduleNextFrame();
    }
  };

  private onResize = (): void => {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.renderFrame();
  };

  public dispose(): void {
    this.fade?.remove();
    this.fade=undefined;
    this.cottage?.dispose();
    this.birds.dispose();
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    window.removeEventListener('pagehide', this.onBeforeUnload);
    window.removeEventListener('click',this.audio.startFromClick,true);
    document.removeEventListener('visibilitychange',this.onActivityVisibility);
    setRanchSyncHandler(undefined);
    this.audio.updateAmbience(false, 0);
    this.audio.updateEngine(false, 0, 0, 0, false);
    this.input.detach();
    this.ink.dispose();
    this.selectionOutline.dispose();
    this.construction.dispose();
    this.trails.mesh.dispose();
    this.vehicleManager.dispose();
    this.particles.dispose();
    this.frontier.snow.geometry.dispose();this.frontier.leaves.geometry.dispose();
    this.weather.dispose();

    disposeUnsharedGeometries(this.scene);
    this.mats.geo.dispose();
    for (const d of this.mats.disposables) {
      d.dispose();
    }
    this.envRT?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

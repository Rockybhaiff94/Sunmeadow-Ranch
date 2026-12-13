import * as THREE from 'three';
import { CONFIG, type Collider, type ItemId } from './config';
import type { MaterialLibrary } from './materials';
import { buildItemMesh, ITEMS } from './items';
import { WORLD_CATALOG } from './catalog';
import type { InteractableManager } from './interactables';
import { disposeUnsharedGeometries, freezeStaticHierarchy } from './renderOpt';
import { buildCraftingTableModel, buildWorkbenchModel } from './buildMeshes';

export interface ResourceNode {
  id: string;
  kind: 'tree' | 'rock';
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  depleted: boolean;
  shakeTimer: number;
  root: THREE.Group;
  bodyGroup: THREE.Group;
}

export interface GroundItemEntity {
  id: string;
  itemId: ItemId;
  count: number;
  mesh: THREE.Group;
  innerMesh: THREE.Group;
  x: number;
  z: number;
  bobPhase: number;
  dropCooldown: number; // Prevents instant auto-pickup on the exact frame it was dropped
  popAnim: number; // > 0 plays a small pop-out scale animation before removal
  pickedUp: boolean;
}

export interface SpawnedWorldObject {
  instanceId: string;
  catalogId: string;
  displayName: string;
  mesh: THREE.Group;
  colliderId: string | null;
  interactableId: string | null;
  x: number;
  z: number;
  rotationY: number;
}

interface ChimneyPuff {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
}

/**
 * Sunmeadow Ranch World (Stage 3: Starter Homestead + Farming Props).
 * Preserves the Stage 2 circular island, weathered old farmhouse with crooked roof & chimney smoke,
 * instanced starter post-and-rope barrier, and WORLD_CATALOG spawner while adding:
 * - Stone Well & Small Pond (watering can refill points)
 * - Wooden Shipping Box & Storage Chest beside the farmhouse
 * - Seed Shop Crate & Sign along the front dirt path
 * - Purchasable Land Expansion sign showing the exact coin price
 * - Bobbing world pickup items with pop animations
 */
export class RanchWorld {
  public readonly group = new THREE.Group();
  public readonly spawnedGroup = new THREE.Group();
  public readonly groundItemsGroup = new THREE.Group();
  public readonly colliders: Collider[] = [];
  public readonly groundItems: GroundItemEntity[] = [];
  public readonly spawnedObjects: SpawnedWorldObject[] = [];

  // Key interactive ranch prop anchor positions
  public readonly wellPos = { x: 8.4, z: -3.5 };
  public readonly pondPos = { x: 11.4, z: 5.4 };
  public readonly shippingBoxPos = { x: 4.3, z: -5.9 };
  public readonly storageChestPos = { x: -4.4, z: -5.9 };
  public readonly seedShopPos = { x: 4.5, z: 1.6 };
  public readonly fuelPumpPos = { x: 8.6, z: -8.9 };
  public readonly dealerPos = { x: 4.8, z: 7.4 };
  public readonly garagePos = { x: -11.4, z: -9.8 };
  public readonly animalMarketPos = { x: -4.8, z: -1.4 };
  public readonly buildingSupplyPos = { x: -7.8, z: -4.8 };
  public readonly sawmillPos = { x: -10.8, z: -2.2 };
  public readonly stonecutterPos = { x: 8.6, z: 0.4 };
  public readonly resourceNodes: ResourceNode[] = [];

  private readonly mats: MaterialLibrary;
  private readonly starterBarrierGroup = new THREE.Group();
  private readonly garageGroup = new THREE.Group();
  private garageBuilt = false;
  private readonly chimneyPuffs: ChimneyPuff[] = [];
  private readonly chimneyOrigin = new THREE.Vector3(-1.85, 5.2, -9.25);

  private oceanMesh!: THREE.Mesh;
  private foamRingMesh!: THREE.Mesh;
  private pondWaterMesh!: THREE.Mesh;
  private worldTime = 0;
  private spawnCounter = 0;
  private groundItemCounter = 0;

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.group.name = 'ranch-world';
    this.spawnedGroup.name = 'spawned-catalog-objects';
    this.groundItemsGroup.name = 'ground-items';
    this.group.add(this.spawnedGroup, this.groundItemsGroup);

    this.buildIslandAndWater();
    this.buildGrassVariation();
    this.buildOuterIslandFence();
    this.buildStarterDirtPath();
    this.buildOldStarterFarmhouse(0, -8.2);
    this.buildChimneySmoke();
    this.buildFarmsteadUtilityProps();
    this.buildStage4VehicleProps();
    this.buildStage5AnimalMarketProp();
    this.buildStage6ConstructionStations();
    this.buildHarvestableResourceNodes();
    this.buildStarterEdgeScenery();
    this.buildStarterLockedBarrier();
  }

  private addShadowedMesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    cast = true,
    receive = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  }

  private buildIslandAndWater(): void {
    const r = CONFIG.world.islandRadius;
    const { geo } = this.mats;

    this.oceanMesh = new THREE.Mesh(
      geo.cylinder(CONFIG.world.waterRadius, CONFIG.world.waterRadius, 0.8, 40),
      this.mats.waterOcean
    );
    this.oceanMesh.position.y = -1.65;
    this.oceanMesh.receiveShadow = false;
    this.oceanMesh.castShadow = false;
    this.group.add(this.oceanMesh);

    this.foamRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(r + 0.6, r + 3.4, 48),
      this.mats.foamRing
    );
    this.foamRingMesh.rotation.x = -Math.PI / 2;
    this.foamRingMesh.position.y = -1.2;
    this.foamRingMesh.receiveShadow = false;
    this.foamRingMesh.castShadow = false;
    this.group.add(this.foamRingMesh);

    const staticTerrain = new THREE.Group();
    staticTerrain.name = 'static-terrain';

    const sandApron = new THREE.Mesh(
      geo.cylinder(r + 0.4, r + 3.2, 2.2, 40),
      this.mats.sandShore
    );
    sandApron.position.y = -1.35;
    sandApron.receiveShadow = false;
    staticTerrain.add(sandApron);

    const cliffBase = new THREE.Mesh(
      geo.cylinder(r + 2.6, r - 6, 4.5, 32),
      this.mats.cliffEarth
    );
    cliffBase.position.y = -4.2;
    staticTerrain.add(cliffBase);

    const islandTop = new THREE.Mesh(
      geo.cylinder(r, r + 0.8, 0.6, 48),
      this.mats.grassBase
    );
    islandTop.position.y = -0.3;
    islandTop.receiveShadow = true;
    staticTerrain.add(islandTop);

    freezeStaticHierarchy(staticTerrain);
    this.group.add(staticTerrain);
  }

  private buildGrassVariation(): void {
    const patchSpecs: [number, number, number, number, number][] = [
      [-8, 6, 7.5, 0, 0.3],
      [9, 4, 8.0, 1, 0.9],
      [-11, -11, 8.5, 2, 0.6],
      [12, -10, 7.2, 3, 1.4],
      [0, 15, 8.4, 1, 0.2],
      [-28, -14, 12, 2, 0.5],
      [30, -8, 11, 3, 1.1],
      [24, 24, 12, 0, 0.4],
      [-24, 26, 11.5, 1, 1.7],
      [4, -36, 12, 2, 0.3],
      [-34, 6, 10.5, 3, 1.2],
    ];

    const grassGroup = new THREE.Group();
    grassGroup.name = 'static-grass-variation';
    const patchGeo = this.mats.geo.cylinder(1, 1.06, 0.02, 9);
    for (const [px, pz, rad, matIdx, rot] of patchSpecs) {
      const patch = new THREE.Mesh(patchGeo, this.mats.grassPatches[matIdx]);
      patch.position.set(px, 0.008, pz);
      patch.scale.set(rad, 1, rad * 0.82);
      patch.rotation.y = rot;
      patch.receiveShadow = true;
      patch.castShadow = false;
      grassGroup.add(patch);
    }

    const tuftCount = 96;
    const tuftGeo = this.mats.geo.custom('grass-tuft', () => {
      const g = new THREE.ConeGeometry(0.13, 0.3, 4);
      g.translate(0, 0.15, 0);
      return g;
    });

    const tufts = new THREE.InstancedMesh(tuftGeo, this.mats.tuftInstanced, tuftCount);
    tufts.castShadow = false;
    tufts.receiveShadow = false;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = [0x58aa40, 0x489634, 0x6fbe4d, 0xffe066, 0xffffff];
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let placed = 0;
    let tries = 0;
    while (placed < tuftCount && tries < 600) {
      tries++;
      const angle = rand() * Math.PI * 2;
      const dist = 8 + rand() * 41;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      // Keep house, front path, starter 3x3 field, well, and pond clear
      if (Math.abs(x) < 6.0 && z > -13 && z < 11) continue;
      if (x > -11.5 && x < -3.0 && z > 0.2 && z < 8.8) continue;
      if (Math.hypot(x - this.pondPos.x, z - this.pondPos.z) < 4.2) continue;

      dummy.position.set(x, 0, z);
      dummy.rotation.y = rand() * Math.PI * 2;
      const s = 0.8 + rand() * 0.45;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      tufts.setMatrixAt(placed, dummy.matrix);
      tufts.setColorAt(placed, color.setHex(palette[Math.floor(rand() * palette.length)]));
      placed++;
    }
    tufts.count = placed;
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    tufts.computeBoundingSphere();
    grassGroup.add(tufts);

    freezeStaticHierarchy(grassGroup);
    this.group.add(grassGroup);
  }

  private buildOuterIslandFence(): void {
    const segments = 56;
    const rad = CONFIG.world.fullPlayableRadius + 0.8;
    const postGeo = this.mats.geo.box(0.26, 1.2, 0.26);
    const segLen = (2 * Math.PI * rad) / segments;
    const railGeo = this.mats.geo.box(0.11, 0.13, segLen + 0.08);

    const posts = new THREE.InstancedMesh(postGeo, this.mats.woodDark, segments);
    const rails = new THREE.InstancedMesh(railGeo, this.mats.woodMedium, segments);
    posts.castShadow = false;
    posts.receiveShadow = false;
    rails.castShadow = false;
    rails.receiveShadow = false;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < segments; i++) {
      const a1 = (i / segments) * Math.PI * 2;
      const a2 = ((i + 1) / segments) * Math.PI * 2;
      dummy.position.set(Math.cos(a1) * rad, 0.6, Math.sin(a1) * rad);
      dummy.rotation.set(0, -a1, 0);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);

      const mx = (Math.cos(a1) + Math.cos(a2)) * 0.5 * rad;
      const mz = (Math.sin(a1) + Math.sin(a2)) * 0.5 * rad;
      const railAngle = Math.atan2(Math.cos(a2) - Math.cos(a1), Math.sin(a2) - Math.sin(a1));
      dummy.position.set(mx, 0.88, mz);
      dummy.rotation.set(0, railAngle, 0);
      dummy.updateMatrix();
      rails.setMatrixAt(i, dummy.matrix);
    }

    posts.instanceMatrix.needsUpdate = true;
    rails.instanceMatrix.needsUpdate = true;
    posts.computeBoundingSphere();
    rails.computeBoundingSphere();
    posts.updateMatrix();
    posts.matrixAutoUpdate = false;
    rails.updateMatrix();
    rails.matrixAutoUpdate = false;
    this.group.add(posts, rails);
  }

  private buildStarterDirtPath(): void {
    const pathGroup = new THREE.Group();
    pathGroup.name = 'static-dirt-path';
    const { geo } = this.mats;
    const pathY = 0.015;
    const mainPath = new THREE.Mesh(geo.box(2.8, 0.02, 13.5), this.mats.dirtPath);
    mainPath.position.set(0, pathY, 3.2);
    mainPath.receiveShadow = true;
    pathGroup.add(mainPath);

    const yardPad = new THREE.Mesh(geo.cylinder(3.5, 3.7, 0.02, 16), this.mats.dirtPath);
    yardPad.position.set(0, pathY + 0.002, 2.5);
    yardPad.receiveShadow = true;
    pathGroup.add(yardPad);

    const endCap = new THREE.Mesh(geo.cylinder(1.4, 1.4, 0.02, 12), this.mats.dirtPath);
    endCap.position.set(0, pathY, 9.9);
    endCap.receiveShadow = true;
    pathGroup.add(endCap);

    // Short branch path leading east to the seed shop crate and well
    const eastPath = new THREE.Mesh(geo.box(5.6, 0.02, 2.1), this.mats.dirtPath);
    eastPath.position.set(3.6, pathY, 1.8);
    eastPath.receiveShadow = true;
    pathGroup.add(eastPath);

    freezeStaticHierarchy(pathGroup);
    this.group.add(pathGroup);
  }

  private buildOldStarterFarmhouse(x: number, z: number): void {
    const house = new THREE.Group();
    house.name = 'old-starter-farmhouse';
    house.position.set(x, 0, z);
    const { geo } = this.mats;

    const weatheredWall = this.mats.weatheredWall;
    const agedPlank = this.mats.agedPlank;
    const oldRoofMat = this.mats.oldRoof;

    this.addShadowedMesh(house, geo.box(6.0, 0.42, 4.9), this.mats.stoneDark, 0, 0.21, 0, false, true);
    this.addShadowedMesh(house, geo.box(5.6, 2.85, 4.5), weatheredWall, 0, 1.82, 0);
    const cornerBeamGeo = geo.box(0.24, 2.9, 0.24);
    for (const cx of [-2.78, 2.78]) {
      for (const cz of [-2.22, 2.22]) {
        this.addShadowedMesh(house, cornerBeamGeo, agedPlank, cx, 1.84, cz, false, true);
      }
    }
    const trimGeo = geo.box(5.72, 0.08, 4.62);
    for (const py of [0.95, 1.75, 2.55]) {
      this.addShadowedMesh(house, trimGeo, agedPlank, 0, py, 0, false, true);
    }

    const roofGroup = new THREE.Group();
    roofGroup.position.set(0, 3.22, 0);
    roofGroup.rotation.z = 0.042;
    roofGroup.rotation.y = -0.018;

    const gableGeo = geo.custom('starter-house-gable', () => {
      const gableShape = new THREE.Shape();
      gableShape.moveTo(-3.2, 0);
      gableShape.lineTo(3.2, 0);
      gableShape.lineTo(0, 2.15);
      gableShape.closePath();
      const g = new THREE.ExtrudeGeometry(gableShape, { depth: 4.5, bevelEnabled: false });
      g.translate(0, 0, -2.25);
      return g;
    });
    this.addShadowedMesh(roofGroup, gableGeo, weatheredWall, 0, 0, 0);

    const roofSlopeGeo = geo.box(4.05, 0.24, 5.55);
    const slopeL = this.addShadowedMesh(roofGroup, roofSlopeGeo, oldRoofMat, -1.65, 1.12, 0.12);
    slopeL.rotation.z = 0.6;
    const slopeR = this.addShadowedMesh(roofGroup, roofSlopeGeo, oldRoofMat, 1.65, 1.12, 0.12);
    slopeR.rotation.z = -0.6;
    this.addShadowedMesh(roofGroup, geo.box(0.32, 0.24, 5.65), this.mats.woodDark, 0, 2.28, 0.12, false, true);
    house.add(roofGroup);

    this.addShadowedMesh(house, geo.box(0.86, 2.45, 0.86), this.mats.stone, -1.85, 4.15, -1.05);
    this.addShadowedMesh(house, geo.box(1.02, 0.2, 1.02), this.mats.stoneDark, -1.85, 5.38, -1.05, false, true);
    this.chimneyOrigin.set(x - 1.85, 5.5, z - 1.05);

    this.addShadowedMesh(house, geo.box(4.6, 0.3, 1.7), this.mats.woodMedium, 0, 0.15, 3.05, false, true);
    this.addShadowedMesh(house, geo.box(1.9, 0.18, 0.62), this.mats.woodLight, 0, 0.09, 4.1, false, true);
    const porchPostGeo = geo.box(0.18, 2.18, 0.18);
    for (const px of [-2.05, -0.9, 0.9, 2.05]) {
      this.addShadowedMesh(house, porchPostGeo, this.mats.woodDark, px, 1.36, 3.72);
    }
    const porchRoof = this.addShadowedMesh(house, geo.box(4.95, 0.18, 2.05), oldRoofMat, 0, 2.52, 3.15);
    porchRoof.rotation.x = 0.22;
    porchRoof.rotation.z = -0.025;

    this.addShadowedMesh(house, geo.box(1.32, 2.18, 0.14), this.mats.woodDark, 0, 1.44, 2.28, false, true);
    this.addShadowedMesh(house, geo.box(1.06, 1.98, 0.18), agedPlank, 0, 1.38, 2.31, false, true);
    this.addShadowedMesh(house, geo.sphere(0.065, 6, 6), this.mats.tractorYellow, 0.34, 1.35, 2.43, false, false);

    const winFrameGeo = geo.box(1.02, 1.02, 0.12);
    const winPaneGeo = geo.box(0.76, 0.76, 0.16);
    const shutterGeo = geo.box(0.24, 0.96, 0.1);
    const addWindow = (wx: number, wy: number, wz: number, rotY = 0) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;
      this.addShadowedMesh(wg, winFrameGeo, this.mats.woodDark, 0, 0, 0, false, true);
      this.addShadowedMesh(wg, winPaneGeo, this.mats.windowGlow, 0, 0, 0.02, false, false);
      this.addShadowedMesh(wg, shutterGeo, agedPlank, -0.64, 0, 0.03, false, true);
      this.addShadowedMesh(wg, shutterGeo, agedPlank, 0.64, 0, 0.03, false, true);
      house.add(wg);
    };
    addWindow(-1.7, 1.72, 2.27, 0);
    addWindow(1.7, 1.72, 2.27, 0);
    addWindow(2.82, 1.72, 0, Math.PI / 2);

    freezeStaticHierarchy(house);
    this.group.add(house);

    this.colliders.push({
      kind: 'box',
      id: 'col-starter-house',
      x,
      z: z + 0.65,
      halfW: 3.15,
      halfD: 3.45,
    });
  }

  /**
   * Builds the 5 core Stage 3 farmstead props inside the starter 25m yard:
   * 1. Stone Water Well (refills watering can)
   * 2. Small Ranch Pond (refills watering can)
   * 3. Wooden Shipping Box (right of farmhouse — sells crops at 6:00 AM)
   * 4. Storage Chest (left of farmhouse — extra item storage)
   * 5. Seed Shop Crate & Sign (along the front path — buy crop seeds)
   */
  private buildFarmsteadUtilityProps(): void {
    const propsGroup = new THREE.Group();
    propsGroup.name = 'static-farmstead-props';
    const { geo } = this.mats;

    // 1. Stone Water Well
    const well = WORLD_CATALOG.well.build(this.mats);
    well.position.set(this.wellPos.x, 0, this.wellPos.z);
    propsGroup.add(well);
    this.colliders.push({
      kind: 'circle',
      id: 'col-starter-well',
      x: this.wellPos.x,
      z: this.wellPos.z,
      radius: 1.25,
    });

    // 2. Small Ranch Pond (recessed water disc + stone rim + lily pads)
    const pond = new THREE.Group();
    pond.position.set(this.pondPos.x, 0, this.pondPos.z);
    const pondBed = new THREE.Mesh(geo.cylinder(3.15, 3.35, 0.08, 16), this.mats.sandShore);
    pondBed.position.y = 0.02;
    pondBed.receiveShadow = true;
    pond.add(pondBed);

    this.pondWaterMesh = new THREE.Mesh(geo.cylinder(2.75, 2.75, 0.06, 16), this.mats.waterPond);
    this.pondWaterMesh.position.y = 0.055;
    this.pondWaterMesh.receiveShadow = true;
    pond.add(this.pondWaterMesh);

    const rimRockGeo = geo.dodecahedron(0.45, 0);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      const rk = this.addShadowedMesh(
        pond,
        rimRockGeo,
        i % 2 === 0 ? this.mats.stone : this.mats.stoneDark,
        Math.cos(a) * 2.95,
        0.18,
        Math.sin(a) * 2.95,
        true,
        true
      );
      rk.scale.set(1.2, 0.55, 1.0);
      rk.rotation.y = a;
    }
    const padGeo = geo.cylinder(0.36, 0.36, 0.03, 7);
    this.addShadowedMesh(pond, padGeo, this.mats.lilyPad, -0.9, 0.095, -0.5, false, false);
    this.addShadowedMesh(pond, padGeo, this.mats.lilyPad, 0.85, 0.095, 0.7, false, false);
    this.addShadowedMesh(pond, geo.cone(0.14, 0.16, 5), this.mats.blossomPink, 0.85, 0.16, 0.7, false, false);
    this.group.add(pond);
    this.colliders.push({
      kind: 'circle',
      id: 'col-starter-pond',
      x: this.pondPos.x,
      z: this.pondPos.z,
      radius: 2.55,
    });

    // 3. Wooden Shipping Box (next to farmhouse right side)
    const ship = new THREE.Group();
    ship.position.set(this.shippingBoxPos.x, 0, this.shippingBoxPos.z);
    this.addShadowedMesh(ship, geo.box(1.55, 0.92, 1.05), this.mats.woodMedium, 0, 0.46, 0);
    const lid = this.addShadowedMesh(ship, geo.box(1.66, 0.16, 1.15), this.mats.woodLight, 0, 0.98, 0);
    lid.rotation.x = -0.06;
    this.addShadowedMesh(ship, geo.box(1.62, 0.1, 0.08), this.mats.woodDark, 0, 0.22, 0.52, false, true);
    this.addShadowedMesh(ship, geo.box(1.62, 0.1, 0.08), this.mats.woodDark, 0, 0.72, 0.52, false, true);
    // Gold coin emblem on front
    const coinBadge = this.addShadowedMesh(
      ship,
      geo.cylinder(0.22, 0.22, 0.06, 10),
      this.mats.tractorYellow,
      0,
      0.48,
      0.55,
      false,
      false
    );
    coinBadge.rotation.x = Math.PI / 2;
    propsGroup.add(ship);
    this.colliders.push({
      kind: 'box',
      id: 'col-shipping-box',
      x: this.shippingBoxPos.x,
      z: this.shippingBoxPos.z,
      halfW: 0.92,
      halfD: 0.68,
    });

    // 4. Storage Chest (left of farmhouse porch)
    const chest = new THREE.Group();
    chest.position.set(this.storageChestPos.x, 0, this.storageChestPos.z);
    this.addShadowedMesh(chest, geo.box(1.38, 0.76, 0.88), this.mats.woodDark, 0, 0.38, 0);
    this.addShadowedMesh(chest, geo.box(1.42, 0.22, 0.92), this.mats.woodMedium, 0, 0.84, 0);
    // Iron bands & brass lock clasp
    for (const bx of [-0.46, 0.46]) {
      this.addShadowedMesh(chest, geo.box(0.1, 0.96, 0.94), this.mats.metalDark, bx, 0.48, 0, false, true);
    }
    this.addShadowedMesh(chest, geo.box(0.18, 0.22, 0.08), this.mats.tractorYellow, 0, 0.72, 0.47, false, false);
    propsGroup.add(chest);
    this.colliders.push({
      kind: 'box',
      id: 'col-storage-chest',
      x: this.storageChestPos.x,
      z: this.storageChestPos.z,
      halfW: 0.85,
      halfD: 0.6,
    });

    // 5. Seed Shop Crate & Awning Sign (along east side of front path)
    const shop = new THREE.Group();
    shop.position.set(this.seedShopPos.x, 0, this.seedShopPos.z);
    this.addShadowedMesh(shop, geo.box(1.9, 0.92, 1.05), this.mats.woodLight, 0, 0.46, 0);
    this.addShadowedMesh(shop, geo.box(2.02, 0.1, 1.18), this.mats.woodMedium, 0, 0.96, 0, false, true);
    // Corner posts + striped mini awning
    for (const px of [-0.9, 0.9]) {
      this.addShadowedMesh(shop, geo.box(0.11, 2.25, 0.11), this.mats.woodDark, px, 1.12, -0.42);
    }
    const awningColors = [this.mats.awningGreen, this.mats.awningWhite, this.mats.awningGreen, this.mats.awningWhite, this.mats.awningGreen];
    const stripeGeo = geo.box(0.42, 0.09, 1.38);
    for (let i = 0; i < awningColors.length; i++) {
      const st = this.addShadowedMesh(shop, stripeGeo, awningColors[i], -0.84 + i * 0.42, 2.24, 0.06);
      st.rotation.x = 0.24;
    }
    // Display seed sacks resting on top of the crate counter
    const sack1 = buildItemMesh('seed_wheat', this.mats);
    sack1.position.set(-0.48, 1.0, 0.05);
    sack1.scale.setScalar(0.85);
    const sack2 = buildItemMesh('seed_carrot', this.mats);
    sack2.position.set(0.0, 1.0, 0.05);
    sack2.scale.setScalar(0.85);
    const sack3 = buildItemMesh('seed_tomato', this.mats);
    sack3.position.set(0.48, 1.0, 0.05);
    sack3.scale.setScalar(0.85);
    shop.add(sack1, sack2, sack3);

    propsGroup.add(shop);
    this.colliders.push({
      kind: 'box',
      id: 'col-seed-shop',
      x: this.seedShopPos.x,
      z: this.seedShopPos.z,
      halfW: 1.1,
      halfD: 0.72,
    });

    freezeStaticHierarchy(propsGroup);
    this.group.add(propsGroup);
  }

  /**
   * Stage 4 props:
   * - Vintage red Fuel Pump station near the farmhouse
   * - Vehicle & Machinery Dealer stand along the front path
   * - Buildable open-front Vehicle Garage shed (unlocked/built via Dealer or dev console)
   */
  private buildStage4VehicleProps(): void {
    const vProps = new THREE.Group();
    vProps.name = 'static-vehicle-props';
    const { geo } = this.mats;

    // 1. Ranch Fuel Pump Station
    const pump = new THREE.Group();
    pump.position.set(this.fuelPumpPos.x, 0, this.fuelPumpPos.z);
    this.addShadowedMesh(pump, geo.box(2.3, 0.14, 1.8), this.mats.stone, 0, 0.07, 0, false, true);
    this.addShadowedMesh(pump, geo.box(0.84, 1.55, 0.58), this.mats.tractorRed, 0, 0.9, 0);
    this.addShadowedMesh(pump, geo.box(0.92, 0.18, 0.66), this.mats.barnTrim, 0, 1.72, 0, false, true);
    this.addShadowedMesh(pump, geo.box(0.56, 0.42, 0.08), this.mats.barnTrim, 0, 1.24, 0.3, false, false);
    this.addShadowedMesh(pump, geo.cylinder(0.22, 0.22, 0.12, 10), this.mats.tractorYellow, 0, 1.98, 0, false, false);
    // Hose nozzle on right side
    this.addShadowedMesh(pump, geo.box(0.14, 0.56, 0.12), this.mats.tireRubber, 0.48, 1.05, 0.05, false, false);
    this.addShadowedMesh(pump, geo.box(0.16, 0.12, 0.24), this.mats.metalSteel, 0.48, 1.32, 0.12, false, false);
    // Steel bollard guard posts
    for (const bx of [-0.92, 0.92]) {
      this.addShadowedMesh(pump, geo.cylinder(0.08, 0.09, 0.85, 6), this.mats.tractorYellow, bx, 0.48, 0.62);
    }
    vProps.add(pump);
    this.colliders.push({
      kind: 'box',
      id: 'col-fuel-pump',
      x: this.fuelPumpPos.x,
      z: this.fuelPumpPos.z,
      halfW: 1.0,
      halfD: 0.78,
    });

    // 2. Vehicle & Machinery Dealer Sign Stand
    const dealer = new THREE.Group();
    dealer.position.set(this.dealerPos.x, 0, this.dealerPos.z);
    this.addShadowedMesh(dealer, geo.box(2.6, 0.14, 1.5), this.mats.stone, 0, 0.07, 0, false, true);
    for (const px of [-1.05, 1.05]) {
      this.addShadowedMesh(dealer, geo.box(0.16, 2.35, 0.16), this.mats.woodDark, px, 1.2, -0.35);
    }
    this.addShadowedMesh(dealer, geo.box(2.45, 1.25, 0.16), this.mats.woodMedium, 0, 1.88, -0.35);
    const dealerTex = this.createSignTexture('VEHICLE DEALER', 'TRACTORS & GEAR', 'Press E to Browse', '#274c35', '#ffd059');
    const dealerFaceMat = new THREE.MeshStandardMaterial({
      ...(dealerTex ? { map: dealerTex } : { color: 0x274c35 }),
      roughness: 0.8,
    });
    this.mats.disposables.push(dealerFaceMat);
    const face = new THREE.Mesh(geo.custom('dealer-sign-face', () => new THREE.PlaneGeometry(2.26, 1.08)), dealerFaceMat);
    face.position.set(0, 1.88, -0.26);
    dealer.add(face);
    // Little roof overhang & display crate
    const canopy = this.addShadowedMesh(dealer, geo.box(2.75, 0.12, 0.95), this.mats.roofTerracotta, 0, 2.58, -0.18);
    canopy.rotation.x = 0.22;
    this.addShadowedMesh(dealer, geo.box(0.85, 0.56, 0.56), this.mats.tractorGreen, 0, 0.36, 0.25);
    this.addShadowedMesh(dealer, geo.cylinder(0.18, 0.18, 0.14, 8), this.mats.tractorYellow, -0.28, 0.24, 0.56, false, false).rotation.x = Math.PI / 2;
    this.addShadowedMesh(dealer, geo.cylinder(0.18, 0.18, 0.14, 8), this.mats.tractorYellow, 0.28, 0.24, 0.56, false, false).rotation.x = Math.PI / 2;
    vProps.add(dealer);
    this.colliders.push({
      kind: 'box',
      id: 'col-vehicle-dealer',
      x: this.dealerPos.x,
      z: this.dealerPos.z,
      halfW: 1.25,
      halfD: 0.72,
    });

    freezeStaticHierarchy(vProps);
    this.group.add(vProps);

    // 3. Buildable Drive-In Vehicle Garage Shed (hidden until built, open front at +Z!)
    this.garageGroup.name = 'ranch-vehicle-garage';
    this.garageGroup.position.set(this.garagePos.x, 0, this.garagePos.z);
    const shed = WORLD_CATALOG.garage.build(this.mats);
    this.garageGroup.add(shed);
    // Painted nameplate texture on garage header
    const garageTex = this.createSignTexture('RANCH GARAGE', 'VEHICLE BAY', 'Protected Parking', '#8c2d20', '#ffe7a0');
    const garageFaceMat = new THREE.MeshStandardMaterial({
      ...(garageTex ? { map: garageTex } : { color: 0x8c2d20 }),
      roughness: 0.75,
    });
    this.mats.disposables.push(garageFaceMat);
    const gSign = new THREE.Mesh(geo.custom('garage-sign-face', () => new THREE.PlaneGeometry(3.0, 0.54)), garageFaceMat);
    gSign.position.set(0, 3.85, 3.18);
    this.garageGroup.add(gSign);
    this.garageGroup.visible = false;
    freezeStaticHierarchy(this.garageGroup);
    this.group.add(this.garageGroup);
  }

  /**
   * Stage 5 prop:
   * - Animal Market Stall with blue/white striped awning, hay bale, egg basket, and painted sign.
   */
  private buildStage5AnimalMarketProp(): void {
    const stallGroup = new THREE.Group();
    stallGroup.name = 'static-animal-market';
    const { geo } = this.mats;

    const stall = new THREE.Group();
    stall.position.set(this.animalMarketPos.x, 0, this.animalMarketPos.z);

    // Stone base pad & wooden counter
    this.addShadowedMesh(stall, geo.box(2.7, 0.12, 1.45), this.mats.stone, 0, 0.06, 0, false, true);
    this.addShadowedMesh(stall, geo.box(2.4, 0.88, 1.0), this.mats.woodMedium, 0, 0.5, 0);
    this.addShadowedMesh(stall, geo.box(2.58, 0.11, 1.16), this.mats.woodLight, 0, 0.96, 0, false, true);

    // Posts + striped sky-blue & cream awning
    const awningBlue = this.mats.getFlatMaterial(0x2e6ba8, 0.8);
    for (const px of [-1.14, 1.14]) {
      this.addShadowedMesh(stall, geo.box(0.13, 2.35, 0.13), this.mats.woodDark, px, 1.2, -0.42);
      this.addShadowedMesh(stall, geo.box(0.13, 2.1, 0.13), this.mats.woodDark, px, 1.08, 0.44);
    }
    const stripeGeo = geo.box(0.46, 0.1, 1.48);
    for (let i = 0; i < 6; i++) {
      const mat = i % 2 === 0 ? awningBlue : this.mats.awningWhite;
      const st = this.addShadowedMesh(stall, stripeGeo, mat, -1.15 + i * 0.46, 2.34, 0.04);
      st.rotation.x = 0.22;
    }

    // Backboard with crisp painted ANIMAL MARKET sign
    this.addShadowedMesh(stall, geo.box(2.26, 0.96, 0.12), this.mats.woodDark, 0, 1.66, -0.44);
    const marketTex = this.createSignTexture('ANIMAL MARKET', 'LIVESTOCK & PENS', 'Press E to Browse', '#21456b', '#ffe074');
    const marketFaceMat = new THREE.MeshStandardMaterial({
      ...(marketTex ? { map: marketTex } : { color: 0x21456b }),
      roughness: 0.78,
    });
    this.mats.disposables.push(marketFaceMat);
    const signFace = new THREE.Mesh(
      geo.custom('animal-market-sign-face', () => new THREE.PlaneGeometry(2.1, 0.84)),
      marketFaceMat
    );
    signFace.position.set(0, 1.66, -0.37);
    stall.add(signFace);

    // Display props on counter: mini hay bundle + egg basket
    const hayProp = buildItemMesh('hay', this.mats);
    hayProp.position.set(-0.66, 1.04, 0.08);
    hayProp.scale.setScalar(0.8);
    const eggProp = buildItemMesh('egg_normal', this.mats);
    eggProp.position.set(0.55, 1.06, 0.08);
    eggProp.scale.setScalar(0.95);
    stall.add(hayProp, eggProp);

    stallGroup.add(stall);
    this.colliders.push({
      kind: 'box',
      id: 'col-animal-market',
      x: this.animalMarketPos.x,
      z: this.animalMarketPos.z,
      halfW: 1.38,
      halfD: 0.75,
    });

    freezeStaticHierarchy(stallGroup);
    this.group.add(stallGroup);
  }

  /**
   * Stage 6 stations:
   * - Temporary Building Supply Stall near the farmhouse (buy materials directly)
   * - Sawmill Workbench (craft Logs -> Planks & Roof Shingles)
   * - Stonecutter Bench (craft Stone & Sand -> Gravel, Bricks, Cement & Asphalt)
   */
  private buildStage6ConstructionStations(): void {
    const stationsGroup = new THREE.Group();
    stationsGroup.name = 'static-stage6-stations';
    const { geo } = this.mats;

    // 1. Building Supply Stall
    const stall = new THREE.Group();
    stall.position.set(this.buildingSupplyPos.x, 0, this.buildingSupplyPos.z);
    this.addShadowedMesh(stall, geo.box(2.7, 0.12, 1.45), this.mats.stone, 0, 0.06, 0, false, true);
    this.addShadowedMesh(stall, geo.box(2.4, 0.88, 1.0), this.mats.woodMedium, 0, 0.5, 0);
    this.addShadowedMesh(stall, geo.box(2.58, 0.11, 1.16), this.mats.woodLight, 0, 0.96, 0, false, true);

    const awningOrange = this.mats.getFlatMaterial(0xd97706, 0.78);
    for (const px of [-1.14, 1.14]) {
      this.addShadowedMesh(stall, geo.box(0.13, 2.35, 0.13), this.mats.woodDark, px, 1.2, -0.42);
      this.addShadowedMesh(stall, geo.box(0.13, 2.1, 0.13), this.mats.woodDark, px, 1.08, 0.44);
    }
    const stripeGeo = geo.box(0.46, 0.1, 1.48);
    for (let i = 0; i < 6; i++) {
      const mat = i % 2 === 0 ? awningOrange : this.mats.awningWhite;
      const st = this.addShadowedMesh(stall, stripeGeo, mat, -1.15 + i * 0.46, 2.34, 0.04);
      st.rotation.x = 0.22;
    }

    this.addShadowedMesh(stall, geo.box(2.26, 0.96, 0.12), this.mats.woodDark, 0, 1.66, -0.44);
    const supplyTex = this.createSignTexture('BUILDING SUPPLY', 'LUMBER & MASONRY', 'Press E to Buy', '#5c3416', '#fde047');
    const supplyFaceMat = new THREE.MeshStandardMaterial({
      ...(supplyTex ? { map: supplyTex } : { color: 0x5c3416 }),
      roughness: 0.78,
    });
    this.mats.disposables.push(supplyFaceMat);
    const signFace = new THREE.Mesh(
      geo.custom('building-supply-sign-face', () => new THREE.PlaneGeometry(2.1, 0.84)),
      supplyFaceMat
    );
    signFace.position.set(0, 1.66, -0.37);
    stall.add(signFace);

    const plankProp = buildItemMesh('wood_plank', this.mats);
    plankProp.position.set(-0.65, 1.05, 0.08);
    plankProp.scale.setScalar(0.85);
    const brickProp = buildItemMesh('brick', this.mats);
    brickProp.position.set(0.0, 1.05, 0.08);
    brickProp.scale.setScalar(0.85);
    const paintProp = buildItemMesh('paint', this.mats);
    paintProp.position.set(0.65, 1.05, 0.08);
    paintProp.scale.setScalar(0.85);
    stall.add(plankProp, brickProp, paintProp);

    stationsGroup.add(stall);
    this.colliders.push({
      kind: 'box',
      id: 'col-building-supply',
      x: this.buildingSupplyPos.x,
      z: this.buildingSupplyPos.z,
      halfW: 1.38,
      halfD: 0.76,
    });

    // 2. Sawmill Workbench
    const sawmill = buildWorkbenchModel(this.mats);
    sawmill.position.set(this.sawmillPos.x, 0, this.sawmillPos.z);
    sawmill.rotation.y = 0.3;
    stationsGroup.add(sawmill);
    this.colliders.push({
      kind: 'box',
      id: 'col-sawmill-bench',
      x: this.sawmillPos.x,
      z: this.sawmillPos.z,
      halfW: 1.32,
      halfD: 0.75,
    });

    // 3. Stonecutter Bench
    const stonecutter = buildCraftingTableModel(this.mats);
    stonecutter.position.set(this.stonecutterPos.x, 0, this.stonecutterPos.z);
    stonecutter.rotation.y = -0.25;
    stationsGroup.add(stonecutter);
    this.colliders.push({
      kind: 'box',
      id: 'col-stonecutter-bench',
      x: this.stonecutterPos.x,
      z: this.stonecutterPos.z,
      halfW: 1.28,
      halfD: 0.75,
    });

    freezeStaticHierarchy(stationsGroup);
    this.group.add(stationsGroup);
  }

  /**
   * Choppable small trees (Axe -> Logs) and mineable rocks (Pickaxe -> Stone & Gravel)
   * scattered inside the starter ranch perimeter that regrow each morning.
   */
  private buildHarvestableResourceNodes(): void {
    const { geo } = this.mats;
    const treeCoords: [number, number][] = [
      [-13.5, 4.2],
      [-14.2, 9.8],
      [-6.5, 13.8],
      [13.4, -2.5],
      [14.2, 11.4],
      [7.2, 14.5],
    ];
    const rockCoords: [number, number][] = [
      [-12.8, 12.6],
      [12.8, -7.2],
      [15.6, 2.2],
      [-2.5, 15.2],
      [10.2, 12.2],
    ];

    treeCoords.forEach(([x, z], idx) => {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      // Stump stays visible after chopping
      this.addShadowedMesh(root, geo.cylinder(0.22, 0.28, 0.38, 6), this.mats.bark, 0, 0.19, 0);
      const bodyGroup = new THREE.Group();
      this.addShadowedMesh(bodyGroup, geo.cylinder(0.18, 0.24, 1.45, 6), this.mats.bark, 0, 1.0, 0);
      this.addShadowedMesh(bodyGroup, geo.cone(1.05, 1.55, 7), this.mats.pineLeaves, 0, 2.05, 0);
      this.addShadowedMesh(bodyGroup, geo.cone(0.75, 1.25, 7), this.mats.oakLeaves, 0, 2.95, 0);
      root.add(bodyGroup);
      this.group.add(root);

      this.resourceNodes.push({
        id: `res-tree-${idx}`,
        kind: 'tree',
        x,
        z,
        hp: 3,
        maxHp: 3,
        depleted: false,
        shakeTimer: 0,
        root,
        bodyGroup,
      });
    });

    rockCoords.forEach(([x, z], idx) => {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      // Small pebble rubble stays visible when mined
      this.addShadowedMesh(root, geo.dodecahedron(0.32, 0), this.mats.stoneDark, -0.25, 0.14, 0.1, false, true);
      const bodyGroup = new THREE.Group();
      const main = this.addShadowedMesh(bodyGroup, geo.dodecahedron(0.68, 0), this.mats.stone, 0, 0.42, 0);
      main.scale.set(1.25, 0.85, 1.05);
      main.rotation.y = idx * 1.1;
      const side = this.addShadowedMesh(bodyGroup, geo.dodecahedron(0.42, 0), this.mats.stoneDark, 0.48, 0.28, 0.22);
      side.scale.set(1.1, 0.78, 1.0);
      root.add(bodyGroup);
      this.group.add(root);

      this.resourceNodes.push({
        id: `res-rock-${idx}`,
        kind: 'rock',
        x,
        z,
        hp: 3,
        maxHp: 3,
        depleted: false,
        shakeTimer: 0,
        root,
        bodyGroup,
      });
    });
  }

  public hitResourceNode(nodeId: string): {
    hit: boolean;
    depletedNow: boolean;
    node: ResourceNode | null;
  } {
    const node = this.resourceNodes.find((n) => n.id === nodeId);
    if (!node || node.depleted) return { hit: false, depletedNow: false, node: null };
    node.hp = Math.max(0, node.hp - 1);
    node.shakeTimer = 0.26;
    if (node.hp <= 0) {
      node.depleted = true;
      node.bodyGroup.visible = false;
      return { hit: true, depletedNow: true, node };
    }
    return { hit: true, depletedNow: false, node };
  }

  public regrowDailyResources(): void {
    for (const node of this.resourceNodes) {
      node.hp = node.maxHp;
      node.depleted = false;
      node.bodyGroup.visible = true;
      node.bodyGroup.rotation.set(0, 0, 0);
    }
  }

  public getActiveResourceColliders(): Collider[] {
    const out: Collider[] = [];
    for (const node of this.resourceNodes) {
      if (node.depleted) continue;
      out.push({
        kind: 'circle',
        id: `col-${node.id}`,
        x: node.x,
        z: node.z,
        radius: node.kind === 'tree' ? 0.58 : 0.72,
      });
    }
    return out;
  }

  private createSignTexture(
    title: string,
    middle: string,
    footer: string,
    bgHex: string,
    titleHex: string
  ): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = '#e8c474';
      ctx.lineWidth = 12;
      ctx.strokeRect(10, 10, 492, 236);
      ctx.fillStyle = titleHex;
      ctx.font = 'bold 42px Fredoka, Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, 256, 84);
      ctx.fillStyle = '#fff5e0';
      ctx.font = 'bold 34px Fredoka, Nunito, sans-serif';
      ctx.fillText(middle, 256, 146);
      ctx.fillStyle = '#d6f5c6';
      ctx.font = 'bold 26px Nunito, sans-serif';
      ctx.fillText(footer, 256, 204);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.mats.maxAnisotropy);
    this.mats.disposables.push(tex);
    return tex;
  }

  /** Shows/hides the drive-in garage and registers its 3 outer wall colliders (leaving the front bay open!). */
  public setGarageBuilt(built: boolean): void {
    if (this.garageBuilt === built) return;
    this.garageBuilt = built;
    this.garageGroup.visible = built;

    const wallIds = ['col-garage-back', 'col-garage-left', 'col-garage-right'];
    for (const id of wallIds) {
      const idx = this.colliders.findIndex((c) => c.id === id);
      if (idx !== -1) this.colliders.splice(idx, 1);
    }

    if (built) {
      const gx = this.garagePos.x;
      const gz = this.garagePos.z;
      this.colliders.push(
        { kind: 'box', id: 'col-garage-back', x: gx, z: gz - 2.95, halfW: 3.7, halfD: 0.25 },
        { kind: 'box', id: 'col-garage-left', x: gx - 3.62, z: gz, halfW: 0.25, halfD: 2.95 },
        { kind: 'box', id: 'col-garage-right', x: gx + 3.62, z: gz, halfW: 0.25, halfD: 2.95 }
      );
    }
  }

  public isGarageBuilt(): boolean {
    return this.garageBuilt;
  }

  /** Checks whether a vehicle center (x, z) is parked inside the open-front Garage bay. */
  public isInsideGarage(x: number, z: number): boolean {
    if (!this.garageBuilt) return false;
    return (
      Math.abs(x - this.garagePos.x) < 3.2 &&
      z > this.garagePos.z - 2.6 &&
      z < this.garagePos.z + 2.7
    );
  }

  private buildChimneySmoke(): void {
    const puffGeo = this.mats.geo.dodecahedron(0.32, 0);
    const puffCount = 6;
    for (let i = 0; i < puffCount; i++) {
      const mesh = new THREE.Mesh(puffGeo, this.mats.smokePuff);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      this.chimneyPuffs.push({
        mesh,
        age: (i / puffCount) * 3.6,
        life: 3.6,
        driftX: 0.35 + (i % 3) * 0.14,
        driftZ: -0.18 + (i % 2) * 0.22,
      });
    }
  }

  private buildStarterEdgeScenery(): void {
    const sceneryGroup = new THREE.Group();
    sceneryGroup.name = 'static-edge-scenery';
    const { geo } = this.mats;

    const pineSpecs: [number, number, number][] = [
      [-15.5, -14.5, 1.1],
      [-20.5, -3.5, 1.0],
      [15.5, -15.0, 1.15],
      [20.2, -2.5, 0.98],
      [-17.5, 12.5, 1.05],
      [16.8, 13.5, 1.12],
      [3.5, -19.5, 1.08],
    ];

    const oakSpecs: [number, number, number][] = [
      [-11.5, -17.5, 1.0],
      [18.6, 8.2, 1.05],
      [-19.0, 5.8, 0.96],
    ];

    const trunkGeo = geo.cylinder(0.26, 0.42, 1.85, 6);
    const pine1 = geo.cone(1.7, 2.25, 7);
    const pine2 = geo.cone(1.3, 1.95, 7);
    const pine3 = geo.cone(0.84, 1.55, 7);

    for (let i = 0; i < pineSpecs.length; i++) {
      const [tx, tz, sc] = pineSpecs[i];
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);
      this.addShadowedMesh(tree, trunkGeo, this.mats.bark, 0, 0.92, 0);
      this.addShadowedMesh(tree, pine1, this.mats.pineLeaves, 0, 2.35, 0);
      this.addShadowedMesh(tree, pine2, this.mats.pineLeaves, 0, 3.55, 0);
      this.addShadowedMesh(tree, pine3, this.mats.pineLeaves, 0, 4.65, 0, false, true);
      sceneryGroup.add(tree);
      this.colliders.push({ kind: 'circle', id: `col-edge-pine-${i}`, x: tx, z: tz, radius: 0.72 * sc });
    }

    const oakCrown = geo.dodecahedron(1.4, 0);
    const oakSub = geo.dodecahedron(0.95, 0);
    for (let i = 0; i < oakSpecs.length; i++) {
      const [tx, tz, sc] = oakSpecs[i];
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);
      this.addShadowedMesh(tree, trunkGeo, this.mats.bark, 0, 0.92, 0);
      this.addShadowedMesh(tree, oakCrown, this.mats.oakLeaves, 0, 2.8, 0);
      this.addShadowedMesh(tree, oakSub, this.mats.oakLeaves, 0.85, 2.5, 0.42, false, true);
      this.addShadowedMesh(tree, oakSub, this.mats.oakLeaves, -0.78, 2.6, -0.38, false, true);
      sceneryGroup.add(tree);
      this.colliders.push({ kind: 'circle', id: `col-edge-oak-${i}`, x: tx, z: tz, radius: 0.75 * sc });
    }

    const rockGeo = geo.dodecahedron(0.9, 0);
    const rockSpecs: [number, number, number][] = [
      [-12.5, 16.5, 1.1],
      [11.2, 17.8, 1.15],
      [14.5, -10.5, 1.0],
      [-18.8, -8.4, 1.1],
      [-4.2, -18.8, 0.95],
    ];
    for (let i = 0; i < rockSpecs.length; i++) {
      const [rx, rz, sc] = rockSpecs[i];
      const rk = this.addShadowedMesh(sceneryGroup, rockGeo, this.mats.stoneDark, rx, 0.44 * sc, rz);
      rk.scale.set(sc * 1.22, sc * 0.72, sc * 1.05);
      rk.rotation.y = i * 1.3;
      this.colliders.push({ kind: 'circle', id: `col-edge-rock-${i}`, x: rx, z: rz, radius: 0.95 * sc });
    }

    freezeStaticHierarchy(sceneryGroup);
    this.group.add(sceneryGroup);
  }

  private createExpansionSignTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#5c3c22';
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = '#e8c474';
      ctx.lineWidth = 12;
      ctx.strokeRect(10, 10, 492, 236);

      ctx.fillStyle = '#ffd059';
      ctx.font = 'bold 42px Fredoka, Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MEADOW ZONE', 256, 86);

      ctx.fillStyle = '#8ef08a';
      ctx.font = 'bold 40px Fredoka, Nunito, sans-serif';
      ctx.fillText(`${CONFIG.farming.landExpansionPrice} COINS`, 256, 148);

      ctx.fillStyle = '#fff5e0';
      ctx.font = 'bold 28px Nunito, sans-serif';
      ctx.fillText('Press E to Expand Land', 256, 206);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.mats.maxAnisotropy);
    this.mats.disposables.push(tex);
    return tex;
  }

  private buildStarterLockedBarrier(): void {
    this.starterBarrierGroup.name = 'starter-land-barrier';
    const r = CONFIG.world.starterPlayableRadius + 0.35;
    const segments = 32;
    const { geo } = this.mats;

    const postGeo = geo.cylinder(0.14, 0.17, 1.35, 6);
    const segLen = (2 * Math.PI * r) / segments;
    const ropeGeo = geo.cylinder(0.055, 0.055, segLen + 0.12, 6);

    const postsMesh = new THREE.InstancedMesh(postGeo, this.mats.woodDark, segments);
    postsMesh.castShadow = true;
    postsMesh.receiveShadow = true;

    const ropesMesh = new THREE.InstancedMesh(ropeGeo, this.mats.rope, segments * 2);
    ropesMesh.castShadow = false;
    ropesMesh.receiveShadow = false;

    const dummy = new THREE.Object3D();
    let ropeIdx = 0;

    for (let i = 0; i < segments; i++) {
      const a1 = (i / segments) * Math.PI * 2;
      const a2 = ((i + 1) / segments) * Math.PI * 2;
      const px = Math.cos(a1) * r;
      const pz = Math.sin(a1) * r;

      dummy.rotation.order = 'XYZ';
      dummy.position.set(px, 0.675, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postsMesh.setMatrixAt(i, dummy.matrix);

      const mx = (Math.cos(a1) + Math.cos(a2)) * 0.5 * r;
      const mz = (Math.sin(a1) + Math.sin(a2)) * 0.5 * r;
      const dirAngle = Math.atan2(Math.cos(a2) - Math.cos(a1), Math.sin(a2) - Math.sin(a1));

      dummy.rotation.order = 'YXZ';
      for (const ry of [0.95, 0.52]) {
        dummy.position.set(mx, ry, mz);
        dummy.rotation.set(Math.PI / 2, dirAngle, 0);
        dummy.updateMatrix();
        ropesMesh.setMatrixAt(ropeIdx++, dummy.matrix);
      }
    }

    postsMesh.instanceMatrix.needsUpdate = true;
    ropesMesh.instanceMatrix.needsUpdate = true;
    postsMesh.computeBoundingSphere();
    ropesMesh.computeBoundingSphere();
    this.starterBarrierGroup.add(postsMesh, ropesMesh);

    const signTex = this.createExpansionSignTexture();
    const signFaceMat = new THREE.MeshStandardMaterial({
      ...(signTex ? { map: signTex } : { color: 0x5c3c22 }),
      roughness: 0.82,
    });
    this.mats.disposables.push(signFaceMat);

    const signPostGeo = geo.box(0.22, 2.3, 0.22);
    const signBoardGeo = geo.box(3.1, 1.55, 0.16);
    const signFaceGeo = geo.custom('expansion-sign-face', () => new THREE.PlaneGeometry(2.92, 1.4));

    const buildSign = (sx: number, sz: number, rotY: number) => {
      const sign = new THREE.Group();
      sign.position.set(sx, 0, sz);
      sign.rotation.y = rotY;
      this.addShadowedMesh(sign, signPostGeo, this.mats.woodDark, -1.18, 1.15, 0);
      this.addShadowedMesh(sign, signPostGeo, this.mats.woodDark, 1.18, 1.15, 0);
      this.addShadowedMesh(sign, signBoardGeo, this.mats.woodMedium, 0, 1.85, 0);
      const face = new THREE.Mesh(signFaceGeo, signFaceMat);
      face.position.set(0, 1.85, 0.09);
      face.castShadow = false;
      face.receiveShadow = false;
      sign.add(face);
      this.starterBarrierGroup.add(sign);
    };

    buildSign(0, r - 0.55, Math.PI);
    buildSign(r - 0.55, 2.5, -Math.PI / 2);
    const nwAngle = -Math.PI * 0.66;
    const nwX = Math.cos(nwAngle) * (r - 0.55);
    const nwZ = Math.sin(nwAngle) * (r - 0.55);
    buildSign(nwX, nwZ, Math.atan2(-nwX, -nwZ));

    freezeStaticHierarchy(this.starterBarrierGroup);
    this.group.add(this.starterBarrierGroup);
  }

  public setStarterBarrierVisible(visible: boolean): void {
    this.starterBarrierGroup.visible = visible;
  }

  // --- Dynamic Bobbing World Item Drops ---

  public spawnGroundItem(
    itemId: ItemId,
    count: number,
    x: number,
    z: number,
    interactables: InteractableManager,
    onPickup: (entity: GroundItemEntity) => void,
    dropCooldown = 0
  ): GroundItemEntity {
    this.groundItemCounter += 1;
    const id = `world-item-${this.groundItemCounter}`;

    const root = new THREE.Group();
    root.position.set(x, 0, z);

    const innerMesh = buildItemMesh(itemId, this.mats);
    innerMesh.scale.setScalar(0.85);
    root.add(innerMesh);

    const sh = new THREE.Mesh(this.mats.geo.circle(0.42, 12), this.mats.contactShadow);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.036;
    sh.renderOrder = 2;
    sh.castShadow = false;
    sh.receiveShadow = false;
    root.add(sh);

    this.groundItemsGroup.add(root);

    const entity: GroundItemEntity = {
      id,
      itemId,
      count,
      mesh: root,
      innerMesh,
      x,
      z,
      bobPhase: Math.random() * Math.PI * 2,
      dropCooldown,
      popAnim: 0,
      pickedUp: false,
    };

    const def = ITEMS[itemId];
    interactables.register({
      id,
      type: 'item',
      x,
      y: 1.0,
      z,
      radius: CONFIG.player.interactReach,
      label: count > 1 ? `${def.name} x${count}` : def.name,
      actionHint: 'Click or walk close to pick up',
      priority: 2.2,
      enabled: true,
      onInteract: () => onPickup(entity),
    });

    this.groundItems.push(entity);
    return entity;
  }

  public markGroundItemPickedUp(entity: GroundItemEntity, interactables: InteractableManager): void {
    if (entity.pickedUp) return;
    entity.pickedUp = true;
    entity.popAnim = 0.22;
    interactables.unregister(entity.id);
  }

  public clearGroundItems(interactables: InteractableManager): void {
    for (const g of this.groundItems) {
      interactables.unregister(g.id);
      this.groundItemsGroup.remove(g.mesh);
      disposeUnsharedGeometries(g.mesh);
    }
    this.groundItems.length = 0;
  }

  public spawnFromCatalog(
    catalogId: string,
    position: { x: number; y?: number; z: number },
    rotationY: number,
    interactables: InteractableManager,
    onInteractObject: (obj: SpawnedWorldObject, category: string) => void
  ): SpawnedWorldObject | null {
    const entry = WORLD_CATALOG[catalogId];
    if (!entry) return null;

    this.spawnCounter += 1;
    const instanceId = `spawned-${catalogId}-${this.spawnCounter}`;
    const mesh = entry.build(this.mats);
    mesh.position.set(position.x, position.y ?? 0, position.z);
    mesh.rotation.y = rotationY;
    this.spawnedGroup.add(mesh);
    const bladesRef = mesh.userData.windmillBlades as THREE.Object3D | undefined;
    freezeStaticHierarchy(mesh, (obj) => Boolean(bladesRef && obj === bladesRef));

    let colliderId: string | null = null;
    if (entry.category !== 'crop') {
      colliderId = `col-${instanceId}`;
      if (entry.colliderType === 'circle') {
        const radius = Math.max(entry.size.width, entry.size.depth) * 0.48;
        this.colliders.push({
          kind: 'circle',
          id: colliderId,
          x: position.x,
          z: position.z,
          radius,
        });
      } else {
        this.colliders.push({
          kind: 'box',
          id: colliderId,
          x: position.x,
          z: position.z,
          halfW: entry.size.width * 0.5,
          halfD: entry.size.depth * 0.5,
          rotationY,
        });
      }
    }

    const interactableId = `int-${instanceId}`;
    const interactType =
      entry.category === 'vehicle'
        ? 'vehicle'
        : entry.category === 'animal'
          ? 'animal'
          : entry.category === 'crop'
            ? 'plot'
            : 'structure';
    const actionHint =
      entry.category === 'vehicle'
        ? 'Press F to drive'
        : entry.category === 'animal'
          ? 'Press E to pet'
          : `Press E · ${entry.displayName}`;

    const obj: SpawnedWorldObject = {
      instanceId,
      catalogId,
      displayName: entry.displayName,
      mesh,
      colliderId,
      interactableId,
      x: position.x,
      z: position.z,
      rotationY,
    };

    interactables.register({
      id: interactableId,
      type: interactType,
      x: position.x,
      y: Math.min(3.4, entry.size.height + 0.5),
      z: position.z,
      radius: Math.max(2.6, Math.max(entry.size.width, entry.size.depth) * 0.65 + 1.4),
      label: entry.displayName,
      actionHint,
      priority: entry.category === 'vehicle' ? 1.8 : 1.0,
      enabled: true,
      onInteract: () => onInteractObject(obj, entry.category),
    });

    this.spawnedObjects.push(obj);
    return obj;
  }

  public removeFromWorld(obj: SpawnedWorldObject, interactables: InteractableManager): boolean {
    const idx = this.spawnedObjects.indexOf(obj);
    if (idx === -1) return false;

    this.spawnedGroup.remove(obj.mesh);
    disposeUnsharedGeometries(obj.mesh);

    if (obj.colliderId) {
      const colIdx = this.colliders.findIndex((c) => c.id === obj.colliderId);
      if (colIdx !== -1) this.colliders.splice(colIdx, 1);
    }

    if (obj.interactableId) {
      interactables.unregister(obj.interactableId);
    }

    this.spawnedObjects.splice(idx, 1);
    return true;
  }

  public clearSpawnedObjects(interactables: InteractableManager): number {
    const count = this.spawnedObjects.length;
    while (this.spawnedObjects.length > 0) {
      this.removeFromWorld(this.spawnedObjects[this.spawnedObjects.length - 1], interactables);
    }
    return count;
  }

  public update(dt: number, lanternGlow: number): void {
    this.worldTime += dt;

    if (this.oceanMesh) {
      this.oceanMesh.position.y = -1.65 + Math.sin(this.worldTime * 1.1) * 0.08;
    }
    if (this.foamRingMesh) {
      const s = 1 + Math.sin(this.worldTime * 1.3) * 0.008;
      this.foamRingMesh.scale.set(s, s, 1);
    }
    if (this.pondWaterMesh) {
      this.pondWaterMesh.position.y = 0.055 + Math.sin(this.worldTime * 2.1) * 0.012;
    }

    this.mats.windowGlow.emissiveIntensity = 0.14 + lanternGlow * 1.45;

    for (let i = 0; i < this.chimneyPuffs.length; i++) {
      const p = this.chimneyPuffs[i];
      p.age = (p.age + dt) % p.life;
      const t = p.age / p.life;
      p.mesh.position.set(
        this.chimneyOrigin.x + p.driftX * t * 2.2 + Math.sin(this.worldTime * 1.5 + i) * 0.14,
        this.chimneyOrigin.y + t * 3.8,
        this.chimneyOrigin.z + p.driftZ * t * 1.8
      );
      const scale = (0.45 + t * 1.35) * Math.sin(Math.min(1, t * 1.1) * Math.PI);
      p.mesh.scale.setScalar(Math.max(0.05, scale));
      p.mesh.rotation.set(this.worldTime * 0.6 + i, this.worldTime * 0.4, 0);
    }

    for (const node of this.resourceNodes) {
      if (node.shakeTimer > 0) {
        node.shakeTimer = Math.max(0, node.shakeTimer - dt);
        const s = Math.sin(node.shakeTimer * 48) * 0.14 * (node.shakeTimer / 0.26);
        node.bodyGroup.rotation.z = s;
        if (node.shakeTimer <= 0.001) node.bodyGroup.rotation.z = 0;
      }
    }

    // Bobbing & pickup-pop animation on ground items
    for (let i = this.groundItems.length - 1; i >= 0; i--) {
      const g = this.groundItems[i];
      if (g.dropCooldown > 0) g.dropCooldown = Math.max(0, g.dropCooldown - dt);

      if (g.pickedUp) {
        g.popAnim -= dt;
        const t = Math.max(0, g.popAnim / 0.22);
        const s = 0.85 * (1 + (1 - t) * 0.6) * t;
        g.innerMesh.scale.setScalar(Math.max(0.01, s));
        g.innerMesh.position.y = (1 - t) * 0.9;
        if (g.popAnim <= 0) {
          this.groundItemsGroup.remove(g.mesh);
          disposeUnsharedGeometries(g.mesh);
          this.groundItems.splice(i, 1);
        }
      } else {
        g.bobPhase += dt * 2.8;
        g.innerMesh.position.y = 0.14 + Math.sin(g.bobPhase) * 0.08;
        g.innerMesh.rotation.y += dt * 1.3;
      }
    }

    for (let i = 0; i < this.spawnedObjects.length; i++) {
      const blades = this.spawnedObjects[i].mesh.userData.windmillBlades as THREE.Object3D | undefined;
      if (blades) {
        blades.rotation.z -= dt * 0.55;
      }
    }
  }
}

import { Placeable, type Pose } from './placeables';
import {creek,ranchWater} from './water';
import { HOUSE_SCALE } from './config';
import * as THREE from 'three';
import { CONFIG, type Collider, type ItemId } from './config';
import type { MaterialLibrary } from './materials';
import { buildItemMesh, ITEMS } from './items';
import { WORLD_CATALOG } from './catalog';
import type { InteractableManager } from './interactables';
import { disposeUnsharedGeometries, freezeStaticHierarchy } from './renderOpt';
import { buildCraftingTableModel, buildWorkbenchModel } from './buildMeshes';
import { PALETTE } from './storybookStyle';
import {
  CITY_ROAD_END_Z,
  CITY_ROAD_HALF_WIDTH,
  RANCH_GATE_Z,
  getBiomeAt,
  getCityRoadCenterX,
  getCityRoadYaw,
  getOrganicRanchRadius,
  getTerrainHeight,
} from './terrain';
import {
  AmbientWildlifeSystem,
  StorybookForestSystem,
  StorybookSkySystem,
  buildBeehiveProp,
  buildBerryBush,
  buildFernCluster,
  buildFirewoodStack,
  buildFlowerBush,
  buildHollowMossyLog,
  buildLampPostProp,
  buildMailboxProp,
  buildProduceCrateProp,
  buildScarecrowProp,
  buildStorybookTree,
  buildWashingLineProp,
  buildWateringCanProp,
  buildWheelbarrowProp,
  type BuiltStorybookTree,
  type StorybookTreeSpecies,
} from './natureAndLife';
import type { DayNightLighting } from './timeCycle';
import { NightLightPool } from './nightLighting';
import type { LandManager } from './landManager';
import { LandBoundaryVisuals } from './landVisuals';
import { ChunkedDigTerrain } from './digTerrain';
import { TreeChoppingSystem } from './forestry';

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

export interface ForestBorderTree {
  id: string;
  species: StorybookTreeSpecies;
  displayName: string;
  x: number;
  z: number;
  tree: BuiltStorybookTree;
}

export interface GroundItemEntity {
  id: string;
  itemId: ItemId;
  count: number;
  mesh: THREE.Group;
  innerMesh: THREE.Group;
  x: number;
  z: number;
  restY: number;
  fallSpeed: number;
  pickupStartY: number;
  dropCooldown: number;
  popAnim: number;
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
 * Sunmeadow Ranch World (Stage 7: Storybook Forest Valley, Entrance Gate & City Road).
 *
 * Replaces the old circular ocean island with a 4x larger rolling valley surrounded by
 * layered storybook forest and soft distant foothills/mountains. Features:
 * - Half-timbered golden thatched starter cottage with flower boxes, dormer, ivy, smoke & props
 * - Wooden Ranch Entrance Gate at the south edge (+Z) that swings smoothly open/closed with E
 * - Separate extensible curving dirt road heading south to the "To the city: coming soon" barrier
 * - Near-border forest trees built with separate trunk/canopy + hidden stump ready for Stage 8 chopping
 * - Pastel pond + gentle winding stream, orchard, flower meadow, and pooled ambient wildlife
 */
export class RanchWorld {
  public readonly group = new THREE.Group();
  public readonly spawnedGroup = new THREE.Group();
  public readonly groundItemsGroup = new THREE.Group();
  public readonly cityRoadGroup = new THREE.Group();
  public readonly colliders: Collider[] = [];
  readonly placeables = new Map<string,Placeable>();
  readonly cottageDoor = {x:0,z:-4};

  private register(item:Placeable){
    this.placeables.set(item.instanceId,item);
    return item;
  }

  applyPose(item:Placeable,pose:Pose,interactions:InteractableManager){
    item.apply(pose,this.colliders,interactions,this.nightLights);
    if(item.mesh===this.garageGroup && this.garageBuilt)this.setGarageBuilt(true,true);
  }

  restorePlacements(poses:Pose[],interactions:InteractableManager){
    const saved=new Map(poses.filter(p=>p && typeof p.instanceId==='string').map(p=>[p.instanceId,p]));
    for(const item of this.placeables.values()){
      this.applyPose(item,saved.get(item.instanceId)??item.initial,interactions);
    }
  }

  facingCottage(x:number,z:number,dx:number,dz:number){
    const yaw=this.placeables.get('starter:starter-house')!.rotationY;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const u=x-this.cottageDoor.x,v=z-this.cottageDoor.z;
    const forward=u*s+v*c;
    return Math.abs(u*c-v*s)<.94 && forward>=-.01 && forward<.74 && dx*s+dz*c<0;
  }
  public readonly groundItems: GroundItemEntity[] = [];
  public readonly spawnedObjects: SpawnedWorldObject[] = [];
  public readonly resourceNodes: ResourceNode[] = [];
  public readonly forestBorderTrees: ForestBorderTree[] = [];

  // Key interactive ranch prop anchor positions (preserved + new gate & road landmarks)
  public readonly wellPos = { x: 8.4, z: -3.5 };
  public readonly pondPos = { x: 16.5, z: 7.4 };
  public readonly shippingBoxPos = { x: 4.5, z: -5.9 };
  public readonly storageChestPos = { x: -4.6, z: -5.9 };
  public readonly seedShopPos = { x: 4.8, z: 1.6 };
  public readonly fuelPumpPos = { x: 9.2, z: -9.6 };
  public readonly dealerPos = { x: 5.2, z: 8.2 };
  public readonly garagePos = { x: -12.6, z: -10.8 };
  public readonly animalMarketPos = { x: -5.2, z: -1.4 };
  public readonly buildingSupplyPos = { x: -8.6, z: -5.2 };
  public readonly sawmillPos = { x: -12.0, z: -2.2 };
  public readonly stonecutterPos = { x: 9.2, z: 0.8 };
  public readonly gatePos = { x: 0, z: RANCH_GATE_Z };
  public readonly cityBarrierPos = { x: getCityRoadCenterX(CITY_ROAD_END_Z), z: CITY_ROAD_END_Z };

  public readonly skySystem: StorybookSkySystem;
  public readonly forestSystem: StorybookForestSystem;
  public readonly wildlifeSystem: AmbientWildlifeSystem;
  public readonly nightLights: NightLightPool;
  public readonly landVisuals: LandBoundaryVisuals;
  public readonly digTerrain: ChunkedDigTerrain;
  public readonly forestry: TreeChoppingSystem;

  private readonly mats: MaterialLibrary;
  private readonly starterBarrierGroup = new THREE.Group();
  private readonly garageGroup = new THREE.Group();
  private garageBuilt = false;
  private readonly chimneyPuffs: ChimneyPuff[] = [];
  private readonly chimneyOrigin = new THREE.Vector3(-1.95, 5.8, -9.25);

  // Entrance gate swing pivots & live state
  private gateLeftPivot!: THREE.Group;
  private gateRightPivot!: THREE.Group;
  private gateOpen = false;
  private gateSwingProgress = 0; // 0 = closed, 1 = wide open

  private pondWaterMesh!: THREE.Mesh;
  private tide={value:0};
  readonly pondRocks:THREE.Vector3[]=[];
  private splash={value:new THREE.Vector3(0,0,-100)};
  pondSplash(x:number,z:number){this.splash.value.set(x,z,this.tide.value)}
  private worldTime = 0;
  private spawnCounter = 0;
  private groundItemCounter = 0;
  private particlesEnabled = true;

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.group.name = 'ranch-world';
    this.spawnedGroup.name = 'spawned-catalog-objects';
    this.groundItemsGroup.name = 'ground-items';
    this.groundItemsGroup.userData.ignoreCameraCollision = true;
    this.cityRoadGroup.name = 'extensible-city-road';
    this.cityRoadGroup.userData.ignoreCameraCollision = true;
    this.group.add(this.spawnedGroup, this.groundItemsGroup, this.cityRoadGroup);

    this.skySystem = new StorybookSkySystem(mats);
    this.skySystem.group.userData.ignoreCameraCollision = true;
    this.group.add(this.skySystem.group);

    this.buildRollingStorybookTerrain();

    this.buildRanchEntranceGate();
    this.buildExtensibleCityRoad();
    this.buildStorybookThatchedCottage(0, -8.2);
    this.buildChimneySmoke();
    this.buildFarmsteadUtilityProps();
    this.buildStage4VehicleProps();
    this.buildStage5AnimalMarketProp();
    this.buildStage6ConstructionStations();
    this.buildHarvestableResourceNodes();

    this.forestSystem = new StorybookForestSystem(mats, this.pondPos);
    this.forestSystem.group.userData.ignoreCameraCollision = true;
    this.group.add(this.forestSystem.group);

    // Stage 8 unified choppable forestry (orchard + homestead + 40-unit timber belt)
    this.forestry = new TreeChoppingSystem();
    this.forestry.populateValleyTrees();
    this.group.add(this.forestry.group);

    // Stage 8 chunked terrain digging & pond creation
    this.digTerrain = new ChunkedDigTerrain();
    this.digTerrain.surface.attach(this.group.getObjectByName('storybook-valley-terrain') as THREE.Mesh<THREE.PlaneGeometry>);
    this.digTerrain.group.userData.ignoreCameraCollision = true;
    this.group.add(this.digTerrain.group);

    // Stage 8 visible 3x3 land boundaries & upgrade visuals
    this.landVisuals = new LandBoundaryVisuals();
    this.landVisuals.group.userData.ignoreCameraCollision = true;
    this.group.add(this.landVisuals.group);

    // Stage 8 pooled night point lights, glow halos & warm ground light pools
    this.nightLights = new NightLightPool();
    this.nightLights.group.userData.ignoreCameraCollision = true;
    this.group.add(this.nightLights.group);
    this.registerStaticNightLights();

    const extraBlossoms = this.buildRanchOrchardMeadowAndBorderForest();
    this.buildStarterLockedBarrier();
    this.starterBarrierGroup.visible = false;

    const blossomSpots = [
      ...extraBlossoms,
      ...this.forestry.getBlossomPositions().map((p) => ({ x: p.x, z: p.z })),
    ];
    const sheddingSpots = this.forestry
      .getSheddingTreePositions()
      .map((p) => ({ x: p.x, z: p.z }));

    this.wildlifeSystem = new AmbientWildlifeSystem(
      mats,
      this.pondPos,
      { x: 14.8, z: -13.6 },
      blossomSpots,
      sheddingSpots
    );
    this.wildlifeSystem.mesh.userData.ignoreCameraCollision = true;
    this.group.add(this.wildlifeSystem.mesh);
  }

  private registerStaticNightLights(): void {
    // Cozy cottage warm windows & porch lantern
    this.nightLights.registerStaticEmitter({
      id: 'cottage_porch',
      x: 0,
      y: 2.7,
      z: -5.2,
      color: 0xffc66e,
      intensity: 2.3,
      distance: 15,
      priority: 10,
      haloScale: 2.1,
      groundY: getTerrainHeight(0, -5.2),
      groundPoolRadius: 5.2,
    });
    this.nightLights.registerStaticEmitter({
      id: 'cottage_win_left',
      x: -2.4,
      y: 2.1,
      z: -5.6,
      color: 0xffd27c,
      intensity: 1.5,
      distance: 11,
      priority: 8,
      haloScale: 1.6,
      groundY: getTerrainHeight(-2.4, -5.6),
      groundPoolRadius: 3.4,
    });
    this.nightLights.registerStaticEmitter({
      id: 'cottage_win_right',
      x: 2.4,
      y: 2.1,
      z: -5.6,
      color: 0xffd27c,
      intensity: 1.5,
      distance: 11,
      priority: 8,
      haloScale: 1.6,
      groundY: getTerrainHeight(2.4, -5.6),
      groundPoolRadius: 3.4,
    });
    // Driveway lamp posts
    const driveLamps: Array<[string, number, number]> = [
      ['drive_lamp_1', -2.5, 14.5],
      ['drive_lamp_2', 2.5, 24.0],
      ['drive_lamp_3', -2.5, 33.5],
    ];
    for (const [id, lx, lz] of driveLamps) {
      const gy = getTerrainHeight(lx, lz);
      this.nightLights.registerStaticEmitter({
        id,
        x: lx,
        y: gy + 2.65,
        z: lz,
        color: 0xffcf77,
        intensity: 1.85,
        distance: 13,
        priority: 7,
        haloScale: 1.9,
        groundY: gy,
        groundPoolRadius: 4.2,
      });
    }
    // South Ranch Entrance Gate twin hanging lanterns
    for (const [id, gx] of [
      ['gate_lamp_left', -4.2],
      ['gate_lamp_right', 4.2],
    ] as const) {
      const gy = getTerrainHeight(gx, RANCH_GATE_Z);
      this.nightLights.registerStaticEmitter({
        id,
        x: gx,
        y: gy + 3.2,
        z: RANCH_GATE_Z,
        color: 0xffc666,
        intensity: 2.0,
        distance: 14,
        priority: 8,
        haloScale: 2.0,
        groundY: gy,
        groundPoolRadius: 4.5,
      });
    }
    // Farmstead workshop / market stall lanterns
    const shopY = getTerrainHeight(this.seedShopPos.x, this.seedShopPos.z + 0.8);
    this.nightLights.registerStaticEmitter({
      id: 'shop_lantern',
      x: this.seedShopPos.x,
      y: shopY + 2.3,
      z: this.seedShopPos.z + 0.8,
      color: 0xffd27a,
      intensity: 1.4,
      distance: 10,
      priority: 6,
      haloScale: 1.6,
      groundY: shopY,
      groundPoolRadius: 3.2,
    });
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

  /**
   * Builds the continuous 420x420m storybook valley terrain mesh with flat homestead clearing,
   * gentle outer meadows, lush forested foothills, and pastel alpine mountain silhouettes on the horizon.
   */
  private buildRollingStorybookTerrain(): void {
    const size = 256;
    const segs = 128;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    const cMeadow = new THREE.Color(PALETTE.meadowBase);
    const cMeadowWarm = new THREE.Color(PALETTE.meadowWarm);
    const cOrchard = new THREE.Color(PALETTE.orchardGrass);
    const cFlower = new THREE.Color(PALETTE.flowerMeadow);
    const cForest = new THREE.Color(PALETTE.forestFloor);
    const cSand = new THREE.Color(PALETTE.sandBank);
    const cMountain = new THREE.Color(PALETTE.mountainFar);
    const cSnow = new THREE.Color(PALETTE.mountainSnow);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const y = getTerrainHeight(vx, vz);
      pos.setY(i, y);

      const dist = Math.hypot(vx, vz);
      const biome = getBiomeAt(vx, vz);

      if (y > 22) {
        // Snow-dusted storybook mountain peaks
        const snowT = Math.min(1, (y - 22) / 14);
        col.copy(cMountain).lerp(cSnow, snowT * 0.72);
      } else if (dist > 135) {
        const mT = Math.min(1, (dist - 135) / 55);
        col.copy(cForest).lerp(cMountain, mT * 0.85);
      } else if (biome === 'pond_bank') {
        const bankT = Math.max(0, 1 - Math.hypot(vx - this.pondPos.x, vz - this.pondPos.z) / 8);
        col.copy(cMeadow).lerp(cSand, bankT * 0.52);
      } else if (biome === 'orchard') {
        col.copy(cOrchard);
      } else if (biome === 'flower_meadow') {
        col.copy(cFlower);
      } else if (biome === 'forest_floor') {
        const fT = Math.min(1, Math.max(0, (dist - 58) / 42));
        col.copy(cMeadow).lerp(cForest, fT);
      } else {
        const patch = Math.sin(vx * 0.09) * Math.cos(vz * 0.08) * 0.5 + 0.5;
        col.copy(cMeadow).lerp(cMeadowWarm, patch * 0.45);
      }

      // Blend broad sun-bleached patches into cooler pasture, without another texture.
      if (dist < 100 && biome !== 'pond_bank') {
        const patch = Math.sin(vx * 0.43 + vz * 0.18) * Math.cos(vz * 0.34 - vx * 0.14);
        col.multiplyScalar(1 + patch * 0.075);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(terrainGeo, this.mats.grassBase);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;
    terrainMesh.name = 'storybook-valley-terrain';
    terrainMesh.userData.ignoreCameraCollision = true;
    terrainMesh.matrixAutoUpdate = false;
    terrainMesh.updateMatrix();
    this.group.add(terrainMesh);
  }

  /**
   * Builds the landmark Wooden Ranch Entrance Gate at (0, 0, RANCH_GATE_Z):
   * - Cobblestone plinths & sturdy timber arch posts
   * - Painted "SUNMEADOW RANCH" wooden signboard across the overhead beam
   * - Twin glowing hanging lanterns on wrought-iron brackets
   * - Wide double wooden gates that swing open/closed smoothly on E (updating colliders live!)
   * - Welcoming yard details: wooden mailbox, milepost sign & wildflower planters
   */
  private buildRanchEntranceGate(): void {
    const gateGroup = new THREE.Group();
    gateGroup.name = 'ranch-entrance-gate';
    gateGroup.position.set(0, 0, RANCH_GATE_Z);
    const { geo } = this.mats;

    // Stone plinths + tall timber arch posts on both sides of the 6.2m wide drive
    for (const side of [-1, 1]) {
      const px = side * 3.35;
      const plinth = this.addShadowedMesh(gateGroup, geo.box(1.15, 0.72, 1.15), this.mats.stone, px, 0.36, 0);
      this.mats.attachOutline(plinth, PALETTE.stoneDeep, 0.022);
      const post = this.addShadowedMesh(gateGroup, geo.box(0.42, 4.35, 0.42), this.mats.woodDark, px, 2.55, 0);
      this.mats.attachOutline(post, PALETTE.woodDark, 0.02);
      this.addShadowedMesh(gateGroup, geo.box(0.58, 0.22, 0.58), this.mats.woodMedium, px, 4.8, 0);

      // Diagonal timber knee braces under arch beam
      const brace = this.addShadowedMesh(gateGroup, geo.box(0.18, 1.15, 0.18), this.mats.woodMedium, px - side * 0.45, 3.92, 0);
      brace.rotation.z = side * 0.72;

      // Twin hanging lanterns on front & ranch-side brackets
      const bracket = this.addShadowedMesh(gateGroup, geo.box(0.68, 0.08, 0.08), this.mats.metalDark, px - side * 0.32, 3.42, 0.28, false, false);
      bracket.rotation.y = side * 0.12;
      this.addShadowedMesh(gateGroup, geo.box(0.26, 0.06, 0.26), this.mats.metalDark, px - side * 0.56, 3.24, 0.28, false, false);
      this.addShadowedMesh(gateGroup, geo.box(0.22, 0.32, 0.22), this.mats.lanternGlow, px - side * 0.56, 3.04, 0.28, false, false);
      this.addShadowedMesh(gateGroup, geo.box(0.28, 0.05, 0.28), this.mats.metalDark, px - side * 0.56, 2.86, 0.28, false, false);

      for (const height of [0.42, 0.86]) {
        this.addShadowedMesh(gateGroup, geo.box(1.2, 0.1, 0.09), this.mats.woodLight,
          px + side * 0.6, height, 0, false, true);
      }
      // Flanking short picket fence wings connecting gate to the woodland border
      for (let w = 0; w < 4; w++) {
        const fx = px + side * (1.2 + w * 1.15);
        const fH = 1.15 + ((w * 37) % 10) * 0.025;
        this.addShadowedMesh(gateGroup, geo.box(0.16, fH, 0.16), this.mats.woodMedium, fx, fH * 0.5, 0);
        if (w < 3) {
          this.addShadowedMesh(gateGroup, geo.box(1.18, 0.1, 0.09), this.mats.woodLight, fx + side * 0.58, 0.86, 0, false, true);
          this.addShadowedMesh(gateGroup, geo.box(1.18, 0.1, 0.09), this.mats.woodLight, fx + side * 0.58, 0.42, 0, false, true);
        }
      }

      // Permanent post colliders
      this.colliders.push({
        kind: 'box',
        id: `col-ranch-gate-post-${side < 0 ? 'l' : 'r'}`,
        x: px + side * 2.04,
        z: RANCH_GATE_Z,
        halfW: 2.69,
        halfD: 0.65,
      });
    }

    // Overhead arch lintel & painted "SUNMEADOW RANCH" signboard (visible from both ranch & road)
    const beam = this.addShadowedMesh(gateGroup, geo.box(7.6, 0.34, 0.44), this.mats.woodDark, 0, 4.55, 0);
    this.mats.attachOutline(beam, PALETTE.woodDark, 0.022);
    const roofCap = this.addShadowedMesh(gateGroup, geo.box(8.1, 0.22, 0.92), this.mats.shingleRoof, 0, 4.86, 0);
    this.mats.attachOutline(roofCap, PALETTE.woodDark, 0.022);

    const signBoard = this.addShadowedMesh(gateGroup, geo.box(4.8, 1.02, 0.16), this.mats.woodMedium, 0, 4.02, 0);
    this.mats.attachOutline(signBoard, PALETTE.woodDark, 0.018);

    const ranchSignTex = this.createSignTexture(
      'SUNMEADOW RANCH',
      'EST. STORYBOOK VALLEY',
      'Press E to Open / Close Gate',
      '#f7eed8',
      '#5c361d',
      '#6b4428',
      '#4f7d3a'
    );
    const signFaceMat = new THREE.MeshBasicMaterial({
      ...(ranchSignTex ? { map: ranchSignTex } : { color: 0xf7eed8 }),
    });
    this.mats.disposables.push(signFaceMat);
    const signPlaneGeo = geo.custom('ranch-gate-sign-face', () => new THREE.PlaneGeometry(4.56, 0.88));
    const frontFace = new THREE.Mesh(signPlaneGeo, signFaceMat);
    frontFace.position.set(0, 4.02, 0.09);
    const backFace = new THREE.Mesh(signPlaneGeo, signFaceMat);
    backFace.position.set(0, 4.02, -0.09);
    backFace.rotation.y = Math.PI;
    gateGroup.add(frontFace, backFace);

    // Double swinging wooden gate leaves (pivots at x = -3.05 and +3.05)
    const buildLeaf = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 3.05, 0, 0);
      const dir = -side; // points toward center x = 0
      const leafW = 2.95;

      // Top & bottom horizontal rails + diagonal X brace
      this.addShadowedMesh(pivot, geo.box(leafW, 0.15, 0.1), this.mats.woodMedium, dir * leafW * 0.5, 1.48, 0);
      this.addShadowedMesh(pivot, geo.box(leafW, 0.15, 0.1), this.mats.woodMedium, dir * leafW * 0.5, 0.54, 0);
      const diag = this.addShadowedMesh(pivot, geo.box(2.9, 0.12, 0.09), this.mats.woodDark, dir * leafW * 0.5, 1.0, 0);
      diag.rotation.z = dir * 0.31;

      // Uneven hand-crafted vertical pickets
      for (let i = 0; i < 6; i++) {
        const px = dir * (0.28 + i * 0.48);
        const h = 1.45 + (i % 2) * 0.14;
        const p = this.addShadowedMesh(pivot, geo.box(0.18, h, 0.08), this.mats.woodLight, px, 0.24 + h * 0.5, 0);
        this.mats.attachOutline(p, PALETTE.woodDark, 0.014);
      }

      // Wrought iron hinge straps & center latch
      this.addShadowedMesh(pivot, geo.box(0.56, 0.1, 0.13), this.mats.metalDark, dir * 0.28, 1.48, 0, false, false);
      this.addShadowedMesh(pivot, geo.box(0.56, 0.1, 0.13), this.mats.metalDark, dir * 0.28, 0.54, 0, false, false);
      this.addShadowedMesh(pivot, geo.box(0.24, 0.14, 0.14), this.mats.metalDark, dir * (leafW - 0.12), 1.08, 0.05, false, false);
      return pivot;
    };

    this.gateLeftPivot = buildLeaf(-1);
    this.gateRightPivot = buildLeaf(1);
    gateGroup.add(this.gateLeftPivot, this.gateRightPivot);

    // Gate yard props: wooden mailbox + berry bushes + lamp post
    const mailbox = buildMailboxProp(this.mats);
    mailbox.position.set(4.9, 0, -2.2);
    mailbox.rotation.y = -0.35;
    gateGroup.add(mailbox);

    const bushL = buildFlowerBush(this.mats, false, 3);
    bushL.position.set(-4.6, 0, -1.6);
    const bushR = buildBerryBush(this.mats, 7);
    bushR.position.set(5.4, 0, -0.8);
    gateGroup.add(bushL, bushR);

    // Flower baskets hang against the posts, outside the drive and gate swing.
    for(const side of [-1,1]){
      const x=side*3.35;
      for(const z of [-.39,.39]){
        this.addShadowedMesh(gateGroup,geo.cylinder(.32,.22,.34,8),this.mats.woodMedium,x,1.19,z,false,true);
        this.addShadowedMesh(gateGroup,geo.cylinder(.33,.33,.055,8),this.mats.metalDark,x,1.32,z,false,true);
        for(let n=-1;n<=1;n++){
          this.addShadowedMesh(gateGroup,geo.dodecahedron(.16,0),this.mats.leafMid,x+n*.18,1.45,z,false,true);
          this.addShadowedMesh(gateGroup,geo.dodecahedron(.106,0),this.mats.getFlatMaterial(n?0xffb04a:0xf06a61),x+n*.18,1.61,z,false,true);
        }
      }
    }
    this.group.add(gateGroup);

    // Closed gate leaf collider (dynamically removed when gate opens!)
    this.syncGateLeafCollider();
  }

  private syncGateLeafCollider(): void {
    const idx = this.colliders.findIndex((c) => c.id === 'col-ranch-gate-leaves');
    if (this.gateOpen) {
      if (idx !== -1) this.colliders.splice(idx, 1);
    } else if (idx === -1) {
      this.colliders.push({
        kind: 'box',
        id: 'col-ranch-gate-leaves',
        x: 0,
        z: RANCH_GATE_Z,
        halfW: 3.0,
        halfD: 0.45,
      });
    }
  }

  public isRanchGateOpen(): boolean {
    return this.gateOpen;
  }

  public setRanchGateOpen(open: boolean): void {
    if (this.gateOpen === open) return;
    this.gateOpen = open;
    this.syncGateLeafCollider();
  }

  public toggleRanchGate(): boolean {
    this.setRanchGateOpen(!this.gateOpen);
    return this.gateOpen;
  }

  /**
   * Builds the separate, extensible curving dirt road running south from the Ranch Gate
   * through the shaded forest to the wooden road barrier & "To the city: coming soon" sign.
   */
  private buildExtensibleCityRoad(): void {
    const { geo } = this.mats;
    const steps = 22;
    const startZ = RANCH_GATE_Z + 0.25;
    const endZ = CITY_ROAD_END_Z;
    const dz = (endZ - startZ) / steps;

    for (let i = 0; i < steps; i++) {
      const zMid = startZ + (i + 0.5) * dz;
      const xMid = getCityRoadCenterX(zMid);
      const yaw = getCityRoadYaw(zMid);

      const seg = new THREE.Mesh(
        geo.box(CITY_ROAD_HALF_WIDTH * 2, 0.025, dz + 0.65),
        this.mats.dirtPath
      );
      seg.position.set(xMid, 0.022, zMid);
      seg.rotation.y = yaw;
      seg.receiveShadow = true;
      this.cityRoadGroup.add(seg);

      // Matching twin wheel ruts
      for (const offset of [-1.05, 1.05]) {
        const rut = new THREE.Mesh(geo.box(0.42, 0.02, dz + 0.5), this.mats.roadRut);
        rut.position.set(xMid + Math.cos(yaw) * offset, 0.028, zMid - Math.sin(yaw) * offset);
        rut.rotation.y = yaw;
        rut.receiveShadow = true;
        this.cityRoadGroup.add(rut);
      }

      // Roadside wooden mileposts & bushes every few segments
      if (i % 4 === 1) {
        const side = i % 8 === 1 ? -1 : 1;
        const px = xMid + Math.cos(yaw) * side * (CITY_ROAD_HALF_WIDTH + 1.25);
        const pz = zMid - Math.sin(yaw) * side * (CITY_ROAD_HALF_WIDTH + 1.25);
        const post = this.addShadowedMesh(this.cityRoadGroup, geo.box(0.18, 0.95, 0.18), this.mats.woodMedium, px, 0.47, pz);
        post.rotation.z = side * 0.04;
        const bush = i % 2 === 0 ? buildBerryBush(this.mats, i) : buildFlowerBush(this.mats, true, i);
        bush.position.set(px + side * 0.9, 0, pz + 0.6);
        this.cityRoadGroup.add(bush);
      }
    }

    freezeStaticHierarchy(this.cityRoadGroup);
  }

  /**
   * Builds the upgraded Storybook Half-Timbered Thatched Cottage (matching reference sheet!):
   * - Cobblestone foundation, warm cream plaster, exposed timber beams & corner braces
   * - Layered golden straw thatched roof with dormer window & soft moss accents
   * - Cobblestone chimney with gently drifting smoke puffs
   * - Round-topped wooden front door with iron hinges & woven doormat
   * - Shuttered windows with flower boxes & night glow, hanging porch lantern, climbing ivy
   * - Surrounding yard props: wheelbarrow with veggies, firewood stack, washing line, watering can
   */
  private buildStorybookThatchedCottage(x: number, z: number): void {
    const house = new THREE.Group();
    house.name = 'storybook-thatched-cottage';
    // Anchor the landing so the path and walk-in trigger stay aligned.
    const anchor = z + 4.2;
    house.scale.setScalar(HOUSE_SCALE);
    house.position.set(x, 0, anchor - 4.2 * HOUSE_SCALE);
    this.chimneyOrigin.set(-1.95,5.8,-1.05).multiplyScalar(HOUSE_SCALE).add(house.position);
    const { geo } = this.mats;

    // Cobblestone foundation
    const plinth = this.addShadowedMesh(house, geo.box(6.2, 0.56, 5.1), this.mats.stone, 0, 0.28, 0, false, true);
    this.mats.attachOutline(plinth, PALETTE.stoneDeep, 0.022);

    // Cream plaster cottage walls
    const walls = this.addShadowedMesh(house, geo.box(5.7, 2.85, 4.6), this.mats.houseWall, 0, 1.92, 0);
    this.mats.attachOutline(walls, PALETTE.woodDark, 0.024);

    // Half-timbered framing: corner posts, horizontal belt beams, and diagonal Tudor braces
    const cornerBeamGeo = geo.box(0.24, 2.95, 0.24);
    for (const cx of [-2.82, 0, 2.82]) {
      for (const cz of [-2.26, 2.26]) {
        if (cx === 0 && cz > 0) continue; // leave door clear
        this.addShadowedMesh(house, cornerBeamGeo, this.mats.woodDark, cx, 1.92, cz, false, true);
      }
    }
    this.addShadowedMesh(house, geo.box(5.88, 0.18, 4.78), this.mats.woodDark, 0, 0.62, 0, false, true);
    this.addShadowedMesh(house, geo.box(5.88, 0.18, 4.78), this.mats.woodDark, 0, 3.24, 0, false, true);
    // Diagonal timber braces on front wall
    for (const side of [-1, 1]) {
      const brace = this.addShadowedMesh(house, geo.box(0.14, 1.25, 0.14), this.mats.woodDark, side * 2.38, 2.68, 2.3, false, true);
      brace.rotation.z = side * 0.56;
    }

    // Layered Golden Thatched Roof with soft overhanging eaves & moss tufts
    const roofGroup = new THREE.Group();
    roofGroup.position.set(0, 3.3, 0);

    const gableGeo = geo.custom('cottage-gable', () => {
      const s = new THREE.Shape();
      s.moveTo(-3.1, 0);
      s.lineTo(3.1, 0);
      s.lineTo(0, 2.35);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 4.62, bevelEnabled: false });
      g.translate(0, 0, -2.31);
      return g;
    });
    this.addShadowedMesh(roofGroup, gableGeo, this.mats.houseWall, 0, 0, 0);

    // Thick cosy thatch slopes (double-layered for plush overhang matching reference!)
    const thatchSlopeGeo = geo.box(4.25, 0.44, 5.75);
    const slopeL = this.addShadowedMesh(roofGroup, thatchSlopeGeo, this.mats.thatchRoof, -1.68, 1.18, 0.12);
    slopeL.rotation.z = 0.62;
    this.mats.attachOutline(slopeL, PALETTE.woodDark, 0.026);
    const slopeR = this.addShadowedMesh(roofGroup, thatchSlopeGeo, this.mats.thatchRoof, 1.68, 1.18, 0.12);
    slopeR.rotation.z = -0.62;
    this.mats.attachOutline(slopeR, PALETTE.woodDark, 0.026);

    // Rounded thatched ridge cap
    const ridge = this.addShadowedMesh(roofGroup, geo.cylinder(0.32, 0.36, 5.85, 8), this.mats.thatchRoof, 0, 2.42, 0.12);
    ridge.rotation.x = Math.PI / 2;
    this.mats.attachOutline(ridge, PALETTE.woodDark, 0.022);

    // Cute front roof dormer window
    const dormer = new THREE.Group();
    dormer.position.set(0.15, 1.1, 1.82);
    this.addShadowedMesh(dormer, geo.box(1.15, 0.92, 0.9), this.mats.houseWall, 0, 0, 0);
    const dRoofL = this.addShadowedMesh(dormer, geo.box(0.85, 0.22, 1.15), this.mats.thatchRoof, -0.32, 0.58, 0.06);
    dRoofL.rotation.z = 0.52;
    const dRoofR = this.addShadowedMesh(dormer, geo.box(0.85, 0.22, 1.15), this.mats.thatchRoof, 0.32, 0.58, 0.06);
    dRoofR.rotation.z = -0.52;
    this.addShadowedMesh(dormer, geo.box(0.72, 0.64, 0.1), this.mats.woodDark, 0, 0.02, 0.44, false, false);
    this.addShadowedMesh(dormer, geo.box(0.56, 0.48, 0.12), this.mats.windowGlow, 0, 0.02, 0.46, false, false);
    roofGroup.add(dormer);

    // Soft green moss tufts on thatch roof
    for (const [mx, my, mz, ms] of [
      [-1.7, 1.65, 1.2, 0.45],
      [1.85, 1.4, -0.9, 0.4],
      [-0.85, 2.25, -1.4, 0.36],
    ] as [number, number, number, number][]) {
      const moss = this.addShadowedMesh(roofGroup, geo.dodecahedron(ms, 0), this.mats.mossGreen, mx, my, mz, false, true);
      moss.scale.set(1.4, 0.42, 1.2);
    }
    house.add(roofGroup);

    // Cobblestone chimney
    const chimney = this.addShadowedMesh(house, geo.box(0.95, 2.75, 0.95), this.mats.stone, -1.95, 4.35, -1.05);
    this.mats.attachOutline(chimney, PALETTE.stoneDeep, 0.022);
    this.addShadowedMesh(house, geo.box(1.16, 0.22, 1.16), this.mats.stoneDark, -1.95, 5.75, -1.05, false, true);
    this.chimneyOrigin.set(x - 1.95, 5.9, z - 1.05);

    // Front wooden porch, steps, hanging lantern & doormat
    this.addShadowedMesh(house, geo.box(4.8, 0.34, 1.75), this.mats.woodMedium, 0, 0.17, 3.12, false, true);
    this.addShadowedMesh(house, geo.box(2.05, 0.2, 0.68), this.mats.stone, 0, 0.1, 4.18, false, true);
    // Woven doormat
    this.addShadowedMesh(house, geo.box(1.22, 0.04, 0.66), this.mats.burlap, 0, 0.36, 3.02, false, true);

    const porchPostGeo = geo.box(0.18, 2.22, 0.18);
    for (const px of [-2.12, -0.96, 0.96, 2.12]) {
      this.addShadowedMesh(house, porchPostGeo, this.mats.woodDark, px, 1.44, 3.82);
    }
    const porchRoof = this.addShadowedMesh(house, geo.box(5.15, 0.28, 2.15), this.mats.thatchRoof, 0, 2.66, 3.22);
    porchRoof.rotation.x = 0.24;
    this.mats.attachOutline(porchRoof, PALETTE.woodDark, 0.02);

    // Hanging glowing porch lantern
    this.addShadowedMesh(house, geo.cylinder(0.025, 0.025, 0.34, 5), this.mats.metalDark, 0.85, 2.38, 3.65, false, false);
    this.addShadowedMesh(house, geo.box(0.2, 0.26, 0.2), this.mats.lanternGlow, 0.85, 2.12, 3.65, false, false);

    // Round-topped wooden front door with iron hinge straps & brass knob
    this.addShadowedMesh(house, geo.box(1.34, 2.12, 0.14), this.mats.woodDark, 0, 1.44, 2.32, false, true);
    this.addShadowedMesh(house, geo.box(1.08, 1.88, 0.18), this.mats.woodMedium, 0, 1.36, 2.35, false, true);
    const doorArch = this.addShadowedMesh(house, geo.cylinder(0.54, 0.54, 0.18, 10), this.mats.woodMedium, 0, 2.18, 2.35, false, true);
    doorArch.rotation.x = Math.PI / 2;
    this.addShadowedMesh(house, geo.box(0.52, 0.07, 0.22), this.mats.metalDark, -0.26, 1.72, 2.36, false, false);
    this.addShadowedMesh(house, geo.box(0.52, 0.07, 0.22), this.mats.metalDark, -0.26, 0.96, 2.36, false, false);
    this.addShadowedMesh(house, geo.sphere(0.068, 6, 6), this.mats.tractorYellow, 0.35, 1.34, 2.48, false, false);

    // Shuttered cottage windows with wooden flower boxes & blooming flowers
    const winFrameGeo = geo.box(1.06, 1.06, 0.12);
    const winPaneGeo = geo.box(0.8, 0.8, 0.16);
    const shutterGeo = geo.box(0.28, 1.02, 0.09);
    const addWindow = (wx: number, wy: number, wz: number, rotY = 0) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;
      this.addShadowedMesh(wg, winFrameGeo, this.mats.woodDark, 0, 0, 0, false, true);
      this.addShadowedMesh(wg, winPaneGeo, this.mats.windowGlow, 0, 0, 0.02, false, false);
      // Cross muntin bars
      this.addShadowedMesh(wg, geo.box(0.84, 0.06, 0.19), this.mats.woodDark, 0, 0, 0.02, false, false);
      this.addShadowedMesh(wg, geo.box(0.06, 0.84, 0.19), this.mats.woodDark, 0, 0, 0.02, false, false);
      // Sage green shutters
      this.addShadowedMesh(wg, shutterGeo, this.mats.shutterGreen, -0.68, 0, 0.04, false, true);
      this.addShadowedMesh(wg, shutterGeo, this.mats.shutterGreen, 0.68, 0, 0.04, false, true);
      // Flower box under window sill
      this.addShadowedMesh(wg, geo.box(1.12, 0.22, 0.32), this.mats.woodMedium, 0, -0.64, 0.14, false, true);
      this.addShadowedMesh(wg, geo.dodecahedron(0.14, 0), this.mats.leafBright, -0.32, -0.46, 0.18, false, false);
      this.addShadowedMesh(wg, geo.dodecahedron(0.14, 0), this.mats.leafSunlit, 0.28, -0.46, 0.18, false, false);
      this.addShadowedMesh(wg, geo.sphere(0.08, 5, 5), this.mats.blossomPink, -0.12, -0.42, 0.22, false, false);
      this.addShadowedMesh(wg, geo.sphere(0.08, 5, 5), this.mats.dandelionYellow, 0.16, -0.43, 0.22, false, false);
      house.add(wg);
    };
    addWindow(-1.78, 1.86, 2.31, 0);
    addWindow(1.78, 1.86, 2.31, 0);
    addWindow(2.86, 1.86, 0, Math.PI / 2);
    addWindow(-2.86, 1.86, 0, -Math.PI / 2);

    // Climbing ivy creeping up the cottage stone corners
    const ivySpots: [number, number, number][] = [
      [-2.88, 0.9, 1.75],
      [-2.88, 1.45, 1.55],
      [-2.88, 2.05, 1.8],
      [-2.86, 2.65, 1.4],
      [2.88, 0.95, 1.82],
      [2.88, 1.55, 1.6],
    ];
    for (const [ix, iy, iz] of ivySpots) {
      this.addShadowedMesh(house, geo.dodecahedron(0.24, 0), this.mats.leafMid, ix, iy, iz, false, false);
    }

    // Cozy storytelling yard props beside the cottage
    const firewood = buildFirewoodStack(this.mats);
    firewood.position.set(-3.45, 0, 0.6);
    firewood.rotation.y = Math.PI / 2;
    house.add(firewood);

    const wheelbarrow = buildWheelbarrowProp(this.mats);
    wheelbarrow.position.set(3.55, 0, 1.55);
    wheelbarrow.rotation.y = -0.55;
    house.add(wheelbarrow);

    const waterCan = buildWateringCanProp(this.mats);
    waterCan.position.set(-2.65, 0, 3.65);
    house.add(waterCan);

    const washLine = buildWashingLineProp(this.mats);
    washLine.position.set(-5.6, 0, -2.5);
    washLine.rotation.y = 0.28;
    house.add(washLine);

    const cottageCrate = buildProduceCrateProp(this.mats);
    cottageCrate.position.set(2.8, 0, 3.45);
    cottageCrate.rotation.y = 0.22;
    house.add(cottageCrate);

    // Cozy lamp post illuminating the front path
    const yardLamp = buildLampPostProp(this.mats);
    yardLamp.position.set(2.9, 0, 5.2);
    yardLamp.rotation.y = Math.PI;
    house.add(yardLamp);

    freezeStaticHierarchy(house);
    // Pivot on the collision footprint so the door and walls rotate together.
    const pivot=new THREE.Group();
    pivot.position.set(x,0,anchor-3.55*HOUSE_SCALE);
    house.position.sub(pivot.position);
    house.updateMatrix();
    pivot.add(house);
    this.group.add(pivot);
    const porchLamp:Collider={kind:'circle',id:'col-porch-lamp',x:x+2.9*HOUSE_SCALE,z:pivot.position.z+4.55*HOUSE_SCALE,radius:.35*HOUSE_SCALE};
    this.colliders.push(porchLamp);
    this.register(new Placeable('starter-house','Ranch house',pivot,6.4*HOUSE_SCALE,7.1*HOUSE_SCALE,8,this.cottageDoor))
      .link(porchLamp).link(this.chimneyOrigin).lights.push('cottage_porch','cottage_win_left','cottage_win_right');

    this.colliders.push({
      kind: 'box',
      id: 'col-starter-house',
      x,
      z: anchor - 3.55 * HOUSE_SCALE,
      halfW: 3.2 * HOUSE_SCALE,
      halfD: 3.55 * HOUSE_SCALE,
    });
  }

  private buildFarmsteadUtilityProps(): void {
    const propsGroup = new THREE.Group();
    propsGroup.name = 'static-farmstead-props';
    const { geo } = this.mats;

    // 1. Stone Water Well
    const well = WORLD_CATALOG.well.build(this.mats);
    well.position.set(this.wellPos.x, 0, this.wellPos.z);
    propsGroup.add(well);
    this.register(new Placeable('starter-well','Well',well,2.5,2.5,3,this.wellPos));
    this.colliders.push({
      kind: 'circle',
      id: 'col-starter-well',
      x: this.wellPos.x,
      z: this.wellPos.z,
      radius: 1.25,
    });

    // 2. Storybook Pastel Pond + Gentle Winding Stream with Foam, Mossy Stones, Reeds & Lily Pads
    const pond = new THREE.Group();
    pond.position.set(this.pondPos.x, 0, this.pondPos.z);
    const pondBed = new THREE.Mesh(geo.cylinder(4.2, 4.5, 0.08, 18), this.mats.sandShore);
    pondBed.position.y = 0.02;
    pondBed.receiveShadow = true;
    pond.add(pondBed);

    const pondMat=ranchWater(this.tide,'pond',this.splash),flow=ranchWater(this.tide,'river');
    this.mats.disposables.push(pondMat,flow);
    this.pondWaterMesh=new THREE.Mesh(geo.custom('pond-surface',()=>new THREE.CircleGeometry(3.75,40)),pondMat);
    this.pondWaterMesh.rotation.x=-Math.PI/2;
    this.pondWaterMesh.position.y=.098;
    this.pondWaterMesh.receiveShadow=true;
    pond.add(this.pondWaterMesh);
    const stream=new THREE.Mesh(geo.custom('creek-water',()=>creek(.94)),flow);
    const bank=new THREE.Mesh(geo.custom('creek-bank',()=>creek(1.23)),this.mats.sandShore);
    stream.rotation.x=bank.rotation.x=-Math.PI/2;
    stream.position.y=.081;bank.position.y=.045;
    stream.receiveShadow=true;
    pond.add(bank,stream);
    for(const [radius,height,material] of [[1.23,.045,this.mats.sandShore],[.94,.081,flow]] as const){
      const end=new THREE.Mesh(geo.custom('creek-end'+radius,()=>new THREE.CircleGeometry(radius,20,3*Math.PI/2,Math.PI)),material);
      end.rotation.x=-Math.PI/2;
      end.position.set(17.6,height,1.45*Math.sin(14*.265));
      pond.add(end);
    }

    // Mossy stones & stepping stones around pond rim
    const rimRockGeo = geo.dodecahedron(0.48, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.15;
      if (Math.abs(a) < 0.32) continue; // leave stream outlet clear
      const rk = this.addShadowedMesh(
        pond,
        rimRockGeo,
        i % 2 === 0 ? this.mats.stone : this.mats.stoneDark,
        Math.cos(a) * 3.95,
        0.2,
        Math.sin(a) * 3.95,
        true,
        true
      );
      rk.scale.set(1.25, 0.56, 1.05);
      rk.rotation.y = a;
      const rx=this.pondPos.x+rk.position.x,rz=this.pondPos.z+rk.position.z;
      const top=.2+.48*.56*(1+Math.sqrt(5))/2/Math.sqrt(3);
      this.pondRocks.push(new THREE.Vector3(rx,top+(i%3===0?.047:0),rz));
      this.colliders.push({kind:'circle',id:'pond-stone-'+i,x:rx,z:rz,radius:.55});
      if (i % 3 === 0) {
        const moss = this.addShadowedMesh(pond, geo.dodecahedron(0.24, 0), this.mats.mossGreen, Math.cos(a) * 3.92, 0.42, Math.sin(a) * 3.92, false, false);
        moss.scale.set(1.2, 0.35, 1.0);
      }
    }

    // Cattail reeds around shore
    for (let r = 0; r < 10; r++) {
      const ra = 1.2 + r * 0.48;
      const rx = Math.cos(ra) * 3.65;
      const rz = Math.sin(ra) * 3.65;
      this.addShadowedMesh(pond, geo.cylinder(0.025, 0.035, 0.95, 5), this.mats.leafMid, rx, 0.48, rz, false, false);
      if (r % 2 === 0) {
        this.addShadowedMesh(pond, geo.cylinder(0.055, 0.055, 0.24, 5), this.mats.woodDark, rx, 0.88, rz, false, false);
      }
    }

    // Lily pads + pink blossoms
    const padGeo = geo.cylinder(0.42, 0.42, 0.03, 8);
    this.addShadowedMesh(pond, padGeo, this.mats.lilyPad, -1.25, 0.1, -0.75, false, false);
    this.addShadowedMesh(pond, padGeo, this.mats.lilyPad, 1.1, 0.1, 0.95, false, false);
    this.addShadowedMesh(pond, padGeo, this.mats.lilyPad, -0.35, 0.1, 1.4, false, false);
    this.addShadowedMesh(pond, geo.cone(0.16, 0.18, 6), this.mats.blossomPink, 1.1, 0.18, 0.95, false, false);
    this.addShadowedMesh(pond, geo.cone(0.14, 0.16, 6), this.mats.daisyWhite, -1.25, 0.18, -0.75, false, false);

    // A small duck house perched inside the existing pond collision ring.
    const island=new THREE.Group();
    island.position.set(1.64,.16,1.68);
    island.rotation.y=-1.94;
    this.addShadowedMesh(island,geo.cylinder(1,1.08,.26,9),this.mats.woodMedium,0,.1,0);
    this.addShadowedMesh(island,geo.box(1.1,.87,1),this.mats.woodLight,0,.66,0);
    this.addShadowedMesh(island,geo.box(.52,.51,.04),this.mats.metalDark,0,.49,.514);
    this.addShadowedMesh(island,geo.cylinder(.26,.26,.04,12),this.mats.metalDark,0,.73,.514).rotation.x=Math.PI/2;
    for(const sign of [-1,1]){
      this.addShadowedMesh(island,geo.box(.87,.13,1.39),this.mats.getFlatMaterial(0x367271),sign*.348,1.18,0).rotation.z=-sign*.47;
      this.addShadowedMesh(island,geo.box(.1,.84,1.05),this.mats.woodDark,sign*.53,.65,0);
    }
    this.addShadowedMesh(island,geo.box(.84,.19,1),this.mats.woodLight,0,1.12,0);
    this.addShadowedMesh(island,geo.box(.61,.09,.89),this.mats.woodMedium,0,.12,1.19).rotation.x=.29;
    pond.add(island);
    this.group.add(pond);
    this.colliders.push({
      kind: 'circle',
      id: 'col-starter-pond',
      x: this.pondPos.x,
      z: this.pondPos.z,
      radius: 3.45,
    });

    // 3. Wooden Shipping Box
    const ship = new THREE.Group();
    ship.position.set(this.shippingBoxPos.x, 0, this.shippingBoxPos.z);
    const shipBody = this.addShadowedMesh(ship, geo.box(1.55, 0.92, 1.05), this.mats.woodMedium, 0, 0.46, 0);
    this.mats.attachOutline(shipBody, PALETTE.woodDark, 0.018);
    const lid = this.addShadowedMesh(ship, geo.box(1.66, 0.16, 1.15), this.mats.woodLight, 0, 0.98, 0);
    lid.rotation.x = -0.06;
    this.addShadowedMesh(ship, geo.box(1.62, 0.1, 0.08), this.mats.woodDark, 0, 0.22, 0.52, false, true);
    this.addShadowedMesh(ship, geo.box(1.62, 0.1, 0.08), this.mats.woodDark, 0, 0.72, 0.52, false, true);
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
    this.register(new Placeable('shipping-box','Shipping box',ship,1.84,1.36,2,this.shippingBoxPos));
    this.colliders.push({
      kind: 'box',
      id: 'col-shipping-box',
      x: this.shippingBoxPos.x,
      z: this.shippingBoxPos.z,
      halfW: 0.92,
      halfD: 0.68,
    });

    // 4. Storage Chest
    const chest = new THREE.Group();
    chest.position.set(this.storageChestPos.x, 0, this.storageChestPos.z);
    const chestBody = this.addShadowedMesh(chest, geo.box(1.38, 0.76, 0.88), this.mats.woodDark, 0, 0.38, 0);
    this.mats.attachOutline(chestBody, PALETTE.woodDark, 0.018);
    this.addShadowedMesh(chest, geo.box(1.42, 0.22, 0.92), this.mats.woodMedium, 0, 0.84, 0);
    for (const bx of [-0.46, 0.46]) {
      this.addShadowedMesh(chest, geo.box(0.1, 0.96, 0.94), this.mats.metalDark, bx, 0.48, 0, false, true);
    }
    this.addShadowedMesh(chest, geo.box(0.18, 0.22, 0.08), this.mats.tractorYellow, 0, 0.72, 0.47, false, false);
    propsGroup.add(chest);
    this.register(new Placeable('storage-chest','Storage chest',chest,1.7,1.2,1,this.storageChestPos));
    this.colliders.push({
      kind: 'box',
      id: 'col-storage-chest',
      x: this.storageChestPos.x,
      z: this.storageChestPos.z,
      halfW: 0.85,
      halfD: 0.6,
    });

    // 5. Seed Shop Crate & Awning
    const shop = new THREE.Group();
    shop.position.set(this.seedShopPos.x, 0, this.seedShopPos.z);
    const shopCounter = this.addShadowedMesh(shop, geo.box(1.9, 0.92, 1.05), this.mats.woodLight, 0, 0.46, 0);
    this.mats.attachOutline(shopCounter, PALETTE.woodDark, 0.018);
    this.addShadowedMesh(shop, geo.box(2.02, 0.1, 1.18), this.mats.woodMedium, 0, 0.96, 0, false, true);
    for (const px of [-0.9, 0.9]) {
      this.addShadowedMesh(shop, geo.box(0.11, 2.25, 0.11), this.mats.woodDark, px, 1.12, -0.42);
    }
    const awningColors = [this.mats.awningGreen, this.mats.awningWhite, this.mats.awningGreen, this.mats.awningWhite, this.mats.awningGreen];
    const stripeGeo = geo.box(0.42, 0.09, 1.38);
    for (let i = 0; i < awningColors.length; i++) {
      const st = this.addShadowedMesh(shop, stripeGeo, awningColors[i], -0.84 + i * 0.42, 2.24, 0.06);
      st.rotation.x = 0.24;
    }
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
    this.register(new Placeable('seed-shop','Seed shop',shop,2.2,1.44,3,this.seedShopPos)).lights.push('shop_lantern');
    this.colliders.push({
      kind: 'box',
      id: 'col-seed-shop',
      x: this.seedShopPos.x,
      z: this.seedShopPos.z,
      halfW: 1.1,
      halfD: 0.72,
    });

    // 6. Cheerful scarecrow guarding the starter 3x3 farm field
    const scarecrow = buildScarecrowProp(this.mats);
    scarecrow.position.set(-11.4, 0, 4.5);
    scarecrow.rotation.y = 0.45;
    propsGroup.add(scarecrow);
    this.register(new Placeable('garden-scarecrow','Scarecrow',scarecrow,1,.65,2));

    // 7. Storybook Beehive & Hollow Mossy Log in the meadow
    const beehive = buildBeehiveProp(this.mats);
    beehive.position.set(14.8, 0, -13.6);
    beehive.rotation.y = -0.45;
    propsGroup.add(beehive);
    this.register(new Placeable('beehive','Beehive',beehive,1.3,1.3,2));
    this.colliders.push({
      kind: 'circle',
      id: 'col-beehive',
      x: 14.8,
      z: -13.6,
      radius: 0.65,
    });

    const hollowLog = buildHollowMossyLog(this.mats);
    hollowLog.position.set(20.5, 0, -4.5);
    hollowLog.rotation.y = 0.35;
    propsGroup.add(hollowLog);
    this.register(new Placeable('hollow-log','Hollow log',hollowLog,2.5,1.1,1));
    this.colliders.push({
      kind: 'box',
      id: 'col-hollow-log',
      x: 20.5,
      z: -4.5,
      halfW: 1.25,
      halfD: 0.55,
      rotationY: 0.35,
    });

    // Cozy wooden garden bench overlooking the pond
    const bench = new THREE.Group();
    bench.position.set(11.6, 0, 9.5);
    bench.rotation.y = -0.65;
    this.addShadowedMesh(bench, geo.box(1.5, 0.1, 0.52), this.mats.woodLight, 0, 0.46, 0);
    this.addShadowedMesh(bench, geo.box(1.5, 0.42, 0.08), this.mats.woodMedium, 0, 0.78, -0.22);
    for (const bx of [-0.62, 0.62]) {
      this.addShadowedMesh(bench, geo.box(0.1, 0.46, 0.46), this.mats.woodDark, bx, 0.23, 0);
    }
    propsGroup.add(bench);
    this.register(new Placeable('garden-bench','Garden bench',bench,1.5,.65,1));

    freezeStaticHierarchy(propsGroup);
    this.group.add(propsGroup);
  }

  private buildStage4VehicleProps(): void {
    const vProps = new THREE.Group();
    vProps.name = 'static-vehicle-props';
    const { geo } = this.mats;

    // 1. Ranch Fuel Pump Station
    const pump = new THREE.Group();
    pump.position.set(this.fuelPumpPos.x, 0, this.fuelPumpPos.z);
    this.addShadowedMesh(pump, geo.box(2.3, 0.14, 1.8), this.mats.stone, 0, 0.07, 0, false, true);
    const pumpBody = this.addShadowedMesh(pump, geo.box(0.84, 1.55, 0.58), this.mats.tractorRed, 0, 0.9, 0);
    this.mats.attachOutline(pumpBody, PALETTE.barnRedDeep, 0.018);
    this.addShadowedMesh(pump, geo.box(0.92, 0.18, 0.66), this.mats.barnTrim, 0, 1.72, 0, false, true);
    this.addShadowedMesh(pump, geo.box(0.56, 0.42, 0.08), this.mats.barnTrim, 0, 1.24, 0.3, false, false);
    this.addShadowedMesh(pump, geo.cylinder(0.22, 0.22, 0.12, 10), this.mats.tractorYellow, 0, 1.98, 0, false, false);
    this.addShadowedMesh(pump, geo.box(0.14, 0.56, 0.12), this.mats.tireRubber, 0.48, 1.05, 0.05, false, false);
    this.addShadowedMesh(pump, geo.box(0.16, 0.12, 0.24), this.mats.metalSteel, 0.48, 1.32, 0.12, false, false);
    for (const bx of [-0.92, 0.92]) {
      this.addShadowedMesh(pump, geo.cylinder(0.08, 0.09, 0.85, 6), this.mats.tractorYellow, bx, 0.48, 0.62);
    }
    vProps.add(pump);
    this.register(new Placeable('fuel-pump','Fuel pump',pump,1.5,1.5,3,this.fuelPumpPos));
    this.colliders.push({
      kind: 'box',
      id: 'col-fuel-pump',
      x: this.fuelPumpPos.x,
      z: this.fuelPumpPos.z,
      halfW: 1.0,
      halfD: 0.78,
    });

    // 2. Vehicle & Machinery Dealer Stand
    const dealer = new THREE.Group();
    dealer.position.set(this.dealerPos.x, 0, this.dealerPos.z);
    this.addShadowedMesh(dealer, geo.box(2.6, 0.14, 1.5), this.mats.stone, 0, 0.07, 0, false, true);
    for (const px of [-1.05, 1.05]) {
      this.addShadowedMesh(dealer, geo.box(0.16, 2.35, 0.16), this.mats.woodDark, px, 1.2, -0.35);
    }
    this.addShadowedMesh(dealer, geo.box(2.45, 1.25, 0.16), this.mats.woodMedium, 0, 1.88, -0.35);
    const dealerTex = this.createSignTexture('VEHICLE DEALER', 'TRACTORS & GEAR', 'Press E to Browse', '#f7eed8', '#3c6e3b', '#5c361d', '#7b532f');
    const dealerFaceMat = new THREE.MeshBasicMaterial({
      ...(dealerTex ? { map: dealerTex } : { color: 0xf7eed8 }),
    });
    this.mats.disposables.push(dealerFaceMat);
    const face = new THREE.Mesh(geo.custom('dealer-sign-face', () => new THREE.PlaneGeometry(2.26, 1.08)), dealerFaceMat);
    face.position.set(0, 1.88, -0.26);
    dealer.add(face);
    const canopy = this.addShadowedMesh(dealer, geo.box(2.75, 0.14, 0.95), this.mats.roofTerracotta, 0, 2.58, -0.18);
    canopy.rotation.x = 0.22;
    this.addShadowedMesh(dealer, geo.box(0.85, 0.56, 0.56), this.mats.tractorGreen, 0, 0.36, 0.25);
    this.addShadowedMesh(dealer, geo.cylinder(0.18, 0.18, 0.14, 8), this.mats.tractorYellow, -0.28, 0.24, 0.56, false, false).rotation.x = Math.PI / 2;
    this.addShadowedMesh(dealer, geo.cylinder(0.18, 0.18, 0.14, 8), this.mats.tractorYellow, 0.28, 0.24, 0.56, false, false).rotation.x = Math.PI / 2;
    vProps.add(dealer);
    this.register(new Placeable('vehicle-dealer','Vehicle dealer',dealer,3,2,3,this.dealerPos));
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

    // 3. Drive-In Vehicle Garage
    this.garageGroup.name = 'ranch-vehicle-garage';
    this.garageGroup.position.set(this.garagePos.x, 0, this.garagePos.z);
    const shed = WORLD_CATALOG.garage.build(this.mats);
    this.garageGroup.add(shed);
    const garageTex = this.createSignTexture('RANCH GARAGE', 'VEHICLE BAY', 'Protected Parking', '#f7eed8', '#9c392d', '#5c361d', '#6b482e');
    const garageFaceMat = new THREE.MeshBasicMaterial({
      ...(garageTex ? { map: garageTex } : { color: 0xf7eed8 }),
    });
    this.mats.disposables.push(garageFaceMat);
    const gSign = new THREE.Mesh(geo.custom('garage-sign-face', () => new THREE.PlaneGeometry(3.0, 0.54)), garageFaceMat);
    gSign.position.set(0, 3.85, 3.18);
    this.garageGroup.add(gSign);
    this.garageGroup.visible = false;
    freezeStaticHierarchy(this.garageGroup);
    this.group.add(this.garageGroup);
    this.register(new Placeable('garage','Ranch garage',this.garageGroup,7.8,6.4,5,this.garagePos));
  }

  private buildStage5AnimalMarketProp(): void {
    const stallGroup = new THREE.Group();
    stallGroup.name = 'static-animal-market';
    const { geo } = this.mats;

    const stall = new THREE.Group();
    stall.position.set(this.animalMarketPos.x, 0, this.animalMarketPos.z);
    this.addShadowedMesh(stall, geo.box(2.7, 0.12, 1.45), this.mats.stone, 0, 0.06, 0, false, true);
    const cnt = this.addShadowedMesh(stall, geo.box(2.4, 0.88, 1.0), this.mats.woodMedium, 0, 0.5, 0);
    this.mats.attachOutline(cnt, PALETTE.woodDark, 0.018);
    this.addShadowedMesh(stall, geo.box(2.58, 0.11, 1.16), this.mats.woodLight, 0, 0.96, 0, false, true);

    for (const px of [-1.14, 1.14]) {
      this.addShadowedMesh(stall, geo.box(0.13, 2.35, 0.13), this.mats.woodDark, px, 1.2, -0.42);
      this.addShadowedMesh(stall, geo.box(0.13, 2.1, 0.13), this.mats.woodDark, px, 1.08, 0.44);
    }
    const stripeGeo = geo.box(0.46, 0.1, 1.48);
    for (let i = 0; i < 6; i++) {
      const mat = i % 2 === 0 ? this.mats.awningBlue : this.mats.awningWhite;
      const st = this.addShadowedMesh(stall, stripeGeo, mat, -1.15 + i * 0.46, 2.34, 0.04);
      st.rotation.x = 0.22;
    }

    this.addShadowedMesh(stall, geo.box(2.26, 0.96, 0.12), this.mats.woodDark, 0, 1.66, -0.44);
    const marketTex = this.createSignTexture('ANIMAL MARKET', 'LIVESTOCK & PENS', 'Press E to Browse', '#f7eed8', '#3e6288', '#5c361d', '#6b482e');
    const marketFaceMat = new THREE.MeshBasicMaterial({
      ...(marketTex ? { map: marketTex } : { color: 0xf7eed8 }),
    });
    this.mats.disposables.push(marketFaceMat);
    const signFace = new THREE.Mesh(
      geo.custom('animal-market-sign-face', () => new THREE.PlaneGeometry(2.1, 0.84)),
      marketFaceMat
    );
    signFace.position.set(0, 1.66, -0.37);
    stall.add(signFace);

    const hayProp = buildItemMesh('hay', this.mats);
    hayProp.position.set(-0.66, 1.04, 0.08);
    hayProp.scale.setScalar(0.8);
    const eggProp = buildItemMesh('egg_normal', this.mats);
    eggProp.position.set(0.55, 1.06, 0.08);
    eggProp.scale.setScalar(0.95);
    stall.add(hayProp, eggProp);

    stallGroup.add(stall);
    this.register(new Placeable('animal-market','Animal market',stall,3,2,3,this.animalMarketPos));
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

  private buildStage6ConstructionStations(): void {
    const stationsGroup = new THREE.Group();
    stationsGroup.name = 'static-stage6-stations';
    const { geo } = this.mats;

    // 1. Building Supply Stall
    const stall = new THREE.Group();
    stall.position.set(this.buildingSupplyPos.x, 0, this.buildingSupplyPos.z);
    this.addShadowedMesh(stall, geo.box(2.7, 0.12, 1.45), this.mats.stone, 0, 0.06, 0, false, true);
    const cnt = this.addShadowedMesh(stall, geo.box(2.4, 0.88, 1.0), this.mats.woodMedium, 0, 0.5, 0);
    this.mats.attachOutline(cnt, PALETTE.woodDark, 0.018);
    this.addShadowedMesh(stall, geo.box(2.58, 0.11, 1.16), this.mats.woodLight, 0, 0.96, 0, false, true);

    const awningTerracotta = this.mats.roofTerracotta;
    for (const px of [-1.14, 1.14]) {
      this.addShadowedMesh(stall, geo.box(0.13, 2.35, 0.13), this.mats.woodDark, px, 1.2, -0.42);
      this.addShadowedMesh(stall, geo.box(0.13, 2.1, 0.13), this.mats.woodDark, px, 1.08, 0.44);
    }
    const stripeGeo = geo.box(0.46, 0.1, 1.48);
    for (let i = 0; i < 6; i++) {
      const mat = i % 2 === 0 ? awningTerracotta : this.mats.awningWhite;
      const st = this.addShadowedMesh(stall, stripeGeo, mat, -1.15 + i * 0.46, 2.34, 0.04);
      st.rotation.x = 0.22;
    }

    this.addShadowedMesh(stall, geo.box(2.26, 0.96, 0.12), this.mats.woodDark, 0, 1.66, -0.44);
    const supplyTex = this.createSignTexture('BUILDING SUPPLY', 'LUMBER & MASONRY', 'Press E to Buy', '#f7eed8', '#9c4e24', '#5c361d', '#6b482e');
    const supplyFaceMat = new THREE.MeshBasicMaterial({
      ...(supplyTex ? { map: supplyTex } : { color: 0xf7eed8 }),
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

    stall.name = 'legacy-supply';
    stationsGroup.add(stall);
    this.register(new Placeable('building-supply','Building supply',stall,3,2,3,this.buildingSupplyPos));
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
    this.register(new Placeable('sawmill-bench','Sawmill workbench',sawmill,2.64,1.5,2,this.sawmillPos));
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
    this.register(new Placeable('stonecutter-bench','Stonecutter bench',stonecutter,2.64,1.5,2,this.stonecutterPos));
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

  private buildHarvestableResourceNodes(): void {
    const { geo } = this.mats;
    // Stage 8: All trees are unified into this.forestry (TreeChoppingSystem); rocks remain pickaxe nodes.
    const rockCoords: [number, number][] = [
      [-14.8, 15.6],
      [14.8, -8.8],
      [18.8, 1.4],
      [-5.2, 20.6],
      [12.4, 15.8],
    ];

    rockCoords.forEach(([x, z], idx) => {
      const root = new THREE.Group();
      root.position.set(x, 0, z);
      this.addShadowedMesh(root, geo.dodecahedron(0.32, 0), this.mats.stoneDark, -0.25, 0.14, 0.1, false, true);
      const bodyGroup = new THREE.Group();
      const main = this.addShadowedMesh(bodyGroup, geo.dodecahedron(0.68, 0), this.mats.stone, 0, 0.42, 0);
      main.scale.set(1.28, 0.82, 1.05);
      main.rotation.y = idx * 1.1;
      this.mats.attachOutline(main, PALETTE.stoneDeep, 0.02);
      const side = this.addShadowedMesh(bodyGroup, geo.dodecahedron(0.42, 0), this.mats.stoneDark, 0.48, 0.28, 0.22);
      side.scale.set(1.1, 0.78, 1.0);
      const moss = this.addShadowedMesh(bodyGroup, geo.dodecahedron(0.26, 0), this.mats.mossGreen, 0.05, 0.78, 0, false, false);
      moss.scale.set(1.3, 0.35, 1.1);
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

  /**
   * Populates the orchard (west-north), flower meadow (east), pond willow, saplings,
   * and the tidy uneven ring of near-border forest trees (left, right, back, and flanking the gate).
   * Each near-border tree is an individual object with separate stumpGroup + canopyGroup ready for Stage 8!
   */
  private buildRanchOrchardMeadowAndBorderForest(): { x: number; z: number }[] {
    const blossomSpots: { x: number; z: number }[] = [];
    const propGroup = new THREE.Group();
    propGroup.name = 'storybook-orchard-and-border';

    // Stage 8: Orchard & border trees are now managed by this.forestry (choppable entities with stumps).
    // Keep the charming berry bushes, flower bushes, ferns, and driveway lamp posts here!
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const baseR = getOrganicRanchRadius(angle, 38);
      const bx = Math.cos(angle) * baseR;
      const bz = 8 + Math.sin(angle) * baseR;
      if (bz > RANCH_GATE_Z - 7 && Math.abs(bx) < 10.5) continue;
      const bush =
        i % 3 === 0
          ? buildBerryBush(this.mats, i)
          : i % 3 === 1
            ? buildFlowerBush(this.mats, i % 2 === 0, i)
            : buildFernCluster(this.mats);
      bush.position.set(bx, getTerrainHeight(bx, bz), bz);
      bush.rotation.y = i * 0.9;
      propGroup.add(bush);
      this.register(new Placeable('border-'+i,'Garden plant',bush,1.2,1.2,1.6));
    }

    // Cozy lamp posts lining the drive toward the entrance gate
    let lampNumber=0;
    for (const [lx, lz, rot] of [
      [-3.1, 14.5, 0],
      [3.1, 24.0, Math.PI],
      [-3.1, 33.5, 0],
    ] as [number, number, number][]) {
      const lamp = buildLampPostProp(this.mats);
      lamp.position.set(lx, 0, lz);
      lamp.rotation.y = rot;
      propGroup.add(lamp);
      const key='drive_lamp_'+(++lampNumber);
      this.colliders.push({kind:'circle',id:'col-'+key,x:lx,z:lz,radius:.38});
      this.register(new Placeable(key,'Driveway lamp',lamp,.65,.65,4)).lights.push(key);
    }

    freezeStaticHierarchy(propGroup);
    this.group.add(propGroup);
    return blossomSpots;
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
    titleHex: string,
    middleHex = '#5c3a21',
    footerHex = '#567844'
  ): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = '#6b482e';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, 492, 236);
      ctx.strokeStyle = '#c9a675';
      ctx.lineWidth = 3;
      ctx.strokeRect(22, 22, 468, 212);

      ctx.fillStyle = titleHex;
      ctx.font = 'bold 42px Fraunces, Fredoka, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, 256, 86);
      ctx.fillStyle = middleHex;
      ctx.font = 'bold 32px Fredoka, Nunito, sans-serif';
      ctx.fillText(middle, 256, 146);
      ctx.fillStyle = footerHex;
      ctx.font = 'bold 25px Nunito, sans-serif';
      ctx.fillText(footer, 256, 204);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.mats.maxAnisotropy);
    this.mats.disposables.push(tex);
    return tex;
  }

  public rebuildLandBoundaries(land: LandManager, level: number): void {
    // Replace only the previous plot fences. All collision consumers share this list.
    const previous = new Set(this.landVisuals.colliders);
    for (let i = this.colliders.length - 1; i >= 0; i--) {
      if (previous.has(this.colliders[i])) this.colliders.splice(i, 1);
    }
    this.landVisuals.rebuild(land, level);
    this.colliders.push(...this.landVisuals.colliders);
  }

  public setGarageBuilt(built: boolean, refresh=false): void {
    if (!refresh && this.garageBuilt === built) return;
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
      const rotationY=this.garageGroup.rotation.y;
      const offset=(dx:number,dz:number)=>({rotationY,x:gx+dx*Math.cos(rotationY)+dz*Math.sin(rotationY),z:gz-dx*Math.sin(rotationY)+dz*Math.cos(rotationY)});
      this.colliders.push(
        { kind: 'box', id: 'col-garage-back', ...offset(0,-2.95), halfW: 3.7, halfD: 0.25 },
        { kind: 'box', id: 'col-garage-left', ...offset(-3.62,0), halfW: 0.25, halfD: 2.95 },
        { kind: 'box', id: 'col-garage-right', ...offset(3.62,0), halfW: 0.25, halfD: 2.95 }
      );
    }
  }

  public isGarageBuilt(): boolean {
    return this.garageBuilt;
  }

  public isInsideGarage(x: number, z: number): boolean {
    if (!this.garageBuilt) return false;
    const local=this.garageGroup.worldToLocal(new THREE.Vector3(x,0,z));
    return Math.abs(local.x)<3.2 && local.z> -2.6 && local.z<2.7;
  }

  private buildChimneySmoke(): void {
    const puffGeo = this.mats.geo.dodecahedron(0.34, 1);
    const puffCount = 6;
    for (let i = 0; i < puffCount; i++) {
      const mesh = new THREE.Mesh(puffGeo, this.mats.smokePuff);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      this.chimneyPuffs.push({
        mesh,
        age: (i / puffCount) * 3.8,
        life: 3.8,
        driftX: 0.35 + (i % 3) * 0.14,
        driftZ: -0.18 + (i % 2) * 0.22,
      });
    }
  }

  /**
   * Builds charming wooden expansion signposts along the eastern & northwestern meadow edges
   * (leaving the southern Entrance Gate open and natural, no harsh ring barrier!).
   */
  private buildStarterLockedBarrier(): void {
    this.starterBarrierGroup.name = 'starter-land-barrier';
    const { geo } = this.mats;

    const signTex = this.createSignTexture(
      'MEADOW EXPANSION',
      `${CONFIG.farming.landExpansionPrice} COINS`,
      'Press E to Expand Ranch',
      '#f7eed8',
      '#5c361d',
      '#4f7d3a',
      '#7a5230'
    );
    const signFaceMat = new THREE.MeshBasicMaterial({
      ...(signTex ? { map: signTex } : { color: 0xf7eed8 }),
    });
    this.mats.disposables.push(signFaceMat);

    const signPostGeo = geo.box(0.22, 2.3, 0.22);
    const signBoardGeo = geo.box(3.1, 1.55, 0.16);
    const signFaceGeo = geo.custom('expansion-sign-face', () => new THREE.PlaneGeometry(2.92, 1.4));

    const buildSign = (sx: number, sz: number, rotY: number) => {
      const sign = new THREE.Group();
      sign.position.set(sx, getTerrainHeight(sx, sz), sz);
      sign.rotation.y = rotY;
      this.addShadowedMesh(sign, signPostGeo, this.mats.woodDark, -1.18, 1.15, 0);
      this.addShadowedMesh(sign, signPostGeo, this.mats.woodDark, 1.18, 1.15, 0);
      this.addShadowedMesh(sign, signBoardGeo, this.mats.woodMedium, 0, 1.85, 0);
      const face = new THREE.Mesh(signFaceGeo, signFaceMat);
      face.position.set(0, 1.85, 0.09);
      sign.add(face);
      this.starterBarrierGroup.add(sign);
    };

    const r = CONFIG.world.starterPlayableRadius - 3.0;
    buildSign(r, 2.5, -Math.PI / 2);
    const nwAngle = -Math.PI * 0.66;
    const nwX = Math.cos(nwAngle) * r;
    const nwZ = Math.sin(nwAngle) * r;
    buildSign(nwX, nwZ, Math.atan2(-nwX, -nwZ));

    freezeStaticHierarchy(this.starterBarrierGroup);
    this.group.add(this.starterBarrierGroup);
  }

  public setStarterBarrierVisible(visible: boolean): void {
    this.starterBarrierGroup.visible = visible;
  }

  public setGrassDensity(density: number): void {
    this.forestSystem.setGrassDensity(density);
  }

  public setParticlesEnabled(enabled: boolean): void {
    this.particlesEnabled = enabled;
    this.wildlifeSystem.setEnabled(enabled);
    for (const p of this.chimneyPuffs) {
      p.mesh.visible = enabled;
    }
  }

  // --- Dynamic Bobbing World Item Drops ---

  public spawnGroundItem(
    itemId: ItemId,
    count: number,
    x: number,
    z: number,
    interactables: InteractableManager,
    onPickup: (entity: GroundItemEntity) => void,
    dropCooldown = 0,
    dropHeight = 0.95
  ): GroundItemEntity {
    this.groundItemCounter += 1;
    const id = `world-item-${this.groundItemCounter}`;

    const root = new THREE.Group();
    root.position.set(x, getTerrainHeight(x, z), z);

    const innerMesh = buildItemMesh(itemId, this.mats);
    innerMesh.scale.setScalar(0.85);
    // Measure scaled vertices before parenting so terrain and the shadow are excluded.
    const restY = innerMesh.position.y - new THREE.Box3().setFromObject(innerMesh, true).min.y;
    innerMesh.position.y = restY + dropHeight;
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
      restY,
      fallSpeed: 0,
      pickupStartY: 0,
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
    entity.pickupStartY = entity.innerMesh.position.y;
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
    mesh.position.set(position.x, position.y ?? getTerrainHeight(position.x, position.z), position.z);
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

  public update(
    dt: number,
    lanternGlow: number,
    lighting?: DayNightLighting,
    centerX = 0,
    centerZ = 0,
    rainBlend = 0,
    treeSwayEnabled = true,air?:import('./climate').Atmosphere
  ): void {
    this.worldTime += dt;this.tide.value+=dt;

    if (lighting) {
      this.skySystem.update(dt, lighting, centerX, centerZ, air?.cover??rainBlend,air);
    }

    this.forestSystem.update(this.worldTime, treeSwayEnabled,air);
    this.wildlifeSystem.update(this.worldTime, lanternGlow, rainBlend,air);

    this.landVisuals.update(dt, this.worldTime, centerX, centerZ);
    this.nightLights.update(this.worldTime, lanternGlow, centerX, centerZ);

    // Smooth double gate leaf swing animation
    const targetSwing = this.gateOpen ? 1 : 0;
    this.gateSwingProgress += (targetSwing - this.gateSwingProgress) * (1 - Math.exp(-5.8 * dt));
    const swingAngle = this.gateSwingProgress * 1.48; // ~85 degrees inward swing
    if (this.gateLeftPivot && this.gateRightPivot) {
      this.gateLeftPivot.rotation.y = swingAngle;
      this.gateRightPivot.rotation.y = -swingAngle;
    }

    if (this.pondWaterMesh) {
      this.pondWaterMesh.position.y = .098 + Math.sin(this.worldTime * 2.1) * .006;
    }

    this.mats.windowGlow.emissiveIntensity = 0.16 + lanternGlow * 1.35;
    this.mats.lanternGlow.emissiveIntensity = 0.35 + lanternGlow * 1.65;

    if (this.particlesEnabled) {
      for (let i = 0; i < this.chimneyPuffs.length; i++) {
        const p = this.chimneyPuffs[i];
        p.age = (p.age + dt) % p.life;
        const t = p.age / p.life;
        p.mesh.position.set(
          this.chimneyOrigin.x + p.driftX * t * 2.3 + Math.sin(this.worldTime * 1.4 + i) * 0.14,
          this.chimneyOrigin.y + t * 3.9,
          this.chimneyOrigin.z + p.driftZ * t * 1.8
        );
        const scale = (0.45 + t * 1.35) * Math.sin(Math.min(1, t * 1.1) * Math.PI);
        p.mesh.scale.setScalar(Math.max(0.05, scale));
        p.mesh.rotation.set(this.worldTime * 0.55 + i, this.worldTime * 0.35, 0);
      }
    }

    for (const node of this.resourceNodes) {
      if (node.shakeTimer > 0) {
        node.shakeTimer = Math.max(0, node.shakeTimer - dt);
        const s = Math.sin(node.shakeTimer * 48) * 0.14 * (node.shakeTimer / 0.26);
        node.bodyGroup.rotation.z = s;
        if (node.shakeTimer <= 0.001) node.bodyGroup.rotation.z = 0;
      }
    }

    for (let i = this.groundItems.length - 1; i >= 0; i--) {
      const g = this.groundItems[i];
      if (g.dropCooldown > 0) g.dropCooldown = Math.max(0, g.dropCooldown - dt);

      if (g.pickedUp) {
        g.popAnim -= dt;
        const t = Math.max(0, g.popAnim / 0.22);
        const s = 0.85 * (1 + (1 - t) * 0.6) * t;
        g.innerMesh.scale.setScalar(Math.max(0.01, s));
        g.innerMesh.position.y = g.pickupStartY + (1 - t) * 0.9;
        if (g.popAnim <= 0) {
          this.groundItemsGroup.remove(g.mesh);
          disposeUnsharedGeometries(g.mesh);
          this.groundItems.splice(i, 1);
        }
      } else if (g.innerMesh.position.y > g.restY) {
        const gravity = 9.81;
        const distance = (g.fallSpeed + 0.5 * gravity * dt) * dt;
        g.innerMesh.position.y = Math.max(g.restY, g.innerMesh.position.y - distance);
        g.fallSpeed = g.innerMesh.position.y === g.restY ? 0 : g.fallSpeed + gravity * dt;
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

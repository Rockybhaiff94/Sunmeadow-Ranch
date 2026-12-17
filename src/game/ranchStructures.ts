import {getTerrainHeight} from './terrain';
import {blocked,water,biome,road} from './regions';
import * as THREE from 'three';
import type { Collider } from './config';
import type { MaterialLibrary } from './materials';
import {
  ANIMAL_STRUCTURES,
  type EnclosedPasture,
  type FenceSegment2D,
  type StructureSpec,
  type StructureTypeId,
  detectEnclosedPastures,
} from './animalLogic';

export interface SerializedStructureData {
  instanceId: string;
  type: StructureTypeId;
  x: number;
  z: number;
  rotationY: number;
  fillLevel: number; // 0..100 for troughs
  gateOpen: boolean;
}

export interface PlacedStructure {
  instanceId: string;
  type: StructureTypeId;
  spec: StructureSpec;
  mesh: THREE.Group;
  x: number;
  z: number;
  rotationY: number;
  fillLevel: number;
  fillMesh: THREE.Object3D | null;
  gateOpen: boolean;
  gateDoorPivot: THREE.Group | null;
  gateAngle: number;
  colliders: Collider[];
  nestPositions?: { x: number; z: number }[];
}

function addPart(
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
 * Detailed low-poly procedural builders for Stage 5 animal buildings, troughs, fences, and animated gates.
 * Every mesh uses shared MaterialLibrary geometries & flat-shaded materials.
 */
export function buildStructureModel(
  type: StructureTypeId,
  mats: MaterialLibrary
): {
  root: THREE.Group;
  fillMesh: THREE.Object3D | null;
  gateDoorPivot: THREE.Group | null;
  localNests?: { x: number; z: number }[];
} {
  const root = new THREE.Group();
  root.name = `structure-${type}`;
  const { geo } = mats;
  let fillMesh: THREE.Object3D | null = null;
  let gateDoorPivot: THREE.Group | null = null;
  let localNests: { x: number; z: number }[] | undefined;

  if (type === 'chicken_coop') {
    // Stilted house + ramp + side nesting boxes + fenced mini run
    const stiltGeo = geo.box(0.18, 0.85, 0.18);
    for (const sx of [-1.25, 1.25]) {
      for (const sz of [-1.35, 0.45]) {
        addPart(root, stiltGeo, mats.woodDark, sx, 0.425, sz);
      }
    }
    addPart(root, geo.box(2.9, 1.65, 2.2), mats.woodLight, 0, 1.55, -0.45);
    const roofGeo = geo.box(1.9, 0.14, 2.6);
    const rL = addPart(root, roofGeo, mats.roofTerracotta, -0.78, 2.68, -0.45);
    rL.rotation.z = 0.42;
    const rR = addPart(root, roofGeo, mats.roofTerracotta, 0.78, 2.68, -0.45);
    rR.rotation.z = -0.42;
    // Side nesting box with straw overhang
    addPart(root, geo.box(0.65, 0.72, 1.45), mats.woodMedium, 1.72, 1.22, -0.45);
    addPart(root, geo.box(0.76, 0.12, 1.55), mats.roofTerracotta, 1.74, 1.62, -0.45).rotation.z = -0.25;
    addPart(root, geo.box(0.45, 0.14, 1.1), mats.hayGold, 1.74, 1.0, -0.45, false, false);
    // Entrance ramp & pop-hole door
    const ramp = addPart(root, geo.box(0.68, 0.08, 1.5), mats.woodMedium, 0, 0.44, 1.1, false, true);
    ramp.rotation.x = 0.56;
    for (let step = -2; step <= 2; step++) {
      addPart(ramp, geo.box(0.64,0.055,0.07), mats.woodLight,0,0.085,step*0.26);
    }
    for (const side of [-1,1]) {
      addPart(root,geo.box(0.52,0.55,0.09),mats.barnTrim,side*0.91,1.78,0.68);
      addPart(root,geo.box(0.39,0.41,0.1),mats.windowGlow,side*0.91,1.78,0.69);
      addPart(root,geo.box(0.046,0.42,0.11),mats.woodDark,side*0.91,1.78,0.7);
    }
    addPart(root, geo.box(0.62, 0.74, 0.1), mats.tireRubber, 0, 1.15, 0.68, false, false);
    // Fenced mini chicken run in front
    const postGeo = geo.box(0.12, 0.9, 0.12);
    for (const [px, pz] of [
      [-2.1, -0.5],
      [-2.1, 2.1],
      [2.1, -0.5],
      [2.1, 2.1],
      [-0.85, 2.1],
      [0.85, 2.1],
    ]) {
      addPart(root, postGeo, mats.woodDark, px, 0.45, pz, false, true);
    }
    addPart(root, geo.box(0.08, 0.1, 2.65), mats.woodMedium, -2.1, 0.72, 0.8, false, false);
    addPart(root, geo.box(0.08, 0.1, 2.65), mats.woodMedium, 2.1, 0.72, 0.8, false, false);
    addPart(root, geo.box(1.3, 0.1, 0.08), mats.woodMedium, -1.45, 0.72, 2.1, false, false);
    addPart(root, geo.box(1.3, 0.1, 0.08), mats.woodMedium, 1.45, 0.72, 2.1, false, false);
    localNests = [
      { x: 1.85, z: -0.8 },
      { x: 1.85, z: -0.1 },
      { x: -1.1, z: 1.55 },
    ];
    return { root, fillMesh, gateDoorPivot, localNests };
  }

  if (type === 'barn') {
    // Classic red gambrel barn with hayloft door & wide open-framed entrance
    addPart(root, geo.box(9.2, 0.46, 7.6), mats.stone, 0, 0.23, 0, false, true);
    addPart(root, geo.box(8.6, 4.2, 7.0), mats.barnRed, 0, 2.55, 0);
    const gableGeo = geo.custom('barn-gable', () => {
      const gable = new THREE.Shape();
      gable.moveTo(-4.3, 0);
      gable.lineTo(4.3, 0);
      gable.lineTo(3.2, 2.0);
      gable.lineTo(0, 3.1);
      gable.lineTo(-3.2, 2.0);
      gable.closePath();
      const extruded = new THREE.ExtrudeGeometry(gable, { depth: 7.0, bevelEnabled: false });
      extruded.translate(0, 0, -3.5);
      return extruded;
    });
    addPart(root, gableGeo, mats.barnRed, 0, 4.65, 0);
    const slopes: [number, number, number, number][] = [
      [-3.95, 5.7, 2.6, 1.09],
      [3.95, 5.7, 2.6, -1.09],
      [-1.72, 7.3, 3.65, 0.34],
      [1.72, 7.3, 3.65, -0.34],
    ];
    for (const [rx, ry, w, rz] of slopes) {
      addPart(root, geo.box(w, 0.24, 7.8), mats.roofDark, rx, ry, 0).rotation.z = rz;
    }
    // Wide front double barn doors + dark interior glimpse + hayloft door
    addPart(root, geo.box(3.5, 3.2, 0.16), mats.barnTrim, 0, 2.05, 3.54, false, true);
    addPart(root, geo.box(3.0, 2.9, 0.18), mats.tireRubber, 0, 1.95, 3.57, false, false);
    // Open sliding door panels flanking the entrance
    for (const side of [-2.3, 2.3]) {
      for (const angle of [-0.45,0.45]) {
        addPart(root,geo.box(0.11,2.93,0.09),mats.barnTrim,side,1.97,3.73).rotation.z = angle;
      }
      addPart(root,geo.box(0.22,4.27,0.19),mats.barnTrim,Math.sign(side)*4.18,2.56,3.5);
      for (const z of [-2.15,0,2.15]) {
        const x = Math.sign(side)*4.31;
        addPart(root,geo.box(0.13,1.24,1.48),mats.barnTrim,x,2.74,z);
        addPart(root,geo.box(0.15,1,1.24),mats.windowGlow,x,2.74,z);
        addPart(root,geo.box(0.17,1,0.08),mats.barnTrim,x,2.74,z);
        addPart(root,geo.box(0.17,0.08,1.25),mats.barnTrim,x,2.74,z);
      }
      addPart(root, geo.box(1.5, 2.9, 0.14), mats.barnRed, side, 1.95, 3.62, false, true);
      addPart(root, geo.box(1.5, 0.12, 0.16), mats.barnTrim, side, 3.35, 3.63, false, false);
      addPart(root, geo.box(1.5, 0.12, 0.16), mats.barnTrim, side, 0.6, 3.63, false, false);
    }
    // Hayloft door + golden hay peeking out
    addPart(root, geo.box(1.5, 1.4, 0.16), mats.barnTrim, 0, 5.6, 3.55, false, false);
    addPart(root, geo.box(1.2, 1.15, 0.18), mats.woodDark, 0, 5.6, 3.58, false, false);
    addPart(root, geo.box(0.95, 0.45, 0.35), mats.hayGold, 0, 5.2, 3.65, false, false);
    // Cupola
    addPart(root, geo.box(1.5, 1.1, 1.5), mats.barnRed, 0, 8.25, 0);
    addPart(root, geo.cone(1.3, 0.95, 4), mats.roofDark, 0, 9.25, 0).rotation.y = Math.PI / 4;
    return { root, fillMesh, gateDoorPivot };
  }

  if (type === 'stable') {
    // Timber horse stable with 4 stall bays & half doors
    addPart(root, geo.box(7.8, 0.28, 5.4), mats.stone, 0, 0.14, 0, false, true);
    addPart(root, geo.box(7.4, 3.2, 4.6), mats.woodMedium, 0, 1.84, -0.2);
    const doorGeo = geo.box(1.55, 1.32, 0.16);
    const gapGeo = geo.box(1.55, 1.2, 0.12);
    for (const bx of [-2.55, -0.85, 0.85, 2.55]) {
      addPart(root, doorGeo, mats.woodDark, bx, 0.92, 2.12, false, true);
      addPart(root, gapGeo, mats.tireRubber, bx, 2.22, 2.08, false, false);
    }
    const postGeo = geo.box(0.22, 3.3, 0.22);
    for (const px of [-3.6, -1.7, 0, 1.7, 3.6]) {
      addPart(root, postGeo, mats.woodDark, px, 1.8, 2.55);
    }
    const roofGeo = geo.box(8.2, 0.22, 3.4);
    addPart(root, roofGeo, mats.roofDark, 0, 3.85, 1.1).rotation.x = 0.28;
    addPart(root, roofGeo, mats.roofDark, 0, 3.85, -1.5).rotation.x = -0.28;
    return { root, fillMesh, gateDoorPivot };
  }

  if (type === 'pig_pen') {
    // Muddy fenced pen with wooden lean-to shelter
    const mudMat = mats.getFlatMaterial(0x6b4b31, 0.94);
    const wetMud = mats.getFlatMaterial(0x523822, 0.65);
    addPart(root, geo.box(6.0, 0.08, 5.2), mudMat, 0, 0.04, 0, false, true);
    addPart(root, geo.cylinder(1.25, 1.35, 0.06, 10), wetMud, 1.2, 0.09, 0.6, false, true);
    // Shaded lean-to shelter on back-left
    addPart(root, geo.box(2.8, 1.55, 2.0), mats.woodMedium, -1.45, 0.82, -1.45);
    const leanRoof = addPart(root, geo.box(3.2, 0.16, 2.5), mats.roofTerracotta, -1.45, 1.75, -1.4);
    leanRoof.rotation.x = 0.2;
    addPart(root, geo.box(1.9, 1.15, 0.14), mats.tireRubber, -1.45, 0.65, -0.44, false, false);
    // Perimeter low pig rails (leaving front gap open for entry)
    const postGeo = geo.box(0.18, 1.0, 0.18);
    for (const [px, pz] of [
      [-2.9, -2.5],
      [0, -2.5],
      [2.9, -2.5],
      [-2.9, 0],
      [2.9, 0],
      [-2.9, 2.5],
      [-1.1, 2.5],
      [1.1, 2.5],
      [2.9, 2.5],
    ]) {
      addPart(root, postGeo, mats.woodDark, px, 0.5, pz);
    }
    addPart(root, geo.box(5.9, 0.14, 0.1), mats.woodLight, 0, 0.78, -2.5, false, true);
    addPart(root, geo.box(0.1, 0.14, 5.1), mats.woodLight, -2.9, 0.78, 0, false, true);
    addPart(root, geo.box(0.1, 0.14, 5.1), mats.woodLight, 2.9, 0.78, 0, false, true);
    addPart(root, geo.box(1.85, 0.14, 0.1), mats.woodLight, -2.0, 0.78, 2.5, false, true);
    addPart(root, geo.box(1.85, 0.14, 0.1), mats.woodLight, 2.0, 0.78, 2.5, false, true);
    return { root, fillMesh, gateDoorPivot };
  }

  if (type === 'feeding_trough' || type === 'water_trough') {
    const isWater = type === 'water_trough';
    const bodyMat = isWater ? mats.stone : mats.woodMedium;
    const trimMat = isWater ? mats.stoneDark : mats.woodDark;
    // Outer trough walls
    addPart(root, geo.box(1.95, 0.14, 0.85), trimMat, 0, 0.16, 0);
    addPart(root, geo.box(1.95, 0.48, 0.12), bodyMat, 0, 0.44, 0.37);
    addPart(root, geo.box(1.95, 0.48, 0.12), bodyMat, 0, 0.44, -0.37);
    addPart(root, geo.box(0.12, 0.48, 0.85), bodyMat, -0.92, 0.44, 0);
    addPart(root, geo.box(0.12, 0.48, 0.85), bodyMat, 0.92, 0.44, 0);
    // Legs
    for (const lx of [-0.78, 0.78]) {
      for (const lz of [-0.3, 0.3]) {
        addPart(root, geo.box(0.12, 0.24, 0.12), trimMat, lx, 0.12, lz, false, false);
      }
    }
    // Dynamic fill level mesh (scales vertically from empty to full!)
    const fill = addPart(
      root,
      geo.box(1.66, 0.32, 0.58),
      isWater ? mats.waterPond : mats.hayGold,
      0,
      0.39,
      0,
      false,
      false
    );
    fillMesh = fill;
    return { root, fillMesh, gateDoorPivot };
  }

  if (type === 'hay_rack') {
    // Elevated V-shaped slatted wooden hay rack
    for (const px of [-0.82, 0.82]) {
      addPart(root, geo.box(0.14, 1.38, 0.14), mats.woodDark, px, 0.69, 0);
    }
    addPart(root, geo.box(1.78, 0.12, 0.68), mats.woodMedium, 0, 0.52, 0);
    for (const side of [-1, 1]) {
      const slat = addPart(root, geo.box(1.65, 0.65, 0.08), mats.woodLight, 0, 0.95, side * 0.26);
      slat.rotation.x = side * 0.36;
    }
    const hayFill = addPart(root, geo.box(1.48, 0.52, 0.54), mats.hayGold, 0, 0.95, 0);
    fillMesh = hayFill;
    return { root, fillMesh, gateDoorPivot };
  }

  if (type === 'chicken_feeder') {
    // Red gravity hopper feeder with grain pan
    addPart(root, geo.cylinder(0.42, 0.46, 0.14, 10), mats.metalSteel, 0, 0.07, 0);
    addPart(root, geo.cylinder(0.24, 0.32, 0.58, 10), mats.tractorRed, 0, 0.44, 0);
    addPart(root, geo.cone(0.32, 0.24, 10), mats.tractorRed, 0, 0.85, 0);
    const grainRing = addPart(root, geo.cylinder(0.38, 0.38, 0.09, 10), mats.hayGold, 0, 0.16, 0, false, false);
    fillMesh = grainRing;
    return { root, fillMesh, gateDoorPivot };
  }

  if (type === 'wooden_fence') {
    const postGeo = geo.box(0.22, 1.2, 0.22);
    for (const px of [-1.35, 0, 1.35]) {
      addPart(root, postGeo, mats.woodDark, px, 0.6, 0);
    }
    addPart(root, geo.box(2.9, 0.14, 0.1), mats.woodMedium, 0, 0.92, 0);
    addPart(root, geo.box(2.9, 0.14, 0.1), mats.woodMedium, 0, 0.48, 0, false, true);
    return { root, fillMesh, gateDoorPivot };
  }

  if (type === 'stone_fence') {
    addPart(root, geo.box(2.85, 0.85, 0.58), mats.stone, 0, 0.425, 0);
    addPart(root, geo.box(0.68, 1.05, 0.68), mats.stoneDark, -1.32, 0.525, 0);
    addPart(root, geo.box(0.68, 1.05, 0.68), mats.stoneDark, 1.32, 0.525, 0);
    addPart(root, geo.box(2.92, 0.16, 0.66), mats.stoneDark, 0, 0.92, 0, false, true);
    return { root, fillMesh, gateDoorPivot };
  }

  // Pasture Gate: two outer posts + hinged swinging wooden gate door!
  addPart(root, geo.box(0.26, 1.36, 0.26), mats.woodDark, -1.35, 0.68, 0);
  addPart(root, geo.box(0.26, 1.36, 0.26), mats.woodDark, 1.35, 0.68, 0);
  addPart(root, geo.box(0.14, 0.12, 0.14), mats.tractorYellow, 1.35, 1.38, 0, false, false);

  gateDoorPivot = new THREE.Group();
  gateDoorPivot.position.set(-1.22, 0, 0);
  addPart(gateDoorPivot, geo.box(2.44, 0.13, 0.1), mats.woodLight, 1.22, 0.96, 0);
  addPart(gateDoorPivot, geo.box(2.44, 0.13, 0.1), mats.woodLight, 1.22, 0.44, 0);
  addPart(gateDoorPivot, geo.box(0.14, 0.78, 0.12), mats.woodMedium, 0.12, 0.7, 0);
  addPart(gateDoorPivot, geo.box(0.14, 0.78, 0.12), mats.woodMedium, 2.34, 0.7, 0);
  const diag = addPart(gateDoorPivot, geo.box(2.3, 0.1, 0.08), mats.woodMedium, 1.22, 0.7, 0, false, false);
  diag.rotation.z = 0.23;
  // Iron latch handle
  addPart(gateDoorPivot, geo.box(0.24, 0.09, 0.16), mats.metalDark, 2.28, 0.96, 0.08, false, false);
  root.add(gateDoorPivot);

  return { root, fillMesh, gateDoorPivot };
}

/**
 * Manages all player-placed Stage 5 buildings, troughs, fences, animated gates,
 * enclosed pasture loop detection, and live ghost placement mode.
 */
export class StructureManager {
  public readonly group = new THREE.Group();
  public readonly structures: PlacedStructure[] = [];
  public pastures: EnclosedPasture[] = [];

  private readonly mats: MaterialLibrary;
  private idCounter = 0;

  // Placement ghost state
  public activePlacement: {
    type: StructureTypeId;
    spec: StructureSpec;
    moving?: PlacedStructure;
    ghost: THREE.Group;
    x: number;
    z: number;
    rotationY: number;
    valid: boolean;
    reason: string | null;
  } | null = null;

  private readonly ghostValidMat: THREE.MeshBasicMaterial;
  private readonly ghostInvalidMat: THREE.MeshBasicMaterial;

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.group.name = 'ranch-animal-structures';
    this.ghostValidMat = new THREE.MeshBasicMaterial({
      color: 0x4be374,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.ghostInvalidMat = new THREE.MeshBasicMaterial({
      color: 0xf24b4b,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    mats.disposables.push(this.ghostValidMat, this.ghostInvalidMat);
  }

  public startPlacement(type: StructureTypeId, startX: number, startZ: number, moving?: PlacedStructure): void {
    this.cancelPlacement();
    const spec = ANIMAL_STRUCTURES[type];
    const built = buildStructureModel(type, this.mats);
    built.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.material = this.ghostValidMat;
      }
    });
    built.root.position.set(startX, 0.03, startZ);
    this.group.add(built.root);
    this.activePlacement = {
      type,
      spec,
      ghost: built.root,
      x: startX,
      z: startZ,
      moving,
      rotationY: moving?.rotationY ?? 0,
      valid: true,
      reason: null,
    };
  }

  public rotatePlacementStep(direction: number): void {
    if (!this.activePlacement) return;
    const stepRad = (15 * Math.PI) / 180;
    this.activePlacement.rotationY += Math.sign(direction) * stepRad;
    this.activePlacement.ghost.rotation.y = this.activePlacement.rotationY;
  }

  public updatePlacementPosition(
    worldX: number,
    worldZ: number,
    playableRadius: number,
    existingColliders: readonly Collider[],
    farmPlotCenters: readonly { x: number; z: number }[]
  ): void {
    const p = this.activePlacement;
    if (!p) return;

    // Gentle 0.25m snap (and auto-snap fences to nearby fence endpoints for effortless closed loops!)
    let sx = Math.round(worldX * 4) / 4;
    let sz = Math.round(worldZ * 4) / 4;
    if (p.spec.category === 'fence') {
      const snapped = this.trySnapFenceToNeighbor(sx, sz, p.rotationY);
      sx = snapped.x;
      sz = snapped.z;
    }

    p.x = sx;
    p.z = sz;
    p.ghost.position.set(sx, getTerrainHeight(sx,sz)+.03, sz);
    p.ghost.rotation.y = p.rotationY;

    // Validate placement against playable land boundary, colliders, and farm plots
    const halfSpan = Math.max(p.spec.size.width, p.spec.size.depth) * 0.45;
    let valid = true;
    let reason: string | null = null;

    if(p.moving && (blocked(sx,sz,halfSpan)||water(sx,sz)||biome(sx,sz).id==='city'||
      (sz>94 && sz<305 && Math.abs(sx-road(sz))<6+halfSpan))){
      valid=false;
      reason='Choose clear land outside city streets and water';
    }
    if (Math.max(Math.abs(sx), Math.abs(sz)) + halfSpan > playableRadius - 0.6) {
      valid = false;
      reason = 'Outside unlocked land zone';
    }

    if (valid) {
      for (const fp of farmPlotCenters) {
        if (Math.hypot(fp.x - sx, fp.z - sz) < halfSpan + 1.05) {
          valid = false;
          reason = 'Blocked by farm plots';
          break;
        }
      }
    }

    if (valid) {
      const clearance = p.spec.category === 'fence' ? 0.52 : p.spec.colliderRadius * 0.85;
      for (const c of existingColliders) {
        if (p.moving?.colliders.some(old=>old.id===c.id)) continue;
        // Allow fences to touch other fences cleanly at corners!
        if (p.spec.category === 'fence' && c.id.startsWith('col-struct-fence')) {
          if (Math.hypot(c.x - sx, c.z - sz) < 1.35) {
            valid = false;
            reason = 'Overlaps another fence';
            break;
          }
          continue;
        }
        const cRad = c.kind === 'circle' ? c.radius : Math.hypot(c.halfW, c.halfD) * 0.82;
        if (Math.hypot(c.x - sx, c.z - sz) < clearance + cRad) {
          valid = false;
          reason = 'Blocked by obstacle';
          break;
        }
      }
    }

    if (p.valid !== valid) {
      const mat = valid ? this.ghostValidMat : this.ghostInvalidMat;
      p.ghost.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.material = mat;
      });
    }
    p.valid = valid;
    p.reason = reason;
  }

  private trySnapFenceToNeighbor(
    x: number,
    z: number,
    rotY: number
  ): { x: number; z: number } {
    const half = 1.45;
    const dirX = Math.cos(rotY);
    const dirZ = -Math.sin(rotY);
    const myA = { x: x - dirX * half, z: z - dirZ * half };
    const myB = { x: x + dirX * half, z: z + dirZ * half };

    let bestDist = 0.85;
    let snapDx = 0;
    let snapDz = 0;

    for (const s of this.structures) {
      if (s===this.activePlacement?.moving || s.spec.category !== 'fence') continue;
      const oDirX = Math.cos(s.rotationY);
      const oDirZ = -Math.sin(s.rotationY);
      const oEnds = [
        { x: s.x - oDirX * half, z: s.z - oDirZ * half },
        { x: s.x + oDirX * half, z: s.z + oDirZ * half },
      ];
      for (const me of [myA, myB]) {
        for (const oe of oEnds) {
          const d = Math.hypot(oe.x - me.x, oe.z - me.z);
          if (d < bestDist) {
            bestDist = d;
            snapDx = oe.x - me.x;
            snapDz = oe.z - me.z;
          }
        }
      }
    }
    return { x: x + snapDx, z: z + snapDz };
  }

  public isPlacementActive(): boolean {
    return this.activePlacement !== null;
  }

  public cancelPlacement(): void {
    if (!this.activePlacement) return;
    this.group.remove(this.activePlacement.ghost);
    this.activePlacement = null;
  }

  public removePlaced(item:PlacedStructure) {
    const i=this.structures.indexOf(item);
    if(i<0) return;
    this.structures.splice(i,1);
    this.group.remove(item.mesh);
  }

  public relocate(item:PlacedStructure,x:number,z:number,rotationY:number) {
    this.removePlaced(item);
    return this.placeStructure(item.type,x,z,rotationY,{
      forcedInstanceId:item.instanceId,fillLevel:item.fillLevel,gateOpen:item.gateOpen
    });
  }

  public placeStructure(
    type: StructureTypeId,
    x: number,
    z: number,
    rotationY = 0,
    options?: { forcedInstanceId?: string; fillLevel?: number; gateOpen?: boolean }
  ): PlacedStructure {
    this.idCounter += 1;
    const id = options?.forcedInstanceId ?? `struct-${type}-${this.idCounter}`;
    const spec = ANIMAL_STRUCTURES[type];
    const built = buildStructureModel(type, this.mats);
    built.root.position.set(x, getTerrainHeight(x,z), z);
    built.root.rotation.y = rotationY;
    this.group.add(built.root);

    const colliders = this.buildCollidersForStructure(id, type, spec, x, z, rotationY, Boolean(options?.gateOpen));

    let nestPositions: { x: number; z: number }[] | undefined;
    if (built.localNests) {
      const cos = Math.cos(rotationY);
      const sin = Math.sin(rotationY);
      nestPositions = built.localNests.map((n) => ({
        x: x + n.x * cos + n.z * sin,
        z: z - n.x * sin + n.z * cos,
      }));
    }

    const placed: PlacedStructure = {
      instanceId: id,
      type,
      spec,
      mesh: built.root,
      x,
      z,
      rotationY,
      fillLevel: options?.fillLevel ?? (spec.category === 'trough' ? 100 : 0),
      fillMesh: built.fillMesh,
      gateOpen: Boolean(options?.gateOpen),
      gateDoorPivot: built.gateDoorPivot,
      gateAngle: options?.gateOpen ? -Math.PI * 0.48 : 0,
      colliders,
      nestPositions,
    };

    this.syncTroughVisual(placed);
    if (placed.gateDoorPivot) {
      placed.gateDoorPivot.rotation.y = placed.gateAngle;
    }

    this.structures.push(placed);
    if (spec.category === 'fence') {
      this.recomputePastures();
    }
    return placed;
  }

  private buildCollidersForStructure(
    id: string,
    type: StructureTypeId,
    spec: StructureSpec,
    x: number,
    z: number,
    rotationY: number,
    gateOpen: boolean
  ): Collider[] {
    if (type === 'fence_gate') {
      if (gateOpen) return [];
      return [
        {
          kind: 'box',
          id: `col-struct-fence-${id}`,
          x,
          z,
          halfW: 1.45,
          halfD: 0.28,
          rotationY,
        },
      ];
    }
    if (spec.category === 'fence') {
      return [
        {
          kind: 'box',
          id: `col-struct-fence-${id}`,
          x,
          z,
          halfW: 1.45,
          halfD: type === 'stone_fence' ? 0.36 : 0.24,
          rotationY,
        },
      ];
    }
    if (type === 'pig_pen') {
      // Back, left, and right walls (open front entrance so pigs & player walk in!)
      const cos = Math.cos(rotationY);
      const sin = Math.sin(rotationY);
      const toW = (lx: number, lz: number) => ({
        x: x + lx * cos + lz * sin,
        z: z - lx * sin + lz * cos,
      });
      const back = toW(0, -2.5);
      const left = toW(-2.9, 0);
      const right = toW(2.9, 0);
      return [
        { kind: 'box', id: `col-struct-${id}-b`, x: back.x, z: back.z, halfW: 3.0, halfD: 0.3, rotationY },
        { kind: 'box', id: `col-struct-${id}-l`, x: left.x, z: left.z, halfW: 0.3, halfD: 2.5, rotationY },
        { kind: 'box', id: `col-struct-${id}-r`, x: right.x, z: right.z, halfW: 0.3, halfD: 2.5, rotationY },
      ];
    }
    if (type === 'chicken_coop') {
      // Coop house body collider (run front left open for chickens)
      const cos = Math.cos(rotationY);
      const sin = Math.sin(rotationY);
      const hx = x - 0.45 * sin;
      const hz = z - 0.45 * cos;
      return [
        { kind: 'box', id: `col-struct-${id}`, x: hx, z: hz, halfW: 1.75, halfD: 1.2, rotationY },
      ];
    }
    return [
      {
        kind: 'box',
        id: `col-struct-${id}`,
        x,
        z,
        halfW: spec.size.width * 0.48,
        halfD: spec.size.depth * 0.48,
        rotationY,
      },
    ];
  }

  public toggleGate(structure: PlacedStructure): boolean {
    if (structure.type !== 'fence_gate') return false;
    structure.gateOpen = !structure.gateOpen;
    structure.colliders = this.buildCollidersForStructure(
      structure.instanceId,
      structure.type,
      structure.spec,
      structure.x,
      structure.z,
      structure.rotationY,
      structure.gateOpen
    );
    this.recomputePastures();
    return structure.gateOpen;
  }

  public syncTroughVisual(s: PlacedStructure): void {
    if (!s.fillMesh) return;
    if (s.fillLevel <= 1) {
      s.fillMesh.visible = false;
    } else {
      s.fillMesh.visible = true;
      const frac = Math.max(0.12, Math.min(1, s.fillLevel / 100));
      s.fillMesh.scale.y = frac;
    }
  }

  public update(dt: number): void {
    const damp = 1 - Math.exp(-9.0 * dt);
    for (let i = 0; i < this.structures.length; i++) {
      const s = this.structures[i];
      if (s.gateDoorPivot) {
        const target = s.gateOpen ? -Math.PI * 0.48 : 0;
        s.gateAngle += (target - s.gateAngle) * damp;
        s.gateDoorPivot.rotation.y = s.gateAngle;
      }
    }
  }

  public recomputePastures(extraFences?: readonly FenceSegment2D[]): void {
    const fenceSegs: FenceSegment2D[] = [];
    for (const s of this.structures) {
      if (s.spec.category !== 'fence') continue;
      fenceSegs.push({
        id: s.instanceId,
        x: s.x,
        z: s.z,
        rotationY: s.rotationY,
        length: 2.9,
        isGate: s.type === 'fence_gate',
        gateOpen: s.gateOpen,
      });
    }
    if (extraFences) {
      for (const f of extraFences) {
        fenceSegs.push(f);
      }
    }
    this.pastures = detectEnclosedPastures(fenceSegs);
  }

  public getShelterDoorWorld(s: PlacedStructure): { x: number; z: number } {
    const off = s.spec.doorOffset ?? { x: 0, z: s.spec.size.depth * 0.6 };
    const cos = Math.cos(s.rotationY);
    const sin = Math.sin(s.rotationY);
    return {
      x: s.x + off.x * cos + off.z * sin,
      z: s.z - off.x * sin + off.z * cos,
    };
  }

  public findNearestTrough(px: number, pz: number, maxRange = 2.9): PlacedStructure | null {
    let best: PlacedStructure | null = null;
    let bestD = maxRange;
    for (const s of this.structures) {
      if (s.spec.category !== 'trough') continue;
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  public findNearestGate(px: number, pz: number, maxRange = 2.8): PlacedStructure | null {
    let best: PlacedStructure | null = null;
    let bestD = maxRange;
    for (const s of this.structures) {
      if (s.type !== 'fence_gate') continue;
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  public clearAll(): void {
    this.cancelPlacement();
    while (this.structures.length > 0) {
      const s = this.structures.pop()!;
      this.group.remove(s.mesh);
    }
    this.pastures = [];
  }

  public serializeAll(): SerializedStructureData[] {
    return this.structures.map((s) => ({
      instanceId: s.instanceId,
      type: s.type,
      x: s.x,
      z: s.z,
      rotationY: s.rotationY,
      fillLevel: Math.round(s.fillLevel),
      gateOpen: s.gateOpen,
    }));
  }

  public loadAll(saved: readonly SerializedStructureData[]): void {
    this.clearAll();
    for (const s of saved) {
      if (!ANIMAL_STRUCTURES[s.type]) continue;
      this.placeStructure(s.type, s.x, s.z, s.rotationY, {
        forcedInstanceId: s.instanceId,
        fillLevel: s.fillLevel,
        gateOpen: s.gateOpen,
      });
    }
    this.recomputePastures();
  }
}

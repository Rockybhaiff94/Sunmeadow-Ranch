import * as THREE from 'three';
import { CONFIG, type Collider, type ItemId } from './config';
import type { ModelQuality } from './settings';
import { createSoftMat } from './materials';
import { PALETTE, varyStorybookColor } from './storybookStyle';
import { getTerrainHeight } from './terrain';

export type TreeSpecies = 'oak' | 'pine' | 'birch' | 'apple' | 'blossom' | 'willow';
export type TreeSize = 'small' | 'medium' | 'large';
export type TreeLifeState = 'standing' | 'falling' | 'stump' | 'cleared';

export interface ChoppableTree {
  id: string;
  species: TreeSpecies;
  size: TreeSize;
  x: number;
  z: number;
  scale: number;
  hp: number;
  maxHp: number;
  state: TreeLifeState;
  isNaturalOuter: boolean;
  isSapling: boolean;
  growthProgress: number; // 0..1 for planted saplings
  // Animation state
  shakeTimer: number;
  fallProgress: number; // 0..1 during fall
  fallDirX: number;
  fallDirZ: number;
  regrowTimer: number; // seconds until outer forest sapling regrows
  // Scene nodes
  root: THREE.Group;
  trunkPivot: THREE.Group;
  stumpGroup: THREE.Group;
  collider: Collider;
}

export interface TreeHitResult {
  ok: boolean;
  reason?: string;
  felled: boolean;
  treeName: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  z: number;
  drops: Array<{ itemId: ItemId; count: number }>;
}

export interface StumpRemoveResult {
  ok: boolean;
  reason?: string;
  x: number;
  z: number;
  drops: Array<{ itemId: ItemId; count: number }>;
}

export interface SerializedForestry {
  /** Deltas from baseline spawned trees + any player-planted trees */
  modified: Array<{
    id: string;
    state: TreeLifeState;
    hp: number;
    species?: TreeSpecies;
    size?: TreeSize;
    x?: number;
    z?: number;
    scale?: number;
    isPlanted?: boolean;
    growthProgress?: number;
  }>;
}

const SPECIES_LABELS: Record<TreeSpecies, string> = {
  oak: 'Meadow Oak',
  pine: 'Valley Pine',
  birch: 'Silver Birch',
  apple: 'Orchard Apple Tree',
  blossom: 'Spring Blossom Tree',
  willow: 'Weeping Willow',
};

const SIZE_HP: Record<TreeSize, number> = {
  small: 65,
  medium: 100,
  large: 155,
};

/**
 * TreeChoppingSystem unifies ALL orchard, meadow, and forest-belt trees into real choppable entities
 * with hit-shake, floating HP data, directional falling animation, loot drops, mossy cut-ring stumps,
 * sapling planting, and slow outer-forest regrowth.
 */
export class TreeChoppingSystem {
  public readonly group = new THREE.Group();
  private readonly trees: Map<string, ChoppableTree> = new Map();
  private readonly plantedIds: Set<string> = new Set();
  private quality: ModelQuality = 'medium';

  // Shared materials
  private readonly barkMat: THREE.MeshStandardMaterial;
  private readonly pineBarkMat: THREE.MeshStandardMaterial;
  private readonly birchBarkMat: THREE.MeshStandardMaterial;
  private readonly cutRingMat: THREE.MeshStandardMaterial;
  private readonly mossMat: THREE.MeshStandardMaterial;
  private readonly appleMat: THREE.MeshStandardMaterial;

  private readonly foliageMats: Record<TreeSpecies, THREE.MeshStandardMaterial>;
  private readonly _raySphere = new THREE.Sphere();
  private readonly _rayTarget = new THREE.Vector3();

  // Recently hit tree for HUD floating health bar
  private activeHudTreeId: string | null = null;
  private activeHudTimer = 0;

  constructor() {
    this.group.name = 'choppable_forestry_system';
    this.barkMat = createSoftMat(PALETTE.barkWarm, 0.9);
    this.pineBarkMat = createSoftMat(0x6e4d33, 0.92);
    this.birchBarkMat = createSoftMat(PALETTE.birchBark, 0.85);
    this.cutRingMat = createSoftMat(0xe5c896, 0.82);
    this.mossMat = createSoftMat(PALETTE.mossGreen, 0.88);
    this.appleMat = createSoftMat(PALETTE.appleRed, 0.45);

    this.foliageMats = {
      oak: createSoftMat(PALETTE.leafBright, 0.84),
      pine: createSoftMat(PALETTE.leafPine, 0.88),
      birch: createSoftMat(PALETTE.leafSunlit, 0.82),
      apple: createSoftMat(PALETTE.leafMid, 0.84),
      blossom: createSoftMat(PALETTE.blossomPink, 0.76),
      willow: createSoftMat(PALETTE.leafWillow, 0.84),
    };
  }

  public setModelQuality(quality: ModelQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    for (const tree of this.trees.values()) {
      this.rebuildTreeVisual(tree);
    }
  }

  /**
   * Populate the ranch orchard, homestead accents, and 40-unit timber belt around the valley.
   */
  public populateValleyTrees(): void {
    this.clearAll();
    let idx = 0;

    // 1. Starter homestead orchard & showcase trees (inside center plot [1,1])
    const orchardSpecs: Array<{ x: number; z: number; species: TreeSpecies; size: TreeSize; scale: number }> = [
      { x: -16.5, z: 12.5, species: 'apple', size: 'medium', scale: 1.04 },
      { x: -22.0, z: 14.2, species: 'apple', size: 'medium', scale: 0.98 },
      { x: -19.2, z: 19.6, species: 'apple', size: 'medium', scale: 1.06 },
      { x: -24.8, z: 20.4, species: 'blossom', size: 'medium', scale: 1.02 },
      { x: 18.8, z: -10.5, species: 'blossom', size: 'medium', scale: 1.05 },
      { x: 24.5, z: -6.2, species: 'oak', size: 'large', scale: 1.16 },
      { x: 25.4, z: 14.5, species: 'willow', size: 'large', scale: 1.14 },
      { x: 11.4, z: 13.8, species: 'willow', size: 'medium', scale: 0.96 },
      { x: -26.2, z: -4.2, species: 'birch', size: 'medium', scale: 1.02 },
      { x: -28.0, z: -15.6, species: 'pine', size: 'large', scale: 1.18 },
      { x: -14.2, z: -21.5, species: 'birch', size: 'small', scale: 0.88 },
      { x: 8.8, z: -22.2, species: 'oak', size: 'medium', scale: 1.05 },
      { x: 28.4, z: -18.8, species: 'pine', size: 'large', scale: 1.2 },
      { x: 27.6, z: 26.8, species: 'oak', size: 'medium', scale: 1.08 },
      { x: -27.2, z: 31.5, species: 'birch', size: 'medium', scale: 1.0 },
      { x: -12.6, z: 34.4, species: 'blossom', size: 'small', scale: 0.92 },
      { x: 14.8, z: 34.0, species: 'apple', size: 'medium', scale: 1.0 },
    ];

    for (const sp of orchardSpecs) {
      this.spawnTree(`tree_home_${idx++}`, sp.species, sp.size, sp.x, sp.z, sp.scale, false, false);
    }

    // 2. Neighboring plots & 40-unit surrounding timber belt (deterministic seeded ring)
    const speciesPool: TreeSpecies[] = ['oak', 'pine', 'birch', 'pine', 'oak', 'blossom', 'apple', 'pine'];
    const sizePool: TreeSize[] = ['small', 'medium', 'medium', 'large'];

    let seed = 48271;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Place ~96 choppable trees across the outer 8 plots (r = 38..86), keeping south road clear
    // Keep the seeded spacing decisions stable for saved tree IDs.
    const sampled = Array.from(this.trees.values(), ({x,z})=>({x,z}));
    for (let i = 0; i < 96; i++) {
      const angle = (i / 96) * Math.PI * 2 + (rand() - 0.5) * 0.14;
      const dist = 38 + rand() * 44;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist + 6;

      // Keep south entrance road corridor & immediate gate area open
      if (Math.abs(x) < 9.5 && z > 32) continue;
      // Avoid crowding existing trees
      let tooClose = false;
      for (const t of sampled) {
        if (Math.hypot(t.x - x, t.z - z) < 5.6) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      // North-west & north-east are conifer-rich, north-center orchard-rich
      let species: TreeSpecies;
      if (z < -26 && Math.abs(x) > 30) {
        species = rand() < 0.68 ? 'pine' : 'birch';
      } else if (z < -26 && Math.abs(x) <= 30) {
        species = rand() < 0.45 ? 'blossom' : rand() < 0.7 ? 'apple' : 'oak';
      } else {
        species = speciesPool[Math.floor(rand() * speciesPool.length)];
      }
      const size = sizePool[Math.floor(rand() * sizePool.length)];
      const scale = (size === 'small' ? 0.82 : size === 'large' ? 1.24 : 1.0) * (0.92 + rand() * 0.16);
      sampled.push({x,z});
      const stretch = Math.max(1, 39 / Math.max(Math.abs(x),Math.abs(z-6)));
      this.spawnTree(`tree_belt_${idx++}`, species, size, x*stretch, 8+(z-6)*stretch, scale, true, false);
    }

    // Separate IDs keep the original orchard and timber belt stable in existing saves.
    this.spawnTree('tree_verge_birch', 'birch', 'small', -7.8, 16.8, 0.91, false, false);
    this.spawnTree('tree_verge_oak', 'oak', 'medium', -10.5, 22.4, 1.02, false, false);
    this.spawnTree('tree_verge_blossom', 'blossom', 'small', 8.6, 23.5, 0.98, false, false);
    this.spawnTree('tree_verge_pine', 'pine', 'medium', -6.7, -18.6, 1.08, false, false);
    this.spawnTree('tree_verge_apple', 'apple', 'small', 14.2, -15.3, 0.94, false, false);
  }

  public spawnTree(
    id: string,
    species: TreeSpecies,
    size: TreeSize,
    x: number,
    z: number,
    scale: number,
    isNaturalOuter: boolean,
    isPlanted: boolean
  ): ChoppableTree {
    const root = new THREE.Group();
    root.name = id;
    root.position.set(x, getTerrainHeight(x, z), z);

    const trunkPivot = new THREE.Group();
    const stumpGroup = new THREE.Group();
    root.add(stumpGroup, trunkPivot);
    this.group.add(root);

    const maxHp = SIZE_HP[size];
    const colliderRadius = size === 'large' ? 0.72 : size === 'medium' ? 0.56 : 0.44;

    const tree: ChoppableTree = {
      id,
      species,
      size,
      x,
      z,
      scale,
      hp: maxHp,
      maxHp,
      state: 'standing',
      isNaturalOuter,
      isSapling: isPlanted,
      growthProgress: isPlanted ? 0.15 : 1.0,
      shakeTimer: 0,
      fallProgress: 0,
      fallDirX: 1,
      fallDirZ: 0,
      regrowTimer: 0,
      root,
      trunkPivot,
      stumpGroup,
      collider: {
        kind: 'circle',
        id: `col-${id}`,
        x,
        z,
        radius: colliderRadius,
      },
    };

    this.rebuildTreeVisual(tree);
    this.trees.set(id, tree);
    if (isPlanted) this.plantedIds.add(id);
    return tree;
  }

  private rebuildTreeVisual(tree: ChoppableTree): void {
    while (tree.trunkPivot.children.length > 0) {
      tree.trunkPivot.remove(tree.trunkPivot.children.pop()!);
    }
    while (tree.stumpGroup.children.length > 0) {
      tree.stumpGroup.remove(tree.stumpGroup.children.pop()!);
    }

    const s = tree.scale;
    const growthScale = tree.isSapling ? 0.35 + tree.growthProgress * 0.65 : 1.0;
    const totalScale = s * growthScale;
    const barkMat =
      tree.species === 'birch'
        ? this.birchBarkMat
        : tree.species === 'pine'
        ? this.pineBarkMat
        : this.barkMat;

    const radialSegs = this.quality === 'low' ? 6 : this.quality === 'medium' ? 8 : 11;

    // ---- Separate Stump with cut-ring top & mossy roots ----
    const stumpR = 0.34 * totalScale;
    const stumpH = 0.46 * totalScale;
    const stumpBody = new THREE.Mesh(
      new THREE.CylinderGeometry(stumpR * 0.92, stumpR * 1.24, stumpH, radialSegs),
      barkMat
    );
    stumpBody.position.y = stumpH * 0.5;
    stumpBody.castShadow = true;
    stumpBody.receiveShadow = true;
    tree.stumpGroup.add(stumpBody);

    const cutTop = new THREE.Mesh(
      new THREE.CircleGeometry(stumpR * 0.88, radialSegs),
      this.cutRingMat
    );
    cutTop.rotation.x = -Math.PI / 2;
    cutTop.position.y = stumpH + 0.01;
    tree.stumpGroup.add(cutTop);

    // Concentric wood growth ring accent + moss patch on stump
    if (this.quality !== 'low') {
      const innerRing = new THREE.Mesh(
        new THREE.RingGeometry(stumpR * 0.34, stumpR * 0.44, radialSegs),
        barkMat
      );
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.y = stumpH + 0.015;
      tree.stumpGroup.add(innerRing);

      const moss = new THREE.Mesh(
        new THREE.SphereGeometry(stumpR * 0.55, 7, 5),
        this.mossMat
      );
      moss.scale.set(1.2, 0.42, 0.85);
      moss.position.set(stumpR * 0.72, 0.12 * totalScale, stumpR * 0.35);
      tree.stumpGroup.add(moss);
    }

    // ---- Upper Trunk & Canopy (pivots cleanly from stump top when falling) ----
    tree.trunkPivot.position.y = stumpH * 0.88;

    const trunkH = (tree.species === 'pine' ? 3.5 : tree.species === 'birch' ? 3.3 : 2.65) * totalScale;
    const trunkTopR = (tree.species === 'birch' ? 0.14 : 0.2) * totalScale;
    const trunkBotR = stumpR * 0.9;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(trunkTopR, trunkBotR, trunkH, radialSegs),
      barkMat
    );
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.trunkPivot.add(trunk);

    // Subtle organic fork branches on medium/high quality
    if (this.quality !== 'low' && tree.species !== 'pine') {
      const b1 = new THREE.Mesh(
        new THREE.CylinderGeometry(trunkTopR * 0.55, trunkTopR * 0.85, trunkH * 0.42, 6),
        barkMat
      );
      b1.position.set(0.32 * totalScale, trunkH * 0.76, 0.1 * totalScale);
      b1.rotation.z = -0.52;
      const b2 = b1.clone();
      b2.position.set(-0.28 * totalScale, trunkH * 0.72, -0.14 * totalScale);
      b2.rotation.z = 0.48;
      tree.trunkPivot.add(b1, b2);
    }

    // Stable forms across saves, growth and detail levels, independent of world generation RNG.
    const seed = tree.x * 12.9898 + tree.z * 78.233;
    const variation = (index: number) => THREE.MathUtils.euclideanModulo(
      Math.sin(seed + index * 19.19) * 43758.5453, 1
    );
    const turn = variation(0) * Math.PI * 2;
    const spread = 0.89 + variation(1) * 0.22;
    const height = 0.88 + variation(2) * 0.24;

    const baseHex = this.foliageMats[tree.species].color.getHex();
    const variedColor = varyStorybookColor(baseHex, tree.x * 1.7 + tree.z * 2.3, 0.02, 0.05);
    const leafMat = this.foliageMats[tree.species].clone();
    leafMat.color.copy(variedColor).multiplyScalar(0.86);
    leafMat.metalness = 0;
    leafMat.roughness = 0.95;

    if (tree.species === 'pine') {
      const tiers = this.quality === 'low' ? 3 : 4;
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1);
        const coneR = (1.85 - t * 0.98) * totalScale * spread;
        const coneH = (2.15 - t * 0.28) * totalScale * height;
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(coneR, coneH, this.quality === 'low' ? 6 : 8),
          leafMat
        );
        cone.rotation.y = turn + i * 0.51;
        cone.position.y = trunkH * 0.52 + t * 2.85 * totalScale * height;
        cone.castShadow = true;
        cone.receiveShadow = true;
        tree.trunkPivot.add(cone);
      }
    } else if (tree.species === 'willow') {
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(1.75 * totalScale, radialSegs, 7),
        leafMat
      );
      crown.scale.set(1.28 * spread, 0.72 * height, 1.06);
      crown.rotation.y = turn;
      crown.receiveShadow = true;
      crown.position.y = trunkH + 0.65 * totalScale;
      crown.castShadow = true;
      tree.trunkPivot.add(crown);

      const drapeCount = this.quality === 'low' ? 5 : 8;
      for (let i = 0; i < drapeCount; i++) {
        const a = (i / drapeCount) * Math.PI * 2;
        const drape = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45 * totalScale, 0.06 * totalScale, 2.4 * totalScale, 6),
          leafMat
        );
        drape.castShadow = drape.receiveShadow = true;
        drape.scale.y = 0.78 + variation(i + 3) * 0.46;
        drape.position.set(
          Math.cos(a) * 1.38 * totalScale,
          trunkH + (0.94 - 1.2 * drape.scale.y) * totalScale,
          Math.sin(a) * 1.38 * totalScale
        );
        tree.trunkPivot.add(drape);
      }
    } else {
      // Birch spires, spreading oaks, low fruit trees and broad blossom sprays.
      const [width, rise, reach] = {
        birch: [0.95, 1.72, 0.68],
        oak: [1.56, 1.23, 1.25],
        apple: [1.24, 1.08, 0.93],
        blossom: [1.48, 0.93, 1.32],
      }[tree.species];
      const lobes = this.quality === 'low' ? 2 : 4;
      const detail = this.quality === 'high' ? 2 : 1;
      for (let i = 0; i <= lobes; i++) {
        const angle = turn + i * 2.4;
        const radius = i === 0 ? 0 : reach * spread * (0.78 + variation(i + 3) * 0.36);
        const size = i === 0 ? 1 : 0.6 + variation(i + 8) * 0.19;
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1, detail), leafMat);
        puff.scale.set(width * spread, rise * height, width * 0.92).multiplyScalar(totalScale * size);
        puff.rotation.y = angle;
        puff.position.set(
          Math.cos(angle) * radius * totalScale,
          trunkH + totalScale * rise * (i === 0 ? 0.86 : 0.1 + variation(i + 14) * 0.55),
          Math.sin(angle) * radius * totalScale
        );
        puff.castShadow = puff.receiveShadow = true;
        tree.trunkPivot.add(puff);
      }

      // Red orchard apples visible in the canopy
      if (tree.species === 'apple') {
        const appleCount = this.quality === 'low' ? 4 : 7;
        for (let i = 0; i < appleCount; i++) {
          const a = (i / appleCount) * Math.PI * 2 + 0.4;
          const apple = new THREE.Mesh(new THREE.SphereGeometry(0.14 * totalScale, 6, 5), this.appleMat);
          apple.position.set(
            Math.cos(a) * 1.18 * totalScale,
            trunkH + (0.35 + (i % 3) * 0.35) * totalScale,
            Math.sin(a) * 1.18 * totalScale
          );
          tree.trunkPivot.add(apple);
        }
      }
    }

    this.syncTreeVisibility(tree);
  }

  private syncTreeVisibility(tree: ChoppableTree): void {
    tree.root.visible = tree.state !== 'cleared';
    tree.stumpGroup.visible = tree.state === 'standing' || tree.state === 'falling' || tree.state === 'stump';
    tree.trunkPivot.visible = tree.state === 'standing' || tree.state === 'falling';
  }

  public getActiveColliders(): Collider[] {
    const out: Collider[] = [];
    for (const tree of this.trees.values()) {
      if (tree.state !== 'cleared') {
        out.push(tree.collider);
      }
    }
    return out;
  }

  public getBlossomPositions(): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (const tree of this.trees.values()) {
      if (tree.state === 'standing' && tree.species === 'blossom') {
        out.push(new THREE.Vector3(tree.x, getTerrainHeight(tree.x, tree.z) + 3.2 * tree.scale, tree.z));
      }
    }
    return out;
  }

  public getSheddingTreePositions(): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (const tree of this.trees.values()) {
      if (tree.state === 'standing' && (tree.species === 'oak' || tree.species === 'birch' || tree.species === 'apple')) {
        out.push(new THREE.Vector3(tree.x, getTerrainHeight(tree.x, tree.z) + 3.0 * tree.scale, tree.z));
      }
    }
    return out;
  }

  public findNearestTree(
    x: number,
    z: number,
    maxDist: number,
    includeStumps = false
  ): ChoppableTree | null {
    let best: ChoppableTree | null = null;
    let bestDist = maxDist;
    for (const tree of this.trees.values()) {
      if (tree.state === 'cleared' || tree.state === 'falling') continue;
      if (tree.state === 'stump' && !includeStumps) continue;
      const d = Math.hypot(tree.x - x, tree.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = tree;
      }
    }
    return best;
  }

  /** Raycast helper for First-person crosshair & direct click targeting on trees or stumps. */
  public findTreeAlongRay(
    ray: THREE.Ray,
    maxDist: number,
    includeStumps = false
  ): ChoppableTree | null {
    let best: ChoppableTree | null = null;
    let bestT = maxDist;
    for (const tree of this.trees.values()) {
      if (tree.state === 'cleared' || tree.state === 'falling') continue;
      if (tree.state === 'stump' && !includeStumps) continue;
      const baseY = getTerrainHeight(tree.x, tree.z);
      const centerY = tree.state === 'stump' ? baseY + 0.35 : baseY + 1.9 * tree.scale;
      const radius = tree.state === 'stump' ? 0.72 * tree.scale : 1.35 * tree.scale;
      this._raySphere.center.set(tree.x, centerY, tree.z);
      this._raySphere.radius = radius;
      if (ray.intersectSphere(this._raySphere, this._rayTarget)) {
        const dist = ray.origin.distanceTo(this._rayTarget);
        if (dist < bestT) {
          bestT = dist;
          best = tree;
        }
      }
    }
    return best;
  }

  public hitTree(
    treeId: string,
    damage: number,
    fromX: number,
    fromZ: number,
    isPointOwned: (x: number, z: number) => boolean
  ): TreeHitResult {
    const tree = this.trees.get(treeId);
    if (!tree || tree.state !== 'standing') {
      return {
        ok: false,
        reason: 'No standing tree there.',
        felled: false,
        treeName: '',
        hp: 0,
        maxHp: 1,
        x: fromX,
        y: 0,
        z: fromZ,
        drops: [],
      };
    }

    if (!isPointOwned(tree.x, tree.z)) {
      return {
        ok: false,
        reason: 'Cannot chop trees on unowned land — buy this plot on the Land Map (M).',
        felled: false,
        treeName: SPECIES_LABELS[tree.species],
        hp: tree.hp,
        maxHp: tree.maxHp,
        x: tree.x,
        y: getTerrainHeight(tree.x, tree.z) + 1.4,
        z: tree.z,
        drops: [],
      };
    }

    tree.hp = Math.max(0, tree.hp - damage);
    tree.shakeTimer = 0.28;
    this.activeHudTreeId = tree.id;
    this.activeHudTimer = 3.2;

    const hitY = getTerrainHeight(tree.x, tree.z) + 1.3;
    if (tree.hp > 0) {
      return {
        ok: true,
        felled: false,
        treeName: SPECIES_LABELS[tree.species],
        hp: tree.hp,
        maxHp: tree.maxHp,
        x: tree.x,
        y: hitY,
        z: tree.z,
        drops: [],
      };
    }

    // Fell the tree smoothly away from the player!
    tree.state = 'falling';
    tree.fallProgress = 0;
    const dx = tree.x - fromX;
    const dz = tree.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    tree.fallDirX = dx / len;
    tree.fallDirZ = dz / len;

    const drops = this.rollTreeDrops(tree);
    return {
      ok: true,
      felled: true,
      treeName: SPECIES_LABELS[tree.species],
      hp: 0,
      maxHp: tree.maxHp,
      x: tree.x,
      y: hitY,
      z: tree.z,
      drops,
    };
  }

  private rollTreeDrops(tree: ChoppableTree): Array<{ itemId: ItemId; count: number }> {
    const logs = tree.size === 'large' ? 5 : tree.size === 'medium' ? 3 : 2;
    const branches = tree.size === 'large' ? 3 : 2;
    const drops: Array<{ itemId: ItemId; count: number }> = [
      { itemId: 'log', count: logs },
      { itemId: 'branch', count: branches },
    ];
    if (tree.species === 'apple') {
      drops.push({ itemId: 'tree_sapling', count: 1 });
      drops.push({ itemId: 'crop_strawberry', count: 2 + Math.floor(Math.random() * 2) });
    }
    if (tree.species === 'pine') {
      drops.push({ itemId: 'resin', count: 1 + (Math.random() < 0.5 ? 1 : 0) });
    }
    if (Math.random() < 0.22) {
      drops.push({ itemId: 'birds_nest', count: 1 });
    }
    if (Math.random() < 0.45) {
      drops.push({ itemId: 'tree_sapling', count: 1 });
    }
    return drops;
  }

  /** Remove a mossy tree stump with the Shovel, clearing its collider & granting wood + soil. */
  public removeStump(
    treeId: string,
    isPointOwned: (x: number, z: number) => boolean
  ): StumpRemoveResult {
    const tree = this.trees.get(treeId);
    if (!tree || tree.state !== 'stump') {
      return { ok: false, reason: 'No stump to dig out here.', x: 0, z: 0, drops: [] };
    }
    if (!isPointOwned(tree.x, tree.z)) {
      return { ok: false, reason: 'Unowned land.', x: tree.x, z: tree.z, drops: [] };
    }
    tree.state = 'cleared';
    tree.regrowTimer = tree.isNaturalOuter ? CONFIG.forestry.regrowIntervalSeconds : 0;
    this.syncTreeVisibility(tree);
    return {
      ok: true,
      x: tree.x,
      z: tree.z,
      drops: [
        { itemId: 'log', count: 1 },
        { itemId: 'soil', count: 1 },
      ],
    };
  }

  public plantSapling(x: number, z: number, species: TreeSpecies = 'oak'): ChoppableTree {
    const id = `tree_planted_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    return this.spawnTree(id, species, 'medium', x, z, 1.0, false, true);
  }

  /** Returns active tree health bar data for the HUD if a tree was recently struck. */
  public getActiveHealthBar(): { name: string; hp: number; maxHp: number; species: string } | null {
    if (!this.activeHudTreeId || this.activeHudTimer <= 0) return null;
    const t = this.trees.get(this.activeHudTreeId);
    if (!t || t.state !== 'standing' || t.hp <= 0) return null;
    return {
      name: SPECIES_LABELS[t.species],
      hp: Math.ceil(t.hp),
      maxHp: t.maxHp,
      species: t.species,
    };
  }

  public update(dt: number, onTreeCrash?: (x: number, z: number) => void): void {
    if (this.activeHudTimer > 0) {
      this.activeHudTimer = Math.max(0, this.activeHudTimer - dt);
      if (this.activeHudTimer <= 0) this.activeHudTreeId = null;
    }

    for (const tree of this.trees.values()) {
      // Hit-shake wobble
      if (tree.shakeTimer > 0 && tree.state === 'standing') {
        tree.shakeTimer = Math.max(0, tree.shakeTimer - dt);
        const w = Math.sin(tree.shakeTimer * 48) * 0.085 * (tree.shakeTimer / 0.28);
        tree.trunkPivot.rotation.z = w;
        tree.trunkPivot.rotation.x = w * 0.5;
      } else if (tree.state === 'standing') {
        tree.trunkPivot.rotation.set(0, 0, 0);
      }

      // Smooth accelerating directional fall away from player
      if (tree.state === 'falling') {
        tree.fallProgress += dt / 1.05;
        const p = Math.min(1, tree.fallProgress);
        const eased = p * p; // accelerating gravity fall
        const tilt = eased * (Math.PI * 0.49);
        // Rotate around axis perpendicular to fallDir
        tree.trunkPivot.rotation.set(tree.fallDirZ * tilt, 0, -tree.fallDirX * tilt);
        if (p >= 1) {
          tree.state = 'stump';
          tree.trunkPivot.rotation.set(0, 0, 0);
          this.syncTreeVisibility(tree);
          onTreeCrash?.(tree.x, tree.z);
        }
      }

      // Planted saplings grow into full trees over ~90 seconds
      if (tree.state === 'standing' && tree.isSapling && tree.growthProgress < 1) {
        const prevStep = Math.floor(tree.growthProgress * 4);
        tree.growthProgress = Math.min(1, tree.growthProgress + dt / 90);
        const nextStep = Math.floor(tree.growthProgress * 4);
        if (nextStep !== prevStep) {
          if (tree.growthProgress >= 1) tree.isSapling = false;
          this.rebuildTreeVisual(tree);
        }
      }

      // Slow natural regrowth on cleared outer-forest trees
      if (tree.state === 'cleared' && tree.isNaturalOuter && tree.regrowTimer > 0) {
        tree.regrowTimer -= dt;
        if (tree.regrowTimer <= 0) {
          tree.state = 'standing';
          tree.hp = tree.maxHp;
          tree.isSapling = true;
          tree.growthProgress = 0.2;
          this.rebuildTreeVisual(tree);
        }
      }
    }
  }

  public clearAll(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children.pop()!);
    }
    this.trees.clear();
    this.plantedIds.clear();
    this.activeHudTreeId = null;
    this.activeHudTimer = 0;
  }

  public serialize(): SerializedForestry {
    const modified: SerializedForestry['modified'] = [];
    for (const t of this.trees.values()) {
      const isPlanted = this.plantedIds.has(t.id);
      if (isPlanted || t.state !== 'standing' || t.hp < t.maxHp) {
        modified.push({
          id: t.id,
          state: t.state === 'falling' ? 'stump' : t.state,
          hp: t.hp,
          ...(isPlanted
            ? {
                species: t.species,
                size: t.size,
                x: t.x,
                z: t.z,
                scale: t.scale,
                isPlanted: true,
                growthProgress: t.growthProgress,
              }
            : {}),
        });
      }
    }
    return { modified };
  }

  public loadState(data: SerializedForestry | undefined | null): void {
    if (!data || !Array.isArray(data.modified)) return;
    for (const m of data.modified) {
      if (m.isPlanted && m.species && m.size && Number.isFinite(m.x) && Number.isFinite(m.z)) {
        const spawned = this.spawnTree(
          m.id,
          m.species,
          m.size,
          m.x!,
          m.z!,
          m.scale ?? 1,
          false,
          true
        );
        spawned.growthProgress = m.growthProgress ?? 1;
        spawned.isSapling = spawned.growthProgress < 1;
        spawned.state = m.state;
        spawned.hp = m.hp;
        this.rebuildTreeVisual(spawned);
        continue;
      }
      const existing = this.trees.get(m.id);
      if (existing) {
        existing.state = m.state;
        existing.hp = m.hp;
        this.syncTreeVisibility(existing);
      }
    }
  }
}

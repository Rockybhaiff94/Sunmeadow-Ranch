import {climate,type Atmosphere} from './climate'
import * as THREE from 'three';
import { CONFIG } from './config';
import type { MaterialLibrary } from './materials';
import type { AmbientLifeLevel } from './settings';
import {
  PALETTE,
  STORYBOOK_UNIFORMS,
  varyStorybookColor,
} from './storybookStyle';
import {
  CITY_ROAD_END_Z,
  RANCH_GATE_Z,
  getCityRoadCenterX,
  getOrganicRanchRadius,
  getTerrainHeight,
  isOnCityRoadCorridor,
} from './terrain';
import type { DayNightLighting } from './timeCycle';

export type StorybookTreeSpecies =
  | 'apple'
  | 'blossom'
  | 'oak'
  | 'pear'
  | 'birch'
  | 'pine'
  | 'willow'
  | 'sapling';

export interface BuiltStorybookTree {
  root: THREE.Group;
  stumpGroup: THREE.Group;
  canopyGroup: THREE.Group;
  species: StorybookTreeSpecies;
  swayPhase: number;
}

function addM(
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
 * Builds one of the 8 storybook tree species matching the watercolour reference sheets:
 * - Flared root buttresses & separate stumpGroup (ready for Stage 8 tree chopping & stump removal!)
 * - Curved/forked trunks & clustered multi-puff sunlit/mid/deep canopies
 * - Thin warm-brown inverted-hull outlines on hero silhouettes
 */
export function buildStorybookTree(
  species: StorybookTreeSpecies,
  mats: MaterialLibrary,
  seed = 1,
  withOutline = true
): BuiltStorybookTree {
  const root = new THREE.Group();
  const stumpGroup = new THREE.Group();
  const canopyGroup = new THREE.Group();
  root.add(stumpGroup, canopyGroup);

  const { geo } = mats;
  const isBirch = species === 'birch' || species === 'pear';
  const barkMat = isBirch ? mats.birchBark : mats.bark;
  const barkOutlineHex = isBirch ? PALETTE.stoneWarm : PALETTE.barkWarm;

  if (species === 'sapling') {
    // Soil mound + delicate forked sapling (matching reference sheet)
    const mound = addM(stumpGroup, geo.dodecahedron(0.46, 0), mats.soilTilled, 0, 0.08, 0, false, true);
    mound.scale.set(1.25, 0.36, 1.15);
    const stem = addM(canopyGroup, geo.cylinder(0.04, 0.075, 1.15, 6), mats.bark, 0, 0.62, 0);
    stem.rotation.z = 0.06;
    const b1 = addM(canopyGroup, geo.cylinder(0.025, 0.04, 0.52, 5), mats.bark, 0.16, 0.92, 0.04);
    b1.rotation.z = -0.62;
    const b2 = addM(canopyGroup, geo.cylinder(0.025, 0.04, 0.48, 5), mats.bark, -0.15, 0.85, -0.05);
    b2.rotation.z = 0.58;
    const leafGeo = geo.dodecahedron(0.24, 0);
    const leaves: [number, number, number, number][] = [
      [0.02, 1.32, 0, 0.9],
      [0.34, 1.12, 0.06, 0.82],
      [-0.31, 1.06, -0.06, 0.8],
      [0.14, 1.24, -0.18, 0.72],
    ];
    for (const [lx, ly, lz, ls] of leaves) {
      const lm = addM(canopyGroup, leafGeo, mats.leafSunlit, lx, ly, lz, false, true);
      lm.scale.set(ls * 1.15, ls * 0.72, ls);
    }
    return { root, stumpGroup, canopyGroup, species, swayPhase: seed * 1.73 };
  }

  // Shared stump with flared roots (kept visible when Stage 8 chops the tree)
  const stump = addM(stumpGroup, geo.cylinder(0.26, 0.38, 0.52, 7), barkMat, 0, 0.26, 0);
  const rootGeo = geo.box(0.22, 0.24, 0.44);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + (seed % 1.3);
    const rf = addM(
      stumpGroup,
      rootGeo,
      barkMat,
      Math.cos(a) * 0.34,
      0.11,
      Math.sin(a) * 0.34,
      false,
      true
    );
    rf.rotation.y = -a + Math.PI / 2;
    rf.rotation.x = 0.45;
  }
  // Cut-wood top ring inside stump
  addM(stumpGroup, geo.cylinder(0.22, 0.22, 0.04, 7), mats.woodLight, 0, 0.51, 0, false, false);
  if (withOutline) {
    mats.attachOutline(stump, barkOutlineHex, 0.024);
  }

  if (species === 'pine') {
    const trunk = addM(canopyGroup, geo.cylinder(0.16, 0.28, 2.2, 7), mats.bark, 0, 1.48, 0);
    if (withOutline) mats.attachOutline(trunk, PALETTE.barkWarm, 0.022);
    const tiers: [number, number, number, THREE.MeshToonMaterial][] = [
      [1.75, 2.15, 2.35, mats.leafDeep],
      [1.42, 1.85, 3.45, mats.pineLeaves],
      [1.06, 1.55, 4.45, mats.leafMid],
      [0.66, 1.18, 5.3, mats.leafBright],
    ];
    for (const [rad, h, y, mat] of tiers) {
      const cone = addM(canopyGroup, geo.cone(rad, h, 8), mat, 0, y, 0);
      cone.rotation.y = y * 0.7;
      if (withOutline) mats.attachOutline(cone, 0x192017, 0.024);
    }
    return { root, stumpGroup, canopyGroup, species, swayPhase: seed * 1.31 };
  }

  // Broadleaf / Fruit / Willow / Birch trunks with forked storybook boughs
  const trunkH = species === 'birch' ? 2.65 : species === 'willow' ? 2.1 : 1.95;
  const trunk = addM(
    canopyGroup,
    geo.cylinder(species === 'birch' ? 0.16 : 0.22, 0.28, trunkH, 7),
    barkMat,
    0,
    0.45 + trunkH * 0.5,
    0
  );
  trunk.rotation.z = ((seed % 3) - 1) * 0.045;
  if (withOutline) mats.attachOutline(trunk, barkOutlineHex, 0.024);

  const forkY = 0.45 + trunkH - 0.12;
  const boughGeo = geo.cylinder(0.09, 0.16, 1.05, 6);
  const b1 = addM(canopyGroup, boughGeo, barkMat, 0.34, forkY + 0.3, 0.12, false, true);
  b1.rotation.z = -0.58;
  b1.rotation.x = 0.15;
  const b2 = addM(canopyGroup, boughGeo, barkMat, -0.32, forkY + 0.28, -0.14, false, true);
  b2.rotation.z = 0.54;
  b2.rotation.x = -0.16;

  if (species === 'willow') {
    const crownY = forkY + 0.95;
    const puffGeo = geo.dodecahedron(1.22, 1);
    const mainPuff = addM(canopyGroup, puffGeo, mats.leafWillow, 0, crownY, 0);
    mainPuff.scale.set(1.35, 0.85, 1.35);
    if (withOutline) mats.attachOutline(mainPuff, 0x192017, 0.026);
    const frondGeo = geo.cylinder(0.08, 0.22, 2.35, 5);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = 1.18 + (i % 2) * 0.25;
      const frond = addM(
        canopyGroup,
        frondGeo,
        i % 2 === 0 ? mats.leafWillow : mats.leafSunlit,
        Math.cos(a) * r,
        crownY - 0.95,
        Math.sin(a) * r,
        false,
        true
      );
      frond.rotation.z = -Math.cos(a) * 0.14;
      frond.rotation.x = Math.sin(a) * 0.14;
    }
    return { root, stumpGroup, canopyGroup, species, swayPhase: seed * 1.19 };
  }

  // Clustered multi-puff storybook crown (matching apple, oak, blossom, pear, birch reference sheets!)
  const crownBaseY = forkY + 0.78;
  const puffBig = geo.dodecahedron(1.18, 1);
  const puffMed = geo.dodecahedron(0.86, 1);
  const puffSmall = geo.dodecahedron(0.62, 0);

  const primaryLeaf =
    species === 'oak'
      ? mats.leafBright
      : species === 'birch'
        ? mats.leafSunlit
        : species === 'blossom'
          ? mats.leafMid
          : mats.leafBright;
  const highlightLeaf = species === 'blossom' ? mats.blossomPink : mats.leafSunlit;
  const deepLeaf = species === 'birch' ? mats.leafBright : mats.leafMid;

  const puffs: [number, number, number, number, THREE.MeshToonMaterial, boolean][] = [
    [0, crownBaseY + 0.42, 0, 1.15, primaryLeaf, true],
    [0.88, crownBaseY + 0.02, 0.42, 0.95, primaryLeaf, true],
    [-0.86, crownBaseY + 0.06, 0.36, 0.92, deepLeaf, true],
    [0.24, crownBaseY + 0.08, -0.84, 0.94, deepLeaf, true],
    [-0.58, crownBaseY + 0.56, -0.35, 0.78, highlightLeaf, false],
    [0.52, crownBaseY + 0.62, 0.25, 0.76, highlightLeaf, false],
    [0.0, crownBaseY + 0.92, 0.08, 0.68, highlightLeaf, false],
  ];

  for (let i = 0; i < puffs.length; i++) {
    const [px, py, pz, sc, mat, outlined] = puffs[i];
    const g = i === 0 ? puffBig : i < 4 ? puffMed : puffSmall;
    const m = addM(canopyGroup, g, mat, px, py, pz, i < 4, true);
    m.scale.set(sc * 1.08, sc * 0.9, sc * 1.06);
    m.rotation.set(i * 0.5, seed + i * 0.9, 0);
    if (withOutline && outlined) {
      mats.attachOutline(m, 0x192017, 0.024);
    }
  }

  // Hanging apples, pears, or pink blossom clusters
  if (species === 'apple' || species === 'pear') {
    const fruitMat = species === 'apple' ? mats.appleRed : mats.pearYellow;
    const fruitGeo = geo.sphere(species === 'apple' ? 0.16 : 0.14, 7, 6);
    const spots: [number, number, number][] = [
      [0.95, crownBaseY - 0.18, 0.76],
      [-0.85, crownBaseY - 0.1, 0.74],
      [0.32, crownBaseY + 0.45, 0.98],
      [-0.36, crownBaseY + 0.26, 0.95],
      [1.12, crownBaseY + 0.34, -0.15],
      [-1.08, crownBaseY + 0.3, -0.25],
      [0.12, crownBaseY + 0.65, -0.92],
      [0.55, crownBaseY - 0.25, -0.68],
    ];
    for (const [fx, fy, fz] of spots) {
      const f = addM(canopyGroup, fruitGeo, fruitMat, fx, fy, fz, false, false);
      if (species === 'pear') f.scale.set(0.88, 1.24, 0.88);
    }
  } else if (species === 'blossom') {
    const flowerGeo = geo.dodecahedron(0.22, 0);
    const centerGeo = geo.sphere(0.075, 5, 5);
    const spots: [number, number, number][] = [
      [0.92, crownBaseY + 0.14, 0.72],
      [-0.82, crownBaseY + 0.22, 0.68],
      [0.22, crownBaseY + 0.68, 0.88],
      [-0.44, crownBaseY + 0.76, 0.52],
      [0.72, crownBaseY + 0.56, -0.58],
      [-0.68, crownBaseY + 0.34, -0.66],
      [0.05, crownBaseY + 1.05, -0.12],
      [1.06, crownBaseY - 0.12, 0.1],
      [-1.05, crownBaseY - 0.08, -0.05],
    ];
    for (const [fx, fy, fz] of spots) {
      addM(canopyGroup, flowerGeo, mats.blossomPink, fx, fy, fz, false, false);
      addM(canopyGroup, centerGeo, mats.dandelionYellow, fx, fy + 0.05, fz + 0.12, false, false);
    }
  }

  return { root, stumpGroup, canopyGroup, species, swayPhase: seed * 1.47 };
}

/** Berry bush with clustered green foliage and ruby berries (reference sheet). */
export function buildBerryBush(mats: MaterialLibrary, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const main = addM(g, geo.dodecahedron(0.66, 1), mats.leafMid, 0, 0.44, 0);
  main.scale.set(1.22, 0.86, 1.12);
  mats.attachOutline(main, PALETTE.leafDeep, 0.02);
  addM(g, geo.dodecahedron(0.45, 0), mats.leafBright, 0.38, 0.4, 0.22, false, true);
  addM(g, geo.dodecahedron(0.42, 0), mats.leafSunlit, -0.32, 0.52, -0.12, false, true);
  const berryGeo = geo.sphere(0.068, 6, 5);
  for (let i = 0; i < 8; i++) {
    const a = i * 0.85 + seed;
    addM(g, berryGeo, mats.berryRed, Math.cos(a) * 0.58, 0.34 + (i % 3) * 0.16, Math.sin(a) * 0.52, false, false);
  }
  return g;
}

/** Flowering storybook bush with yellow or white blossoms (reference sheet). */
export function buildFlowerBush(mats: MaterialLibrary, white = false, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const main = addM(g, geo.dodecahedron(0.64, 1), mats.leafBright, 0, 0.42, 0);
  main.scale.set(1.28, 0.82, 1.12);
  mats.attachOutline(main, PALETTE.leafDeep, 0.02);
  addM(g, geo.dodecahedron(0.44, 0), mats.leafSunlit, -0.34, 0.45, 0.18, false, true);
  const fMat = white ? mats.daisyWhite : mats.dandelionYellow;
  const fGeo = geo.dodecahedron(0.095, 0);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.92 + seed;
    addM(g, fGeo, fMat, Math.cos(a) * 0.58, 0.38 + (i % 3) * 0.15, Math.sin(a) * 0.5, false, false);
  }
  return g;
}

/** Arching woodland fern cluster (reference sheet). */
export function buildFernCluster(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const frondGeo = geo.box(0.18, 0.04, 0.85);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const f = addM(
      g,
      frondGeo,
      i % 2 === 0 ? mats.leafMid : mats.leafBright,
      Math.cos(a) * 0.36,
      0.18 + (i % 2) * 0.06,
      Math.sin(a) * 0.36,
      false,
      true
    );
    f.rotation.y = -a + Math.PI / 2;
    f.rotation.x = 0.42;
  }
  return g;
}

/** Hollow mossy fallen log with red-capped spotted mushrooms (reference sheet!). */
export function buildHollowMossyLog(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const logBody = addM(g, geo.cylinder(0.42, 0.46, 2.35, 9), mats.bark, 0, 0.38, 0);
  logBody.rotation.z = Math.PI / 2;
  mats.attachOutline(logBody, PALETTE.barkWarm, 0.022);
  // Dark hollow end openings
  const hollow = addM(g, geo.cylinder(0.28, 0.28, 2.39, 8), mats.woodDark, 0, 0.38, 0, false, false);
  hollow.rotation.z = Math.PI / 2;
  // Moss blanket draped on top
  const moss1 = addM(g, geo.dodecahedron(0.38, 0), mats.mossGreen, 0.15, 0.72, 0.04, false, true);
  moss1.scale.set(1.75, 0.35, 0.9);
  // Little side twig
  const twig = addM(g, geo.cylinder(0.04, 0.06, 0.55, 5), mats.bark, 0.62, 0.85, -0.1, false, true);
  twig.rotation.z = -0.5;
  // Pair of spotted storybook mushrooms
  for (const [mx, my, mz, ms] of [
    [-0.36, 0.84, 0.05, 1.0],
    [-0.14, 0.8, -0.14, 0.74],
  ] as [number, number, number, number][]) {
    addM(g, geo.cylinder(0.045 * ms, 0.06 * ms, 0.2 * ms, 6), mats.barnTrim, mx, my, mz, false, false);
    const cap = addM(g, geo.cone(0.16 * ms, 0.14 * ms, 7), mats.appleRed, mx, my + 0.13 * ms, mz, false, false);
    cap.scale.set(1.1, 0.85, 1.1);
    addM(g, geo.sphere(0.025 * ms, 5, 4), mats.barnTrim, mx + 0.06 * ms, my + 0.14 * ms, mz + 0.05 * ms, false, false);
  }
  return g;
}

/** Wooden wheelbarrow overflowing with fresh carrots, cabbage & radishes (reference sheet!). */
export function buildWheelbarrowProp(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  // Angled wooden trough
  const tray = addM(g, geo.box(1.05, 0.44, 0.68), mats.woodMedium, 0, 0.54, 0);
  tray.rotation.z = 0.08;
  mats.attachOutline(tray, PALETTE.woodDark, 0.018);
  // Handles
  for (const hz of [-0.26, 0.26]) {
    addM(g, geo.box(1.72, 0.07, 0.07), mats.woodDark, 0.12, 0.44, hz, false, true);
    addM(g, geo.box(0.07, 0.38, 0.07), mats.woodDark, 0.42, 0.2, hz, false, true);
  }
  // Front spoked wheel
  const wheel = addM(g, geo.cylinder(0.28, 0.28, 0.09, 10), mats.woodDark, -0.66, 0.28, 0);
  wheel.rotation.x = Math.PI / 2;
  const hub = addM(g, geo.cylinder(0.16, 0.16, 0.11, 8), mats.woodLight, -0.66, 0.28, 0, false, false);
  hub.rotation.x = Math.PI / 2;
  // Harvest veggies piled inside
  addM(g, geo.dodecahedron(0.24, 0), mats.cabbageGreen, -0.18, 0.82, -0.05, false, false);
  const carrot = addM(g, geo.cone(0.09, 0.42, 6), mats.carrotOrange, 0.24, 0.84, 0.1, false, false);
  carrot.rotation.z = -0.7;
  addM(g, geo.cone(0.1, 0.24, 5), mats.leafSunlit, 0.42, 0.96, 0.1, false, false);
  addM(g, geo.sphere(0.12, 6, 5), mats.radishPink, 0.1, 0.8, -0.16, false, false);
  return g;
}

/** Wooden beehive on stilts with painted flower garland (reference sheet!). */
export function buildBeehiveProp(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  // Four short legs
  for (const lx of [-0.3, 0.3]) {
    for (const lz of [-0.26, 0.26]) {
      addM(g, geo.box(0.08, 0.36, 0.08), mats.woodDark, lx, 0.18, lz);
    }
  }
  addM(g, geo.box(0.84, 0.08, 0.72), mats.woodMedium, 0, 0.38, 0);
  const box = addM(g, geo.box(0.72, 0.76, 0.62), mats.woodLight, 0, 0.8, 0);
  mats.attachOutline(box, PALETTE.woodDark, 0.018);
  // Sloped gable roof
  const r1 = addM(g, geo.box(0.56, 0.08, 0.78), mats.woodMedium, -0.22, 1.32, 0);
  r1.rotation.z = 0.52;
  const r2 = addM(g, geo.box(0.56, 0.08, 0.78), mats.woodMedium, 0.22, 1.32, 0);
  r2.rotation.z = -0.52;
  // Little dark bee entrance hole
  addM(g, geo.sphere(0.065, 6, 5), mats.woodDark, 0, 1.02, 0.31, false, false);
  // Flower garland across front
  const garlandCols = [mats.blossomPink, mats.dandelionYellow, mats.blossomPink, mats.daisyWhite];
  for (let i = 0; i < 4; i++) {
    addM(g, geo.sphere(0.055, 5, 4), garlandCols[i], -0.24 + i * 0.16, 0.82 - Math.abs(i - 1.5) * 0.03, 0.33, false, false);
  }
  return g;
}

/** Wooden produce crate filled with carrots, tomatoes & cabbage (reference sheet). */
export function buildProduceCrateProp(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const body = addM(g, geo.box(0.82, 0.54, 0.62), mats.woodLight, 0, 0.27, 0);
  mats.attachOutline(body, PALETTE.woodDark, 0.016);
  for (const sy of [0.14, 0.4]) {
    addM(g, geo.box(0.86, 0.05, 0.66), mats.woodMedium, 0, sy, 0, false, true);
  }
  addM(g, geo.dodecahedron(0.18, 0), mats.cabbageGreen, -0.2, 0.58, 0, false, false);
  addM(g, geo.sphere(0.11, 6, 5), mats.appleRed, 0.02, 0.56, 0.12, false, false);
  const car = addM(g, geo.cone(0.07, 0.32, 6), mats.carrotOrange, 0.22, 0.58, -0.04, false, false);
  car.rotation.z = -0.35;
  addM(g, geo.cone(0.08, 0.18, 5), mats.leafSunlit, 0.28, 0.74, -0.04, false, false);
  return g;
}

/** Galvanized storybook watering can + garden trowel (reference sheet). */
export function buildWateringCanProp(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const can = addM(g, geo.cylinder(0.2, 0.24, 0.38, 9), mats.metalSteel, 0, 0.19, 0);
  mats.attachOutline(can, PALETTE.ironSoft, 0.014);
  const spout = addM(g, geo.cylinder(0.035, 0.055, 0.42, 6), mats.metalSteel, -0.28, 0.24, 0, false, false);
  spout.rotation.z = 0.82;
  addM(g, geo.cylinder(0.08, 0.045, 0.08, 7), mats.metalDark, -0.45, 0.39, 0, false, false);
  // Trowel leaning beside it
  const trowel = addM(g, geo.box(0.12, 0.03, 0.34), mats.metalSteel, 0.36, 0.04, 0.14, false, false);
  trowel.rotation.y = 0.4;
  const handle = addM(g, geo.cylinder(0.035, 0.035, 0.2, 6), mats.woodMedium, 0.46, 0.06, 0.28, false, false);
  handle.rotation.x = Math.PI / 2;
  handle.rotation.z = -0.4;
  return g;
}

/** Cozy stacked firewood pile beside the cottage. */
export function buildFirewoodStack(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const logGeo = geo.cylinder(0.11, 0.11, 0.72, 6);
  const rows = [4, 3, 2];
  rows.forEach((cnt, r) => {
    for (let i = 0; i < cnt; i++) {
      const lx = (i - (cnt - 1) * 0.5) * 0.22;
      const ly = 0.11 + r * 0.18;
      const m = addM(g, logGeo, r % 2 === 0 ? mats.bark : mats.woodMedium, lx, ly, 0);
      m.rotation.x = Math.PI / 2;
    }
  });
  return g;
}

/** Country washing line strung between two crooked posts with colourful linens. */
export function buildWashingLineProp(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  addM(g, geo.cylinder(0.06, 0.08, 2.2, 6), mats.woodDark, -1.65, 1.1, 0);
  addM(g, geo.cylinder(0.06, 0.08, 2.2, 6), mats.woodDark, 1.65, 1.1, 0);
  addM(g, geo.box(3.3, 0.025, 0.025), mats.rope, 0, 2.04, 0, false, false);
  const clothMats = [mats.barnTrim, mats.awningBlue, mats.blossomPink, mats.strawHat];
  clothMats.forEach((cm, idx) => {
    const cx = -1.05 + idx * 0.7;
    const h = idx % 2 === 0 ? 0.62 : 0.48;
    const cloth = addM(g, geo.box(0.46, h, 0.04), cm, cx, 2.02 - h * 0.5, 0, false, true);
    cloth.rotation.x = 0.08 * (idx % 2 === 0 ? 1 : -1);
  });
  return g;
}

/** Rustic wooden mailbox with red flag. */
export function buildMailboxProp(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  addM(g, geo.box(0.12, 1.15, 0.12), mats.woodDark, 0, 0.57, 0);
  const box = addM(g, geo.box(0.34, 0.28, 0.54), mats.woodLight, 0, 1.24, 0);
  mats.attachOutline(box, PALETTE.woodDark, 0.015);
  addM(g, geo.box(0.04, 0.24, 0.07), mats.barnRed, 0.2, 1.32, 0.06, false, false);
  return g;
}

/** Cheerful storybook wooden scarecrow for the crop fields. */
export function buildScarecrowProp(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  addM(g, geo.cylinder(0.06, 0.07, 2.15, 6), mats.woodDark, 0, 1.07, 0);
  addM(g, geo.box(1.55, 0.09, 0.09), mats.woodMedium, 0, 1.56, 0);
  addM(g, geo.box(0.56, 0.72, 0.34), mats.awningBlue, 0, 1.34, 0);
  addM(g, geo.sphere(0.24, 8, 7), mats.burlap, 0, 1.92, 0);
  const hat = addM(g, geo.cylinder(0.38, 0.42, 0.07, 8), mats.strawHat, 0, 2.12, 0);
  hat.rotation.z = -0.14;
  addM(g, geo.cone(0.24, 0.38, 7), mats.strawHat, 0.02, 2.3, 0);
  return g;
}

/** Storybook timber lamp post with hanging glowing lantern. */
export function buildLampPostProp(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  addM(g, geo.cylinder(0.18, 0.24, 0.35, 7), mats.stone, 0, 0.17, 0, false, true);
  addM(g, geo.box(0.14, 2.95, 0.14), mats.woodDark, 0, 1.62, 0);
  addM(g, geo.box(0.75, 0.1, 0.1), mats.woodDark, 0.32, 2.96, 0);
  addM(g, geo.box(0.24, 0.06, 0.24), mats.metalDark, 0.62, 2.84, 0, false, false);
  addM(g, geo.box(0.2, 0.28, 0.2), mats.lanternGlow, 0.62, 2.66, 0, false, false);
  addM(g, geo.box(0.26, 0.05, 0.26), mats.metalDark, 0.62, 2.5, 0, false, false);
  return g;
}

/**
 * Painted Storybook Sky Dome with pastel-to-deep-indigo zenith-to-horizon gradient,
 * backlit drifting clouds, sun glow, phased moon, twinkling night stars,
 * occasional shooting stars, and a subtle deep-night aurora ribbon.
 */
export class StorybookSkySystem {
  public readonly group = new THREE.Group();
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly cloudGroup = new THREE.Group();
  private readonly cloudMat: THREE.MeshBasicMaterial;
  private readonly clouds: { mesh: THREE.Group; angle: number; radius: number; height: number; speed: number }[] = [];
  private readonly sunMesh: THREE.Mesh;
  private readonly moonGroup = new THREE.Group();
  private readonly moonLitMesh: THREE.Mesh;
  private readonly moonShadowMesh: THREE.Mesh;
  private readonly moonShadowMat: THREE.MeshBasicMaterial;
  private readonly starMat: THREE.PointsMaterial;
  private readonly starColors: Float32Array;
  private readonly starPhases: Float32Array;
  private readonly stars: THREE.Points;
  private readonly shootingStar: THREE.Mesh;
  private readonly shootingStarMat: THREE.MeshBasicMaterial;
  private shootCooldown = 9;
  private shootElapsed = -1;
  private shootStart = new THREE.Vector3();
  private shootVel = new THREE.Vector3();
  private readonly auroraMesh: THREE.Mesh;
  private readonly auroraMat: THREE.ShaderMaterial;
  private readonly rayMat: THREE.MeshBasicMaterial;
  private readonly rayGroup = new THREE.Group();
  private elapsed = 0;

  private readonly _tmpColor = new THREE.Color();
  private readonly _dayCloudColor = new THREE.Color(0xfdf8ec);
  private readonly _sunsetCloudColor = new THREE.Color(0xf7b690);
  private readonly _nightCloudColor = new THREE.Color(0x4b5c86);

  constructor(mats: MaterialLibrary) {
    this.group.name = 'storybook-sky-system';

    // Gradient sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color(PALETTE.skyZenithDay) },
        uHorizonColor: { value: new THREE.Color(PALETTE.skyHorizonDay) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
        uSunColor: { value: new THREE.Color(0xfff4d0) },
        uSunStrength: { value: 0.5 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunStrength;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y * 1.35 + 0.05, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.62));
          float sunDot = max(0.0, dot(normalize(vWorldDir), normalize(uSunDir)));
          float halo = pow(sunDot, 10.0) * 0.38 + pow(sunDot, 72.0) * 0.55;
          col += uSunColor * halo * uSunStrength;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(265, 24, 14), this.skyMat);
    dome.renderOrder = -10;
    this.group.add(dome);

    // Sun & Phased Moon
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff5cc, fog: false });
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(8.5, 12, 10), sunMat);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xeaf0ff, fog: false });
    this.moonLitMesh = new THREE.Mesh(new THREE.SphereGeometry(6.8, 14, 12), moonMat);
    this.moonShadowMat = new THREE.MeshBasicMaterial({ color: 0x101730, fog: false });
    this.moonShadowMesh = new THREE.Mesh(new THREE.SphereGeometry(6.4, 12, 10), this.moonShadowMat);
    this.moonGroup.add(this.moonLitMesh, this.moonShadowMesh);
    this.group.add(this.sunMesh, this.moonGroup);

    // Painted fluffy storybook clouds drifting across the upper sky (backlit by moonlight at night)
    this.cloudMat = new THREE.MeshBasicMaterial({
      color: 0xfdf8ec,
      transparent: true,
      opacity: 0.82,
      fog: false,
    });
    const puffGeo = mats.geo.dodecahedron(1, 1);
    for (let i = 0; i < 12; i++) {
      const cg = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const pm = new THREE.Mesh(puffGeo, this.cloudMat);
        const s = p === 0 ? 5.2 : 3.2 + (p % 2) * 1.4;
        pm.position.set((p - (puffs - 1) * 0.5) * 4.4, (p % 2) * 1.1, (p % 3 - 1) * 1.5);
        pm.scale.set(s * 1.45, s * 0.58, s);
        cg.add(pm);
      }
      const angle = (i / 12) * Math.PI * 2;
      const radius = 132 + (i % 4) * 24;
      const height = 58 + (i % 3) * 14;
      cg.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
      cg.lookAt(0, height - 10, 0);
      this.cloudGroup.add(cg);
      this.clouds.push({ mesh: cg, angle, radius, height, speed: 0.007 + (i % 3) * 0.0035 });
    }
    this.group.add(this.cloudGroup);

    // Twinkling Night Stars (vertex-colored points)
    const starCount = 240;
    const starPos = new Float32Array(starCount * 3);
    this.starColors = new Float32Array(starCount * 3);
    this.starPhases = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const y = 0.14 + ((i * 0.6180339) % 0.82);
      const rHoriz = Math.sqrt(Math.max(0.01, 1 - y * y));
      const dist = 242;
      starPos[i * 3] = Math.cos(theta) * rHoriz * dist;
      starPos[i * 3 + 1] = y * dist;
      starPos[i * 3 + 2] = Math.sin(theta) * rHoriz * dist;
      this.starPhases[i] = i * 1.73;
      this.starColors[i * 3] = 1;
      this.starColors[i * 3 + 1] = 0.96;
      this.starColors[i * 3 + 2] = 0.88;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(this.starColors, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 2.6,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.group.add(this.stars);

    // Occasional Shooting Star streak
    this.shootingStarMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.shootingStar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 16, 5), this.shootingStarMat);
    this.shootingStar.visible = false;
    this.group.add(this.shootingStar);

    // Subtle Deep-Night Aurora Ribbon in northern sky
    this.auroraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.y += sin(p.x * 0.035 + uTime * 0.55) * 6.5;
          p.z += cos(p.x * 0.028 - uTime * 0.42) * 5.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uOpacity;
        void main() {
          float edgeX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
          float edgeY = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float curtain = 0.55 + 0.45 * sin(vUv.x * 16.0 + uTime * 0.8);
          vec3 col = mix(vec3(0.18, 0.78, 0.68), vec3(0.45, 0.42, 0.88), vUv.y);
          gl_FragColor = vec4(col, edgeX * edgeY * curtain * uOpacity * 0.28);
        }
      `,
    });
    this.auroraMesh = new THREE.Mesh(new THREE.PlaneGeometry(175, 42, 24, 2), this.auroraMat);
    this.auroraMesh.position.set(0, 92, -168);
    this.auroraMesh.rotation.x = 0.22;
    this.auroraMesh.visible = false;
    this.group.add(this.auroraMesh);

    // Subtle warm sunrise/sunset sun rays
    this.rayMat = new THREE.MeshBasicMaterial({
      color: 0xffe4ad,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const rayGeo = new THREE.PlaneGeometry(18, 95);
    for (let i = 0; i < 4; i++) {
      const ray = new THREE.Mesh(rayGeo, this.rayMat);
      ray.position.set(-45 + i * 30, 32, -95);
      ray.rotation.z = -0.32 + i * 0.08;
      this.rayGroup.add(ray);
    }
    this.group.add(this.rayGroup);
  }

  public update(dt: number, lighting: DayNightLighting, centerX: number, centerZ: number, rainBlend: number,air?:Atmosphere): void {
    this.elapsed += dt;
    this.group.position.set(centerX, 0, centerZ);

    const zenith = this.skyMat.uniforms.uZenithColor.value as THREE.Color;
    const horizon = this.skyMat.uniforms.uHorizonColor.value as THREE.Color;
    zenith.setRGB(lighting.zenithColor.r, lighting.zenithColor.g, lighting.zenithColor.b);
    horizon.setRGB(lighting.skyColor.r, lighting.skyColor.g, lighting.skyColor.b);

    // Soft rain overcast blend
    if (rainBlend > 0.01) {
      this._tmpColor.setHex(0x7c8ca3).multiplyScalar(1-.91*lighting.nightBlend);
      zenith.lerp(this._tmpColor, rainBlend * 0.45);
      this._tmpColor.setHex(0xb8c0cc).multiplyScalar(1-.93*lighting.nightBlend);
      horizon.lerp(this._tmpColor, rainBlend * 0.42);
    }

    if(air){
      const art=climate.art
      this._tmpColor.setHex(art.storm).multiplyScalar(.18+.62*air.brightness)
      zenith.lerp(this._tmpColor,air.storm*.88)
      horizon.lerp(this._tmpColor,air.storm*.84)
      this._tmpColor.setHex(art.snow).multiplyScalar(air.brightness)
      zenith.lerp(this._tmpColor,air.snow*.65).addScalar(air.flash*.65)
      horizon.lerp(this._tmpColor,air.snow*.72).addScalar(air.flash*.65)
    }
    const sunDir = this.skyMat.uniforms.uSunDir.value as THREE.Vector3;
    const sunElev = Math.max(-0.25, lighting.sunElevation);
    sunDir.set(Math.cos(lighting.sunAngle) * 0.85, sunElev, 0.42).normalize();
    this.skyMat.uniforms.uSunStrength.value = Math.max(0, (lighting.sunElevation + 0.15) * (1 - rainBlend * 0.7));

    this.sunMesh.position.copy(sunDir).multiplyScalar(228);
    this.sunMesh.visible = lighting.sunElevation > -0.1;

    // Moon follows opposite arc & shows phase shadow offset
    const moonX = -sunDir.x * 222;
    const moonY = Math.max(30, -sunDir.y * 222);
    const moonZ = -sunDir.z * 222;
    (this.moonLitMesh.material as THREE.MeshBasicMaterial).color.setHex(0xeaf0ff).lerp(zenith,rainBlend**2);
    this.moonGroup.position.set(moonX, moonY, moonZ);
    this.moonGroup.lookAt(centerX, 0, centerZ);
    this.moonGroup.visible = lighting.starOpacity > 0.04;
    if (this.moonGroup.visible) {
      this.moonShadowMat.color.copy(zenith);
      // Offset shadow sphere horizontally to create crescent / quarter / gibbous / full moon
      const phaseOffset = Math.cos(lighting.moonPhase * Math.PI * 2);
      const isFull = Math.abs(lighting.moonPhase - 0.5) < 0.08;
      this.moonShadowMesh.visible = !isFull;
      this.moonShadowMesh.position.set(phaseOffset * 5.6, 0.3, 1.35);
    }

    // Twinkling stars
    const starAlpha = lighting.starOpacity * (1 - rainBlend * 0.88) * 0.95;
    this.starMat.opacity = starAlpha;
    this.stars.visible = starAlpha > 0.02;
    if (this.stars.visible) {
      const colAttr = this.stars.geometry.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < this.starPhases.length; i++) {
        const tw = 0.62 + 0.38 * Math.sin(this.elapsed * (1.8 + (i % 5) * 0.45) + this.starPhases[i]);
        const warm = i % 3 === 0 ? 0.95 : 1.0;
        this.starColors[i * 3] = tw;
        this.starColors[i * 3 + 1] = tw * 0.96;
        this.starColors[i * 3 + 2] = tw * warm;
      }
      colAttr.needsUpdate = true;
    }

    // Occasional shooting star on clear nights
    if (starAlpha > 0.45 && rainBlend < 0.25) {
      if (this.shootElapsed < 0) {
        this.shootCooldown -= dt;
        if (this.shootCooldown <= 0) {
          this.shootElapsed = 0;
          this.shootCooldown = 14 + Math.random() * 18;
          const a = Math.random() * Math.PI * 2;
          this.shootStart.set(Math.cos(a) * 190, 125 + Math.random() * 55, Math.sin(a) * 190);
          this.shootVel.set(-Math.sin(a) * 115, -45, Math.cos(a) * 115);
          this.shootingStar.visible = true;
        }
      } else {
        this.shootElapsed += dt;
        const u = this.shootElapsed / 0.85;
        if (u >= 1) {
          this.shootElapsed = -1;
          this.shootingStar.visible = false;
        } else {
          this.shootingStar.position.copy(this.shootStart).addScaledVector(this.shootVel, this.shootElapsed);
          this.shootingStar.lookAt(
            this.shootingStar.position.x + this.shootVel.x,
            this.shootingStar.position.y + this.shootVel.y,
            this.shootingStar.position.z + this.shootVel.z
          );
          this.shootingStar.rotateX(Math.PI / 2);
          this.shootingStarMat.opacity = Math.sin(u * Math.PI) * 0.92;
        }
      }
    } else {
      this.shootingStar.visible = false;
      this.shootElapsed = -1;
    }

    // Subtle northern aurora ribbon during deep clear night
    const auroraAlpha = lighting.auroraOpacity * (1 - rainBlend * 0.9);
    this.auroraMesh.visible = auroraAlpha > 0.03;
    if (this.auroraMesh.visible) {
      this.auroraMat.uniforms.uTime.value = this.elapsed;
      this.auroraMat.uniforms.uOpacity.value = auroraAlpha;
    }

    // Tint clouds gently across day, warm sunset, and silver-indigo moonlit night
    this.cloudMat.color.copy(this._dayCloudColor);
    if (lighting.godRayOpacity > 0.08) {
      this.cloudMat.color.lerp(this._sunsetCloudColor, Math.min(1, lighting.godRayOpacity * 1.6));
    }
    this.cloudMat.color.lerp(this._nightCloudColor, lighting.nightBlend * 0.82);
    this.cloudMat.opacity = (.82-.34*lighting.nightBlend)*Math.min(1,rainBlend*3)
    this.cloudMat.color.multiplyScalar(1-rainBlend*.54)

    this.rayMat.opacity = lighting.godRayOpacity * (1 - rainBlend) * 0.18;
    this.rayGroup.visible = this.rayMat.opacity > 0.008;

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      const wx=air?.x??0,wz=air?.z??0
      c.angle += c.speed * dt * (.25+climate.cloudSpeed*4*(wz*Math.cos(c.angle)-wx*Math.sin(c.angle)))
      c.mesh.scale.setScalar(.6+rainBlend*1.7)
      c.mesh.position.set(Math.cos(c.angle) * c.radius, c.height, Math.sin(c.angle) * c.radius);
      c.mesh.lookAt(centerX, c.height - 8, centerZ);
    }
  }
}

/**
 * Multi-layer Forest, Wildflowers & Grass Tuft System:
 * - Dense middle & outer instanced forest rings all the way out to the rolling foothills (zero ocean/edge!)
 * - Instanced swaying grass tufts & wildflowers whose visible count scales live with Settings -> Grass Density!
 */
export class StorybookForestSystem {
  public get groundPlants() { return [this.grassMesh,this.stems,this.flowerMesh]; }
  public readonly group = new THREE.Group();
  private readonly grassMesh: THREE.InstancedMesh;
  private readonly stems: THREE.InstancedMesh;
  private readonly flowerMesh: THREE.InstancedMesh;
  private readonly maxGrassCount: number;
  private readonly maxFlowerCount: number;
  private readonly swayTrees: BuiltStorybookTree[] = [];

  constructor(mats: MaterialLibrary, pondPos: { x: number; z: number }) {
    this.group.name = 'storybook-forest-and-meadow';
    const { geo } = mats;

    let seed = 9187;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    // 1. Middle & Outer Forest Instanced Trees (720 round deciduous + 600 tall pine = 1,320 lush trees in 4 draw calls!)
    const roundCapacity = 720;
    const pineCapacity = 600;

    const trunkGeo = geo.custom('forest-trunk', () => {
      const g = new THREE.CylinderGeometry(0.24, 0.42, 3.2, 6);
      g.translate(0, 1.6, 0);
      return g;
    });
    const roundCrownGeo = geo.custom('forest-round-crown', () => {
      const g = new THREE.DodecahedronGeometry(2.15, 1);
      g.scale(1.18, 0.92, 1.15);
      g.translate(0, 4.1, 0);
      return g;
    });
    const pineCrownGeo = geo.custom('forest-pine-crown', () => {
      const g = new THREE.ConeGeometry(2.15, 6.2, 7);
      g.translate(0, 4.5, 0);
      return g;
    });

    const forestTrunkMat = mats.bark;
    const forestLeafMat = mats.tuftInstanced;

    const roundTrunks = new THREE.InstancedMesh(trunkGeo, forestTrunkMat, roundCapacity);
    const roundCrowns = new THREE.InstancedMesh(roundCrownGeo, forestLeafMat, roundCapacity);
    const pineTrunks = new THREE.InstancedMesh(trunkGeo, forestTrunkMat, pineCapacity);
    const pineCrowns = new THREE.InstancedMesh(pineCrownGeo, forestLeafMat, pineCapacity);

    roundCrowns.castShadow = false;
    roundCrowns.receiveShadow = true;
    pineCrowns.castShadow = false;
    pineCrowns.receiveShadow = true;

    const roundColors = [
      PALETTE.leafSunlit,
      PALETTE.leafBright,
      PALETTE.leafMid,
      PALETTE.leafDeep,
      PALETTE.leafWillow,
      PALETTE.blossomPink,
    ];
    const pineColors = [PALETTE.leafPine, PALETTE.leafDeep, PALETTE.leafForestFar, 0x345944];

    let rIdx = 0;
    let pIdx = 0;
    let tries = 0;
    while ((rIdx < roundCapacity || pIdx < pineCapacity) && tries < 4800) {
      tries++;
      const angle = rand() * Math.PI * 2;
      const borderR = getOrganicRanchRadius(angle, 52);
      // Layer distribution: middle ring (52..98) + dense outer woodland (98..182)
      const layerPick = rand();
      const dist =
        layerPick < 0.43
          ? borderR + 4 + rand() * 34
          : borderR + 34 + rand() * 98;
      const x = Math.cos(angle) * dist;
      const z = 8 + Math.sin(angle) * dist;

      if(dist>119)continue;
      // Leave clear corridor for the southern entrance gate & curving city road!
      if (z > RANCH_GATE_Z - 6 && z < CITY_ROAD_END_Z + 30) {
        const roadDist = Math.abs(x - getCityRoadCenterX(z));
        if (roadDist < 7.8) continue;
      }

      const y = getTerrainHeight(x, z);
      const depthFactor = Math.max(0, Math.min(1, (dist - 58) / 100));
      // Outer forest trees are taller & slightly darker for atmospheric depth
      const scale = (0.95 + rand() * 0.55) * (1 + depthFactor * 0.65);

      const isPine = dist > 96 ? rand() < 0.62 : rand() < 0.42;
      if (!isPine && rIdx < roundCapacity) {
        dummy.position.set(x, y - 0.15, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
        dummy.scale.set(scale, scale * (0.9 + rand() * 0.25), scale);
        dummy.updateMatrix();
        roundTrunks.setMatrixAt(rIdx, dummy.matrix);
        roundCrowns.setMatrixAt(rIdx, dummy.matrix);
        const baseHex =
          depthFactor > 0.55
            ? PALETTE.leafForestFar
            : roundColors[Math.floor(rand() * (rand() < 0.1 ? roundColors.length : 5))];
        tmpCol.copy(varyStorybookColor(baseHex, rIdx + 11, 0.025, 0.06));
        if (depthFactor > 0.4) {
          tmpCol.lerp(new THREE.Color(0x4c6b66), depthFactor * 0.32);
        }
        roundCrowns.setColorAt(rIdx, tmpCol);
        rIdx++;
      } else if (pIdx < pineCapacity) {
        dummy.position.set(x, y - 0.2, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
        dummy.scale.set(scale, scale * (1.05 + rand() * 0.3), scale);
        dummy.updateMatrix();
        pineTrunks.setMatrixAt(pIdx, dummy.matrix);
        pineCrowns.setMatrixAt(pIdx, dummy.matrix);
        const baseHex = pineColors[Math.floor(rand() * pineColors.length)];
        tmpCol.copy(varyStorybookColor(baseHex, pIdx + 101, 0.02, 0.05));
        if (depthFactor > 0.45) {
          tmpCol.lerp(new THREE.Color(0x46636d), depthFactor * 0.36);
        }
        pineCrowns.setColorAt(pIdx, tmpCol);
        pIdx++;
      }
    }

    roundTrunks.count = rIdx;
    roundCrowns.count = rIdx;
    pineTrunks.count = pIdx;
    pineCrowns.count = pIdx;
    for (const im of [roundTrunks, roundCrowns, pineTrunks, pineCrowns]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      this.group.add(im);
    }

    // Seeded meadow patches. Keep the yard, branch paths, drive, crops and water clear.
    const clearGround = (x: number, z: number) =>
      (Math.abs(x) < 4.9 && z > -13 && z < 7) ||
      (Math.abs(x + 12.6) < 4 && Math.abs(z + 10.8) < 3.5) ||
      (Math.abs(x - 5.2) < 2.2 && Math.abs(z - 8.2) < 2.2) ||
      (Math.abs(x) < 2.55 && z >= 7 && z < RANCH_GATE_Z) ||
      Math.hypot(x, z - RANCH_GATE_Z + 4.2) < 5.7 ||
      (x > -12.2 && x < -2.4 && z > -3.4 && z < 9.5) ||
      (x > 0 && x < 11 && Math.abs(z - 1.8) < 1.45) ||
      Math.hypot(x - pondPos.x, z - pondPos.z) < 4.8 ||
      isOnCityRoadCorridor(x, z, 1.5);

    this.maxGrassCount = 8200;
    const tuftGeo = geo.custom('storybook-grass-tuft', () => {
      // A fan of tapered blades with bent tips and varied silhouettes.
      const vertices: number[] = [];
      for (let i = 0; i < 7; i++) {
        const angle = i * 2.4;
        const x = Math.cos(angle), z = Math.sin(angle);
        const height = 0.18 + (i * 3 % 7) * 0.026;
        const blade = (radius: number, y: number, width: number) =>
          [x * radius - z * width, y, z * radius + x * width];
        const left = blade(0.06, -0.025, -0.032);
        const right = blade(0.06, -0.025, 0.032);
        const a = blade(0.09, height * 0.6, -0.022);
        const b = blade(0.09, height * 0.6, 0.022);
        vertices.push(...left, ...a, ...right, ...right, ...a, ...b, ...a, ...blade(0.18, height, 0), ...b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      g.computeVertexNormals();
      return g;
    });
    this.grassMesh = new THREE.InstancedMesh(tuftGeo, mats.tuftInstanced, this.maxGrassCount);
    this.grassMesh.castShadow = false;
    this.grassMesh.receiveShadow = true;
    this.grassMesh.name = 'meadow-grass';

    const grassPalette = [
      PALETTE.leafSunlit,
      PALETTE.leafBright,
      PALETTE.meadowWarm,
      PALETTE.meadowBase,
      PALETTE.leafMid,
    ];
    let gPlaced = 0;
    let patchX = 0, patchZ = 0;
    for (let attempt = 0; gPlaced < this.maxGrassCount && attempt < 32000; attempt++) {
      if (attempt % 9 === 0) {
        const angle = rand() * Math.PI * 2;
        const dist = 5 + rand() * 83;
        patchX = Math.cos(angle) * dist;
        patchZ = Math.sin(angle) * dist;
        if (attempt % 90 === 0) {
          patchX = (rand() < 0.5 ? -1 : 1) * 3.6;
          patchZ = 8 + rand() * 24;
        }
      }
      const x = patchX + (rand() - 0.5) * 3.8;
      const z = patchZ + (rand() - 0.5) * 3.8;
      if (clearGround(x, z)) continue;

      const y = getTerrainHeight(x, z);
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
      const s = (0.48 + rand() * 0.8) * (Math.hypot(x, z) < 12 ? 0.7 : 1);
      dummy.scale.set(s * 1.15, s, s * 1.15);
      dummy.updateMatrix();
      this.grassMesh.setMatrixAt(gPlaced, dummy.matrix);
      this.grassMesh.setColorAt(
        gPlaced,
        varyStorybookColor(grassPalette[Math.floor(rand() * grassPalette.length)], gPlaced + 7, 0.02, 0.04)
      );
      gPlaced++;
    }
    this.maxGrassCount = this.grassMesh.count = gPlaced;
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
    this.grassMesh.computeBoundingSphere();
    this.group.add(this.grassMesh);

    // 3. Meadow Wildflowers (daisies, dandelions, pink petals)
    this.maxFlowerCount = 720;
    const flowerGeo = geo.custom('storybook-wildflower', () => {
      const vertices: number[] = [];
      for (let i = 0; i < 6; i++) {
        const t = Math.PI * i / 3;
        const x = Math.cos(t), z = Math.sin(t);
        const tip = [0.112*x, 0.31, 0.112*z];
        const a = [0.066*x - 0.035*z, 0.288, 0.066*z + 0.035*x];
        const b = [0.066*x + 0.035*z, 0.288, 0.066*z - 0.035*x];
        vertices.push(0, 0.28, 0, ...a, ...b, ...a, ...tip, ...b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      g.computeVertexNormals();
      return g;
    });
    this.flowerMesh = new THREE.InstancedMesh(flowerGeo, mats.tuftInstanced, this.maxFlowerCount);
    const stemGeo = geo.custom('meadow-stem', () =>
      new THREE.CylinderGeometry(0.009, 0.014, 0.30, 4).translate(0, 0.135, 0));
    this.stems = new THREE.InstancedMesh(stemGeo, mats.tuftInstanced, this.maxFlowerCount);
    this.flowerMesh.receiveShadow = this.stems.receiveShadow = true;
    this.group.add(this.stems);
    const flowerColors = [PALETTE.dandelionYellow, PALETTE.daisyWhite, PALETTE.blossomPink, 0xf6e28b];

    let fPlaced = 0;
    let fTries = 0;
    while (fPlaced < this.maxFlowerCount && fTries < 1400) {
      fTries++;
      const inFlowerMeadow = rand() < 0.45;
      let x: number;
      let z: number;
      if (inFlowerMeadow) {
        x = 18 + (rand() - 0.5) * 26;
        z = -10 + (rand() - 0.5) * 24;
      } else {
        const a = rand() * Math.PI * 2;
        const d = 11 + rand() * 52;
        x = Math.cos(a) * d;
        z = Math.sin(a) * d;
      }
      if (clearGround(x, z)) continue;

      const y = getTerrainHeight(x, z);
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      const s = 0.75 + rand() * 0.65;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.stems.setMatrixAt(fPlaced, dummy.matrix);
      this.stems.setColorAt(fPlaced, tmpCol.setHex(0x5b8536));
      this.flowerMesh.setMatrixAt(fPlaced, dummy.matrix);
      this.flowerMesh.setColorAt(
        fPlaced,
        tmpCol.setHex(flowerColors[Math.floor(rand() * flowerColors.length)])
      );
      fPlaced++;
    }
    this.maxFlowerCount = this.stems.count = this.flowerMesh.count = fPlaced;
    this.flowerMesh.instanceMatrix.needsUpdate = true;
    if (this.flowerMesh.instanceColor) this.flowerMesh.instanceColor.needsUpdate = true;
    this.flowerMesh.computeBoundingSphere();
    this.group.add(this.flowerMesh);

    // Rounded gravel along the drive and pond bank, in a single draw call.
    const gravel = new THREE.InstancedMesh(geo.dodecahedron(1, 0), mats.tuftInstanced, 340);
    gravel.name = 'verge-pebbles';
    gravel.receiveShadow = true;
    for (let i = 0; i < gravel.count; i++) {
      const angle = rand() * Math.PI * 2;
      const r = 4.5 + rand() * 1.25;
      const x = i % 3 ? (rand() < 0.5 ? -1 : 1) * (2.1 + rand() ** 2 * 0.94) : pondPos.x + Math.cos(angle) * r;
      const z = i % 3 ? 7 + rand() * 25 : pondPos.z + Math.sin(angle) * r;
      const size = 0.035 + rand() ** 2 * 0.105;
      dummy.position.set(x, getTerrainHeight(x, z) + 0.018, z);
      dummy.rotation.set(0, angle, 0.12);
      dummy.scale.set(size, size * 0.5, size * 0.72);
      dummy.updateMatrix();
      gravel.setMatrixAt(i, dummy.matrix);
      gravel.setColorAt(i, tmpCol.setHex([0x988472, 0xb8a589, 0x817865, 0xc9b798][i % 4]));
    }
    this.group.add(gravel);
  }

  public registerSwayTree(tree: BuiltStorybookTree): void {
    this.swayTrees.push(tree);
  }

  public setGrassDensity(density: number): void {
    const clamped = Math.max(0.15, Math.min(1.0, density));
    this.grassMesh.count = Math.floor(this.maxGrassCount * clamped);
    this.stems.count = this.flowerMesh.count = Math.floor(this.maxFlowerCount * clamped);
  }

  public update(time: number, treeSwayEnabled: boolean,air?:Atmosphere): void {
    STORYBOOK_UNIFORMS.uTime.value = time;
    if (!treeSwayEnabled) {
      for (let i = 0; i < this.swayTrees.length; i++) {
        this.swayTrees[i].canopyGroup.rotation.z = 0;
        this.swayTrees[i].canopyGroup.rotation.x = 0;
      }
      return;
    }
    for (let i = 0; i < this.swayTrees.length; i++) {
      const t = this.swayTrees[i];
      const sway = Math.sin(time * 1.35 + t.swayPhase) * 0.026;
      const cross = Math.cos(time * 1.05 + t.swayPhase * 1.3) * 0.015;
      const bend=climate.tree*(.72+sway*14+cross*9)
      t.canopyGroup.rotation.z = air?-air.x*bend:sway;
      t.canopyGroup.rotation.x = air?air.z*bend:cross;
    }
  }
}

interface AmbientAgent {
  kind: 'butterfly' | 'bee' | 'firefly' | 'petal' | 'leaf';
  kindIndex: number;
  kindTotal: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  radius: number;
  colorHex: number;
}

/**
 * Calmer, Scoped Ambient Life System (Stage 8, 1 InstancedMesh draw call):
 * - Bees ONLY around the beehive and flower beds (with spatial buzz audio distance check).
 * - Butterflies: 4..8 total, daytime clear weather only, around flowers/meadows.
 * - Fireflies: 10..20 total, night only, strictly over the pond, stream, and reeds beside them.
 * - Falling petals ONLY close to blossom trees; thin drifting leaves ONLY under shedding trees.
 * - Zero random birds, dragonflies, ambient dust motes, or drifting sparkles.
 * - Scales cleanly with Settings -> Graphics -> Ambient life (off | low | normal, default low).
 */
export class AmbientWildlifeSystem {
  public readonly mesh: THREE.InstancedMesh;
  public readonly beeAnchorSpots: { x: number; z: number }[] = [];
  private readonly agents: AmbientAgent[] = [];
  private readonly dummy = new THREE.Object3D();
  private enabled = true;
  private lifeLevel: AmbientLifeLevel = 'low';

  constructor(
    mats: MaterialLibrary,
    pondPos: { x: number; z: number },
    beehivePos: { x: number; z: number },
    blossomSpots: { x: number; z: number }[],
    sheddingTreeSpots: { x: number; z: number }[] = []
  ) {
    // Bee anchors: beehive + nearby flower meadow beds
    this.beeAnchorSpots.push(
      { x: beehivePos.x, z: beehivePos.z },
      { x: 18.5, z: -9.5 },
      { x: 12.2, z: -12.5 }
    );

    const bCols = [0xf7d060, 0xf6a8c0, 0xa8dcf0, 0xfff3d4];
    const butterflyCount = CONFIG.ambientLife.butterfliesCount;
    for (let i = 0; i < butterflyCount; i++) {
      const anchor = this.beeAnchorSpots[i % this.beeAnchorSpots.length];
      this.agents.push({
        kind: 'butterfly',
        kindIndex: i,
        kindTotal: butterflyCount,
        baseX: anchor.x + ((i % 3) - 1) * 3.8,
        baseY: 0.95 + (i % 2) * 0.4,
        baseZ: anchor.z + (Math.floor(i / 3) - 0.5) * 4.2,
        phase: i * 1.45,
        speed: 1.15 + (i % 3) * 0.25,
        radius: 2.2 + (i % 2) * 0.7,
        colorHex: bCols[i % bCols.length],
      });
    }

    const beeCount = CONFIG.ambientLife.beesCount;
    for (let i = 0; i < beeCount; i++) {
      const anchor = i < 6 ? beehivePos : this.beeAnchorSpots[1 + (i % 2)];
      this.agents.push({
        kind: 'bee',
        kindIndex: i,
        kindTotal: beeCount,
        baseX: anchor.x,
        baseY: 1.2 + (i % 3) * 0.22,
        baseZ: anchor.z,
        phase: i * 0.95,
        speed: 2.7 + (i % 3) * 0.45,
        radius: i < 6 ? 1.15 + (i % 3) * 0.35 : 1.7,
        colorHex: 0xf4c43a,
      });
    }

    // Fireflies strictly over the pond & reeds beside it (10..20 cluster with slow glow pulse)
    const fireflyCount = CONFIG.ambientLife.firefliesCount;
    for (let i = 0; i < fireflyCount; i++) {
      const a = (i / fireflyCount) * Math.PI * 2;
      const dist = 1.4 + (i % 4) * 1.25; // strictly over pond & reeds edge
      this.agents.push({
        kind: 'firefly',
        kindIndex: i,
        kindTotal: fireflyCount,
        baseX: pondPos.x + Math.cos(a) * dist,
        baseY: 0.75 + (i % 3) * 0.42,
        baseZ: pondPos.z + Math.sin(a) * dist,
        phase: i * 1.7,
        speed: 0.55 + (i % 3) * 0.16,
        radius: 1.15,
        colorHex: 0xffe97a,
      });
    }

    // Falling petals ONLY close to blossom trees
    const petalsPerTree = CONFIG.ambientLife.petalsPerBlossomTree;
    const totalPetals = blossomSpots.length * petalsPerTree;
    let pIdx = 0;
    for (const spot of blossomSpots) {
      for (let j = 0; j < petalsPerTree; j++) {
        this.agents.push({
          kind: 'petal',
          kindIndex: pIdx++,
          kindTotal: Math.max(1, totalPetals),
          baseX: spot.x + ((j % 2 === 0 ? -1 : 1) * (0.8 + j * 0.25)),
          baseY: 4.1,
          baseZ: spot.z + (((j + 1) % 2 === 0 ? -1 : 1) * (0.7 + j * 0.22)),
          phase: pIdx * 0.85,
          speed: 0.42 + (j % 3) * 0.1,
          radius: 1.45,
          colorHex: PALETTE.blossomPink,
        });
      }
    }

    // Thin drifting leaves ONLY under shedding trees
    const leavesPerTree = CONFIG.ambientLife.leavesPerSheddingTree;
    const cappedShedders = sheddingTreeSpots.slice(0, 6);
    const totalLeaves = cappedShedders.length * leavesPerTree;
    let lIdx = 0;
    for (const spot of cappedShedders) {
      for (let j = 0; j < leavesPerTree; j++) {
        this.agents.push({
          kind: 'leaf',
          kindIndex: lIdx++,
          kindTotal: Math.max(1, totalLeaves),
          baseX: spot.x + (j === 0 ? -0.9 : 0.9),
          baseY: 3.9,
          baseZ: spot.z + (j === 0 ? 0.6 : -0.6),
          phase: lIdx * 1.37,
          speed: 0.36 + (j % 2) * 0.12,
          radius: 1.35,
          colorHex: j % 2 === 0 ? PALETTE.leafSunlit : 0xdcb45c,
        });
      }
    }

    const bodyGeo = mats.geo.custom('ambient-wildlife-wing', () => {
      const g = new THREE.OctahedronGeometry(0.13, 0);
      g.scale(1.5, 0.42, 0.85);
      return g;
    });
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    mats.disposables.push(mat);

    this.mesh = new THREE.InstancedMesh(bodyGeo, mat, Math.max(1, this.agents.length));
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;

    const col = new THREE.Color();
    for (let i = 0; i < this.agents.length; i++) {
      this.mesh.setColorAt(i, col.setHex(this.agents[i].colorHex));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.mesh.visible = enabled && this.lifeLevel !== 'off';
  }

  public setAmbientLifeLevel(level: AmbientLifeLevel): void {
    this.lifeLevel = level;
    this.mesh.visible = this.enabled && level !== 'off';
  }

  /** Returns minimum distance from player to any active bee hive/flower bed for spatial buzz audio. */
  public getNearestBeeDistance(x: number, z: number): number {
    if (!this.enabled || this.lifeLevel === 'off') return 999;
    let best = 999;
    for (const spot of this.beeAnchorSpots) {
      const d = Math.hypot(x - spot.x, z - spot.z);
      if (d < best) best = d;
    }
    return best;
  }

  public update(time: number, lanternGlow: number, rainBlend = 0,air?:Atmosphere): void {
    const scaleMult = CONFIG.ambientLife.scaleBySetting[this.lifeLevel];
    if (!this.enabled || scaleMult <= 0) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;

    const d = this.dummy;
    const isRainy = rainBlend > 0.25;
    const isNight = lanternGlow > 0.35;

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const allowedCount = Math.max(1, Math.round(a.kindTotal * scaleMult));
      if (a.kindIndex >= allowedCount) {
        d.scale.setScalar(0.0001);
        d.position.set(0, -30, 0);
        d.updateMatrix();
        this.mesh.setMatrixAt(i, d.matrix);
        continue;
      }

      if (a.kind === 'firefly') {
        // Strictly night-only over pond & reeds with slow soft glow pulse
        if (lanternGlow < 0.28 || isRainy) {
          d.scale.setScalar(0.0001);
          d.position.set(0, -30, 0);
        } else {
          const pulse = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.1 + a.phase))) * lanternGlow;
          d.position.set(
            a.baseX + Math.cos(time * a.speed + a.phase) * a.radius,
            a.baseY + Math.sin(time * 1.15 + a.phase) * 0.35,
            a.baseZ + Math.sin(time * a.speed * 0.8 + a.phase) * a.radius
          );
          d.rotation.set(0, time * 0.6, 0);
          d.scale.setScalar(0.55 * pulse);
        }
      } else if (a.kind === 'butterfly') {
        // Daytime clear weather only, strictly near flowers & meadows
        if (isNight || isRainy) {
          d.scale.setScalar(0.0001);
          d.position.set(0, -30, 0);
        } else {
          const ang = time * a.speed + a.phase;
          const x = a.baseX + Math.cos(ang) * a.radius;
          const z = a.baseZ + Math.sin(ang * 1.35) * a.radius * 0.85;
          const y = a.baseY + Math.sin(time * 3.2 + a.phase) * 0.26;
          d.position.set(x, y, z);
          d.rotation.set(0, -ang, Math.sin(time * 12 + a.phase) * 0.5);
          d.scale.set(0.76, 0.76 * (0.55 + Math.abs(Math.sin(time * 11 + a.phase))), 0.76);
        }
      } else if (a.kind === 'bee') {
        // Active around flowers & beehive in daytime/dusk; quieter in rain or deep night
        if (lanternGlow > 0.75 || isRainy) {
          d.scale.setScalar(0.0001);
          d.position.set(0, -30, 0);
        } else {
          const ang = time * a.speed + a.phase;
          const x = a.baseX + Math.cos(ang) * a.radius;
          const z = a.baseZ + Math.sin(ang * 1.4) * a.radius * 0.85;
          const y = a.baseY + Math.sin(time * 4.5 + a.phase) * 0.2;
          d.position.set(x, y, z);
          d.rotation.set(0, -ang, Math.sin(time * 22 + a.phase) * 0.45);
          d.scale.set(0.46, 0.42, 0.46);
        }
      } else {
        // petal (blossom trees only) or thin drifting leaf (shedding trees only)
        const fallT = (time * a.speed * 0.22 + a.phase) % 1;
        d.position.set(
          a.baseX + Math.sin(time * 1.1 + a.phase) * a.radius + fallT * (air?air.x*4:.9),
          a.baseY * (1 - fallT) + 0.12,
          a.baseZ + Math.cos(time * 0.95 + a.phase) * (a.radius * 0.7)+fallT*(air?.z??0)*4
        );
        d.rotation.set(time * 1.4 + a.phase, time * 0.9, Math.sin(time * 1.8 + a.phase));
        d.scale.set(0.55, 0.28, 0.48);
      }

      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

import * as THREE from 'three';
import type { CropId } from './config';
import type { MaterialLibrary } from './materials';

export interface CropColorSet {
  primary: number;
  secondary: number;
  leaf: number;
  seedTint: number;
  uiHex: string;
}

export interface CropDefinition {
  id: CropId;
  name: string;
  seedItemId: `seed_${CropId}`;
  cropItemId: `crop_${CropId}`;
  seedPrice: number;
  sellPrice: number;
  stageMinutes: number; // Game minutes per growth stage
  waterPerStage: number; // Water units consumed across each stage
  stages: number; // Number of visible growth stages (always 4: 0..3)
  harvestYield: number;
  regrowStage: number | null; // If set (e.g. strawberry), returns to this stage after harvest
  unlockLevel: number;
  xpOnHarvest: number;
  colors: CropColorSet;
  buildStageMesh: (stage: number, mats: MaterialLibrary) => THREE.Group;
}

function addCropPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  cast = true
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// --- Distinct Low-Poly 4-Stage Crop Mesh Builders (100% shared geometries & materials) ---

function buildWheatStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const greenStem = mats.getFlatMaterial(0x63ad42, 0.88, 0);
  const goldStem = mats.getFlatMaterial(0xdcb448, 0.86, 0);
  const wheatHead = mats.getFlatMaterial(0xf3cb57, 0.82, 0);

  const offsets: [number, number][] = [
    [-0.45, -0.42],
    [0.0, -0.45],
    [0.44, -0.38],
    [-0.4, 0.04],
    [0.05, 0.02],
    [0.45, 0.08],
    [-0.42, 0.44],
    [0.02, 0.42],
    [0.44, 0.46],
  ];

  if (stage === 0) {
    const sproutGeo = geo.cone(0.06, 0.22, 4);
    for (const [ox, oz] of offsets) {
      addCropPart(g, sproutGeo, greenStem, ox, 0.11, oz, false);
    }
    return g;
  }

  const stalkH = stage === 1 ? 0.48 : stage === 2 ? 0.78 : 1.02;
  const stalkGeo = geo.cylinder(0.035, 0.05, stalkH, 5);
  const stalkMat = stage >= 3 ? goldStem : greenStem;
  const headGeo = geo.cylinder(0.055, 0.075, 0.28, 5);

  for (let i = 0; i < offsets.length; i++) {
    const [ox, oz] = offsets[i];
    const stalk = addCropPart(g, stalkGeo, stalkMat, ox, stalkH * 0.5, oz, stage >= 2);
    stalk.rotation.z = ((i % 3) - 1) * 0.08;
    stalk.rotation.x = ((i % 2) - 0.5) * 0.08;
    if (stage >= 2) {
      const head = addCropPart(
        g,
        headGeo,
        stage === 3 ? wheatHead : mats.getFlatMaterial(0xaec24a, 0.86, 0),
        ox + stalk.rotation.z * 0.3,
        stalkH + 0.08,
        oz,
        stage === 3
      );
      head.rotation.z = stalk.rotation.z * 1.6;
    }
  }
  return g;
}

function buildCarrotStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const leafMat = mats.getFlatMaterial(0x3ea642, 0.85, 0);
  const leafLight = mats.getFlatMaterial(0x5ec752, 0.84, 0);
  const orangeMat = mats.getFlatMaterial(0xf07824, 0.78, 0);

  const spots: [number, number][] = [
    [-0.45, -0.4],
    [0.15, -0.42],
    [0.5, -0.05],
    [-0.32, 0.12],
    [0.18, 0.35],
    [-0.48, 0.45],
  ];

  const leafH = stage === 0 ? 0.16 : stage === 1 ? 0.3 : stage === 2 ? 0.44 : 0.54;
  const leafR = stage === 0 ? 0.06 : stage === 1 ? 0.1 : stage === 2 ? 0.14 : 0.17;
  const frondGeo = geo.cone(leafR, leafH, 5);
  const carrotTopGeo = geo.cylinder(0.11, 0.07, 0.16, 6);

  for (let i = 0; i < spots.length; i++) {
    const [ox, oz] = spots[i];
    if (stage >= 2) {
      addCropPart(
        g,
        carrotTopGeo,
        orangeMat,
        ox,
        stage === 3 ? 0.09 : 0.05,
        oz,
        stage === 3
      );
    }
    const f1 = addCropPart(g, frondGeo, leafMat, ox, leafH * 0.5 + 0.06, oz, stage >= 2);
    f1.rotation.z = 0.18;
    if (stage >= 1) {
      const f2 = addCropPart(g, frondGeo, leafLight, ox, leafH * 0.46 + 0.06, oz, false);
      f2.rotation.z = -0.24;
      f2.rotation.x = 0.15;
    }
  }
  return g;
}

function buildTomatoStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const bushMat = mats.getFlatMaterial(0x3a8c3a, 0.88, 0);
  const bushBright = mats.getFlatMaterial(0x4ea644, 0.86, 0);
  const stakeMat = mats.woodMedium;
  const tomatoMat = mats.getFlatMaterial(0xd93026, 0.46, 0.04);
  const blossomMat = mats.getFlatMaterial(0xf8de54, 0.78, 0);

  const spots: [number, number][] = [
    [-0.4, -0.35],
    [0.38, -0.32],
    [-0.34, 0.38],
    [0.4, 0.36],
  ];

  if (stage === 0) {
    const sproutGeo = geo.dodecahedron(0.12, 0);
    for (const [ox, oz] of spots) {
      addCropPart(g, sproutGeo, bushBright, ox, 0.1, oz, false);
    }
    return g;
  }

  const stakeGeo = geo.cylinder(0.03, 0.035, 0.95, 5);
  const bushR = stage === 1 ? 0.24 : stage === 2 ? 0.34 : 0.4;
  const bushGeo = geo.dodecahedron(bushR, 0);
  const fruitGeo = geo.sphere(0.095, 7, 6);
  const flowerGeo = geo.dodecahedron(0.055, 0);

  for (let i = 0; i < spots.length; i++) {
    const [ox, oz] = spots[i];
    if (stage >= 2) {
      addCropPart(g, stakeGeo, stakeMat, ox, 0.47, oz, false);
    }
    addCropPart(g, bushGeo, i % 2 === 0 ? bushMat : bushBright, ox, bushR * 0.9 + 0.06, oz, stage >= 2);
    if (stage === 2) {
      addCropPart(g, flowerGeo, blossomMat, ox + 0.16, 0.48, oz + 0.14, false);
      addCropPart(g, flowerGeo, blossomMat, ox - 0.15, 0.42, oz - 0.12, false);
    } else if (stage >= 3) {
      addCropPart(g, fruitGeo, tomatoMat, ox + 0.24, 0.48, oz + 0.18, false);
      addCropPart(g, fruitGeo, tomatoMat, ox - 0.22, 0.36, oz + 0.16, false);
      addCropPart(g, fruitGeo, tomatoMat, ox + 0.06, 0.56, oz - 0.24, false);
    }
  }
  return g;
}

function buildCornStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const stalkMat = mats.getFlatMaterial(0x4b993a, 0.86, 0);
  const leafMat = mats.getFlatMaterial(0x63b349, 0.84, 0);
  const cobMat = mats.getFlatMaterial(0xf7cc38, 0.68, 0);
  const tasselMat = mats.getFlatMaterial(0xdcb464, 0.9, 0);

  const spots: [number, number][] = [
    [-0.44, -0.4],
    [0.44, -0.38],
    [0.0, 0.0],
    [-0.42, 0.42],
    [0.42, 0.4],
  ];

  const h = stage === 0 ? 0.26 : stage === 1 ? 0.68 : stage === 2 ? 1.18 : 1.56;
  const stalkGeo = geo.cylinder(0.045, 0.075, h, 5);
  const leafGeo = geo.box(0.32, 0.04, 0.1);
  const cobGeo = geo.cylinder(0.06, 0.075, 0.3, 6);
  const tasselGeo = geo.cone(0.08, 0.22, 5);

  for (let i = 0; i < spots.length; i++) {
    const [ox, oz] = spots[i];
    addCropPart(g, stalkGeo, stalkMat, ox, h * 0.5, oz, stage >= 1);
    if (stage >= 1) {
      const l1 = addCropPart(g, leafGeo, leafMat, ox + 0.16, h * 0.48, oz, false);
      l1.rotation.z = -0.35;
      const l2 = addCropPart(g, leafGeo, leafMat, ox - 0.16, h * 0.62, oz, false);
      l2.rotation.z = 0.35;
    }
    if (stage >= 3) {
      const cob = addCropPart(g, cobGeo, cobMat, ox + 0.11, h * 0.56, oz + 0.06, false);
      cob.rotation.z = -0.4;
      addCropPart(g, tasselGeo, tasselMat, ox, h + 0.09, oz, false);
    }
  }
  return g;
}

function buildStrawberryStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const leafMat = mats.getFlatMaterial(0x368c42, 0.84, 0);
  const flowerMat = mats.getFlatMaterial(0xfff9ee, 0.8, 0);
  const berryMat = mats.getFlatMaterial(0xe32b42, 0.45, 0.02);

  const spots: [number, number][] = [
    [-0.42, -0.38],
    [0.4, -0.36],
    [-0.38, 0.4],
    [0.42, 0.38],
  ];

  const r = stage === 0 ? 0.14 : stage === 1 ? 0.24 : stage === 2 ? 0.31 : 0.34;
  const plantGeo = geo.dodecahedron(r, 0);
  const flowerGeo = geo.sphere(0.055, 5, 5);
  const berryGeo = geo.cone(0.072, 0.14, 5);

  for (const [ox, oz] of spots) {
    const bush = addCropPart(g, plantGeo, leafMat, ox, r * 0.55, oz, stage >= 2);
    bush.scale.set(1.15, 0.68, 1.15);
    if (stage === 2) {
      addCropPart(g, flowerGeo, flowerMat, ox + 0.16, 0.24, oz + 0.12, false);
      addCropPart(g, flowerGeo, flowerMat, ox - 0.14, 0.26, oz - 0.1, false);
    } else if (stage >= 3) {
      for (const [bx, bz] of [
        [0.2, 0.16],
        [-0.2, 0.14],
        [0.04, -0.22],
      ]) {
        const b = addCropPart(g, berryGeo, berryMat, ox + bx, 0.17, oz + bz, false);
        b.rotation.x = Math.PI;
      }
    }
  }
  return g;
}

function buildPumpkinStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const vineMat = mats.getFlatMaterial(0x3a8235, 0.88, 0);
  const leafMat = mats.getFlatMaterial(0x4ea342, 0.86, 0);
  const pumpkinMat = mats.getFlatMaterial(0xe8731e, 0.68, 0.02);
  const pumpkinAlt = mats.getFlatMaterial(0xd96114, 0.72, 0.02);
  const stemMat = mats.getFlatMaterial(0x4c6929, 0.9, 0);

  if (stage === 0) {
    addCropPart(g, geo.dodecahedron(0.16, 0), leafMat, 0, 0.12, 0, false);
    return g;
  }

  // Sprawling vine runners + broad flat leaves
  const vineLen = stage === 1 ? 0.75 : 1.3;
  const v1 = addCropPart(g, geo.box(vineLen, 0.06, 0.09), vineMat, 0, 0.05, 0, false);
  v1.rotation.y = 0.45;
  const v2 = addCropPart(g, geo.box(vineLen * 0.9, 0.06, 0.09), vineMat, 0, 0.05, 0, false);
  v2.rotation.y = -0.8;

  const leafGeo = geo.cylinder(0.22, 0.2, 0.05, 6);
  const leafSpots: [number, number][] =
    stage === 1
      ? [
          [-0.28, -0.18],
          [0.3, 0.2],
        ]
      : [
          [-0.5, -0.35],
          [0.52, -0.28],
          [-0.44, 0.42],
          [0.46, 0.44],
        ];
  for (const [lx, lz] of leafSpots) {
    addCropPart(g, leafGeo, leafMat, lx, 0.08, lz, false);
  }

  if (stage >= 2) {
    const pScale = stage === 2 ? 0.56 : 1.0;
    const body = addCropPart(g, geo.dodecahedron(0.42, 0), pumpkinMat, 0, 0.34 * pScale, 0, true);
    body.scale.set(1.18 * pScale, 0.82 * pScale, 1.18 * pScale);
    const rib = addCropPart(g, geo.dodecahedron(0.4, 0), pumpkinAlt, 0, 0.34 * pScale, 0, false);
    rib.rotation.y = Math.PI / 5;
    rib.scale.set(1.14 * pScale, 0.85 * pScale, 1.14 * pScale);
    const stem = addCropPart(g, geo.cylinder(0.055, 0.085, 0.22, 5), stemMat, 0, 0.68 * pScale, 0, false);
    stem.rotation.z = 0.22;
  }
  return g;
}

export function buildWitheredCropMesh(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const dryMat = mats.getFlatMaterial(0x7c6443, 0.96, 0);
  const twigGeo = geo.cylinder(0.025, 0.045, 0.36, 4);
  for (const [ox, oz, tilt] of [
    [-0.3, -0.2, 0.48],
    [0.25, 0.18, -0.52],
    [0.0, -0.05, 0.32],
    [-0.22, 0.3, -0.44],
  ]) {
    const t = addCropPart(g, twigGeo, dryMat, ox, 0.14, oz, false);
    t.rotation.z = tilt;
    t.rotation.x = tilt * 0.6;
  }
  return g;
}

export const CROPS: Record<CropId, CropDefinition> = {
  wheat: {
    id: 'wheat',
    name: 'Wheat',
    seedItemId: 'seed_wheat',
    cropItemId: 'crop_wheat',
    seedPrice: 10,
    sellPrice: 24,
    stageMinutes: 40,
    waterPerStage: 24,
    stages: 4,
    harvestYield: 2,
    regrowStage: null,
    unlockLevel: 1,
    xpOnHarvest: 18,
    colors: { primary: 0xf3cb57, secondary: 0xdcb448, leaf: 0x63ad42, seedTint: 0xe6be53, uiHex: '#f0c243' },
    buildStageMesh: buildWheatStage,
  },
  carrot: {
    id: 'carrot',
    name: 'Carrot',
    seedItemId: 'seed_carrot',
    cropItemId: 'crop_carrot',
    seedPrice: 18,
    sellPrice: 44,
    stageMinutes: 50,
    waterPerStage: 26,
    stages: 4,
    harvestYield: 2,
    regrowStage: null,
    unlockLevel: 2,
    xpOnHarvest: 22,
    colors: { primary: 0xf07824, secondary: 0xd96114, leaf: 0x3ea642, seedTint: 0xeb8434, uiHex: '#ee7b29' },
    buildStageMesh: buildCarrotStage,
  },
  tomato: {
    id: 'tomato',
    name: 'Tomato',
    seedItemId: 'seed_tomato',
    cropItemId: 'crop_tomato',
    seedPrice: 26,
    sellPrice: 48,
    stageMinutes: 68,
    waterPerStage: 30,
    stages: 4,
    harvestYield: 3,
    regrowStage: null,
    unlockLevel: 2,
    xpOnHarvest: 26,
    colors: { primary: 0xd93026, secondary: 0xb52018, leaf: 0x3a8c3a, seedTint: 0xd94538, uiHex: '#dc3b2f' },
    buildStageMesh: buildTomatoStage,
  },
  corn: {
    id: 'corn',
    name: 'Corn',
    seedItemId: 'seed_corn',
    cropItemId: 'crop_corn',
    seedPrice: 36,
    sellPrice: 84,
    stageMinutes: 85,
    waterPerStage: 34,
    stages: 4,
    harvestYield: 2,
    regrowStage: null,
    unlockLevel: 3,
    xpOnHarvest: 30,
    colors: { primary: 0xf7cc38, secondary: 0x4b993a, leaf: 0x63b349, seedTint: 0xf2c83d, uiHex: '#f5c732' },
    buildStageMesh: buildCornStage,
  },
  strawberry: {
    id: 'strawberry',
    name: 'Strawberry',
    seedItemId: 'seed_strawberry',
    cropItemId: 'crop_strawberry',
    seedPrice: 52,
    sellPrice: 54,
    stageMinutes: 65,
    waterPerStage: 28,
    stages: 4,
    harvestYield: 3,
    regrowStage: 2, // Multi-harvest berry bush! Regrows from stage 2 after harvesting
    unlockLevel: 3,
    xpOnHarvest: 28,
    colors: { primary: 0xe32b42, secondary: 0xb81d32, leaf: 0x368c42, seedTint: 0xe03b52, uiHex: '#e3354c' },
    buildStageMesh: buildStrawberryStage,
  },
  pumpkin: {
    id: 'pumpkin',
    name: 'Pumpkin',
    seedItemId: 'seed_pumpkin',
    cropItemId: 'crop_pumpkin',
    seedPrice: 75,
    sellPrice: 230,
    stageMinutes: 120,
    waterPerStage: 38,
    stages: 4,
    harvestYield: 1,
    regrowStage: null,
    unlockLevel: 4,
    xpOnHarvest: 42,
    colors: { primary: 0xe8731e, secondary: 0x4c6929, leaf: 0x4ea342, seedTint: 0xe37624, uiHex: '#e8731e' },
    buildStageMesh: buildPumpkinStage,
  },
};

export const CROP_IDS: readonly CropId[] = [
  'wheat',
  'carrot',
  'tomato',
  'corn',
  'strawberry',
  'pumpkin',
];

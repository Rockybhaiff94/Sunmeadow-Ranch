import * as THREE from 'three';
import type { CropId } from './config';
import type { MaterialLibrary } from './materials';
import { PALETTE } from './storybookStyle';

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
  stageMinutes: number;
  waterPerStage: number;
  stages: number;
  harvestYield: number;
  regrowStage: number | null;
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

// --- Storybook 4-Stage Crop Mesh Builders (matching reference crop sheet!) ---

function buildWheatStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const greenStem = mats.leafBright;
  const goldStem = mats.thatchRoof;
  const wheatHead = mats.hayGold;

  const offsets: [number, number][] = [
    [-0.48, -0.44],
    [0.0, -0.46],
    [0.46, -0.4],
    [-0.44, 0.04],
    [0.04, 0.02],
    [0.46, 0.08],
    [-0.44, 0.45],
    [0.02, 0.44],
    [0.45, 0.46],
  ];

  if (stage === 0) {
    const sproutGeo = geo.cone(0.065, 0.24, 5);
    for (const [ox, oz] of offsets) {
      addCropPart(g, sproutGeo, mats.leafSunlit, ox, 0.12, oz, false);
    }
    return g;
  }

  const stalkH = stage === 1 ? 0.5 : stage === 2 ? 0.82 : 1.06;
  const stalkGeo = geo.cylinder(0.036, 0.052, stalkH, 5);
  const stalkMat = stage >= 3 ? goldStem : greenStem;
  const headGeo = geo.cylinder(0.058, 0.08, 0.3, 6);

  for (let i = 0; i < offsets.length; i++) {
    const [ox, oz] = offsets[i];
    const stalk = addCropPart(g, stalkGeo, stalkMat, ox, stalkH * 0.5, oz, stage >= 2);
    stalk.rotation.z = ((i % 3) - 1) * 0.09;
    stalk.rotation.x = ((i % 2) - 0.5) * 0.08;
    if (stage >= 2) {
      const head = addCropPart(
        g,
        headGeo,
        stage === 3 ? wheatHead : mats.leafSunlit,
        ox - stalk.rotation.z * stalkH,
        stalkH + 0.08,
        oz,
        stage === 3
      );
      head.rotation.z = stalk.rotation.z * 1.7;
      head.scale.y = 0.86 + (i % 4) * 0.09;
      addCropPart(g, geo.cone(0.048,0.38,5), stage === 3 ? mats.thatchRoof : mats.leafBright,
        ox + (i%2 ? 0.09 : -0.09), stalkH*0.61, oz, false).rotation.z = i%2 ? -0.64 : 0.64;
    }
  }
  return g;
}

/** Reference-faithful carrots: rounded orange crowns peeking out of soil mounds with lush leafy tops. */
function buildCarrotStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;

  const spots: [number, number][] = [
    [-0.56, -0.4], [0, -0.4], [0.56, -0.4],
    [-0.56, 0.4], [0, 0.4], [0.56, 0.4],
  ];

  const leafH = stage === 0 ? 0.18 : stage === 1 ? 0.32 : stage === 2 ? 0.46 : 0.58;
  const leafR = stage === 0 ? 0.07 : stage === 1 ? 0.11 : stage === 2 ? 0.15 : 0.18;
  const frondGeo = geo.cone(leafR, leafH, 5);
  const carrotCrownGeo = geo.sphere(0.14, 7, 6);
  const moundGeo = geo.cylinder(0.18, 0.24, 0.08, 6);

  for (let i = 0; i < spots.length; i++) {
    const [ox, oz] = spots[i];
    addCropPart(g, moundGeo, mats.soilTilled, ox, 0.04, oz, false);
    if (stage >= 2) {
      const crown = addCropPart(
        g,
        carrotCrownGeo,
        mats.carrotOrange,
        ox,
        stage === 3 ? 0.11 : 0.07,
        oz,
        stage === 3
      );
      crown.scale.set(1.0, 0.85, 1.0);
      addCropPart(g,geo.cone(0.04,0.4,5),mats.leafDeep,ox,0.35,oz,false).rotation.x = 0.32;
    }
    const f1 = addCropPart(g, frondGeo, mats.leafMid, ox, leafH * 0.5 + 0.08, oz, stage >= 2);
    f1.rotation.z = 0.22;
    if (stage >= 1) {
      const f2 = addCropPart(g, frondGeo, mats.leafSunlit, ox, leafH * 0.48 + 0.08, oz, false);
      f2.rotation.z = -0.26;
      f2.rotation.x = 0.16;
    }
    if (stage >= 3) {
      const f3 = addCropPart(g, frondGeo, mats.leafBright, ox, leafH * 0.44 + 0.08, oz, false);
      f3.rotation.x = -0.24;
      f3.scale.setScalar(0.85);
    }
  }
  return g;
}

/** Reference-faithful tomatoes: tied wooden stake trellis with horizontal rails, leafy vines & glossy red tomatoes. */
function buildTomatoStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;

  const spots: [number, number][] = [
    [-0.44, -0.32],
    [0.0, -0.32],
    [0.44, -0.32],
    [-0.36, 0.36],
    [0.36, 0.36],
  ];

  if (stage === 0) {
    const sproutGeo = geo.dodecahedron(0.12, 0);
    for (const [ox, oz] of spots) {
      addCropPart(g, sproutGeo, mats.leafSunlit, ox, 0.1, oz, false);
    }
    return g;
  }

  // Rustic wooden trellis frame matching the reference sheet!
  if (stage >= 1) {
    const postGeo = geo.cylinder(0.032, 0.038, 1.12, 5);
    const railGeo = geo.cylinder(0.025, 0.025, 1.38, 5);
    for (const px of [-0.62, 0.0, 0.62]) {
      addCropPart(g, postGeo, mats.woodMedium, px, 0.56, -0.32, false);
    }
    for (const ry of [0.42, 0.88]) {
      const rail = addCropPart(g, railGeo, mats.woodLight, 0, ry, -0.32, false);
      rail.rotation.z = Math.PI / 2;
    }
  }

  const bushR = stage === 1 ? 0.24 : stage === 2 ? 0.34 : 0.4;
  const bushGeo = geo.dodecahedron(bushR, 0);
  const fruitGeo = geo.sphere(0.105, 7, 6);
  const flowerGeo = geo.dodecahedron(0.055, 0);

  for (let i = 0; i < spots.length; i++) {
    const [ox, oz] = spots[i];
    addCropPart(g, bushGeo, i % 2 === 0 ? mats.leafMid : mats.leafBright, ox, bushR * 0.95 + 0.08, oz, stage >= 2);
    if (stage >= 2) {
      addCropPart(g, bushGeo, mats.leafSunlit, ox, bushR * 1.45 + 0.14, oz, false).scale.setScalar(0.74);
    }
    if (stage === 2) {
      addCropPart(g, flowerGeo, mats.dandelionYellow, ox + 0.16, 0.54, oz + 0.16, false);
      addCropPart(g, flowerGeo, mats.dandelionYellow, ox - 0.15, 0.44, oz + 0.12, false);
    } else if (stage >= 3) {
      addCropPart(g, fruitGeo, mats.appleRed, ox + 0.22, 0.52, oz + 0.2, false);
      addCropPart(g, fruitGeo, mats.appleRed, ox - 0.2, 0.36, oz + 0.18, false);
      addCropPart(g, fruitGeo, mats.appleRed, ox + 0.06, 0.72, oz + 0.14, false);
      addCropPart(g,geo.cone(0.07,0.055,5),mats.leafDeep,ox+0.06,0.824,oz+0.14,false);
    }
  }
  return g;
}

function buildCornStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const spots: [number, number][] = [
    [-0.44, -0.4],
    [0.44, -0.38],
    [0.0, 0.0],
    [-0.42, 0.42],
    [0.42, 0.4],
  ];

  const h = stage === 0 ? 0.26 : stage === 1 ? 0.7 : stage === 2 ? 1.2 : 1.58;
  const stalkGeo = geo.cylinder(0.048, 0.078, h, 5);
  const leafGeo = geo.sphere(1,6,4);
  const cobGeo = geo.cylinder(0.065, 0.08, 0.32, 6);
  const tasselGeo = geo.cone(0.085, 0.24, 5);

  for (let i = 0; i < spots.length; i++) {
    const [ox, oz] = spots[i];
    addCropPart(g, stalkGeo, mats.leafMid, ox, h * 0.5, oz, stage >= 1);
    if (stage >= 1) {
      const l1 = addCropPart(g, leafGeo, mats.leafSunlit, ox + 0.18, h * 0.48, oz, false);
      l1.scale.set(0.27,0.035,0.095);
      l1.rotation.z = 0.42;
      const l2 = addCropPart(g, leafGeo, mats.leafBright, ox - 0.18, h * 0.64, oz, false);
      l2.scale.set(0.27,0.035,0.095);
      l2.rotation.z = -0.42;
    }
    if (stage >= 3) {
      const cob = addCropPart(g, cobGeo, mats.dandelionYellow, ox + 0.12, h * 0.56, oz + 0.06, false);
      cob.rotation.z = -0.4;
      addCropPart(g, tasselGeo, mats.hayGold, ox, h + 0.09, oz, false);
    }
  }
  return g;
}

function buildStrawberryStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;

  const spots: [number, number][] = [
    [-0.42, -0.38],
    [0.4, -0.36],
    [-0.38, 0.4],
    [0.42, 0.38],
  ];

  const r = stage === 0 ? 0.14 : stage === 1 ? 0.24 : stage === 2 ? 0.32 : 0.36;
  const plantGeo = geo.dodecahedron(r, 0);
  const flowerGeo = geo.sphere(0.06, 5, 5);
  const berryGeo = geo.cone(0.078, 0.15, 5);

  for (const [ox, oz] of spots) {
    const bush = addCropPart(g, plantGeo, mats.leafMid, ox, r * 0.55, oz, stage >= 2);
    bush.scale.set(1.18, 0.68, 1.18);
    if (stage === 2) {
      addCropPart(g, flowerGeo, mats.daisyWhite, ox + 0.16, 0.26, oz + 0.12, false);
      addCropPart(g, flowerGeo, mats.daisyWhite, ox - 0.14, 0.28, oz - 0.1, false);
    } else if (stage >= 3) {
      for (const [bx, bz] of [
        [0.2, 0.16],
        [-0.2, 0.14],
        [0.04, -0.22],
      ]) {
        const b = addCropPart(g, berryGeo, mats.berryRed, ox + bx, 0.18, oz + bz, false);
        b.rotation.x = Math.PI;
        addCropPart(g,geo.cone(0.074,0.055,5),mats.leafDeep,ox+bx,0.266,oz+bz,false);
      }
    }
  }
  return g;
}

/** Reference-faithful ribbed storybook pumpkin with broad leaves, curling vine tendrils & curved stem. */
function buildPumpkinStage(stage: number, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;

  if (stage === 0) {
    addCropPart(g, geo.dodecahedron(0.18, 0), mats.leafSunlit, 0, 0.12, 0, false);
    return g;
  }

  // Sprawling curling vine runners & broad storybook leaves
  const vineLen = stage === 1 ? 0.8 : 1.4;
  const v1 = addCropPart(g, geo.box(vineLen, 0.055, 0.085), mats.leafDeep, 0, 0.045, 0, false);
  v1.rotation.y = 0.45;
  const v2 = addCropPart(g, geo.box(vineLen * 0.92, 0.055, 0.085), mats.leafDeep, 0, 0.045, 0, false);
  v2.rotation.y = -0.82;

  const leafGeo = geo.cylinder(0.24, 0.22, 0.05, 6);
  const leafSpots: [number, number][] =
    stage === 1
      ? [
          [-0.28, -0.18],
          [0.3, 0.2],
        ]
      : [
          [-0.54, -0.34],
          [0.56, -0.28],
          [-0.46, 0.44],
          [0.48, 0.46],
        ];
  for (let i = 0; i < leafSpots.length; i++) {
    const [lx, lz] = leafSpots[i];
    addCropPart(g, leafGeo, i % 2 === 0 ? mats.leafBright : mats.leafSunlit, lx, 0.08, lz, false);
  }
  // Cute curly tendril spirals at vine ends
  if (stage >= 2) {
    const curlGeo = geo.torus(0.11, 0.025, 5, 10);
    const c1 = addCropPart(g, curlGeo, mats.leafMid, -0.66, 0.12, 0.12, false);
    c1.rotation.x = Math.PI / 2;
    const c2 = addCropPart(g, curlGeo, mats.leafMid, 0.68, 0.12, -0.08, false);
    c2.rotation.x = Math.PI / 2;
  }

  if (stage >= 2) {
    const pScale = stage === 2 ? 0.58 : 1.05;
    const body = addCropPart(g, geo.dodecahedron(0.42, 1), mats.pumpkinOrange, 0, 0.34 * pScale, 0, true);
    body.scale.set(1.22 * pScale, 0.82 * pScale, 1.22 * pScale);
    if (stage === 3) {
      mats.attachOutline(body, PALETTE.woodDark, 0.02);
      for (let i=0;i<8;i++) {
        const angle = i*Math.PI/4;
        const rib = addCropPart(g,geo.sphere(1,7,5),mats.pumpkinOrange,
          Math.sin(angle)*0.34,0.345,Math.cos(angle)*0.34,false);
        rib.scale.set(0.19,0.346,0.224);
        rib.rotation.y = angle;
      }
    }
    // Curved green-brown woody pumpkin stem
    const stem = addCropPart(g, geo.cylinder(0.055, 0.09, 0.26, 6), mats.leafDeep, 0, 0.69 * pScale, 0, false);
    stem.rotation.z = 0.28;
  }
  return g;
}

export function buildWitheredCropMesh(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const { geo } = mats;
  const dryMat = mats.getFlatMaterial(0x8c704c);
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
    colors: { primary: PALETTE.hayGold, secondary: PALETTE.thatchGold, leaf: PALETTE.leafBright, seedTint: PALETTE.thatchGold, uiHex: '#e4be55' },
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
    colors: { primary: PALETTE.carrotOrange, secondary: PALETTE.pumpkinOrange, leaf: PALETTE.leafMid, seedTint: PALETTE.carrotOrange, uiHex: '#e87e34' },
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
    colors: { primary: PALETTE.appleRed, secondary: PALETTE.barnRed, leaf: PALETTE.leafMid, seedTint: PALETTE.appleRed, uiHex: '#d9483b' },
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
    colors: { primary: PALETTE.dandelionYellow, secondary: PALETTE.leafMid, leaf: PALETTE.leafSunlit, seedTint: PALETTE.dandelionYellow, uiHex: '#f4cf56' },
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
    regrowStage: 2,
    unlockLevel: 3,
    xpOnHarvest: 28,
    colors: { primary: PALETTE.berryRed, secondary: PALETTE.radishPink, leaf: PALETTE.leafMid, seedTint: PALETTE.berryRed, uiHex: '#d43d48' },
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
    colors: { primary: PALETTE.pumpkinOrange, secondary: PALETTE.leafDeep, leaf: PALETTE.leafBright, seedTint: PALETTE.pumpkinOrange, uiHex: '#e78436' },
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

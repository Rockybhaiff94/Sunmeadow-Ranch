import {cropStage} from './cropArt';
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
    buildStageMesh: (stage,mats)=>cropStage('wheat',stage,mats),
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
    buildStageMesh: (stage,mats)=>cropStage('carrot',stage,mats),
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
    buildStageMesh: (stage,mats)=>cropStage('tomato',stage,mats),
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
    buildStageMesh: (stage,mats)=>cropStage('corn',stage,mats),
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
    buildStageMesh: (stage,mats)=>cropStage('strawberry',stage,mats),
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
    buildStageMesh: (stage,mats)=>cropStage('pumpkin',stage,mats),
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

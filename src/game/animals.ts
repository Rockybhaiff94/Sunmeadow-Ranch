import * as THREE from 'three';
import { CONFIG, type Collider, type ItemId } from './config';
import type { MaterialLibrary } from './materials';
import { moveWithSliding, shortestAngleDelta } from './physics';
import { getTerrainHeight } from './terrain';
import {
  ANIMALS,
  type AnimalAIState,
  type AnimalAgeStage,
  type AnimalId,
  type AnimalIdleSubBehavior,
  type AnimalSpec,
  type AnimalStats,
  type HomeArea,
  checkBreedingEligibility,
  computeAnimalSellPrice,
  computeHerdingDirection,
  computeProductQuality,
  computeSeparationSteering,
  computeVehicleAvoidance,
  getAnimalAgeStage,
  getQualityProductItemId,
  isPointInPolygon,
  pickDefaultAnimalName,
  stepAnimalNeeds,
} from './animalLogic';

export interface AnimalRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group | null;
  ears: THREE.Object3D[];
  wings: THREE.Object3D[];
  legs: {
    fl: THREE.Group | null;
    fr: THREE.Group | null;
    bl: THREE.Group | null;
    br: THREE.Group | null;
  };
  woolGroup: THREE.Group | null;
  saddlePoint: THREE.Object3D | null;
  sickIcon: THREE.Group;
  warnIcon: THREE.Group;
  heartIcon: THREE.Group;
  sleepIcon: THREE.Group;
  baseBodyY: number;
}

export interface SerializedAnimalData {
  instanceId: string;
  species: AnimalId;
  name: string;
  variant: number;
  x: number;
  z: number;
  yaw: number;
  ageDays: number;
  stats: AnimalStats;
  homeArea: HomeArea;
  woolProgress: number; // 0..1 (1 = fluffy ready to shear)
  productTimerMinutes: number;
  milkReady: boolean;
  breedingCooldownDays: number;
  dogStaying: boolean;
  fertilizedEggDays: number;
}

export interface AnimalUpdateContext {
  dt: number;
  dtGameMinutes: number;
  dayFraction: number;
  isNight: boolean;
  playerX: number;
  playerZ: number;
  playerHerding: boolean;
  colliders: readonly Collider[];
  playableRadius: number;
  vehicles: readonly { x: number; z: number; yaw: number; speed: number; radius: number }[];
  troughs: readonly {
    id: string;
    kind: 'food' | 'water' | 'chicken_food' | 'hay';
    x: number;
    z: number;
    fillLevel: number;
    consume: (amount: number) => number;
  }[];
  shelters: readonly {
    id: string;
    kind: 'chicken_coop' | 'barn' | 'stable' | 'pig_pen';
    x: number;
    z: number;
    doorX: number;
    doorZ: number;
    capacity: number;
    nestPositions?: { x: number; z: number }[];
  }[];
  onPlaySound?: (species: AnimalId, x: number, z: number) => void;
  onDropProduct?: (itemId: ItemId, x: number, z: number, animalName: string) => void;
  onNotify?: (text: string, tone: 'info' | 'happy' | 'warn' | 'product') => void;
  onHeartBurst?: (x: number, y: number, z: number) => void;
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

function makeLegPivot(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  hx: number,
  hy: number,
  hz: number,
  legLen: number,
  cast = true
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(hx, hy, hz);
  const leg = new THREE.Mesh(geo, mat);
  leg.position.set(0, -legLen * 0.5, 0);
  leg.castShadow = cast;
  leg.receiveShadow = true;
  pivot.add(leg);
  parent.add(pivot);
  return pivot;
}

function buildStatusIcons(
  mats: MaterialLibrary,
  heightOffset: number
): {
  sickIcon: THREE.Group;
  warnIcon: THREE.Group;
  heartIcon: THREE.Group;
  sleepIcon: THREE.Group;
} {
  const { geo } = mats;
  const sickIcon = new THREE.Group();
  sickIcon.position.set(0, heightOffset, 0);
  const sickMat = mats.getFlatMaterial(0x7ac968, 0.72);
  addPart(sickIcon, geo.dodecahedron(0.14, 0), sickMat, 0, 0, 0, false, false);
  addPart(sickIcon, geo.dodecahedron(0.1, 0), sickMat, -0.11, -0.03, 0.04, false, false);
  addPart(sickIcon, geo.dodecahedron(0.09, 0), sickMat, 0.11, -0.02, -0.03, false, false);
  sickIcon.visible = false;

  const warnIcon = new THREE.Group();
  warnIcon.position.set(0, heightOffset + 0.2, 0);
  const warnMat = mats.getFlatMaterial(0xf4b644, 0.45);
  addPart(warnIcon, geo.box(0.08, 0.24, 0.08), warnMat, 0, 0.12, 0, false, false);
  addPart(warnIcon, geo.box(0.08, 0.08, 0.08), warnMat, 0, -0.07, 0, false, false);
  warnIcon.visible = false;

  // Storybook floating pink heart emote (petted / joyful)
  const heartIcon = new THREE.Group();
  heartIcon.position.set(0, heightOffset + 0.18, 0);
  const heartMat = mats.getFlatMaterial(0xe86e82, 0.55);
  addPart(heartIcon, geo.sphere(0.085, 7, 6), heartMat, -0.065, 0.05, 0, false, false);
  addPart(heartIcon, geo.sphere(0.085, 7, 6), heartMat, 0.065, 0.05, 0, false, false);
  const tip = addPart(heartIcon, geo.cone(0.12, 0.18, 4), heartMat, 0, -0.05, 0, false, false);
  tip.rotation.z = Math.PI;
  heartIcon.visible = false;

  // Soft pastel sleeping Zzz bubbles
  const sleepIcon = new THREE.Group();
  sleepIcon.position.set(0, heightOffset + 0.1, 0);
  const zMat = mats.getFlatMaterial(0xc8d8f0, 0.5);
  addPart(sleepIcon, geo.sphere(0.055, 6, 5), zMat, -0.07, -0.05, 0, false, false);
  addPart(sleepIcon, geo.sphere(0.075, 6, 5), zMat, 0.02, 0.07, 0, false, false);
  addPart(sleepIcon, geo.sphere(0.095, 6, 5), zMat, 0.12, 0.21, 0, false, false);
  sleepIcon.visible = false;

  return { sickIcon, warnIcon, heartIcon, sleepIcon };
}

function addGlossyEye(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  eyeMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  size = 0.036,
  facingSide = false
): void {
  const { geo } = mats;
  addPart(parent, geo.sphere(size, 6, 5), eyeMat, x, y, z, false, false);
  const ox = facingSide ? (x >= 0 ? size * 0.68 : -size * 0.68) : size * 0.34;
  const oz = facingSide ? size * 0.28 : size * 0.68;
  addPart(parent, geo.box(size * 0.55, size * 0.55, size * 0.45), mats.awningWhite, x + ox, y + size * 0.38, z + oz, false, false);
}

/**
 * Builds charming flat-shaded low-poly articulated procedural 3D models for all 6 farm animals,
 * using strictly shared geometries and deduplicated materials for steady 60 FPS with 60+ animals.
 */
export function buildAnimalModel(
  species: AnimalId,
  variant: number,
  mats: MaterialLibrary
): AnimalRig {
  const root = new THREE.Group();
  root.name = `animal-${species}`;
  const { geo } = mats;

  const shadowR = ANIMALS[species].collisionRadius * 1.1;
  const shadow = new THREE.Mesh(geo.circle(shadowR, 12), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.028;
  shadow.renderOrder = 2;
  root.add(shadow);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const headPivot = new THREE.Group();
  let tailPivot: THREE.Group | null = null;
  const ears: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];
  const legs: AnimalRig['legs'] = { fl: null, fr: null, bl: null, br: null };
  let woolGroup: THREE.Group | null = null;
  let saddlePoint: THREE.Object3D | null = null;
  let baseBodyY = 0;
  let iconHeight = 1.2;

  const eyeMat = mats.getFlatMaterial(0x1f1c1b, 0.4);

  if (species === 'chicken') {
    const featherMat =
      variant % 2 === 0
        ? mats.getFlatMaterial(0xfbf6ea, 0.86)
        : mats.getFlatMaterial(0xb86e3b, 0.86);
    const wingMat =
      variant % 2 === 0
        ? mats.getFlatMaterial(0xefe6d4, 0.88)
        : mats.getFlatMaterial(0x965529, 0.88);
    const beakMat = mats.getFlatMaterial(0xf2a922, 0.65);
    const combMat = mats.barnRed;

    baseBodyY = 0.34;
    iconHeight = 1.05;
    bodyPivot.position.y = baseBodyY;

    // Plump oval body with warm storybook outline
    const torso = addPart(bodyPivot, geo.dodecahedron(0.24, 1), featherMat, 0, 0.04, 0);
    torso.scale.set(0.95, 0.88, 1.24);
    mats.attachOutline(torso, variant % 2 === 0 ? 0xfbf6ea : 0xb86e3b, 0.015);

    // Layered tail feathers
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.12, -0.24);
    addPart(tailPivot, geo.cone(0.11, 0.25, 4), wingMat, 0, 0.08, -0.06, false, true).rotation.x = -0.65;
    addPart(tailPivot, geo.cone(0.08, 0.2, 4), featherMat, 0, 0.14, -0.04, false, true).rotation.x = -0.4;
    bodyPivot.add(tailPivot);

    // Small flapping wings
    for (const side of [-1, 1]) {
      const wp = new THREE.Group();
      wp.position.set(side * 0.21, 0.06, 0.02);
      const wm = addPart(wp, geo.box(0.06, 0.18, 0.28), wingMat, side * 0.03, -0.04, -0.02, false, true);
      wm.rotation.z = side * -0.15;
      bodyPivot.add(wp);
      wings.push(wp);
    }

    // Head with comb, wattle, beak, glossy eyes
    headPivot.position.set(0, 0.16, 0.22);
    const chHead = addPart(headPivot, geo.dodecahedron(0.135, 1), featherMat, 0, 0.09, 0.02);
    mats.attachOutline(chHead, variant % 2 === 0 ? 0xfbf6ea : 0xb86e3b, 0.014);
    const beak = addPart(headPivot, geo.cone(0.05, 0.14, 4), beakMat, 0, 0.07, 0.17, false, false);
    beak.rotation.x = Math.PI / 2;
    addPart(headPivot, geo.box(0.05, 0.11, 0.14), combMat, 0, 0.22, 0.02, false, false);
    addPart(headPivot, geo.box(0.05, 0.07, 0.05), combMat, 0, -0.01, 0.13, false, false);
    for (const ex of [-0.11, 0.11]) {
      addGlossyEye(headPivot, mats, eyeMat, ex, 0.11, 0.08, 0.026, true);
    }
    bodyPivot.add(headPivot);

    // Thin legs
    const legGeo = geo.box(0.045, 0.24, 0.045);
    legs.fl = makeLegPivot(bodyPivot, legGeo, beakMat, -0.09, -0.1, 0.02, 0.24, false);
    legs.fr = makeLegPivot(bodyPivot, legGeo, beakMat, 0.09, -0.1, 0.02, 0.24, false);
  } else if (species === 'sheep') {
    const woolMat =
      variant % 2 === 0
        ? mats.getFlatMaterial(0xf7f2e4, 0.96)
        : mats.getFlatMaterial(0xeae0cb, 0.96);
    const skinMat = mats.getFlatMaterial(0xdacbb4, 0.9);
    const faceMat = mats.getFlatMaterial(0x3a3431, 0.86);

    baseBodyY = 0.68;
    iconHeight = 1.48;
    bodyPivot.position.y = baseBodyY;

    // Bare inner body (visible when freshly sheared!)
    const bareBody = addPart(bodyPivot, geo.box(0.46, 0.4, 0.82), skinMat, 0, 0.04, 0);
    bareBody.receiveShadow = true;

    // Overlapping cloud-like fluffy wool puffs (scales down smoothly when sheared!)
    woolGroup = new THREE.Group();
    const puffs: [number, number, number, number][] = [
      [0, 0.08, 0.02, 0.44],
      [0, 0.1, -0.28, 0.38],
      [0, 0.1, 0.28, 0.37],
      [-0.24, 0.06, -0.04, 0.33],
      [0.24, 0.06, -0.04, 0.33],
      [0, 0.26, 0, 0.32],
      [-0.18, 0.2, 0.2, 0.24],
      [0.18, 0.2, -0.2, 0.24],
    ];
    for (let i = 0; i < puffs.length; i++) {
      const [px, py, pz, r] = puffs[i];
      const puff = addPart(woolGroup, geo.dodecahedron(r, 1), woolMat, px, py, pz);
      if (i === 0) mats.attachOutline(puff, 0xf7f2e4, 0.018);
    }
    bodyPivot.add(woolGroup);

    // Fluffy bobtail
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.08, -0.52);
    addPart(tailPivot, geo.dodecahedron(0.15, 1), woolMat, 0, -0.04, -0.06, false, true);
    bodyPivot.add(tailPivot);

    // Dark expressive head + fluffy wool forelock + floppy ears + glossy eyes
    headPivot.position.set(0, 0.14, 0.52);
    const shHead = addPart(headPivot, geo.dodecahedron(0.21, 1), faceMat, 0, 0.02, 0.12);
    shHead.scale.set(0.92, 0.88, 1.12);
    mats.attachOutline(shHead, 0x3a3431, 0.015);
    addPart(headPivot, geo.dodecahedron(0.17, 1), woolMat, 0, 0.18, 0.05, false, true);
    for (const side of [-1, 1]) {
      const ear = addPart(headPivot, geo.box(0.16, 0.075, 0.1), faceMat, side * 0.22, 0.1, 0.05, false, false);
      ear.rotation.z = side * -0.35;
      ears.push(ear);
      addGlossyEye(headPivot, mats, eyeMat, side * 0.13, 0.06, 0.24, 0.032, false);
    }
    bodyPivot.add(headPivot);

    // 4 dark legs
    const legGeo = geo.box(0.11, 0.48, 0.11);
    legs.fl = makeLegPivot(bodyPivot, legGeo, faceMat, -0.2, -0.2, 0.28, 0.48, false);
    legs.fr = makeLegPivot(bodyPivot, legGeo, faceMat, 0.2, -0.2, 0.28, 0.48, false);
    legs.bl = makeLegPivot(bodyPivot, legGeo, faceMat, -0.2, -0.2, -0.28, 0.48, false);
    legs.br = makeLegPivot(bodyPivot, legGeo, faceMat, 0.2, -0.2, -0.28, 0.48, false);
  } else if (species === 'cow') {
    const coatMat = mats.getFlatMaterial(0xf7f3eb, 0.84);
    const patchMat =
      variant % 2 === 0
        ? mats.getFlatMaterial(0x282729, 0.88)
        : mats.getFlatMaterial(0x7c4a2a, 0.86);
    const snoutMat = mats.getFlatMaterial(0xeba9ad, 0.82);
    const hornMat = mats.strawHat;

    baseBodyY = 0.92;
    iconHeight = 1.95;
    bodyPivot.position.y = baseBodyY;

    // Broad spotted torso + brass cowbell
    const cowTorso = addPart(bodyPivot, geo.box(0.84, 0.72, 1.48), coatMat, 0, 0.06, 0);
    mats.attachOutline(cowTorso, 0xf7f3eb, 0.022);
    addPart(bodyPivot, geo.box(0.86, 0.4, 0.48), patchMat, 0, 0.14, -0.24, false, true);
    addPart(bodyPivot, geo.box(0.45, 0.36, 0.42), patchMat, 0.22, 0.16, 0.34, false, true);
    addPart(bodyPivot, geo.box(0.38, 0.28, 0.35), patchMat, -0.26, 0.05, 0.14, false, true);
    // Pink udder underneath
    addPart(bodyPivot, geo.box(0.38, 0.18, 0.38), snoutMat, 0, -0.34, -0.28, false, false);
    // Red collar + brass cowbell
    addPart(bodyPivot, geo.box(0.56, 0.1, 0.12), mats.barnRed, 0, 0.12, 0.74, false, false);
    addPart(bodyPivot, geo.cone(0.075, 0.13, 6), mats.tractorYellow, 0, -0.02, 0.8, false, false);

    // Swinging tail with tuft
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.18, -0.74);
    addPart(tailPivot, geo.box(0.07, 0.56, 0.07), coatMat, 0, -0.28, -0.04, false, false);
    addPart(tailPivot, geo.dodecahedron(0.09, 0), patchMat, 0, -0.58, -0.05, false, false);
    bodyPivot.add(tailPivot);

    // Head with wide pink muzzle, nostrils, horns, ears, glossy eyes
    headPivot.position.set(0, 0.2, 0.78);
    const cowHead = addPart(headPivot, geo.box(0.48, 0.46, 0.52), coatMat, 0, 0.04, 0.16);
    mats.attachOutline(cowHead, 0xf7f3eb, 0.018);
    addPart(headPivot, geo.box(0.44, 0.24, 0.22), snoutMat, 0, -0.08, 0.46, false, true);
    for (const side of [-1, 1]) {
      addPart(headPivot, geo.box(0.045, 0.045, 0.03), eyeMat, side * 0.11, -0.05, 0.57, false, false);
      const horn = addPart(headPivot, geo.cone(0.055, 0.22, 5), hornMat, side * 0.22, 0.32, 0.1, false, false);
      horn.rotation.z = side * -0.35;
      const ear = addPart(headPivot, geo.box(0.18, 0.09, 0.1), patchMat, side * 0.31, 0.16, 0.08, false, false);
      ear.rotation.z = side * -0.2;
      ears.push(ear);
      addGlossyEye(headPivot, mats, eyeMat, side * 0.23, 0.1, 0.32, 0.04, true);
    }
    bodyPivot.add(headPivot);

    // 4 sturdy legs with dark hooves
    const legGeo = geo.box(0.17, 0.66, 0.17);
    legs.fl = makeLegPivot(bodyPivot, legGeo, coatMat, -0.29, -0.26, 0.5, 0.66);
    legs.fr = makeLegPivot(bodyPivot, legGeo, coatMat, 0.29, -0.26, 0.5, 0.66);
    legs.bl = makeLegPivot(bodyPivot, legGeo, coatMat, -0.29, -0.26, -0.5, 0.66);
    legs.br = makeLegPivot(bodyPivot, legGeo, coatMat, 0.29, -0.26, -0.5, 0.66);
  } else if (species === 'pig') {
    const pinkMat =
      variant % 2 === 0
        ? mats.getFlatMaterial(0xf4a4b0, 0.82)
        : mats.getFlatMaterial(0xe991a0, 0.82);
    const snoutMat = mats.getFlatMaterial(0xd87988, 0.8);

    baseBodyY = 0.56;
    iconHeight = 1.25;
    bodyPivot.position.y = baseBodyY;

    // Round plump body with warm outline
    const body = addPart(bodyPivot, geo.dodecahedron(0.42, 1), pinkMat, 0, 0.05, 0);
    body.scale.set(0.95, 0.82, 1.38);
    mats.attachOutline(body, 0xf4a4b0, 0.018);

    // Curly tail
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.12, -0.54);
    const curl = addPart(tailPivot, geo.torus(0.075, 0.025, 5, 8), snoutMat, 0, 0.02, -0.05, false, false);
    curl.rotation.y = Math.PI / 2;
    bodyPivot.add(tailPivot);

    // Head + prominent snout + nostrils + floppy ears + glossy eyes
    headPivot.position.set(0, 0.1, 0.52);
    const pigHead = addPart(headPivot, geo.dodecahedron(0.26, 1), pinkMat, 0, 0.02, 0.14);
    pigHead.scale.set(1.05, 0.94, 0.98);
    mats.attachOutline(pigHead, 0xf4a4b0, 0.016);
    addPart(headPivot, geo.box(0.24, 0.17, 0.15), snoutMat, 0, -0.05, 0.39, false, false);
    for (const side of [-1, 1]) {
      addPart(headPivot, geo.box(0.035, 0.045, 0.03), eyeMat, side * 0.055, -0.045, 0.465, false, false);
      const ear = addPart(headPivot, geo.box(0.14, 0.14, 0.08), snoutMat, side * 0.19, 0.21, 0.12, false, false);
      ear.rotation.x = 0.38;
      ears.push(ear);
      addGlossyEye(headPivot, mats, eyeMat, side * 0.15, 0.08, 0.33, 0.034, false);
    }
    bodyPivot.add(headPivot);

    // 4 short trotter legs
    const legGeo = geo.box(0.13, 0.36, 0.13);
    legs.fl = makeLegPivot(bodyPivot, legGeo, pinkMat, -0.2, -0.2, 0.32, 0.36, false);
    legs.fr = makeLegPivot(bodyPivot, legGeo, pinkMat, 0.2, -0.2, 0.32, 0.36, false);
    legs.bl = makeLegPivot(bodyPivot, legGeo, pinkMat, -0.2, -0.2, -0.32, 0.36, false);
    legs.br = makeLegPivot(bodyPivot, legGeo, pinkMat, 0.2, -0.2, -0.32, 0.36, false);
  } else if (species === 'horse') {
    const coatHex = variant % 3 === 0 ? 0x8e4f2b : variant % 3 === 1 ? 0xf3eee4 : 0x2c2928;
    const maneHex = variant % 3 === 0 ? 0x382012 : variant % 3 === 1 ? 0xcfc5b4 : 0x161414;
    const coatMat = mats.getFlatMaterial(coatHex, 0.78);
    const maneMat = mats.getFlatMaterial(maneHex, 0.9);
    const hoofMat = mats.tireRubber;

    baseBodyY = 1.15;
    iconHeight = 2.45;
    bodyPivot.position.y = baseBodyY;

    // Sleek torso with warm outline
    const horseTorso = addPart(bodyPivot, geo.box(0.74, 0.68, 1.62), coatMat, 0, 0.04, 0);
    mats.attachOutline(horseTorso, coatHex, 0.022);

    // Built-in saddle attachment point (ready for Stage 6+ horse riding!)
    saddlePoint = new THREE.Object3D();
    saddlePoint.name = 'horse-saddle-point';
    saddlePoint.position.set(0, 0.42, 0.04);
    bodyPivot.add(saddlePoint);

    // Flowing tail
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.16, -0.82);
    addPart(tailPivot, geo.box(0.15, 0.74, 0.16), maneMat, 0, -0.34, -0.06, false, true);
    bodyPivot.add(tailPivot);

    // Arched neck, head, white forehead blaze, mane, perky ears, glossy eyes
    headPivot.position.set(0, 0.22, 0.68);
    const neck = addPart(headPivot, geo.box(0.36, 0.76, 0.4), coatMat, 0, 0.28, 0.1);
    neck.rotation.x = 0.38;
    const mane = addPart(headPivot, geo.box(0.13, 0.74, 0.18), maneMat, 0, 0.36, -0.06, false, true);
    mane.rotation.x = 0.38;
    const hHead = addPart(headPivot, geo.box(0.34, 0.34, 0.66), coatMat, 0, 0.64, 0.38);
    mats.attachOutline(hHead, coatHex, 0.018);
    addPart(headPivot, geo.box(0.11, 0.08, 0.44), mats.awningWhite, 0, 0.78, 0.46, false, false);
    for (const side of [-1, 1]) {
      const ear = addPart(headPivot, geo.cone(0.06, 0.18, 4), coatMat, side * 0.12, 0.88, 0.22, false, false);
      ears.push(ear);
      addGlossyEye(headPivot, mats, eyeMat, side * 0.165, 0.68, 0.48, 0.038, true);
    }
    bodyPivot.add(headPivot);

    // 4 long articulated legs
    const legGeo = geo.box(0.16, 0.88, 0.16);
    legs.fl = makeLegPivot(bodyPivot, legGeo, coatMat, -0.25, -0.27, 0.56, 0.88);
    legs.fr = makeLegPivot(bodyPivot, legGeo, coatMat, 0.25, -0.27, 0.56, 0.88);
    legs.bl = makeLegPivot(bodyPivot, legGeo, coatMat, -0.25, -0.27, -0.56, 0.88);
    legs.br = makeLegPivot(bodyPivot, legGeo, coatMat, 0.25, -0.27, -0.56, 0.88);
    for (const lp of [legs.fl, legs.fr, legs.bl, legs.br]) {
      addPart(lp, geo.box(0.17, 0.12, 0.17), hoofMat, 0, -0.84, 0, false, false);
    }
  } else {
    // Loyal Farm Dog (golden collie / tricolor)
    const furMat =
      variant % 2 === 0
        ? mats.getFlatMaterial(0xc98a42, 0.86)
        : mats.getFlatMaterial(0x523929, 0.86);
    const chestMat = mats.getFlatMaterial(0xf7efe0, 0.88);
    const collarMat = mats.barnRed;

    baseBodyY = 0.5;
    iconHeight = 1.2;
    bodyPivot.position.y = baseBodyY;

    const dogBody = addPart(bodyPivot, geo.box(0.38, 0.34, 0.72), furMat, 0, 0.04, 0);
    mats.attachOutline(dogBody, variant % 2 === 0 ? 0xc98a42 : 0x523929, 0.016);
    addPart(bodyPivot, geo.box(0.34, 0.26, 0.22), chestMat, 0, 0.02, 0.28, false, true);
    // Red collar + gold bone tag
    addPart(bodyPivot, geo.box(0.36, 0.1, 0.12), collarMat, 0, 0.14, 0.32, false, false);
    addPart(bodyPivot, geo.sphere(0.04, 6, 5), mats.tractorYellow, 0, 0.08, 0.39, false, false);

    // Happy wagging tail
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.14, -0.35);
    const tailMesh = addPart(tailPivot, geo.box(0.08, 0.34, 0.08), furMat, 0, 0.14, -0.08, false, false);
    tailMesh.rotation.x = -0.55;
    bodyPivot.add(tailPivot);

    // Expressive head + snout + happy pink tongue + perky ears + glossy eyes
    headPivot.position.set(0, 0.2, 0.36);
    const dogHead = addPart(headPivot, geo.dodecahedron(0.19, 1), furMat, 0, 0.06, 0.1);
    mats.attachOutline(dogHead, variant % 2 === 0 ? 0xc98a42 : 0x523929, 0.015);
    addPart(headPivot, geo.box(0.18, 0.14, 0.22), chestMat, 0, 0.01, 0.32, false, false);
    addPart(headPivot, geo.box(0.08, 0.06, 0.05), eyeMat, 0, 0.05, 0.43, false, false);
    addPart(headPivot, geo.box(0.06, 0.07, 0.04), mats.cheekRosy, 0, -0.06, 0.39, false, false);
    for (const side of [-1, 1]) {
      const ear = addPart(headPivot, geo.cone(0.06, 0.16, 4), furMat, side * 0.12, 0.25, 0.08, false, false);
      ear.rotation.z = side * -0.18;
      ears.push(ear);
      addGlossyEye(headPivot, mats, eyeMat, side * 0.1, 0.1, 0.25, 0.032, false);
    }
    bodyPivot.add(headPivot);

    const legGeo = geo.box(0.1, 0.38, 0.1);
    legs.fl = makeLegPivot(bodyPivot, legGeo, chestMat, -0.13, -0.12, 0.22, 0.38, false);
    legs.fr = makeLegPivot(bodyPivot, legGeo, chestMat, 0.13, -0.12, 0.22, 0.38, false);
    legs.bl = makeLegPivot(bodyPivot, legGeo, furMat, -0.13, -0.12, -0.22, 0.38, false);
    legs.br = makeLegPivot(bodyPivot, legGeo, furMat, 0.13, -0.12, -0.22, 0.38, false);
  }

  const { sickIcon, warnIcon, heartIcon, sleepIcon } = buildStatusIcons(mats, iconHeight);
  root.add(sickIcon, warnIcon, heartIcon, sleepIcon);

  return {
    root,
    bodyPivot,
    headPivot,
    tailPivot,
    ears,
    wings,
    legs,
    woolGroup,
    saddlePoint,
    sickIcon,
    warnIcon,
    heartIcon,
    sleepIcon,
    baseBodyY,
  };
}

/**
 * Reusable Animal entity sharing one AI state machine, needs/growth/product simulation,
 * and procedural gait & idle animation blender across all 6 farm animal species.
 */
export class Animal {
  public readonly instanceId: string;
  public readonly species: AnimalId;
  public readonly spec: AnimalSpec;
  public readonly rig: AnimalRig;

  public name: string;
  public variant: number;
  public x: number;
  public z: number;
  public yaw: number;
  public speed = 0;

  public ageDays: number;
  public stats: AnimalStats;
  public homeArea: HomeArea;

  public aiState: AnimalAIState = 'idle';
  public idleSub: AnimalIdleSubBehavior = 'stand';
  public stateTimer = 2.0;
  public targetX: number;
  public targetZ: number;
  public targetTroughId: string | null = null;
  public dogStaying = false;
  public unenclosedWarning = false;

  // Products & breeding
  public woolProgress = 1.0; // 1 = full wool ready to shear
  public productTimerMinutes = 0;
  public milkReady = true;
  public breedingCooldownDays = 0;
  public fertilizedEggDays = 0;

  // Procedural animation state
  private stridePhase = 0;
  private idleTime = 0;
  private animBlendHeadX = 0;
  private animBlendHeadY = 0;
  private animBlendBodyY = 0;
  private animBlendSit = 0;
  private soundCooldown: number;
  private pendingLodDt = 0;
  private lodFrameCounter = 0;
  public petBounceTimer = 0;

  private readonly _slideOut = { x: 0, z: 0 };
  private readonly _sepOut = { x: 0, z: 0 };

  constructor(
    instanceId: string,
    species: AnimalId,
    name: string,
    x: number,
    z: number,
    yaw: number,
    variant: number,
    ageDays: number,
    homeArea: HomeArea,
    mats: MaterialLibrary
  ) {
    this.instanceId = instanceId;
    this.species = species;
    this.spec = ANIMALS[species];
    this.name = name;
    this.variant = variant % Math.max(1, this.spec.variants);
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.targetX = x;
    this.targetZ = z;
    this.ageDays = ageDays;
    this.homeArea = { ...homeArea };
    this.stats = {
      hunger: 85,
      thirst: 85,
      happiness: 78,
      health: this.spec.maxHealth,
      sick: false,
      cleanliness: 90,
    };
    this.soundCooldown = 4 + Math.random() * 7;
    this.rig = buildAnimalModel(species, this.variant, mats);
    this.rig.root.position.set(x, 0, z);
    this.rig.root.rotation.y = yaw;
    this.applyAgeScale();
    this.syncWoolVisual();
  }

  public get ageStage(): AnimalAgeStage {
    return getAnimalAgeStage(this.ageDays, this.spec);
  }

  public get effectiveRadius(): number {
    const sc = this.ageStage === 'baby' ? 0.62 : this.ageStage === 'young' ? 0.82 : 1.0;
    return this.spec.collisionRadius * sc;
  }

  public getCollider(): Collider {
    return {
      kind: 'circle',
      id: `col-${this.instanceId}`,
      x: this.x,
      z: this.z,
      radius: this.effectiveRadius * 0.85,
    };
  }

  public getSellPrice(): number {
    return computeAnimalSellPrice(this.spec, this.ageStage, this.stats.health, this.stats.happiness);
  }

  public getStateLabel(): string {
    if (this.stats.sick) return 'Sick';
    if (this.species === 'dog' && this.dogStaying) return 'Staying';
    switch (this.aiState) {
      case 'sleep':
        return 'Sleeping';
      case 'graze':
        return 'Grazing';
      case 'go_to_food':
        return 'Eating';
      case 'go_to_water':
        return 'Drinking';
      case 'follow':
        return 'Following';
      case 'herd':
        return 'Herding';
      case 'flee':
        return 'Dodging';
      case 'wander':
        return 'Wandering';
      default:
        return 'Relaxing';
    }
  }

  public applyAgeScale(): void {
    const stage = this.ageStage;
    const bodyScale = stage === 'baby' ? 0.56 : stage === 'young' ? 0.78 : 1.0;
    const headScale = stage === 'baby' ? 1.32 : stage === 'young' ? 1.14 : 1.0;
    this.rig.root.scale.setScalar(bodyScale);
    this.rig.headPivot.scale.setScalar(headScale);
  }

  public syncWoolVisual(): void {
    if (!this.rig.woolGroup) return;
    if (this.woolProgress < 0.15) {
      this.rig.woolGroup.visible = false;
    } else {
      this.rig.woolGroup.visible = true;
      const s = 0.55 + this.woolProgress * 0.45;
      this.rig.woolGroup.scale.set(s, s, s);
    }
  }

  public triggerPetBounce(): void {
    this.petBounceTimer = 0.45;
  }

  private pickRandomIdleBehavior(): AnimalIdleSubBehavior {
    const r = Math.random();
    if (this.species === 'chicken') {
      if (r < 0.42) return 'peck';
      if (r < 0.65) return 'look_around';
      if (r < 0.82) return 'scratch';
      return 'sit_lie';
    }
    if (this.species === 'sheep') {
      if (r < 0.4) return 'graze';
      if (r < 0.56) return 'hop';
      if (r < 0.72) return 'chew';
      if (r < 0.86) return 'sit_lie';
      return 'look_around';
    }
    if (this.species === 'dog') {
      if (r < 0.35) return 'sit_lie';
      if (r < 0.6) return 'look_around';
      if (r < 0.82) return 'tail_flick';
      return 'scratch';
    }
    if (r < 0.38) return 'graze';
    if (r < 0.56) return 'chew';
    if (r < 0.72) return 'look_around';
    if (r < 0.86) return 'tail_flick';
    return 'sit_lie';
  }

  private pickWanderTarget(): void {
    const r = Math.max(2.2, Math.min(8.5, this.homeArea.radius * 0.86));
    for (let tries = 0; tries < 8; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r;
      const tx = this.homeArea.x + Math.cos(a) * d;
      const tz = this.homeArea.z + Math.sin(a) * d;
      if (!this.homeArea.polygon || isPointInPolygon(tx, tz, this.homeArea.polygon)) {
        this.targetX = tx;
        this.targetZ = tz;
        return;
      }
    }
    this.targetX = this.homeArea.x;
    this.targetZ = this.homeArea.z;
  }

  public update(
    ctx: AnimalUpdateContext,
    neighbors: readonly { x: number; z: number; radius: number }[],
    mother: { x: number; z: number } | null
  ): void {
    // Distance-based LOD throttling so 60+ animals stay smooth at 60 FPS
    const distToPlayer = Math.hypot(this.x - ctx.playerX, this.z - ctx.playerZ);
    const strideMod = distToPlayer > 42 ? 4 : distToPlayer > 24 ? 2 : 1;
    this.pendingLodDt += ctx.dt;
    this.lodFrameCounter = (this.lodFrameCounter + 1) % strideMod;
    if (this.lodFrameCounter !== 0) {
      return;
    }
    const dt = Math.min(0.16, this.pendingLodDt);
    this.pendingLodDt = 0;
    const dtGameMinutes = ctx.dtGameMinutes * strideMod;

    // 1. Needs, health & growth
    const prevStage = this.ageStage;
    this.ageDays += dtGameMinutes / 1440;
    if (this.ageStage !== prevStage) {
      this.applyAgeScale();
      ctx.onNotify?.(`${this.name} grew into a ${this.ageStage} ${this.spec.name}!`, 'happy');
    }
    if (this.breedingCooldownDays > 0) {
      this.breedingCooldownDays = Math.max(0, this.breedingCooldownDays - dtGameMinutes / 1440);
    }

    const matchingShelter = this.homeArea.shelterId
      ? ctx.shelters.find((s) => s.id === this.homeArea.shelterId) ?? null
      : null;

    const shelteredAtNight = Boolean(
      ctx.isNight && matchingShelter && Math.hypot(this.x - matchingShelter.doorX, this.z - matchingShelter.doorZ) < 5.5
    );

    const needEvents = stepAnimalNeeds(this.stats, this.spec, dtGameMinutes, {
      hasSpace: this.homeArea.radius >= 3.2,
      shelteredAtNight,
      isNight: ctx.isNight,
    });
    if (needEvents.becameHungry) {
      ctx.onNotify?.(`${this.name} the ${this.spec.name} is hungry!`, 'warn');
    }
    if (needEvents.becameThirsty) {
      ctx.onNotify?.(`${this.name} the ${this.spec.name} is thirsty!`, 'warn');
    }
    if (needEvents.becameSick) {
      ctx.onNotify?.(`${this.name} caught a chill! Use Animal Tonic to heal.`, 'warn');
    }

    // 2. Products (only adults that are not sick)
    if (this.ageStage === 'adult' && !this.stats.sick && this.spec.productItem && this.spec.productTimeMinutes > 0) {
      if (this.species === 'sheep') {
        if (this.woolProgress < 1 && this.stats.hunger > 35 && this.stats.thirst > 35) {
          this.woolProgress = Math.min(1, this.woolProgress + dtGameMinutes / this.spec.productTimeMinutes);
          this.syncWoolVisual();
        }
      } else if (this.species === 'cow') {
        if (!this.milkReady && this.stats.hunger > 40 && this.stats.thirst > 40) {
          this.productTimerMinutes += dtGameMinutes;
          if (this.productTimerMinutes >= this.spec.productTimeMinutes) {
            this.productTimerMinutes = 0;
            this.milkReady = true;
            ctx.onNotify?.(`${this.name} is ready to be milked!`, 'product');
          }
        }
      } else if (this.species === 'chicken' || this.species === 'pig') {
        if (this.stats.hunger > 35 && this.stats.thirst > 35) {
          this.productTimerMinutes += dtGameMinutes;
          if (this.productTimerMinutes >= this.spec.productTimeMinutes) {
            this.productTimerMinutes = 0;
            const quality = computeProductQuality(this.stats.happiness, this.stats.health);
            const itemId = getQualityProductItemId(this.spec.productItem, quality);
            let dropX = this.x + (Math.random() - 0.5) * 0.7;
            let dropZ = this.z + (Math.random() - 0.5) * 0.7;
            if (this.species === 'chicken' && matchingShelter?.nestPositions && matchingShelter.nestPositions.length > 0) {
              const nest = matchingShelter.nestPositions[Math.floor(Math.random() * matchingShelter.nestPositions.length)];
              dropX = nest.x;
              dropZ = nest.z;
            }
            ctx.onDropProduct?.(itemId, dropX, dropZ, this.name);
            if (this.species === 'chicken') {
              ctx.onNotify?.(`${this.name} laid an egg!`, 'product');
            } else {
              ctx.onNotify?.(`${this.name} unearthed a truffle!`, 'product');
            }
          }
        }
      }
    }

    // 3. Ambient happy animal sound when player is nearby
    this.soundCooldown -= dt;
    if (
      this.soundCooldown <= 0 &&
      distToPlayer < CONFIG.animals.soundMaxHearDistance &&
      this.aiState !== 'sleep'
    ) {
      this.soundCooldown =
        CONFIG.animals.soundCooldownMinSec +
        Math.random() * (CONFIG.animals.soundCooldownMaxSec - CONFIG.animals.soundCooldownMinSec);
      if (Math.random() < 0.55) {
        ctx.onPlaySound?.(this.species, this.x, this.z);
      }
    }

    // 4. AI State Machine
    this.stateTimer -= dt;
    let desiredMoveX = 0;
    let desiredMoveZ = 0;
    let targetSpeed = 0;

    // Highest priority: dodge moving vehicles!
    const vehDodge = computeVehicleAvoidance(this.x, this.z, ctx.vehicles);
    const herd = ctx.playerHerding && this.species !== 'dog'
      ? computeHerdingDirection(this.x, this.z, ctx.playerX, ctx.playerZ, CONFIG.animals.herdHoldRadius)
      : { active: false, dx: 0, dz: 0 };

    if (vehDodge.active) {
      this.aiState = 'flee';
      desiredMoveX = vehDodge.dx;
      desiredMoveZ = vehDodge.dz;
      targetSpeed = this.spec.runSpeed;
    } else if (herd.active) {
      this.aiState = 'herd';
      desiredMoveX = herd.dx;
      desiredMoveZ = herd.dz;
      targetSpeed = this.spec.walkSpeed * 1.45;
    } else if (this.species === 'dog') {
      // Loyal farm dog: follows player unless told to stay
      if (this.dogStaying) {
        this.aiState = 'idle';
        this.idleSub = 'sit_lie';
        targetSpeed = 0;
      } else {
        const dx = ctx.playerX - this.x;
        const dz = ctx.playerZ - this.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.8) {
          this.aiState = 'follow';
          desiredMoveX = dx / d;
          desiredMoveZ = dz / d;
          targetSpeed = d > 6.5 ? this.spec.runSpeed : this.spec.walkSpeed;
        } else {
          this.aiState = 'idle';
          if (this.stateTimer <= 0) {
            this.idleSub = this.pickRandomIdleBehavior();
            this.stateTimer = 2.5 + Math.random() * 3.5;
          }
          targetSpeed = 0;
        }
      }
    } else if (ctx.isNight && (ctx.dayFraction >= 20 / 24 || ctx.dayFraction < 6.2 / 24)) {
      // Dusk -> walk back to shelter & sleep until dawn
      if (matchingShelter) {
        const dx = matchingShelter.doorX - this.x;
        const dz = matchingShelter.doorZ - this.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.8) {
          this.aiState = 'wander';
          desiredMoveX = dx / d;
          desiredMoveZ = dz / d;
          targetSpeed = this.spec.walkSpeed;
        } else {
          this.aiState = 'sleep';
          this.idleSub = 'sit_lie';
          targetSpeed = 0;
        }
      } else {
        this.aiState = 'sleep';
        this.idleSub = 'sit_lie';
        targetSpeed = 0;
      }
    } else {
      // Daytime awake behavior
      if (this.aiState === 'sleep' || this.aiState === 'flee' || this.aiState === 'herd') {
        this.aiState = 'idle';
        this.stateTimer = 0.5;
      }

      // Baby animals follow mother when far from her
      if (this.ageStage === 'baby' && mother) {
        const dx = mother.x - this.x;
        const dz = mother.z - this.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.4) {
          this.aiState = 'follow';
          desiredMoveX = dx / d;
          desiredMoveZ = dz / d;
          targetSpeed = d > 5.0 ? this.spec.runSpeed * 0.85 : this.spec.walkSpeed;
        }
      }

      // Seek water or food trough automatically when thirsty or hungry
      if (targetSpeed === 0 && this.stats.thirst < 55) {
        const waterTrough = this.findNearestFilledTrough(ctx.troughs, 'water');
        if (waterTrough) {
          this.aiState = 'go_to_water';
          this.targetTroughId = waterTrough.id;
          const dx = waterTrough.x - this.x;
          const dz = waterTrough.z - this.z;
          const d = Math.hypot(dx, dz);
          if (d > 1.55) {
            desiredMoveX = dx / d;
            desiredMoveZ = dz / d;
            targetSpeed = this.spec.walkSpeed * 1.1;
          } else {
            // Drink smoothly while lowering trough level
            const took = waterTrough.consume(18 * dt);
            if (took > 0) {
              this.stats.thirst = Math.min(100, this.stats.thirst + took * 2.2);
              this.idleSub = 'graze';
            }
          }
        }
      }

      if (targetSpeed === 0 && this.aiState !== 'go_to_water' && this.stats.hunger < 58) {
        const foodTrough = this.findNearestFilledTrough(ctx.troughs, 'food');
        if (foodTrough) {
          this.aiState = 'go_to_food';
          this.targetTroughId = foodTrough.id;
          const dx = foodTrough.x - this.x;
          const dz = foodTrough.z - this.z;
          const d = Math.hypot(dx, dz);
          if (d > 1.65) {
            desiredMoveX = dx / d;
            desiredMoveZ = dz / d;
            targetSpeed = this.spec.walkSpeed * 1.1;
          } else {
            // Eat smoothly while lowering trough level
            const took = foodTrough.consume(16 * dt);
            if (took > 0) {
              this.stats.hunger = Math.min(100, this.stats.hunger + took * 2.3);
              this.stats.happiness = Math.min(100, this.stats.happiness + took * 0.15);
              this.idleSub = 'graze';
            }
          }
        }
      }

      // Otherwise normal idle / graze / wander inside home area
      if (targetSpeed === 0 && this.aiState !== 'go_to_food' && this.aiState !== 'go_to_water') {
        if (this.aiState === 'wander') {
          const dx = this.targetX - this.x;
          const dz = this.targetZ - this.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.55 || this.stateTimer <= 0) {
            this.aiState = Math.random() < 0.45 ? 'graze' : 'idle';
            this.idleSub = this.aiState === 'graze' ? 'graze' : this.pickRandomIdleBehavior();
            this.stateTimer = 2.6 + Math.random() * 4.5;
          } else {
            desiredMoveX = dx / d;
            desiredMoveZ = dz / d;
            targetSpeed = this.spec.walkSpeed;
          }
        } else {
          if (this.stateTimer <= 0) {
            if (Math.random() < 0.58) {
              this.aiState = 'wander';
              this.pickWanderTarget();
              this.stateTimer = 4.5 + Math.random() * 5.0;
            } else {
              this.aiState = Math.random() < 0.45 ? 'graze' : 'idle';
              this.idleSub = this.aiState === 'graze' ? 'graze' : this.pickRandomIdleBehavior();
              this.stateTimer = 2.5 + Math.random() * 4.5;
            }
          }
        }
      }
    }

    // Sick animals move noticeably slower
    if (this.stats.sick) {
      targetSpeed *= 0.48;
    }

    // Separation steering so animals never stand inside each other
    computeSeparationSteering(this.x, this.z, this.effectiveRadius, neighbors, this._sepOut);
    if (Math.abs(this._sepOut.x) > 0.01 || Math.abs(this._sepOut.z) > 0.01) {
      desiredMoveX += this._sepOut.x * 1.15;
      desiredMoveZ += this._sepOut.z * 1.15;
      if (targetSpeed < 0.35 && this.aiState !== 'sleep') {
        targetSpeed = this.spec.walkSpeed * 0.55;
      }
    }

    const moveMag = Math.hypot(desiredMoveX, desiredMoveZ);
    if (moveMag > 0.001) {
      desiredMoveX /= moveMag;
      desiredMoveZ /= moveMag;
    } else {
      targetSpeed = 0;
    }

    // Smooth acceleration & turning (shortest-angle interpolation, matching player polish!)
    const accelRate = targetSpeed > this.speed ? 6.5 : 8.5;
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-accelRate * dt));

    if (this.speed > 0.05 && moveMag > 0.001) {
      const targetYaw = Math.atan2(desiredMoveX, desiredMoveZ);
      const deltaYaw = shortestAngleDelta(this.yaw, targetYaw);
      this.yaw += deltaYaw * (1 - Math.exp(-7.5 * dt));

      const prevX = this.x;
      const prevZ = this.z;
      const stepX = Math.sin(this.yaw) * this.speed * dt;
      const stepZ = Math.cos(this.yaw) * this.speed * dt;

      moveWithSliding(
        this.x,
        this.z,
        stepX,
        stepZ,
        this.effectiveRadius,
        ctx.colliders,
        ctx.playableRadius - 1.0,
        this._slideOut
      );

      // Keep enclosed livestock gently inside their home radius when not being herded/dodging
      let nextX = this._slideOut.x;
      let nextZ = this._slideOut.z;
      if (
        this.species !== 'dog' &&
        this.homeArea.enclosed &&
        this.aiState !== 'herd' &&
        this.aiState !== 'flee' &&
        this.aiState !== 'go_to_food' &&
        this.aiState !== 'go_to_water'
      ) {
        if (this.homeArea.polygon) {
          if (!isPointInPolygon(nextX, nextZ, this.homeArea.polygon)) {
            nextX = prevX;
            nextZ = prevZ;
            this.pickWanderTarget();
          }
        } else {
          const distHome = Math.hypot(nextX - this.homeArea.x, nextZ - this.homeArea.z);
          if (distHome > this.homeArea.radius + 1.2) {
            const pull = (this.homeArea.radius + 1.2) / distHome;
            nextX = this.homeArea.x + (nextX - this.homeArea.x) * pull;
            nextZ = this.homeArea.z + (nextZ - this.homeArea.z) * pull;
          }
        }
      }

      const distMoved = Math.hypot(nextX - prevX, nextZ - prevZ);
      this.x = nextX;
      this.z = nextZ;

      // Drive gait phase strictly by real distance travelled (zero foot sliding!)
      const strideFactor = this.species === 'chicken' ? 8.2 : this.species === 'horse' ? 3.2 : 4.6;
      this.stridePhase += distMoved * strideFactor;
    }

    this.rig.root.position.set(this.x, getTerrainHeight(this.x, this.z), this.z);
    this.rig.root.rotation.y = this.yaw;

    // 5. Smooth Procedural Animation Blending
    this.updateProceduralAnimation(dt);
  }

  private findNearestFilledTrough(
    troughs: AnimalUpdateContext['troughs'],
    need: 'food' | 'water'
  ) {
    let best = null as AnimalUpdateContext['troughs'][number] | null;
    let bestD = 18.0;
    for (let i = 0; i < troughs.length; i++) {
      const t = troughs[i];
      if (t.fillLevel <= 1) continue;
      if (need === 'water') {
        if (t.kind !== 'water') continue;
      } else {
        if (t.kind === 'water') continue;
        if (this.species === 'chicken' && t.kind === 'hay') continue;
        if (this.species !== 'chicken' && t.kind === 'chicken_food') continue;
      }
      const d = Math.hypot(t.x - this.x, t.z - this.z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  private updateProceduralAnimation(dt: number): void {
    this.idleTime += dt;
    const damp = 1 - Math.exp(-8.5 * dt);
    const moveBlend = Math.min(1, this.speed / Math.max(0.5, this.spec.walkSpeed));
    const isMoving = moveBlend > 0.08;

    // Leg swing driven by distance-travelled stridePhase (diagonal pairs for quadrupeds!)
    const swingAmp = (this.species === 'horse' ? 0.56 : 0.44) * moveBlend;
    const s = Math.sin(this.stridePhase);
    if (this.rig.legs.fl) {
      const target = isMoving ? s * swingAmp : 0;
      this.rig.legs.fl.rotation.x += (target - this.rig.legs.fl.rotation.x) * damp;
    }
    if (this.rig.legs.fr) {
      const target = isMoving ? -s * swingAmp : 0;
      this.rig.legs.fr.rotation.x += (target - this.rig.legs.fr.rotation.x) * damp;
    }
    if (this.rig.legs.bl) {
      // Diagonal pair: BL moves with FR
      const target = isMoving ? -s * swingAmp : 0;
      this.rig.legs.bl.rotation.x += (target - this.rig.legs.bl.rotation.x) * damp;
    }
    if (this.rig.legs.br) {
      // Diagonal pair: BR moves with FL
      const target = isMoving ? s * swingAmp : 0;
      this.rig.legs.br.rotation.x += (target - this.rig.legs.br.rotation.x) * damp;
    }

    // Desired idle / movement posture targets
    let goalHeadX = 0;
    let goalHeadY = 0;
    let goalBodyY = 0;
    let goalSit = 0;

    if (isMoving) {
      if (this.species === 'chicken') {
        goalHeadX = Math.sin(this.stridePhase * 2) * 0.22;
        goalBodyY = Math.abs(Math.sin(this.stridePhase)) * 0.04;
      } else if (this.species === 'cow') {
        this.rig.bodyPivot.rotation.z = Math.sin(this.stridePhase) * 0.045 * moveBlend;
        goalBodyY = Math.abs(Math.sin(this.stridePhase)) * 0.025;
      } else {
        this.rig.bodyPivot.rotation.z = Math.sin(this.stridePhase) * 0.03 * moveBlend;
        goalBodyY = Math.abs(Math.sin(this.stridePhase)) * 0.045;
      }
    } else {
      this.rig.bodyPivot.rotation.z *= 1 - damp;
      if (this.aiState === 'sleep' || this.idleSub === 'sit_lie') {
        goalSit = 1;
        goalHeadX = this.aiState === 'sleep' ? 0.35 : 0.06;
      } else if (this.idleSub === 'graze' || this.aiState === 'graze') {
        goalHeadX = 0.62 + Math.sin(this.idleTime * 5.2) * 0.1;
      } else if (this.idleSub === 'peck') {
        const peckWave = Math.max(0, Math.sin(this.idleTime * 6.5));
        goalHeadX = peckWave * peckWave * 0.85;
      } else if (this.idleSub === 'look_around') {
        goalHeadY = Math.sin(this.idleTime * 1.4) * 0.45;
      } else if (this.idleSub === 'chew') {
        goalHeadX = 0.12 + Math.sin(this.idleTime * 7.5) * 0.06;
      } else if (this.idleSub === 'hop') {
        const hopWave = Math.max(0, Math.sin(this.idleTime * 4.5));
        goalBodyY = hopWave * hopWave * 0.22;
      } else if (this.idleSub === 'scratch') {
        goalHeadY = 0.35;
        goalHeadX = 0.22 + Math.sin(this.idleTime * 8.0) * 0.08;
      }
    }

    // Pet bounce excitement
    let petHop = 0;
    if (this.petBounceTimer > 0) {
      this.petBounceTimer = Math.max(0, this.petBounceTimer - dt);
      petHop = Math.sin((this.petBounceTimer / 0.45) * Math.PI) * 0.26;
    }

    this.animBlendHeadX += (goalHeadX - this.animBlendHeadX) * damp;
    this.animBlendHeadY += (goalHeadY - this.animBlendHeadY) * damp;
    this.animBlendBodyY += (goalBodyY - this.animBlendBodyY) * damp;
    this.animBlendSit += (goalSit - this.animBlendSit) * damp;

    const sitDrop = this.animBlendSit * (this.rig.baseBodyY * 0.42);
    this.rig.bodyPivot.position.y = this.rig.baseBodyY - sitDrop + this.animBlendBodyY + petHop;
    this.rig.headPivot.rotation.x = this.animBlendHeadX;
    this.rig.headPivot.rotation.y = this.animBlendHeadY;

    // Tail flick & dog wag
    if (this.rig.tailPivot) {
      const wagSpeed = this.species === 'dog' ? (this.stats.happiness > 50 ? 9.0 : 4.5) : 3.4;
      const wagAmp =
        this.species === 'dog'
          ? 0.48
          : this.idleSub === 'tail_flick'
            ? 0.42
            : 0.14;
      this.rig.tailPivot.rotation.z = Math.sin(this.idleTime * wagSpeed) * wagAmp;
    }

    // Subtle ear twitch
    if (this.rig.ears.length > 0) {
      const earWave = Math.sin(this.idleTime * 2.8) * 0.06;
      for (let i = 0; i < this.rig.ears.length; i++) {
        this.rig.ears[i].rotation.x = earWave * (i % 2 === 0 ? 1 : -1);
      }
    }

    // Chicken wing flutter when running/hopping
    if (this.rig.wings.length === 2) {
      const flap = (this.speed > this.spec.walkSpeed * 1.1 || petHop > 0.02)
        ? Math.abs(Math.sin(this.idleTime * 16)) * 0.65
        : 0.04;
      this.rig.wings[0].rotation.z = flap;
      this.rig.wings[1].rotation.z = -flap;
    }

    // Status & storybook emote icons (sick cloud, unenclosed warning, pet heart, sleep Zzz)
    this.rig.sickIcon.visible = this.stats.sick;
    if (this.stats.sick) {
      this.rig.sickIcon.rotation.y = this.idleTime * 1.4;
      this.rig.sickIcon.position.y = this.rig.baseBodyY + 0.78 + Math.sin(this.idleTime * 3) * 0.06;
    }
    this.rig.warnIcon.visible = !this.stats.sick && this.unenclosedWarning;
    if (this.rig.warnIcon.visible) {
      this.rig.warnIcon.position.y = this.rig.baseBodyY + 0.92 + Math.sin(this.idleTime * 4) * 0.06;
    }
    const showHeart = !this.stats.sick && this.petBounceTimer > 0;
    this.rig.heartIcon.visible = showHeart;
    if (showHeart) {
      const progress = 1 - this.petBounceTimer / 0.45;
      this.rig.heartIcon.position.y = this.rig.baseBodyY + 0.85 + progress * 0.45;
      this.rig.heartIcon.rotation.y = this.idleTime * 3.2;
    }
    const showSleep = !this.stats.sick && !showHeart && this.aiState === 'sleep';
    this.rig.sleepIcon.visible = showSleep;
    if (showSleep) {
      const bob = (this.idleTime * 0.65) % 1;
      this.rig.sleepIcon.position.y = this.rig.baseBodyY + 0.68 + bob * 0.28;
      this.rig.sleepIcon.rotation.y = Math.sin(this.idleTime * 1.1) * 0.3;
    }
  }

  public serialize(): SerializedAnimalData {
    return {
      instanceId: this.instanceId,
      species: this.species,
      name: this.name,
      variant: this.variant,
      x: this.x,
      z: this.z,
      yaw: this.yaw,
      ageDays: this.ageDays,
      stats: { ...this.stats },
      homeArea: { ...this.homeArea },
      woolProgress: this.woolProgress,
      productTimerMinutes: this.productTimerMinutes,
      milkReady: this.milkReady,
      breedingCooldownDays: this.breedingCooldownDays,
      dogStaying: this.dogStaying,
      fertilizedEggDays: this.fertilizedEggDays,
    };
  }
}

/**
 * Manages all farm animals in the 3D scene: spawning, daily breeding, neighbor separation,
 * shelter assignment, pasture sync, and Save/Load serialization.
 */
export class AnimalManager {
  public readonly group = new THREE.Group();
  public readonly animals: Animal[] = [];

  private readonly mats: MaterialLibrary;
  private idCounter = 0;
  private speciesCounts: Record<AnimalId, number> = {
    chicken: 0,
    sheep: 0,
    cow: 0,
    pig: 0,
    horse: 0,
    dog: 0,
  };
  private readonly _neighborScratch: { x: number; z: number; radius: number }[] = [];

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.group.name = 'ranch-animals';
  }

  public spawnAnimal(
    species: AnimalId,
    x: number,
    z: number,
    options?: {
      name?: string;
      yaw?: number;
      variant?: number;
      ageDays?: number;
      homeArea?: HomeArea;
      forcedInstanceId?: string;
    }
  ): Animal {
    this.idCounter += 1;
    const idx = this.speciesCounts[species]++;
    const id = options?.forcedInstanceId ?? `animal-${species}-${this.idCounter}`;
    const name = options?.name ?? pickDefaultAnimalName(species, idx);
    const spec = ANIMALS[species];
    const ageDays = options?.ageDays ?? spec.growthDays.youngToAdult; // Adult by default when bought/spawned
    const homeArea: HomeArea = options?.homeArea ?? {
      x,
      z,
      radius: 6.0,
      shelterId: null,
      enclosed: false,
    };
    const animal = new Animal(
      id,
      species,
      name,
      x,
      z,
      options?.yaw ?? Math.random() * Math.PI * 2,
      options?.variant ?? idx,
      ageDays,
      homeArea,
      this.mats
    );
    this.group.add(animal.rig.root);
    this.animals.push(animal);
    return animal;
  }

  public removeAnimal(animal: Animal): boolean {
    const idx = this.animals.indexOf(animal);
    if (idx === -1) return false;
    this.group.remove(animal.rig.root);
    this.animals.splice(idx, 1);
    return true;
  }

  public clearAll(): void {
    while (this.animals.length > 0) {
      const a = this.animals.pop()!;
      this.group.remove(a.rig.root);
    }
  }

  public findNearestAnimal(px: number, pz: number, maxRange: number): Animal | null {
    let best: Animal | null = null;
    let bestD = maxRange;
    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      const d = Math.hypot(a.x - px, a.z - pz) - a.effectiveRadius * 0.35;
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  public updateAll(ctx: AnimalUpdateContext): void {
    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      this._neighborScratch.length = 0;
      let mother: { x: number; z: number } | null = null;
      let motherDist = 14.0;

      for (let j = 0; j < this.animals.length; j++) {
        if (i === j) continue;
        const o = this.animals[j];
        const dx = o.x - a.x;
        const dz = o.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < 12.25) {
          this._neighborScratch.push({ x: o.x, z: o.z, radius: o.effectiveRadius });
        }
        if (a.ageStage === 'baby' && o.species === a.species && o.ageStage === 'adult') {
          const d = Math.sqrt(dSq);
          if (d < motherDist) {
            motherDist = d;
            mother = { x: o.x, z: o.z };
          }
        }
      }

      a.update(ctx, this._neighborScratch, mother);
    }
  }

  /**
   * Daily breeding & hatching check executed at 6:00 AM morning rollover.
   */
  public processDailyBreeding(
    shelters: readonly { id: string; kind: string; capacity: number }[],
    onBirth: (baby: Animal, message: string) => void
  ): void {
    // 1. Hatch fertilized chicken eggs after 2 game days
    for (const a of [...this.animals]) {
      if (a.species === 'chicken' && a.fertilizedEggDays > 0) {
        a.fertilizedEggDays -= 1;
        if (a.fertilizedEggDays <= 0) {
          const baby = this.spawnAnimal('chicken', a.x + 0.6, a.z + 0.5, {
            ageDays: 0,
            homeArea: { ...a.homeArea },
          });
          onBirth(baby, `A baby chick (${baby.name}) hatched in the coop!`);
        }
      }
    }

    // 2. Pairwise breeding check
    const paired = new Set<string>();
    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      if (paired.has(a.instanceId)) continue;
      const shelter = a.homeArea.shelterId
        ? shelters.find((s) => s.id === a.homeArea.shelterId)
        : null;
      const penCap = shelter ? shelter.capacity : 6;
      const penCount = this.animals.filter(
        (x) => x.species === a.species && x.homeArea.shelterId === a.homeArea.shelterId
      ).length;

      for (let j = i + 1; j < this.animals.length; j++) {
        const b = this.animals[j];
        if (paired.has(b.instanceId)) continue;
        if (checkBreedingEligibility(a, b, penCount, penCap)) {
          if (Math.random() < 0.38) {
            paired.add(a.instanceId);
            paired.add(b.instanceId);
            a.breedingCooldownDays = 4;
            b.breedingCooldownDays = 4;
            if (a.species === 'chicken') {
              a.fertilizedEggDays = 2;
              onBirth(a, `${a.name} laid a fertilized egg that will hatch in 2 days!`);
            } else {
              const baby = this.spawnAnimal(a.species, (a.x + b.x) * 0.5 + 0.6, (a.z + b.z) * 0.5 + 0.6, {
                ageDays: 0,
                homeArea: { ...a.homeArea },
              });
              const babyWord =
                a.species === 'sheep'
                  ? 'lamb'
                  : a.species === 'cow'
                    ? 'calf'
                    : a.species === 'pig'
                      ? 'piglet'
                      : 'foal';
              onBirth(baby, `A baby ${babyWord} (${baby.name}) was born!`);
            }
            break;
          }
        }
      }
    }
  }

  public growAllAnimals(): number {
    let grown = 0;
    for (const a of this.animals) {
      if (a.ageStage !== 'adult') {
        a.ageDays = a.spec.growthDays.youngToAdult + 0.5;
        a.applyAgeScale();
        grown++;
      }
      if (a.species === 'sheep' && a.woolProgress < 1) {
        a.woolProgress = 1;
        a.syncWoolVisual();
        grown++;
      }
      if (a.species === 'cow' && !a.milkReady) {
        a.milkReady = true;
        grown++;
      }
    }
    return grown;
  }

  public setAllHungry(): number {
    for (const a of this.animals) {
      a.stats.hunger = 14;
      a.stats.thirst = 22;
    }
    return this.animals.length;
  }

  public feedAndHydrateAll(): number {
    for (const a of this.animals) {
      a.stats.hunger = 100;
      a.stats.thirst = 100;
      a.stats.happiness = Math.min(100, a.stats.happiness + 18);
      a.stats.health = a.spec.maxHealth;
      a.stats.sick = false;
    }
    return this.animals.length;
  }

  public serializeAll(): SerializedAnimalData[] {
    return this.animals.map((a) => a.serialize());
  }

  public loadAll(saved: readonly SerializedAnimalData[]): void {
    this.clearAll();
    for (const s of saved) {
      if (!ANIMALS[s.species]) continue;
      const a = this.spawnAnimal(s.species, s.x, s.z, {
        name: s.name,
        yaw: s.yaw,
        variant: s.variant,
        ageDays: s.ageDays,
        homeArea: s.homeArea,
        forcedInstanceId: s.instanceId,
      });
      a.stats = { ...s.stats };
      a.woolProgress = typeof s.woolProgress === 'number' ? s.woolProgress : 1;
      a.productTimerMinutes = typeof s.productTimerMinutes === 'number' ? s.productTimerMinutes : 0;
      a.milkReady = s.milkReady !== false;
      a.breedingCooldownDays = typeof s.breedingCooldownDays === 'number' ? s.breedingCooldownDays : 0;
      a.dogStaying = Boolean(s.dogStaying);
      a.fertilizedEggDays = typeof s.fertilizedEggDays === 'number' ? s.fertilizedEggDays : 0;
      a.applyAgeScale();
      a.syncWoolVisual();
    }
  }
}

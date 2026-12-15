import * as THREE from 'three';
import type { CatalogCategory } from './config';
import type { MaterialLibrary } from './materials';
import { buildVehicleModel } from './vehicles';
import { VEHICLES } from './vehiclePhysics';
import { ANIMALS, ANIMAL_STRUCTURES } from './animalLogic';
import { buildAnimalModel } from './animals';
import { buildStructureModel } from './ranchStructures';
import { BUILD_CATALOG_LIST } from './buildCatalog';
import { ITEMS } from './items';
import { buildStorybookTree, type StorybookTreeSpecies } from './natureAndLife';

export interface CatalogEntry {
  id: string;
  displayName: string;
  category: CatalogCategory;
  build: (mats: MaterialLibrary) => THREE.Group;
  size: { width: number; depth: number; height: number };
  colliderType: 'box' | 'circle';
  price: number;
  unlockCondition: string;
  unlocked: boolean;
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

function addShadowBlob(parent: THREE.Object3D, radius: number, mats: MaterialLibrary): void {
  const sh = new THREE.Mesh(mats.geo.circle(radius, 16), mats.contactShadow);
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.036;
  sh.renderOrder = 2;
  sh.castShadow = false;
  sh.receiveShadow = false;
  parent.add(sh);
}

// ============================================================================
// BUILDING MESH BUILDERS
// ============================================================================

function buildRedBarn(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-barn';
  const { geo } = mats;
  addPart(g, geo.box(9.2, 0.5, 7.6), mats.stone, 0, 0.25, 0);
  addPart(g, geo.box(8.6, 4.2, 7.0), mats.barnRed, 0, 2.6, 0);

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
  addPart(g, gableGeo, mats.barnRed, 0, 4.7, 0);

  const slopes: [number, number, number, number][] = [
    [-3.95, 5.75, 2.6, 1.09],
    [3.95, 5.75, 2.6, -1.09],
    [-1.72, 7.35, 3.65, 0.34],
    [1.72, 7.35, 3.65, -0.34],
  ];
  for (const [rx, ry, w, rz] of slopes) {
    const p = addPart(g, geo.box(w, 0.24, 7.8), mats.roofDark, rx, ry, 0);
    p.rotation.z = rz;
  }

  // Front double barn door with white X-bracing (flush details skip shadow casting)
  addPart(g, geo.box(3.3, 3.1, 0.16), mats.barnTrim, 0, 2.05, 3.55, false, true);
  addPart(g, geo.box(2.85, 2.8, 0.2), mats.barnRed, 0, 1.95, 3.58, false, true);
  const braceGeo = geo.box(1.6, 0.12, 0.08);
  for (const side of [-0.7, 0.7]) {
    const b1 = addPart(g, braceGeo, mats.barnTrim, side, 1.95, 3.68, false, false);
    b1.rotation.z = 0.95;
    const b2 = addPart(g, braceGeo, mats.barnTrim, side, 1.95, 3.68, false, false);
    b2.rotation.z = -0.95;
  }

  // Cupola + golden rooster weathervane
  addPart(g, geo.box(1.5, 1.1, 1.5), mats.barnRed, 0, 8.3, 0);
  const cup = addPart(g, geo.cone(1.3, 0.95, 4), mats.roofDark, 0, 9.3, 0);
  cup.rotation.y = Math.PI / 4;
  addPart(g, geo.cylinder(0.035, 0.035, 0.85, 5), mats.metalDark, 0, 10.1, 0, false, false);
  addPart(g, geo.dodecahedron(0.16, 0), mats.tractorYellow, 0.12, 10.45, 0, false, false);
  // Open hayloft + hay bundle + lantern
  addPart(g, geo.box(1.35, 1.15, 0.16), mats.barnTrim, 0, 5.2, 3.55, false, true);
  addPart(g, geo.box(1.05, 0.88, 0.2), mats.woodDark, 0, 5.2, 3.58, false, false);
  addPart(g, geo.box(0.95, 0.48, 0.62), mats.hayGold, 0, 5.02, 3.78, false, true);
  addPart(g, geo.box(0.2, 0.28, 0.2), mats.lanternGlow, 2.0, 3.25, 3.66, false, false);
  return g;
}

function buildChickenCoop(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-chicken_coop';
  const { geo } = mats;
  const stiltGeo = geo.box(0.18, 0.85, 0.18);
  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-0.95, 0.95]) {
      addPart(g, stiltGeo, mats.woodDark, sx, 0.425, sz);
    }
  }
  addPart(g, geo.box(2.9, 1.65, 2.2), mats.woodLight, 0, 1.55, 0);
  const roofGeo = geo.box(1.85, 0.14, 2.6);
  const rL = addPart(g, roofGeo, mats.roofTerracotta, -0.78, 2.68, 0);
  rL.rotation.z = 0.42;
  const rR = addPart(g, roofGeo, mats.roofTerracotta, 0.78, 2.68, 0);
  rR.rotation.z = -0.42;
  addPart(g, geo.box(0.55, 0.65, 1.3), mats.woodMedium, 1.65, 1.25, 0);
  const ramp = addPart(g, geo.box(0.65, 0.08, 1.45), mats.woodMedium, 0, 0.44, 1.55, false, true);
  ramp.rotation.x = 0.56;
  addPart(g, geo.box(0.62, 0.72, 0.1), mats.woodDark, 0, 1.16, 1.12, false, true);
  return g;
}

function buildStable(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-stable';
  const { geo } = mats;
  addPart(g, geo.box(7.8, 0.3, 5.4), mats.stone, 0, 0.15, 0, false, true);
  addPart(g, geo.box(7.4, 3.2, 4.6), mats.woodMedium, 0, 1.85, -0.2);
  const doorGeo = geo.box(1.75, 1.4, 0.18);
  const gapGeo = geo.box(1.75, 1.25, 0.12);
  for (const bx of [-2.3, 0, 2.3]) {
    addPart(g, doorGeo, mats.woodDark, bx, 0.95, 2.12, false, true);
    addPart(g, gapGeo, mats.tireRubber, bx, 2.25, 2.08, false, false);
  }
  const postGeo = geo.box(0.22, 3.3, 0.22);
  for (const px of [-3.6, -1.2, 1.2, 3.6]) {
    addPart(g, postGeo, mats.woodDark, px, 1.8, 2.55);
  }
  const roofGeo = geo.box(8.2, 0.22, 3.4);
  const rFront = addPart(g, roofGeo, mats.roofDark, 0, 3.85, 1.1);
  rFront.rotation.x = 0.28;
  const rBack = addPart(g, roofGeo, mats.roofDark, 0, 3.85, -1.5);
  rBack.rotation.x = -0.28;
  return g;
}

function buildSilo(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-silo';
  const { geo } = mats;
  addPart(g, geo.cylinder(2.35, 2.55, 0.7, 12), mats.stone, 0, 0.35, 0);
  addPart(g, geo.cylinder(2.15, 2.2, 8.2, 12), mats.metalSteel, 0, 4.7, 0);
  const hoopGeo = geo.torus(2.22, 0.06, 6, 16);
  for (const hy of [2.2, 4.5, 6.8, 8.5]) {
    const hoop = addPart(g, hoopGeo, mats.metalDark, 0, hy, 0, false, false);
    hoop.rotation.x = Math.PI / 2;
  }
  addPart(g, geo.sphere(2.18, 12, 8, Math.PI / 2), mats.barnRed, 0, 8.8, 0);
  addPart(g, geo.box(0.75, 7.6, 0.55), mats.barnTrim, 0, 4.5, 2.25);
  return g;
}

function buildWindmill(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-windmill';
  const { geo } = mats;
  addPart(g, geo.cylinder(2.3, 2.75, 2.0, 8), mats.stone, 0, 1.0, 0);
  addPart(g, geo.cylinder(1.5, 2.25, 6.8, 8), mats.windmillPlaster, 0, 5.4, 0);
  addPart(g, geo.cone(1.9, 2.0, 8), mats.roofDark, 0, 9.8, 0);
  addPart(g, geo.box(1.1, 1.85, 0.3), mats.woodDark, 0, 0.95, 2.45, false, true);

  const blades = new THREE.Group();
  blades.position.set(0, 8.3, 2.15);
  const sparGeo = geo.box(0.18, 4.6, 0.14);
  const sailGeo = geo.box(0.95, 3.4, 0.06);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    addPart(arm, sparGeo, mats.woodDark, 0, 2.3, 0);
    addPart(arm, sailGeo, mats.sailCloth, 0.52, 2.75, 0.04, true, false);
    blades.add(arm);
  }
  g.add(blades);
  g.userData.windmillBlades = blades;
  return g;
}

function buildGarage(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-garage';
  const { geo } = mats;
  addPart(g, geo.box(7.8, 0.2, 6.4), mats.stone, 0, 0.1, 0, false, true);
  // Concrete parking guide stripes on floor
  addPart(g, geo.box(0.16, 0.02, 4.6), mats.tractorYellow, -2.1, 0.21, 0.3, false, false);
  addPart(g, geo.box(0.16, 0.02, 4.6), mats.tractorYellow, 2.1, 0.21, 0.3, false, false);
  // Back wall + left/right walls (open front at +Z for drive-in parking)
  addPart(g, geo.box(7.4, 3.6, 0.28), mats.woodMedium, 0, 1.9, -2.95);
  const sideWallGeo = geo.box(0.28, 3.6, 5.9);
  addPart(g, sideWallGeo, mats.woodMedium, -3.62, 1.9, 0);
  addPart(g, sideWallGeo, mats.woodMedium, 3.62, 1.9, 0);
  const pillarGeo = geo.box(0.32, 3.9, 0.32);
  addPart(g, pillarGeo, mats.woodDark, -3.62, 2.05, 2.85);
  addPart(g, pillarGeo, mats.woodDark, 3.62, 2.05, 2.85);
  // Front header beam + nameplate board
  addPart(g, geo.box(7.6, 0.48, 0.34), mats.woodDark, 0, 3.72, 2.85);
  addPart(g, geo.box(3.4, 0.72, 0.14), mats.barnRed, 0, 3.85, 3.06, false, false);
  addPart(g, geo.box(3.12, 0.48, 0.16), mats.barnTrim, 0, 3.85, 3.08, false, false);
  const roof = addPart(g, geo.box(8.4, 0.24, 7.1), mats.roofMetal, 0, 4.02, 0.1);
  roof.rotation.x = -0.11;
  return g;
}

function buildMarketStall(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-market_stall';
  const { geo } = mats;
  addPart(g, geo.box(3.4, 0.92, 1.45), mats.woodMedium, 0, 0.46, 0);
  addPart(g, geo.box(3.65, 0.12, 1.7), mats.woodLight, 0, 0.96, 0);
  const backPostGeo = geo.box(0.16, 2.6, 0.16);
  const frontPostGeo = geo.box(0.16, 2.3, 0.16);
  for (const px of [-1.58, 1.58]) {
    addPart(g, backPostGeo, mats.woodDark, px, 1.3, -0.62);
    addPart(g, frontPostGeo, mats.woodDark, px, 1.15, 0.62);
  }
  const awning = new THREE.Group();
  awning.position.set(0, 2.5, 0.08);
  awning.rotation.x = 0.24;
  const w = 3.9 / 7;
  const stripeGeo = geo.box(w + 0.01, 0.12, 2.1);
  for (let i = 0; i < 7; i++) {
    const mat = i % 2 === 0 ? mats.awningRed : mats.awningWhite;
    addPart(awning, stripeGeo, mat, -1.95 + w / 2 + i * w, 0, 0);
  }
  g.add(awning);
  return g;
}

// ============================================================================
// VEHICLE MESH BUILDERS
// ============================================================================

function addWheel(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  wx: number,
  wy: number,
  wz: number,
  radius: number,
  width: number,
  hubMat: THREE.Material
): void {
  const wg = new THREE.Group();
  wg.position.set(wx, wy, wz);
  const tire = addPart(wg, mats.geo.cylinder(radius, radius, width, 12), mats.tireRubber, 0, 0, 0);
  tire.rotation.z = Math.PI / 2;
  const hub = addPart(
    wg,
    mats.geo.cylinder(radius * 0.54, radius * 0.54, width + 0.05, 8),
    hubMat,
    0,
    0,
    0,
    false,
    false
  );
  hub.rotation.z = Math.PI / 2;
  parent.add(wg);
}

function buildTractor(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-tractor';
  const { geo } = mats;
  addShadowBlob(g, 2.25, mats);
  addPart(g, geo.box(1.45, 0.45, 3.05), mats.metalDark, 0, 0.7, 0.05);
  addPart(g, geo.box(1.34, 1.0, 1.8), mats.tractorGreen, 0, 1.38, 0.75);
  addPart(g, geo.box(1.38, 0.15, 1.72), mats.tractorYellow, 0, 1.42, 0.75, false, true);
  addPart(g, geo.box(1.1, 0.72, 0.14), mats.metalDark, 0, 1.34, 1.66, false, false);
  // Cabin
  addPart(g, geo.box(1.52, 0.42, 1.3), mats.tractorGreen, 0, 1.15, -0.75);
  const pillarGeo = geo.box(0.11, 1.4, 0.11);
  for (const cx of [-0.66, 0.66]) {
    for (const cz of [-1.3, -0.18]) {
      addPart(g, pillarGeo, mats.metalDark, cx, 2.02, cz, false, false);
    }
  }
  addPart(g, geo.box(1.2, 1.1, 0.06), mats.glassCab, 0, 2.08, -0.18, false, false);
  addPart(g, geo.box(1.62, 0.16, 1.45), mats.tractorGreen, 0, 2.78, -0.74);
  // Exhaust pipe
  addPart(g, geo.cylinder(0.08, 0.095, 1.35, 8), mats.metalDark, 0.74, 2.15, 1.02, false, false);
  // Big rear wheels + small front wheels
  addWheel(g, mats, -1.08, 0.8, -0.8, 0.8, 0.52, mats.tractorYellow);
  addWheel(g, mats, 1.08, 0.8, -0.8, 0.8, 0.52, mats.tractorYellow);
  addWheel(g, mats, -0.94, 0.5, 1.12, 0.5, 0.36, mats.tractorYellow);
  addWheel(g, mats, 0.94, 0.5, 1.12, 0.5, 0.36, mats.tractorYellow);
  return g;
}

function buildHarvester(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-harvester';
  const { geo } = mats;
  addShadowBlob(g, 3.0, mats);
  addPart(g, geo.box(2.3, 1.85, 4.1), mats.tractorRed, 0, 1.75, -0.35);
  addPart(g, geo.box(2.36, 0.25, 3.8), mats.tractorYellow, 0, 1.9, -0.35, false, true);
  addPart(g, geo.box(1.75, 1.25, 1.35), mats.glassCab, 0, 3.05, 0.95, false, false);
  addPart(g, geo.box(1.88, 0.18, 1.5), mats.barnTrim, 0, 3.74, 0.95);
  addPart(g, geo.box(4.4, 0.65, 1.05), mats.tractorYellow, 0, 0.75, 2.45);
  const reel = addPart(g, geo.cylinder(0.42, 0.42, 4.3, 8), mats.metalDark, 0, 1.18, 2.65);
  reel.rotation.z = Math.PI / 2;
  const auger = addPart(g, geo.cylinder(0.14, 0.16, 3.2, 8), mats.barnTrim, -1.4, 2.9, -0.7);
  auger.rotation.z = 0.65;
  addWheel(g, mats, -1.35, 0.85, 0.85, 0.85, 0.55, mats.tractorYellow);
  addWheel(g, mats, 1.35, 0.85, 0.85, 0.85, 0.55, mats.tractorYellow);
  addWheel(g, mats, -1.18, 0.55, -1.65, 0.55, 0.4, mats.tractorYellow);
  addWheel(g, mats, 1.18, 0.55, -1.65, 0.55, 0.4, mats.tractorYellow);
  return g;
}

function buildTruck(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-truck';
  const { geo } = mats;
  addShadowBlob(g, 2.75, mats);
  const cabBlue = mats.getFlatMaterial(0x2e67a8, 0.36, 0.25);
  addPart(g, geo.box(1.9, 0.38, 4.9), mats.metalDark, 0, 0.68, 0);
  addPart(g, geo.box(1.95, 1.55, 1.65), cabBlue, 0, 1.6, 1.55);
  addPart(g, geo.box(1.75, 0.7, 0.1), mats.glassCab, 0, 1.9, 2.38, false, false);
  addPart(g, geo.box(2.15, 0.25, 3.15), mats.woodMedium, 0, 1.0, -0.95);
  const sideStakeGeo = geo.box(0.14, 0.95, 3.1);
  addPart(g, sideStakeGeo, mats.woodLight, -1.0, 1.55, -0.95);
  addPart(g, sideStakeGeo, mats.woodLight, 1.0, 1.55, -0.95);
  addPart(g, geo.box(2.1, 0.95, 0.14), mats.woodLight, 0, 1.55, -2.45);
  for (const wz of [-1.5, 1.55]) {
    addWheel(g, mats, -1.05, 0.56, wz, 0.56, 0.38, mats.metalSteel);
    addWheel(g, mats, 1.05, 0.56, wz, 0.56, 0.38, mats.metalSteel);
  }
  return g;
}

function buildPickup(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-pickup';
  const { geo } = mats;
  addShadowBlob(g, 2.3, mats);
  addPart(g, geo.box(1.75, 0.52, 3.9), mats.tractorRed, 0, 0.78, 0);
  addPart(g, geo.box(1.68, 0.45, 1.2), mats.tractorRed, 0, 1.22, 1.22);
  addPart(g, geo.box(1.62, 0.95, 1.25), mats.tractorRed, 0, 1.52, 0.05);
  addPart(g, geo.box(1.48, 0.58, 1.1), mats.glassCab, 0, 1.62, 0.12, false, false);
  addPart(g, geo.box(1.52, 0.25, 1.35), mats.metalDark, 0, 0.96, -1.2, false, true);
  for (const wz of [-1.25, 1.25]) {
    addWheel(g, mats, -0.95, 0.48, wz, 0.48, 0.32, mats.metalSteel);
    addWheel(g, mats, 0.95, 0.48, wz, 0.48, 0.32, mats.metalSteel);
  }
  return g;
}

// ============================================================================
// CROP & DECORATION MESH BUILDERS
// ============================================================================

function buildFarmPlot(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-farm_plot';
  const { geo } = mats;
  addPart(g, geo.box(2.5, 0.1, 2.5), mats.soilBorder, 0, 0.05, 0, false, true);
  addPart(g, geo.box(2.28, 0.14, 2.28), mats.soilTilled, 0, 0.09, 0, false, true);
  const furrowGeo = geo.box(2.05, 0.08, 0.34);
  for (const fz of [-0.62, 0, 0.62]) {
    addPart(g, furrowGeo, mats.soilFurrow, 0, 0.17, fz, false, true);
  }
  return g;
}

function buildWoodenFence(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-wooden_fence';
  const { geo } = mats;
  const postGeo = geo.box(0.22, 1.2, 0.22);
  for (const px of [-1.25, 0, 1.25]) {
    addPart(g, postGeo, mats.woodDark, px, 0.6, 0);
  }
  const railGeo = geo.box(2.85, 0.14, 0.1);
  addPart(g, railGeo, mats.woodMedium, 0, 0.92, 0);
  addPart(g, railGeo, mats.woodMedium, 0, 0.48, 0, false, true);
  return g;
}

function buildStoneFence(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-stone_fence';
  const { geo } = mats;
  addPart(g, geo.box(2.8, 0.85, 0.58), mats.stone, 0, 0.425, 0);
  const pillarGeo = geo.box(0.68, 1.05, 0.68);
  addPart(g, pillarGeo, mats.stoneDark, -1.25, 0.525, 0);
  addPart(g, pillarGeo, mats.stoneDark, 1.25, 0.525, 0);
  addPart(g, geo.box(2.9, 0.16, 0.66), mats.stoneDark, 0, 0.92, 0, false, true);
  return g;
}

function buildWell(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-well';
  const { geo } = mats;
  addPart(g, geo.cylinder(1.15, 1.25, 1.0, 10), mats.stone, 0, 0.5, 0);
  addPart(g, geo.cylinder(0.88, 0.88, 0.2, 10), mats.waterPond, 0, 0.92, 0, false, false);
  const postGeo = geo.box(0.18, 1.85, 0.18);
  for (const px of [-0.95, 0.95]) {
    addPart(g, postGeo, mats.woodDark, px, 1.85, 0);
  }
  const roofGeo = geo.box(2.5, 0.14, 1.15);
  const r1 = addPart(g, roofGeo, mats.roofTerracotta, 0, 2.95, 0.46);
  r1.rotation.x = 0.48;
  const r2 = addPart(g, roofGeo, mats.roofTerracotta, 0, 2.95, -0.46);
  r2.rotation.x = -0.48;
  const bar = addPart(g, geo.cylinder(0.06, 0.06, 1.9, 6), mats.woodMedium, 0, 1.95, 0, false, false);
  bar.rotation.z = Math.PI / 2;
  return g;
}

// ============================================================================
// ANIMAL MESH BUILDERS
// ============================================================================

function buildChicken(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-chicken';
  const { geo } = mats;
  addShadowBlob(g, 0.42, mats);
  const white = mats.getFlatMaterial(0xfbf6ea, 0.85);
  const beakMat = mats.getFlatMaterial(0xf2a922, 0.7);
  addPart(g, geo.box(0.38, 0.34, 0.48), white, 0, 0.4, 0);
  addPart(g, geo.box(0.24, 0.26, 0.24), white, 0, 0.62, 0.22);
  addPart(g, geo.cone(0.06, 0.14, 4), beakMat, 0, 0.6, 0.38, false, false).rotation.x = Math.PI / 2;
  addPart(g, geo.box(0.07, 0.11, 0.16), mats.barnRed, 0, 0.78, 0.22, false, false);
  addPart(g, geo.box(0.18, 0.2, 0.16), white, 0, 0.54, -0.26, false, true);
  const legGeo = geo.box(0.05, 0.22, 0.05);
  for (const lx of [-0.09, 0.09]) {
    addPart(g, legGeo, beakMat, lx, 0.11, 0, false, false);
  }
  return g;
}

function buildSheep(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-sheep';
  const { geo } = mats;
  addShadowBlob(g, 0.72, mats);
  const wool = mats.getFlatMaterial(0xf5f0e1, 0.96);
  const face = mats.getFlatMaterial(0x3b3532, 0.85);
  addPart(g, geo.dodecahedron(0.54, 0), wool, 0, 0.78, 0).scale.set(0.95, 0.88, 1.25);
  addPart(g, geo.box(0.36, 0.34, 0.42), face, 0, 0.86, 0.64);
  const earGeo = geo.box(0.14, 0.08, 0.12);
  for (const ex of [-0.22, 0.22]) {
    addPart(g, earGeo, face, ex, 0.96, 0.56, false, false);
  }
  const legGeo = geo.box(0.12, 0.46, 0.12);
  for (const lx of [-0.22, 0.22]) {
    for (const lz of [-0.32, 0.32]) {
      addPart(g, legGeo, face, lx, 0.23, lz, false, true);
    }
  }
  return g;
}

function buildCow(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-cow';
  const { geo } = mats;
  addShadowBlob(g, 1.05, mats);
  const white = mats.getFlatMaterial(0xf8f4ec, 0.85);
  const snout = mats.getFlatMaterial(0xe8a8a8, 0.82);
  addPart(g, geo.box(0.88, 0.78, 1.52), white, 0, 0.98, 0);
  addPart(g, geo.box(0.9, 0.42, 0.52), mats.tireRubber, 0, 1.04, -0.2, false, true);
  addPart(g, geo.box(0.52, 0.5, 0.56), white, 0, 1.18, 0.92);
  addPart(g, geo.box(0.46, 0.26, 0.22), snout, 0, 1.02, 1.22, false, true);
  const hornGeo = geo.cone(0.06, 0.22, 5);
  for (const hx of [-0.24, 0.24]) {
    addPart(g, hornGeo, mats.strawHat, hx, 1.5, 0.9, false, false);
  }
  const legGeo = geo.box(0.18, 0.62, 0.18);
  for (const lx of [-0.3, 0.3]) {
    for (const lz of [-0.52, 0.52]) {
      addPart(g, legGeo, white, lx, 0.31, lz);
    }
  }
  return g;
}

function buildHorse(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-horse';
  const { geo } = mats;
  addShadowBlob(g, 1.1, mats);
  const coat = mats.getFlatMaterial(0x8c4e2a, 0.8);
  const mane = mats.getFlatMaterial(0x382012, 0.9);
  addPart(g, geo.box(0.76, 0.74, 1.65), coat, 0, 1.18, 0);
  const neck = addPart(g, geo.box(0.38, 0.78, 0.42), coat, 0, 1.65, 0.76);
  neck.rotation.x = 0.42;
  addPart(g, geo.box(0.36, 0.38, 0.68), coat, 0, 1.98, 1.06);
  addPart(g, geo.box(0.14, 0.72, 0.18), mane, 0, 1.76, 0.58, false, true);
  addPart(g, geo.box(0.16, 0.68, 0.16), mane, 0, 0.95, -0.92, false, true);
  const legGeo = geo.box(0.17, 0.85, 0.17);
  for (const lx of [-0.26, 0.26]) {
    for (const lz of [-0.58, 0.58]) {
      addPart(g, legGeo, coat, lx, 0.425, lz);
    }
  }
  return g;
}

function buildPig(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = 'catalog-pig';
  const { geo } = mats;
  addShadowBlob(g, 0.68, mats);
  const pink = mats.getFlatMaterial(0xf2a2ad, 0.82);
  const snoutMat = mats.getFlatMaterial(0xdc7f8d, 0.82);
  addPart(g, geo.box(0.68, 0.54, 1.05), pink, 0, 0.58, 0);
  addPart(g, geo.box(0.46, 0.44, 0.44), pink, 0, 0.66, 0.64);
  addPart(g, geo.box(0.24, 0.18, 0.14), snoutMat, 0, 0.58, 0.9, false, false);
  const earGeo = geo.box(0.12, 0.14, 0.1);
  for (const ex of [-0.18, 0.18]) {
    addPart(g, earGeo, pink, ex, 0.88, 0.62, false, false);
  }
  const legGeo = geo.box(0.14, 0.34, 0.14);
  for (const lx of [-0.22, 0.22]) {
    for (const lz of [-0.34, 0.34]) {
      addPart(g, legGeo, pink, lx, 0.17, lz, false, true);
    }
  }
  return g;
}

// ============================================================================
// DATA-DRIVEN WORLD_CATALOG REGISTRY (All Locked at Start!)
// ============================================================================

export const WORLD_CATALOG: Record<string, CatalogEntry> = {
  barn: {
    id: 'barn',
    displayName: ANIMAL_STRUCTURES.barn.name,
    category: 'building',
    build: (mats) => buildStructureModel('barn', mats).root,
    size: { width: ANIMAL_STRUCTURES.barn.size.width, depth: ANIMAL_STRUCTURES.barn.size.depth, height: 8.5 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.barn.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.barn.unlockLevel}`,
    unlocked: false,
  },
  chicken_coop: {
    id: 'chicken_coop',
    displayName: ANIMAL_STRUCTURES.chicken_coop.name,
    category: 'building',
    build: (mats) => buildStructureModel('chicken_coop', mats).root,
    size: { width: ANIMAL_STRUCTURES.chicken_coop.size.width, depth: ANIMAL_STRUCTURES.chicken_coop.size.depth, height: 2.9 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.chicken_coop.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.chicken_coop.unlockLevel}`,
    unlocked: false,
  },
  pig_pen: {
    id: 'pig_pen',
    displayName: ANIMAL_STRUCTURES.pig_pen.name,
    category: 'building',
    build: (mats) => buildStructureModel('pig_pen', mats).root,
    size: { width: ANIMAL_STRUCTURES.pig_pen.size.width, depth: ANIMAL_STRUCTURES.pig_pen.size.depth, height: 2.3 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.pig_pen.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.pig_pen.unlockLevel}`,
    unlocked: false,
  },
  stable: {
    id: 'stable',
    displayName: ANIMAL_STRUCTURES.stable.name,
    category: 'building',
    build: (mats) => buildStructureModel('stable', mats).root,
    size: { width: ANIMAL_STRUCTURES.stable.size.width, depth: ANIMAL_STRUCTURES.stable.size.depth, height: 4.3 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.stable.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.stable.unlockLevel}`,
    unlocked: false,
  },
  silo: {
    id: 'silo',
    displayName: 'Grain Silo',
    category: 'building',
    build: buildSilo,
    size: { width: 4.8, depth: 4.8, height: 10.8 },
    colliderType: 'circle',
    price: 900,
    unlockCondition: 'Harvest 20 Crops',
    unlocked: false,
  },
  windmill: {
    id: 'windmill',
    displayName: 'Windmill',
    category: 'building',
    build: buildWindmill,
    size: { width: 5.4, depth: 5.4, height: 11.2 },
    colliderType: 'circle',
    price: 1800,
    unlockCondition: 'Expand to Full Island',
    unlocked: false,
  },
  garage: {
    id: 'garage',
    displayName: 'Vehicle Garage',
    category: 'building',
    build: buildGarage,
    size: { width: 7.6, depth: 6.0, height: 4.2 },
    colliderType: 'box',
    price: 1100,
    unlockCondition: 'Ranch Level 3',
    unlocked: false,
  },
  market_stall: {
    id: 'market_stall',
    displayName: 'Market Stall',
    category: 'building',
    build: buildMarketStall,
    size: { width: 3.7, depth: 1.8, height: 2.8 },
    colliderType: 'box',
    price: 600,
    unlockCondition: 'Ranch Level 2',
    unlocked: false,
  },
  feeding_trough: {
    id: 'feeding_trough',
    displayName: ANIMAL_STRUCTURES.feeding_trough.name,
    category: 'decoration',
    build: (mats) => buildStructureModel('feeding_trough', mats).root,
    size: { width: ANIMAL_STRUCTURES.feeding_trough.size.width, depth: ANIMAL_STRUCTURES.feeding_trough.size.depth, height: 0.9 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.feeding_trough.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.feeding_trough.unlockLevel}`,
    unlocked: false,
  },
  water_trough: {
    id: 'water_trough',
    displayName: ANIMAL_STRUCTURES.water_trough.name,
    category: 'decoration',
    build: (mats) => buildStructureModel('water_trough', mats).root,
    size: { width: ANIMAL_STRUCTURES.water_trough.size.width, depth: ANIMAL_STRUCTURES.water_trough.size.depth, height: 0.9 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.water_trough.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.water_trough.unlockLevel}`,
    unlocked: false,
  },
  hay_rack: {
    id: 'hay_rack',
    displayName: ANIMAL_STRUCTURES.hay_rack.name,
    category: 'decoration',
    build: (mats) => buildStructureModel('hay_rack', mats).root,
    size: { width: ANIMAL_STRUCTURES.hay_rack.size.width, depth: ANIMAL_STRUCTURES.hay_rack.size.depth, height: 1.6 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.hay_rack.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.hay_rack.unlockLevel}`,
    unlocked: false,
  },
  chicken_feeder: {
    id: 'chicken_feeder',
    displayName: ANIMAL_STRUCTURES.chicken_feeder.name,
    category: 'decoration',
    build: (mats) => buildStructureModel('chicken_feeder', mats).root,
    size: { width: ANIMAL_STRUCTURES.chicken_feeder.size.width, depth: ANIMAL_STRUCTURES.chicken_feeder.size.depth, height: 0.9 },
    colliderType: 'circle',
    price: ANIMAL_STRUCTURES.chicken_feeder.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.chicken_feeder.unlockLevel}`,
    unlocked: false,
  },
  fence_gate: {
    id: 'fence_gate',
    displayName: ANIMAL_STRUCTURES.fence_gate.name,
    category: 'decoration',
    build: (mats) => buildStructureModel('fence_gate', mats).root,
    size: { width: ANIMAL_STRUCTURES.fence_gate.size.width, depth: ANIMAL_STRUCTURES.fence_gate.size.depth, height: 1.4 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.fence_gate.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.fence_gate.unlockLevel}`,
    unlocked: false,
  },
  small_tractor: {
    id: 'small_tractor',
    displayName: VEHICLES.small_tractor.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('small_tractor', mats).root,
    size: { width: 2.3, depth: 3.7, height: 2.45 },
    colliderType: 'circle',
    price: VEHICLES.small_tractor.price,
    unlockCondition: `Ranch Level ${VEHICLES.small_tractor.unlockLevel}`,
    unlocked: false,
  },
  large_tractor: {
    id: 'large_tractor',
    displayName: VEHICLES.large_tractor.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('large_tractor', mats).root,
    size: { width: 2.8, depth: 4.4, height: 3.3 },
    colliderType: 'circle',
    price: VEHICLES.large_tractor.price,
    unlockCondition: `Ranch Level ${VEHICLES.large_tractor.unlockLevel}`,
    unlocked: false,
  },
  pickup: {
    id: 'pickup',
    displayName: VEHICLES.pickup.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('pickup', mats).root,
    size: { width: 2.1, depth: 4.2, height: 2.1 },
    colliderType: 'circle',
    price: VEHICLES.pickup.price,
    unlockCondition: `Ranch Level ${VEHICLES.pickup.unlockLevel}`,
    unlocked: false,
  },
  farm_truck: {
    id: 'farm_truck',
    displayName: VEHICLES.farm_truck.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('farm_truck', mats).root,
    size: { width: 2.45, depth: 5.3, height: 2.6 },
    colliderType: 'circle',
    price: VEHICLES.farm_truck.price,
    unlockCondition: `Ranch Level ${VEHICLES.farm_truck.unlockLevel}`,
    unlocked: false,
  },
  combine_harvester: {
    id: 'combine_harvester',
    displayName: VEHICLES.combine_harvester.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('combine_harvester', mats).root,
    size: { width: 4.45, depth: 5.7, height: 3.9 },
    colliderType: 'circle',
    price: VEHICLES.combine_harvester.price,
    unlockCondition: `Ranch Level ${VEHICLES.combine_harvester.unlockLevel}`,
    unlocked: false,
  },
  quad_bike: {
    id: 'quad_bike',
    displayName: VEHICLES.quad_bike.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('quad_bike', mats).root,
    size: { width: 1.45, depth: 2.2, height: 1.35 },
    colliderType: 'circle',
    price: VEHICLES.quad_bike.price,
    unlockCondition: `Ranch Level ${VEHICLES.quad_bike.unlockLevel}`,
    unlocked: false,
  },
  horse_cart: {
    id: 'horse_cart',
    displayName: VEHICLES.horse_cart.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('horse_cart', mats).root,
    size: { width: 2.0, depth: 4.7, height: 2.2 },
    colliderType: 'circle',
    price: VEHICLES.horse_cart.price,
    unlockCondition: `Ranch Level ${VEHICLES.horse_cart.unlockLevel}`,
    unlocked: false,
  },
  // Legacy catalog ID aliases preserved for backward compatibility
  tractor: {
    id: 'tractor',
    displayName: VEHICLES.small_tractor.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('small_tractor', mats).root,
    size: { width: 2.3, depth: 3.7, height: 2.45 },
    colliderType: 'circle',
    price: VEHICLES.small_tractor.price,
    unlockCondition: `Ranch Level ${VEHICLES.small_tractor.unlockLevel}`,
    unlocked: false,
  },
  harvester: {
    id: 'harvester',
    displayName: VEHICLES.combine_harvester.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('combine_harvester', mats).root,
    size: { width: 4.45, depth: 5.7, height: 3.9 },
    colliderType: 'circle',
    price: VEHICLES.combine_harvester.price,
    unlockCondition: `Ranch Level ${VEHICLES.combine_harvester.unlockLevel}`,
    unlocked: false,
  },
  truck: {
    id: 'truck',
    displayName: VEHICLES.farm_truck.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('farm_truck', mats).root,
    size: { width: 2.45, depth: 5.3, height: 2.6 },
    colliderType: 'circle',
    price: VEHICLES.farm_truck.price,
    unlockCondition: `Ranch Level ${VEHICLES.farm_truck.unlockLevel}`,
    unlocked: false,
  },
  tree_cutter_machine: {
    id: 'tree_cutter_machine',
    displayName: VEHICLES.tree_cutter_machine.name,
    category: 'vehicle',
    build: (mats) => buildVehicleModel('tree_cutter_machine', mats).root,
    size: { width: 3.1, depth: 5.4, height: 2.6 },
    colliderType: 'circle',
    price: VEHICLES.tree_cutter_machine.price,
    unlockCondition: `Ranch Level ${VEHICLES.tree_cutter_machine.unlockLevel}`,
    unlocked: false,
  },
  farm_plot: {
    id: 'farm_plot',
    displayName: 'Tilled Farm Plot',
    category: 'crop',
    build: buildFarmPlot,
    size: { width: 2.5, depth: 2.5, height: 0.25 },
    colliderType: 'box',
    price: 75,
    unlockCondition: 'Starter Farming',
    unlocked: false,
  },
  farm_field_3x3: {
    id: 'farm_field_3x3',
    displayName: '3x3 Farm Field',
    category: 'crop',
    build: (mats) => {
      const g = new THREE.Group();
      g.name = 'catalog-farm_field_3x3';
      const spacing = 2.18;
      for (let r = -1; r <= 1; r++) {
        for (let c = -1; c <= 1; c++) {
          const p = buildFarmPlot(mats);
          p.scale.setScalar(0.82);
          p.position.set(c * spacing, 0, r * spacing);
          g.add(p);
        }
      }
      return g;
    },
    size: { width: 6.6, depth: 6.6, height: 0.25 },
    colliderType: 'box',
    price: 450,
    unlockCondition: 'Ranch Level 2',
    unlocked: false,
  },
  wooden_fence: {
    id: 'wooden_fence',
    displayName: ANIMAL_STRUCTURES.wooden_fence.name,
    category: 'decoration',
    build: (mats) => buildStructureModel('wooden_fence', mats).root,
    size: { width: ANIMAL_STRUCTURES.wooden_fence.size.width, depth: ANIMAL_STRUCTURES.wooden_fence.size.depth, height: 1.25 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.wooden_fence.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.wooden_fence.unlockLevel}`,
    unlocked: false,
  },
  stone_fence: {
    id: 'stone_fence',
    displayName: ANIMAL_STRUCTURES.stone_fence.name,
    category: 'decoration',
    build: (mats) => buildStructureModel('stone_fence', mats).root,
    size: { width: ANIMAL_STRUCTURES.stone_fence.size.width, depth: ANIMAL_STRUCTURES.stone_fence.size.depth, height: 1.15 },
    colliderType: 'box',
    price: ANIMAL_STRUCTURES.stone_fence.price,
    unlockCondition: `Ranch Level ${ANIMAL_STRUCTURES.stone_fence.unlockLevel}`,
    unlocked: false,
  },
  well: {
    id: 'well',
    displayName: 'Stone Well',
    category: 'decoration',
    build: buildWell,
    size: { width: 2.5, depth: 2.5, height: 3.3 },
    colliderType: 'circle',
    price: 380,
    unlockCondition: 'Ranch Level 2',
    unlocked: false,
  },
  chicken: {
    id: 'chicken',
    displayName: ANIMALS.chicken.name,
    category: 'animal',
    build: (mats) => buildAnimalModel('chicken', 0, mats).root,
    size: { width: 0.7, depth: 0.7, height: 0.85 },
    colliderType: 'circle',
    price: ANIMALS.chicken.buyPrice,
    unlockCondition: `Ranch Level ${ANIMALS.chicken.unlockLevel}`,
    unlocked: false,
  },
  duck: {
    id: 'duck',
    displayName: ANIMALS.duck.name,
    category: 'animal',
    build: (mats) => buildAnimalModel('duck', 0, mats).root,
    size: { width: 0.7, depth: 0.7, height: 0.85 },
    colliderType: 'circle',
    price: ANIMALS.duck.buyPrice,
    unlockCondition: `Ranch Level ${ANIMALS.duck.unlockLevel}`,
    unlocked: false,
  },
  goat: {
    id: 'goat',
    displayName: ANIMALS.goat.name,
    category: 'animal',
    build: (mats) => buildAnimalModel('goat', 0, mats).root,
    size: { width: 0.86, depth: 1.54, height: 1.47 },
    colliderType: 'circle',
    price: ANIMALS.goat.buyPrice,
    unlockCondition: `Ranch Level ${ANIMALS.goat.unlockLevel}`,
    unlocked: false,
  },
  sheep: {
    id: 'sheep',
    displayName: ANIMALS.sheep.name,
    category: 'animal',
    build: (mats) => buildAnimalModel('sheep', 0, mats).root,
    size: { width: 1.1, depth: 1.3, height: 1.15 },
    colliderType: 'circle',
    price: ANIMALS.sheep.buyPrice,
    unlockCondition: `Ranch Level ${ANIMALS.sheep.unlockLevel}`,
    unlocked: false,
  },
  cow: {
    id: 'cow',
    displayName: ANIMALS.cow.name,
    category: 'animal',
    build: (mats) => buildAnimalModel('cow', 0, mats).root,
    size: { width: 1.3, depth: 1.8, height: 1.55 },
    colliderType: 'circle',
    price: ANIMALS.cow.buyPrice,
    unlockCondition: `Ranch Level ${ANIMALS.cow.unlockLevel}`,
    unlocked: false,
  },
  horse: {
    id: 'horse',
    displayName: ANIMALS.horse.name,
    category: 'animal',
    build: (mats) => buildAnimalModel('horse', 0, mats).root,
    size: { width: 1.2, depth: 1.9, height: 2.1 },
    colliderType: 'circle',
    price: ANIMALS.horse.buyPrice,
    unlockCondition: `Ranch Level ${ANIMALS.horse.unlockLevel}`,
    unlocked: false,
  },
  pig: {
    id: 'pig',
    displayName: ANIMALS.pig.name,
    category: 'animal',
    build: (mats) => buildAnimalModel('pig', 0, mats).root,
    size: { width: 1.0, depth: 1.3, height: 0.95 },
    colliderType: 'circle',
    price: ANIMALS.pig.buyPrice,
    unlockCondition: `Ranch Level ${ANIMALS.pig.unlockLevel}`,
    unlocked: false,
  },
  dog: {
    id: 'dog',
    displayName: ANIMALS.dog.name,
    category: 'animal',
    build: (mats) => buildAnimalModel('dog', 0, mats).root,
    size: { width: 0.75, depth: 1.1, height: 0.9 },
    colliderType: 'circle',
    price: ANIMALS.dog.buyPrice,
    unlockCondition: `Ranch Level ${ANIMALS.dog.unlockLevel}`,
    unlocked: false,
  },
};

// Register all Stage 6 BUILD_CATALOG pieces into WORLD_CATALOG as one single source of truth
for (const b of BUILD_CATALOG_LIST) {
  if (!WORLD_CATALOG[b.worldCatalogId]) {
    const estPrice = b.materials.reduce(
      (sum, m) => sum + (ITEMS[m.itemId]?.buyPrice ?? 10) * m.count,
      0
    );
    const catMap: Record<typeof b.category, CatalogCategory> = {
      roads: 'decoration',
      houses: 'building',
      farm_buildings: 'building',
      fences: 'decoration',
      decoration: 'decoration',
      utilities: 'machine',
    };
    WORLD_CATALOG[b.worldCatalogId] = {
      id: b.worldCatalogId,
      displayName: b.name,
      category: catMap[b.category],
      build: b.build,
      size: { ...b.size },
      colliderType: b.colliderType === 'circle' ? 'circle' : 'box',
      price: estPrice,
      unlockCondition: b.unlockCondition,
      unlocked: false,
    };
  }
}

// Register storybook forest tree species in WORLD_CATALOG (ready for Stage 8 forestry & planting!)
const TREE_SPECIES_META: [StorybookTreeSpecies, string, number][] = [
  ['apple', 'Apple Tree', 120],
  ['blossom', 'Pink Blossom Tree', 140],
  ['oak', 'Woodland Oak', 95],
  ['pear', 'Pear Tree', 125],
  ['birch', 'Silver Birch', 90],
  ['pine', 'Forest Pine', 85],
  ['willow', 'Weeping Willow', 150],
  ['sapling', 'Young Sapling', 35],
];
for (let i = 0; i < TREE_SPECIES_META.length; i++) {
  const [sp, label, price] = TREE_SPECIES_META[i];
  const id = `tree_${sp}`;
  WORLD_CATALOG[id] = {
    id,
    displayName: label,
    category: 'decoration',
    build: (mats) => buildStorybookTree(sp, mats, i + 7, true).root,
    size: { width: sp === 'sapling' ? 1.0 : 2.2, depth: sp === 'sapling' ? 1.0 : 2.2, height: sp === 'sapling' ? 1.5 : 5.4 },
    colliderType: 'circle',
    price,
    unlockCondition: 'Forest Valley',
    unlocked: true,
  };
}

export const WORLD_CATALOG_IDS: readonly string[] = Object.keys(WORLD_CATALOG);

export function unlockAllCatalogEntries(): void {
  for (const entry of Object.values(WORLD_CATALOG)) {
    entry.unlocked = true;
  }
}

export function resetCatalogLocks(): void {
  for (const entry of Object.values(WORLD_CATALOG)) {
    entry.unlocked = false;
  }
}

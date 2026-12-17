import * as THREE from 'three';
import type { Collider, CropId, ItemId, ItemStack } from './config';
import type { MaterialLibrary } from './materials';
import { SlotContainer } from './inventory';
import { buildAttachmentVisual, type AttachmentVisual } from './attachments';
import {
  ATTACHMENTS,
  VEHICLES,
  stepTrailerHinge,
  stepVehicleKinematics,
  type AttachmentId,
  type TrailerHingeState,
  type VehicleControlInput,
  type VehicleId,
  type VehicleKinematicsState,
  type VehicleSpec,
  type VehicleStepResult,
} from './vehiclePhysics';
import { dampScalar } from './physics';
import { disposeUnsharedGeometries } from './renderOpt';
import { getTerrainHeight } from './terrain';

export interface VehicleRigParts {
  bodyGroup: THREE.Group; // Leans into turns & rocks on accel/braking
  frontSteerPivots: THREE.Group[]; // Rotate Y with steerAngle
  frontSpinMeshes: THREE.Object3D[]; // Rotate X with wheelSpinFront
  rearSpinMeshes: THREE.Object3D[]; // Rotate X with wheelSpinRear
  steeringWheel: THREE.Object3D | null;
  headlightLenses: THREE.Mesh[];
  combineReel: THREE.Object3D | null;
  horseLegs: THREE.Group[]; // [FL, FR, BL, BR] for horse_cart
  horseHead: THREE.Group | null;
  bedCargoMeshes: THREE.Object3D[];
  pennantPivot: THREE.Group | null;
}

export interface SerializedVehicleData {
  instanceId: string;
  vehicleId: VehicleId;
  x: number;
  z: number;
  yaw: number;
  fuel: number;
  headlightsOn: boolean;
  attachmentId: AttachmentId | null;
  attachmentLowered: boolean;
  sprayerWater: number;
  condition?: number;
  roadWheels?: boolean;
  combineTank: Partial<Record<CropId, number>>;
  cargoSlots: (ItemStack | null)[];
  trailerCargoSlots: (ItemStack | null)[];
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

function addShadowBlob(parent: THREE.Object3D, radiusX: number, radiusZ: number, mats: MaterialLibrary): void {
  const sh = new THREE.Mesh(mats.geo.circle(1, 16), mats.contactShadow);
  sh.rotation.x = -Math.PI / 2;
  sh.scale.set(radiusX, radiusZ, 1);
  sh.position.y = 0.036;
  sh.renderOrder = 2;
  sh.castShadow = false;
  sh.receiveShadow = false;
  parent.add(sh);
}

function addSteerableWheel(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  wx: number,
  wy: number,
  wz: number,
  radius: number,
  width: number,
  hubMat: THREE.Material,
  steerable: boolean,
  parts: VehicleRigParts
): void {
  const pivot = new THREE.Group();
  pivot.position.set(wx, wy, wz);
  parent.add(pivot);

  const spinGroup = new THREE.Group();
  pivot.add(spinGroup);

  const tire = addPart(spinGroup, mats.geo.cylinder(radius, radius, width, 12), mats.tireRubber, 0, 0, 0);
  tire.rotation.z = Math.PI / 2;

  const hub = addPart(
    spinGroup,
    mats.geo.cylinder(radius * 0.54, radius * 0.54, width + 0.05, 8),
    hubMat,
    0,
    0,
    0,
    false,
    false
  );
  hub.rotation.z = Math.PI / 2;

  // Lug/spoke bar + storybook tyre tread ribs so wheel rotation pops cleanly from top-down camera
  addPart(spinGroup, mats.geo.box(width + 0.07, radius * 1.15, 0.08), mats.metalDark, 0, 0, 0, false, false);
  for (let t = 0; t < 6; t++) {
    const a = (t / 6) * Math.PI * 2;
    const rib = addPart(
      spinGroup,
      mats.geo.box(width + 0.03, 0.06, 0.08),
      mats.metalDark,
      0,
      Math.cos(a) * radius,
      Math.sin(a) * radius,
      false,
      false
    );
    rib.rotation.x = a;
  }

  if (steerable) {
    parts.frontSteerPivots.push(pivot);
    parts.frontSpinMeshes.push(spinGroup);
  } else {
    parts.rearSpinMeshes.push(spinGroup);
  }
}

function addStorybookAccents(
  bodyGroup: THREE.Group,
  mats: MaterialLibrary,
  opts: {
    platePos?: [number, number, number];
    flagPos?: [number, number, number];
    flagColor?: number;
    cupPos?: [number, number, number];
    windscreenShinePos?: [number, number, number];
  },
  parts: VehicleRigParts
): void {
  const { geo } = mats;
  if (opts.platePos) {
    const [px, py, pz] = opts.platePos;
    addPart(bodyGroup, geo.box(0.46, 0.16, 0.04), mats.awningWhite, px, py, pz, false, false);
    addPart(bodyGroup, geo.box(0.36, 0.04, 0.05), mats.denim, px, py, pz - 0.008, false, false);
  }
  if (opts.cupPos) {
    const [cx, cy, cz] = opts.cupPos;
    addPart(bodyGroup, geo.cylinder(0.055, 0.05, 0.1, 7), mats.barnRed, cx, cy, cz, false, false);
  }
  if (opts.windscreenShinePos) {
    const [sx, sy, sz] = opts.windscreenShinePos;
    const shine = addPart(bodyGroup, geo.box(0.1, 0.48, 0.03), mats.awningWhite, sx, sy, sz, false, false);
    shine.rotation.z = -0.35;
  }
  if (opts.flagPos) {
    const [fx, fy, fz] = opts.flagPos;
    addPart(bodyGroup, geo.cylinder(0.02, 0.022, 0.65, 6), mats.metalSteel, fx, fy + 0.32, fz, false, false);
    const pivot = new THREE.Group();
    pivot.position.set(fx, fy + 0.56, fz);
    const flagMat = mats.getFlatMaterial(opts.flagColor ?? 0xdc6244, 0.85);
    const pennant = addPart(pivot, geo.cone(0.11, 0.34, 3), flagMat, 0, 0, -0.17, false, false);
    pennant.rotation.x = -Math.PI / 2;
    bodyGroup.add(pivot);
    parts.pennantPivot = pivot;
  }
}

function addHeadlights(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  positions: [{ x: number; y: number; z: number }, { x: number; y: number; z: number }],
  lensRadius: number,
  parts: VehicleRigParts
): void {
  for (const pos of positions) {
    const housing = addPart(parent, mats.geo.cylinder(lensRadius * 1.15, lensRadius * 1.15, 0.14, 8), mats.metalDark, pos.x, pos.y, pos.z - 0.05, false, false);
    housing.rotation.x = Math.PI / 2;
    const lensMat = mats.headlightGlow.clone();
    const lens = addPart(parent, mats.geo.cylinder(lensRadius, lensRadius, 0.06, 8), lensMat, pos.x, pos.y, pos.z + 0.03, false, false);
    lens.rotation.x = Math.PI / 2;
    parts.headlightLenses.push(lens);
  }
}

function buildSteeringColumn(
  parent: THREE.Object3D,
  mats: MaterialLibrary,
  x: number,
  y: number,
  z: number,
  tilt = -0.55
): THREE.Group {
  const col = new THREE.Group();
  col.position.set(x, y, z);
  col.rotation.x = tilt;
  addPart(col, mats.geo.cylinder(0.045, 0.055, 0.52, 6), mats.metalDark, 0, -0.22, 0, false, false);
  const wheel = new THREE.Group();
  wheel.position.set(0, 0.06, 0);
  const rim = addPart(wheel, mats.geo.torus(0.24, 0.035, 6, 12), mats.tireRubber, 0, 0, 0, false, false);
  rim.rotation.x = Math.PI / 2;
  addPart(wheel, mats.geo.box(0.44, 0.035, 0.045), mats.metalSteel, 0, 0, 0, false, false);
  col.add(wheel);
  parent.add(col);
  return wheel;
}

// ============================================================================
// 7 DISTINCT LOW-POLY VEHICLE MESH BUILDERS
// ============================================================================

export function buildVehicleModel(vehicleId: VehicleId, mats: MaterialLibrary): {
  root: THREE.Group;
  parts: VehicleRigParts;
} {
  const root = new THREE.Group();
  root.name = `vehicle-${vehicleId}`;
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const parts: VehicleRigParts = {
    bodyGroup,
    frontSteerPivots: [],
    frontSpinMeshes: [],
    rearSpinMeshes: [],
    steeringWheel: null,
    headlightLenses: [],
    combineReel: null,
    horseLegs: [],
    horseHead: null,
    bedCargoMeshes: [],
    pennantPivot: null,
  };

  const spec = VEHICLES[vehicleId];
  const { geo } = mats;

  if (vehicleId === 'small_tractor') {
    addShadowBlob(root, 1.45, 2.05, mats);
    // Chassis + open green hood with yellow stripe, warm outline & grille
    addPart(bodyGroup, geo.box(1.22, 0.36, 2.75), mats.metalDark, 0, 0.62, 0.02);
    const hood = addPart(bodyGroup, geo.box(1.16, 0.82, 1.56), mats.tractorGreen, 0, 1.18, 0.72);
    mats.attachOutline(hood, 0x4f9452, 0.022);
    addPart(bodyGroup, geo.box(1.2, 0.14, 1.48), mats.tractorYellow, 0, 1.24, 0.72, false, true);
    addPart(bodyGroup, geo.box(0.95, 0.64, 0.12), mats.metalDark, 0, 1.16, 1.52, false, false);
    // Open cab platform, fenders, ROPS roll bar, cushioned seat
    addPart(bodyGroup, geo.box(1.36, 0.14, 1.15), mats.metalDark, 0, 0.85, -0.64);
    addPart(bodyGroup, geo.box(0.32, 0.16, 1.18), mats.tractorGreen, -0.84, 1.42, -0.78);
    addPart(bodyGroup, geo.box(0.32, 0.16, 1.18), mats.tractorGreen, 0.84, 1.42, -0.78);
    addPart(bodyGroup, geo.box(0.58, 0.16, 0.52), mats.tireRubber, 0, 1.06, -0.74);
    addPart(bodyGroup, geo.box(0.56, 0.44, 0.12), mats.tireRubber, 0, 1.32, -0.98);
    // Rear roll bar
    addPart(bodyGroup, geo.box(0.1, 1.35, 0.1), mats.metalDark, -0.62, 1.72, -1.12, false, false);
    addPart(bodyGroup, geo.box(0.1, 1.35, 0.1), mats.metalDark, 0.62, 1.72, -1.12, false, false);
    addPart(bodyGroup, geo.box(1.34, 0.1, 0.1), mats.metalDark, 0, 2.38, -1.12, false, false);
    // Exhaust pipe
    addPart(bodyGroup, geo.cylinder(0.065, 0.08, 1.35, 8), mats.metalDark, 0.68, 1.78, 0.92, false, false);
    // Front & rear hitch bars
    addPart(bodyGroup, geo.box(0.42, 0.14, 0.34), mats.metalSteel, 0, 0.56, 1.58, false, false);
    addPart(bodyGroup, geo.box(0.46, 0.16, 0.36), mats.metalSteel, 0, 0.54, -1.52, false, false);
    // Storybook licence plate, coffee mug & fluttering pennant
    addStorybookAccents(bodyGroup, mats, {
      platePos: [0, 0.96, -1.36],
      cupPos: [-0.46, 1.52, -0.45],
      flagPos: [0.62, 2.4, -1.12],
      flagColor: 0xe6b84c,
    }, parts);
    // Steering wheel
    parts.steeringWheel = buildSteeringColumn(bodyGroup, mats, 0, 1.5, -0.1, -0.58);
    addHeadlights(bodyGroup, mats, spec.headlightPositions, 0.11, parts);
    // Big rear wheels + small front wheels
    addSteerableWheel(root, mats, -0.96, 0.74, -0.78, 0.74, 0.46, mats.tractorYellow, false, parts);
    addSteerableWheel(root, mats, 0.96, 0.74, -0.78, 0.74, 0.46, mats.tractorYellow, false, parts);
    addSteerableWheel(root, mats, -0.82, 0.44, 1.06, 0.44, 0.32, mats.tractorYellow, true, parts);
    addSteerableWheel(root, mats, 0.82, 0.44, 1.06, 0.44, 0.32, mats.tractorYellow, true, parts);
    return { root, parts };
  }

  if (vehicleId === 'large_tractor') {
    addShadowBlob(root, 1.75, 2.45, mats);
    addPart(bodyGroup, geo.box(1.58, 0.46, 3.55), mats.metalDark, 0, 0.82, 0.08);
    addPart(bodyGroup, geo.box(1.48, 1.08, 2.02), mats.tractorRed, 0, 1.58, 0.96);
    addPart(bodyGroup, geo.box(1.52, 0.16, 1.94), mats.barnTrim, 0, 1.66, 0.96, false, true);
    addPart(bodyGroup, geo.box(1.22, 0.78, 0.14), mats.metalDark, 0, 1.54, 1.99, false, false);
    // Enclosed glass cab
    addPart(bodyGroup, geo.box(1.66, 0.46, 1.48), mats.tractorRed, 0, 1.32, -0.72);
    const pillarGeo = geo.box(0.11, 1.55, 0.11);
    for (const cx of [-0.74, 0.74]) {
      for (const cz of [-1.36, -0.08]) {
        addPart(bodyGroup, pillarGeo, mats.metalDark, cx, 2.26, cz, false, false);
      }
    }
    addPart(bodyGroup, geo.box(1.38, 1.25, 0.06), mats.glassCab, 0, 2.32, -0.08, false, false);
    addPart(bodyGroup, geo.box(1.38, 1.25, 0.06), mats.glassCab, 0, 2.32, -1.36, false, false);
    addPart(bodyGroup, geo.box(0.06, 1.25, 1.22), mats.glassCab, -0.74, 2.32, -0.72, false, false);
    addPart(bodyGroup, geo.box(0.06, 1.25, 1.22), mats.glassCab, 0.74, 2.32, -0.72, false, false);
    addPart(bodyGroup, geo.box(1.8, 0.18, 1.65), mats.barnTrim, 0, 3.12, -0.72);
    addPart(bodyGroup, geo.cylinder(0.12, 0.14, 0.18, 8), mats.tractorYellow, 0, 3.28, -0.32, false, false);
    // Heavy fenders + exhaust + dual hitches
    addPart(bodyGroup, geo.box(0.42, 0.18, 1.42), mats.tractorRed, -1.04, 1.72, -0.82);
    addPart(bodyGroup, geo.box(0.42, 0.18, 1.42), mats.tractorRed, 1.04, 1.72, -0.82);
    addPart(bodyGroup, geo.cylinder(0.085, 0.1, 1.85, 8), mats.metalDark, 0.84, 2.24, 1.05, false, false);
    addPart(bodyGroup, geo.box(0.56, 0.18, 0.42), mats.metalSteel, 0, 0.74, 2.02, false, false);
    addPart(bodyGroup, geo.box(0.56, 0.18, 0.42), mats.metalSteel, 0, 0.72, -1.86, false, false);
    parts.steeringWheel = buildSteeringColumn(bodyGroup, mats, 0, 1.9, -0.22, -0.5);
    addHeadlights(bodyGroup, mats, spec.headlightPositions, 0.13, parts);
    addSteerableWheel(root, mats, -1.24, 0.92, -0.86, 0.92, 0.58, mats.barnTrim, false, parts);
    addSteerableWheel(root, mats, 1.24, 0.92, -0.86, 0.92, 0.58, mats.barnTrim, false, parts);
    addSteerableWheel(root, mats, -1.06, 0.56, 1.32, 0.56, 0.4, mats.barnTrim, true, parts);
    addSteerableWheel(root, mats, 1.06, 0.56, 1.32, 0.56, 0.4, mats.barnTrim, true, parts);
    return { root, parts };
  }

  if (vehicleId === 'pickup') {
    addShadowBlob(root, 1.35, 2.35, mats);
    const bodyPaint = mats.getFlatMaterial(0xc94932, 0.36, 0.24);
    addPart(bodyGroup, geo.box(1.78, 0.52, 3.96), bodyPaint, 0, 0.78, 0);
    addPart(bodyGroup, geo.box(1.72, 0.42, 1.24), bodyPaint, 0, 1.18, 1.28);
    // Cab
    addPart(bodyGroup, geo.box(1.66, 0.96, 1.36), bodyPaint, 0, 1.54, 0.12);
    addPart(bodyGroup, geo.box(1.52, 0.56, 0.08), mats.glassCab, 0, 1.66, 0.81, false, false);
    addPart(bodyGroup, geo.box(1.52, 0.54, 0.08), mats.glassCab, 0, 1.66, -0.56, false, false);
    addPart(bodyGroup, geo.box(0.06, 0.54, 1.12), mats.glassCab, -0.83, 1.66, 0.12, false, false);
    addPart(bodyGroup, geo.box(0.06, 0.54, 1.12), mats.glassCab, 0.83, 1.66, 0.12, false, false);
    // Open truck bed with dark liner + bumpers
    addPart(bodyGroup, geo.box(1.56, 0.16, 1.48), mats.metalDark, 0, 0.98, -1.16, false, true);
    addPart(bodyGroup, geo.box(0.12, 0.44, 1.5), bodyPaint, -0.82, 1.16, -1.16);
    addPart(bodyGroup, geo.box(0.12, 0.44, 1.5), bodyPaint, 0.82, 1.16, -1.16);
    addPart(bodyGroup, geo.box(1.74, 0.44, 0.12), bodyPaint, 0, 1.16, -1.9);
    addPart(bodyGroup, geo.box(1.84, 0.18, 0.22), mats.metalSteel, 0, 0.54, 2.04, false, false);
    addPart(bodyGroup, geo.box(1.84, 0.18, 0.2), mats.metalSteel, 0, 0.54, -2.02, false, false);
    // Cargo bed crates (visible when cargo slots are filled)
    const crGeo = geo.box(0.58, 0.44, 0.58);
    for (const [cx, cz] of [[-0.36, -0.88], [0.36, -0.88], [-0.36, -1.52], [0.36, -1.52]]) {
      const m = addPart(bodyGroup, crGeo, mats.woodLight, cx, 1.24, cz, false, true);
      m.visible = false;
      parts.bedCargoMeshes.push(m);
    }
    addStorybookAccents(bodyGroup, mats, {
      platePos: [0, 0.78, -2.02],
      windscreenShinePos: [-0.36, 1.66, 0.86],
      flagPos: [0.76, 1.98, -0.52],
      flagColor: 0xe6b84c,
    }, parts);
    addHeadlights(bodyGroup, mats, spec.headlightPositions, 0.12, parts);
    addSteerableWheel(root, mats, -0.96, 0.48, -1.24, 0.48, 0.34, mats.metalSteel, false, parts);
    addSteerableWheel(root, mats, 0.96, 0.48, -1.24, 0.48, 0.34, mats.metalSteel, false, parts);
    addSteerableWheel(root, mats, -0.96, 0.48, 1.28, 0.48, 0.34, mats.metalSteel, true, parts);
    addSteerableWheel(root, mats, 0.96, 0.48, 1.28, 0.48, 0.34, mats.metalSteel, true, parts);
    return { root, parts };
  }

  if (vehicleId === 'farm_truck') {
    addShadowBlob(root, 1.55, 2.9, mats);
    const cabBlue = mats.getFlatMaterial(0x2e67a8, 0.36, 0.25);
    addPart(bodyGroup, geo.box(1.94, 0.38, 4.98), mats.metalDark, 0, 0.68, 0);
    // Heavy flat-nose cab
    addPart(bodyGroup, geo.box(2.04, 1.66, 1.72), cabBlue, 0, 1.66, 1.58);
    addPart(bodyGroup, geo.box(2.1, 0.14, 1.78), mats.barnTrim, 0, 2.54, 1.58);
    addPart(bodyGroup, geo.box(1.84, 0.72, 0.08), mats.glassCab, 0, 1.98, 2.45, false, false);
    addPart(bodyGroup, geo.box(0.08, 0.68, 1.1), mats.glassCab, -1.03, 1.98, 1.72, false, false);
    addPart(bodyGroup, geo.box(0.08, 0.68, 1.1), mats.glassCab, 1.03, 1.98, 1.72, false, false);
    addPart(bodyGroup, geo.cylinder(0.075, 0.085, 1.8, 8), mats.metalSteel, 0.98, 1.85, 0.68, false, false);
    // Wooden flatbed with staked sides
    addPart(bodyGroup, geo.box(2.26, 0.24, 3.22), mats.woodMedium, 0, 1.02, -0.96);
    const stakeSideGeo = geo.box(0.14, 0.98, 3.16);
    addPart(bodyGroup, stakeSideGeo, mats.woodLight, -1.06, 1.58, -0.96);
    addPart(bodyGroup, stakeSideGeo, mats.woodLight, 1.06, 1.58, -0.96);
    addPart(bodyGroup, geo.box(2.22, 0.98, 0.14), mats.woodLight, 0, 1.58, -2.52);
    addPart(bodyGroup, geo.box(2.22, 0.98, 0.14), mats.woodLight, 0, 1.58, 0.6);
    // Bed cargo boxes
    const crateGeo = geo.box(0.76, 0.62, 0.76);
    for (const [cx, cz] of [
      [-0.45, -0.05],
      [0.45, -0.05],
      [-0.45, -0.98],
      [0.45, -0.98],
      [-0.45, -1.9],
      [0.45, -1.9],
    ]) {
      const m = addPart(bodyGroup, crateGeo, mats.burlap, cx, 1.46, cz, false, true);
      m.visible = false;
      parts.bedCargoMeshes.push(m);
    }
    addHeadlights(bodyGroup, mats, spec.headlightPositions, 0.13, parts);
    addSteerableWheel(root, mats, -1.1, 0.56, -1.58, 0.56, 0.44, mats.metalSteel, false, parts);
    addSteerableWheel(root, mats, 1.1, 0.56, -1.58, 0.56, 0.44, mats.metalSteel, false, parts);
    addSteerableWheel(root, mats, -1.1, 0.56, 1.58, 0.56, 0.38, mats.metalSteel, true, parts);
    addSteerableWheel(root, mats, 1.1, 0.56, 1.58, 0.56, 0.38, mats.metalSteel, true, parts);
    return { root, parts };
  }

  if (vehicleId === 'combine_harvester') {
    addShadowBlob(root, 2.35, 3.05, mats);
    // Big yellow harvester body + dark steel grain hopper + raised glass cab
    addPart(bodyGroup, geo.box(2.38, 1.88, 4.15), mats.tractorYellow, 0, 1.76, -0.35);
    addPart(bodyGroup, geo.box(2.44, 0.24, 3.92), mats.metalDark, 0, 1.92, -0.35, false, true);
    addPart(bodyGroup, geo.box(2.05, 0.52, 2.15), mats.metalSteel, 0, 2.94, -0.95);
    // Cab perched forward
    addPart(bodyGroup, geo.box(1.78, 1.24, 1.38), mats.glassCab, 0, 3.05, 0.96, false, false);
    addPart(bodyGroup, geo.box(1.92, 0.18, 1.54), mats.barnTrim, 0, 3.74, 0.96);
    addPart(bodyGroup, geo.box(1.86, 0.38, 1.44), mats.tractorYellow, 0, 2.26, 0.96);
    // Wide front cutting header + spinning tine reel
    addPart(bodyGroup, geo.box(4.45, 0.62, 1.08), mats.tractorYellow, 0, 0.72, 2.48);
    addPart(bodyGroup, geo.box(4.52, 0.14, 0.24), mats.tractorRed, 0, 0.44, 2.98, false, false);
    const reelGroup = new THREE.Group();
    reelGroup.position.set(0, 1.16, 2.74);
    const reelAxle = addPart(reelGroup, geo.cylinder(0.14, 0.14, 4.32, 8), mats.metalDark, 0, 0, 0);
    reelAxle.rotation.z = Math.PI / 2;
    const barGeo = geo.box(4.28, 0.08, 0.08);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPart(reelGroup, barGeo, mats.tractorRed, 0, Math.cos(a) * 0.36, Math.sin(a) * 0.36, false, false);
    }
    bodyGroup.add(reelGroup);
    parts.combineReel = reelGroup;
    // Side unloading auger pipe
    const auger = addPart(bodyGroup, geo.cylinder(0.15, 0.17, 3.35, 8), mats.barnTrim, -1.65, 2.92, -0.75);
    auger.rotation.z = 0.72;
    addPart(bodyGroup, geo.cylinder(0.09, 0.11, 1.25, 8), mats.metalDark, 1.12, 2.85, -1.1, false, false);
    addHeadlights(bodyGroup, mats, spec.headlightPositions, 0.14, parts);
    // Big front drive wheels, smaller steerable rear wheels
    addSteerableWheel(root, mats, -1.36, 0.84, 0.85, 0.84, 0.56, mats.tractorRed, false, parts);
    addSteerableWheel(root, mats, 1.36, 0.84, 0.85, 0.84, 0.56, mats.tractorRed, false, parts);
    addSteerableWheel(root, mats, -1.18, 0.56, -1.68, 0.56, 0.42, mats.tractorRed, true, parts);
    addSteerableWheel(root, mats, 1.18, 0.56, -1.68, 0.56, 0.42, mats.tractorRed, true, parts);
    return { root, parts };
  }

  if (vehicleId === 'quad_bike') {
    addShadowBlob(root, 0.9, 1.25, mats);
    const quadOrange = mats.getFlatMaterial(0xe56b24, 0.34, 0.22);
    addPart(bodyGroup, geo.box(0.68, 0.28, 1.62), mats.metalDark, 0, 0.52, 0);
    addPart(bodyGroup, geo.box(0.84, 0.34, 1.56), quadOrange, 0, 0.78, 0.08);
    // Mud fenders + seat + cargo racks
    addPart(bodyGroup, geo.box(1.16, 0.08, 0.56), quadOrange, 0, 0.76, 0.68);
    addPart(bodyGroup, geo.box(1.16, 0.08, 0.56), quadOrange, 0, 0.76, -0.66);
    addPart(bodyGroup, geo.box(0.42, 0.18, 0.74), mats.tireRubber, 0, 0.98, -0.18);
    addPart(bodyGroup, geo.box(0.76, 0.06, 0.48), mats.metalDark, 0, 0.96, -0.78, false, false);
    addPart(bodyGroup, geo.box(0.74, 0.06, 0.38), mats.metalDark, 0, 0.96, 0.78, false, false);
    // Handlebars pivot
    const bars = new THREE.Group();
    bars.position.set(0, 1.16, 0.36);
    addPart(bars, geo.cylinder(0.035, 0.04, 0.34, 6), mats.metalDark, 0, -0.15, 0, false, false);
    addPart(bars, geo.box(0.82, 0.055, 0.055), mats.metalSteel, 0, 0.02, 0, false, false);
    addPart(bars, geo.box(0.18, 0.075, 0.075), mats.tireRubber, -0.36, 0.02, 0, false, false);
    addPart(bars, geo.box(0.18, 0.075, 0.075), mats.tireRubber, 0.36, 0.02, 0, false, false);
    bodyGroup.add(bars);
    parts.steeringWheel = bars;
    addHeadlights(bodyGroup, mats, spec.headlightPositions, 0.09, parts);
    addSteerableWheel(root, mats, -0.64, 0.36, -0.68, 0.36, 0.28, mats.metalSteel, false, parts);
    addSteerableWheel(root, mats, 0.64, 0.36, -0.68, 0.36, 0.28, mats.metalSteel, false, parts);
    addSteerableWheel(root, mats, -0.64, 0.34, 0.68, 0.34, 0.25, mats.metalSteel, true, parts);
    addSteerableWheel(root, mats, 0.64, 0.34, 0.68, 0.34, 0.25, mats.metalSteel, true, parts);
    return { root, parts };
  }

  if (vehicleId === 'tree_cutter_machine') {
    addShadowBlob(root, 1.75, 2.5, mats);
    // Heavy articulated forestry chassis + forestry yellow/olive cab
    addPart(bodyGroup, geo.box(1.72, 0.54, 3.85), mats.metalDark, 0, 0.76, -0.15);
    const engineHood = addPart(bodyGroup, geo.box(1.56, 0.95, 1.65), mats.tractorYellow, 0, 1.45, -1.08);
    mats.attachOutline(engineHood, 0xd8ad38, 0.022);
    // Armored glass forestry cab
    const cab = addPart(bodyGroup, geo.box(1.62, 1.25, 1.48), mats.tractorGreen, 0, 1.72, 0.42);
    mats.attachOutline(cab, 0x4f9452, 0.022);
    addPart(bodyGroup, geo.box(1.48, 0.76, 0.08), mats.glassCab, 0, 1.88, 1.16, false, false);
    addPart(bodyGroup, geo.box(1.74, 0.14, 1.64), mats.tractorYellow, 0, 2.38, 0.42);
    // Exhaust pipe
    addPart(bodyGroup, geo.cylinder(0.08, 0.1, 1.45, 7), mats.metalDark, 0.88, 2.35, -1.15);
    // Articulated front hydraulic boom & circular saw felling head (uses combineReel slot to spin!)
    const boomBase = addPart(bodyGroup, geo.box(0.42, 0.42, 1.15), mats.tractorYellow, 0, 1.18, 1.62);
    boomBase.rotation.x = 0.24;
    const boomArm = addPart(bodyGroup, geo.box(0.32, 0.34, 1.38), mats.metalDark, 0, 1.28, 2.42);
    boomArm.rotation.x = -0.32;
    // Grapple claws + spinning forestry saw disc
    addPart(bodyGroup, geo.box(1.12, 0.18, 0.24), mats.barnRed, 0, 0.95, 2.95);
    addPart(bodyGroup, geo.box(0.18, 0.18, 0.62), mats.barnRed, -0.52, 0.95, 3.22);
    addPart(bodyGroup, geo.box(0.18, 0.18, 0.62), mats.barnRed, 0.52, 0.95, 3.22);
    const sawPivot = new THREE.Group();
    sawPivot.position.set(0, 0.72, 3.16);
    addPart(sawPivot, geo.cylinder(0.68, 0.68, 0.08, 12), mats.metalSteel, 0, 0, 0);
    addPart(sawPivot, geo.box(1.38, 0.09, 0.12), mats.barnRed, 0, 0, 0, false, false);
    bodyGroup.add(sawPivot);
    parts.combineReel = sawPivot;

    // 4 oversized knobby forestry wheels
    addSteerableWheel(root, mats, -1.16, 0.78, 1.08, 0.78, 0.56, mats.tractorYellow, true, parts);
    addSteerableWheel(root, mats, 1.16, 0.78, 1.08, 0.78, 0.56, mats.tractorYellow, true, parts);
    addSteerableWheel(root, mats, -1.16, 0.78, -1.18, 0.78, 0.56, mats.tractorYellow, false, parts);
    addSteerableWheel(root, mats, 1.16, 0.78, -1.18, 0.78, 0.56, mats.tractorYellow, false, parts);

    addHeadlights(bodyGroup, mats, spec.headlightPositions, 0.14, parts);
    parts.steeringWheel = buildSteeringColumn(bodyGroup, mats, 0, 1.75, 0.78, -0.45);
    addStorybookAccents(bodyGroup, mats, { flagPos: [-0.72, 2.42, -0.18], flagColor: 0xe5be52 }, parts);
    return { root, parts };
  }

  // horse_cart: Low-poly chestnut horse harnessed to a classic wooden farm wagon!
  addShadowBlob(root, 1.25, 2.55, mats);
  // Wagon bed (rear half z = -2.05 to +0.25)
  addPart(bodyGroup, geo.box(1.56, 0.16, 2.25), mats.woodMedium, 0, 0.72, -0.92);
  addPart(bodyGroup, geo.box(0.1, 0.56, 2.25), mats.woodLight, -0.74, 1.06, -0.92);
  addPart(bodyGroup, geo.box(0.1, 0.56, 2.25), mats.woodLight, 0.74, 1.06, -0.92);
  addPart(bodyGroup, geo.box(1.56, 0.56, 0.1), mats.woodLight, 0, 1.06, -2.02);
  addPart(bodyGroup, geo.box(1.56, 0.56, 0.1), mats.woodLight, 0, 1.06, 0.18);
  // Driver bench seat
  addPart(bodyGroup, geo.box(1.42, 0.14, 0.42), mats.woodDark, 0, 1.18, -0.15);
  // Twin wooden harness shafts extending forward to horse
  addPart(bodyGroup, geo.box(0.08, 0.08, 1.85), mats.woodDark, -0.46, 0.88, 1.08);
  addPart(bodyGroup, geo.box(0.08, 0.08, 1.85), mats.woodDark, 0.46, 0.88, 1.08);
  // Lanterns on wagon front
  addHeadlights(bodyGroup, mats, spec.headlightPositions, 0.09, parts);
  // Wagon cargo crates
  const crateGeo = geo.box(0.54, 0.42, 0.54);
  for (const [cx, cz] of [[-0.34, -0.82], [0.34, -0.82], [-0.34, -1.52], [0.34, -1.52]]) {
    const m = addPart(bodyGroup, crateGeo, mats.burlap, cx, 1.02, cz, false, true);
    m.visible = false;
    parts.bedCargoMeshes.push(m);
  }
  // Wooden spoked wagon wheels
  const wheelMat = mats.woodDark;
  const addSpokedWheel = (wx: number, wy: number, wz: number, r: number, front: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    root.add(pivot);
    const spin = new THREE.Group();
    pivot.add(spin);
    const rim = addPart(spin, geo.torus(r, 0.075, 6, 12), wheelMat, 0, 0, 0);
    rim.rotation.y = Math.PI / 2;
    addPart(spin, geo.box(0.14, r * 1.9, 0.07), mats.woodMedium, 0, 0, 0, false, false);
    addPart(spin, geo.box(0.14, 0.07, r * 1.9), mats.woodMedium, 0, 0, 0, false, false);
    if (front) {
      parts.frontSteerPivots.push(pivot);
      parts.frontSpinMeshes.push(spin);
    } else {
      parts.rearSpinMeshes.push(spin);
    }
  };
  addSpokedWheel(-0.88, 0.62, -1.62, 0.62, false);
  addSpokedWheel(0.88, 0.62, -1.62, 0.62, false);
  addSpokedWheel(-0.86, 0.54, -0.18, 0.54, true);
  addSpokedWheel(0.86, 0.54, -0.18, 0.54, true);

  // Articulated low-poly chestnut horse in front of the wagon (z = +1.55)
  const horseCoat = mats.getFlatMaterial(0x8c4e2a, 0.78, 0.02);
  const horseMane = mats.getFlatMaterial(0x382012, 0.9, 0.0);
  const horseGroup = new THREE.Group();
  horseGroup.position.set(0, 0, 1.55);
  bodyGroup.add(horseGroup);

  addPart(horseGroup, geo.box(0.72, 0.68, 1.52), horseCoat, 0, 1.15, 0);
  addPart(horseGroup, geo.box(0.76, 0.14, 0.24), mats.woodDark, 0, 1.18, 0.28, false, false); // Harness collar
  addPart(horseGroup, geo.box(0.14, 0.62, 0.14), horseMane, 0, 0.96, -0.84, false, false); // Tail

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.44, 0.64);
  const neck = addPart(headPivot, geo.box(0.34, 0.72, 0.38), horseCoat, 0, 0.26, 0.12);
  neck.rotation.x = 0.42;
  addPart(headPivot, geo.box(0.32, 0.34, 0.64), horseCoat, 0, 0.56, 0.42);
  addPart(headPivot, geo.box(0.12, 0.64, 0.16), horseMane, 0, 0.34, -0.05, false, false);
  for (const ex of [-0.12, 0.12]) {
    addPart(headPivot, geo.cone(0.055, 0.16, 4), horseCoat, ex, 0.78, 0.26, false, false);
  }
  horseGroup.add(headPivot);
  parts.horseHead = headPivot;

  const legGeo = geo.box(0.15, 0.82, 0.15);
  const hoofGeo = geo.box(0.16, 0.14, 0.17);
  const legSpecs: [number, number][] = [
    [-0.24, 0.54],
    [0.24, 0.54],
    [-0.24, -0.52],
    [0.24, -0.52],
  ];
  for (const [lx, lz] of legSpecs) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.84, lz);
    addPart(legPivot, legGeo, horseCoat, 0, -0.41, 0);
    addPart(legPivot, hoofGeo, mats.tireRubber, 0, -0.78, 0, false, false);
    horseGroup.add(legPivot);
    parts.horseLegs.push(legPivot);
  }

  return { root, parts };
}

// ============================================================================
// REUSABLE VEHICLE CLASS
// ============================================================================

export class Vehicle {
  public readonly instanceId: string;
  public readonly spec: VehicleSpec;
  public readonly root: THREE.Group;
  public readonly parts: VehicleRigParts;
  public readonly kinematics: VehicleKinematicsState;
  public readonly cargo: SlotContainer;
  public readonly trailerCargo: SlotContainer;

  public headlightsOn = false;
  public attachmentId: AttachmentId | null = null;
  public attachmentLowered = false;
  public attachmentLift = 1; // 1 = raised, 0 = lowered working position
  public sprayerWater: number = ATTACHMENTS.sprayer.tankCapacity;
  public attachmentVisual: AttachmentVisual | null = null;
  public trailerState: TrailerHingeState = { x: 0, z: 0, yaw: 0, wheelSpin: 0 };

  condition=100;
  roadWheels=false;
  fitRoadWheels(){
    if(this.roadWheels)return;
    this.roadWheels=true;
    for(const w of [...this.parts.frontSpinMeshes,...this.parts.rearSpinMeshes]){
      w.scale.x*=1.15;
    }
  }
  public combineTank: Partial<Record<CropId, number>> = {};
  public parkedInGarage = false;

  public exhaustAccum = 0;
  public dustAccum = 0;
  public trackAccum = 0;
  public mistAccum = 0;
  public horsePhase = 0;
  public hoofStepAccum = 0;

  private readonly mats: MaterialLibrary;
  private readonly trailerWorldHost: THREE.Group;

  constructor(
    instanceId: string,
    vehicleId: VehicleId,
    x: number,
    z: number,
    yaw: number,
    mats: MaterialLibrary,
    trailerWorldHost: THREE.Group
  ) {
    this.instanceId = instanceId;
    this.spec = VEHICLES[vehicleId];
    this.mats = mats;
    this.trailerWorldHost = trailerWorldHost;

    const built = buildVehicleModel(vehicleId, mats);
    this.root = built.root;
    this.parts = built.parts;

    this.kinematics = {
      x,
      z,
      yaw,
      speed: 0,
      steerAngle: 0,
      fuel: this.spec.fuelTankSize,
      wheelSpinFront: 0,
      wheelSpinRear: 0,
      bodyRoll: 0,
      bodyPitch: 0,
      sputterTimer: 0,
      boosting: false,
    };

    this.cargo = new SlotContainer(Math.max(0, this.spec.cargoSlots));
    this.trailerCargo = new SlotContainer(ATTACHMENTS.trailer.cargoSlots);

    this.syncTransform();
  }

  public get x(): number {
    return this.kinematics.x;
  }

  public get z(): number {
    return this.kinematics.z;
  }

  public get yaw(): number {
    return this.kinematics.yaw;
  }

  public get speed(): number {
    return this.kinematics.speed;
  }

  public getCollider(): Collider {
    return {
      kind: 'circle',
      id: `col-vehicle-${this.instanceId}`,
      x: this.kinematics.x,
      z: this.kinematics.z,
      radius: this.spec.collisionRadius,
    };
  }

  public localToWorld(lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    const cos = Math.cos(this.kinematics.yaw);
    const sin = Math.sin(this.kinematics.yaw);
    out.set(
      this.kinematics.x + lx * cos + lz * sin,
      ly,
      this.kinematics.z - lx * sin + lz * cos
    );
    return out;
  }

  public getCombineTankCount(): number {
    let total = 0;
    for (const v of Object.values(this.combineTank)) {
      if (v) total += v;
    }
    return total;
  }

  public attachImplement(id: AttachmentId): boolean {
    if (this.spec.attachmentSlot === 'none') return false;
    this.detachImplement();

    const vis = buildAttachmentVisual(id, this.mats);
    this.attachmentId = id;
    this.attachmentVisual = vis;
    this.attachmentLowered = false;
    this.attachmentLift = 1;

    if (id === 'trailer') {
      const drawbarLen = 2.15;
      const hitchX = this.kinematics.x + Math.sin(this.kinematics.yaw) * this.spec.hitchOffsetZ;
      const hitchZ = this.kinematics.z + Math.cos(this.kinematics.yaw) * this.spec.hitchOffsetZ;
      this.trailerState.yaw = this.kinematics.yaw;
      this.trailerState.x = hitchX - Math.sin(this.trailerState.yaw) * drawbarLen;
      this.trailerState.z = hitchZ - Math.cos(this.trailerState.yaw) * drawbarLen;
      vis.root.position.set(this.trailerState.x, 0, this.trailerState.z);
      vis.root.rotation.y = this.trailerState.yaw;
      this.trailerWorldHost.add(vis.root);
      this.syncCargoVisuals();
    } else {
      vis.root.position.set(0, 0.1, this.spec.hitchOffsetZ);
      this.parts.bodyGroup.add(vis.root);
    }

    return true;
  }

  public detachImplement(): AttachmentId | null {
    const prev = this.attachmentId;
    if (this.attachmentVisual) {
      if (prev === 'trailer') {
        this.trailerWorldHost.remove(this.attachmentVisual.root);
      } else {
        this.parts.bodyGroup.remove(this.attachmentVisual.root);
      }
      disposeUnsharedGeometries(this.attachmentVisual.root);
      this.attachmentVisual = null;
    }
    this.attachmentId = null;
    this.attachmentLowered = false;
    this.attachmentLift = 1;
    return prev;
  }

  public toggleAttachmentLowered(): boolean {
    if (!this.attachmentId || this.attachmentId === 'trailer') return false;
    this.attachmentLowered = !this.attachmentLowered;
    return this.attachmentLowered;
  }

  public syncCargoVisuals(): void {
    // Built-in cargo bed crates (pickup, farm_truck, horse_cart)
    if (this.parts.bedCargoMeshes.length > 0) {
      let filled = 0;
      for (const s of this.cargo.slots) if (s) filled++;
      const showCount = Math.min(
        this.parts.bedCargoMeshes.length,
        Math.ceil((filled / Math.max(1, this.cargo.length)) * this.parts.bedCargoMeshes.length)
      );
      for (let i = 0; i < this.parts.bedCargoMeshes.length; i++) {
        this.parts.bedCargoMeshes[i].visible = i < showCount;
      }
    }
    // Trailer cargo crates
    if (this.attachmentId === 'trailer' && this.attachmentVisual) {
      let filled = 0;
      for (const s of this.trailerCargo.slots) if (s) filled++;
      const meshes = this.attachmentVisual.cargoMeshes;
      const showCount = Math.min(
        meshes.length,
        Math.ceil((filled / Math.max(1, this.trailerCargo.length)) * meshes.length)
      );
      for (let i = 0; i < meshes.length; i++) {
        meshes[i].visible = i < showCount;
      }
    }
  }

  public step(
    dt: number,
    controls: VehicleControlInput,
    colliders: readonly Collider[],
    playableRadius: number,
    effectiveHeadlightsOn: boolean,
    gateOpen = false
  ): VehicleStepResult {
    if(!this.spec.isHorseDrawn)this.condition=Math.max(0,this.condition-Math.abs(this.speed)*dt/100);
    const performanceFactor=1-.2*(1-this.condition/100);
    const res = stepVehicleKinematics(
      this.kinematics,
      this.condition===100&&!this.roadWheels?this.spec:{...this.spec,
        acceleration:this.spec.acceleration*performanceFactor,braking:this.spec.braking*(this.roadWheels?1.18:1)},
      controls,
      dt,
      colliders,
      playableRadius,
      gateOpen
    );

    // Update attachment lift/lower animation or trailer articulated hinge
    if (this.attachmentId && this.attachmentVisual) {
      if (this.attachmentId === 'trailer') {
        stepTrailerHinge(
          this.kinematics.x,
          this.kinematics.z,
          this.kinematics.yaw,
          this.spec.hitchOffsetZ,
          2.15,
          this.trailerState,
          dt
        );
        this.attachmentVisual.root.position.set(
          this.trailerState.x,
          getTerrainHeight(this.trailerState.x, this.trailerState.z),
          this.trailerState.z
        );
        this.attachmentVisual.root.rotation.y = this.trailerState.yaw;
        for (const w of this.attachmentVisual.wheels) {
          w.rotation.x = this.trailerState.wheelSpin;
        }
      } else {
        const targetLift = this.attachmentLowered ? 0 : 1;
        this.attachmentLift = dampScalar(this.attachmentLift, targetLift, 9.5, dt);
        this.attachmentVisual.liftPivot.rotation.x = this.attachmentLift * 0.42;
        this.attachmentVisual.liftPivot.position.y = this.attachmentLift * 0.32;
        for (const w of this.attachmentVisual.wheels) {
          w.rotation.x = this.kinematics.wheelSpinRear;
        }
      }
    }

    // Horse walk animation synchronized to real ground distance
    if (this.spec.isHorseDrawn && this.parts.horseLegs.length === 4) {
      const moveWeight = Math.min(1, Math.abs(this.kinematics.speed) / 2.2);
      if (res.distanceMoved > 0.0001) {
        this.horsePhase += (res.distanceMoved / 2.4) * Math.PI * 2;
        this.hoofStepAccum += res.distanceMoved;
      }
      const s = Math.sin(this.horsePhase) * 0.62 * moveWeight;
      this.parts.horseLegs[0].rotation.x = s;
      this.parts.horseLegs[3].rotation.x = s;
      this.parts.horseLegs[1].rotation.x = -s;
      this.parts.horseLegs[2].rotation.x = -s;
      if (this.parts.horseHead) {
        this.parts.horseHead.rotation.x = Math.sin(this.horsePhase * 2) * 0.1 * moveWeight;
      }
    }

    // Combine harvester cutting reel / Forestry harvester circular saw spins while driving
    if (this.parts.combineReel) {
      const reelSpeed = Math.abs(this.kinematics.speed) > 0.2 ? 6.5 : 0.9;
      if (this.spec.id === 'tree_cutter_machine') {
        this.parts.combineReel.rotation.y += dt * reelSpeed * 1.4;
      } else {
        this.parts.combineReel.rotation.x += dt * reelSpeed;
      }
    }

    // Fluttering farm pennant flag on roof/rollbar
    if (this.parts.pennantPivot) {
      this.exhaustAccum += dt;
      const flutterFreq = 3.5 + Math.abs(this.kinematics.speed) * 1.4;
      this.parts.pennantPivot.rotation.y = Math.sin(this.exhaustAccum * flutterFreq) * 0.28;
    }

    // Headlight emissive glow state (storybook MeshToonMaterial)
    for (const lens of this.parts.headlightLenses) {
      const mat = lens.material as THREE.MeshToonMaterial;
      mat.emissiveIntensity = effectiveHeadlightsOn ? 2.2 : 0.18;
    }

    this.syncTransform();
    return res;
  }

  public syncTransform(): void {
    this.root.position.set(
      this.kinematics.x,
      getTerrainHeight(this.kinematics.x, this.kinematics.z),
      this.kinematics.z
    );
    this.root.rotation.y = this.kinematics.yaw;

    // Body roll lean into turns & pitch rock on speed changes
    this.parts.bodyGroup.rotation.z = this.kinematics.bodyRoll;
    this.parts.bodyGroup.rotation.x = this.kinematics.bodyPitch;

    // Front wheel steering pivots & wheel spin
    for (const p of this.parts.frontSteerPivots) {
      p.rotation.y = this.kinematics.steerAngle;
    }
    for (const w of this.parts.frontSpinMeshes) {
      w.rotation.x = this.kinematics.wheelSpinFront;
    }
    for (const w of this.parts.rearSpinMeshes) {
      w.rotation.x = this.kinematics.wheelSpinRear;
    }
    if (this.parts.steeringWheel) {
      this.parts.steeringWheel.rotation.y = this.kinematics.steerAngle * 2.1;
    }
  }

  public serialize(): SerializedVehicleData {
    return {
      instanceId: this.instanceId,
      vehicleId: this.spec.id,
      x: Number(this.kinematics.x.toFixed(3)),
      z: Number(this.kinematics.z.toFixed(3)),
      yaw: Number(this.kinematics.yaw.toFixed(4)),
      fuel: Number(this.kinematics.fuel.toFixed(2)),
      headlightsOn: this.headlightsOn,
      attachmentId: this.attachmentId,
      attachmentLowered: this.attachmentLowered,
      sprayerWater: Number(this.sprayerWater.toFixed(1)),
      condition:this.condition,roadWheels:this.roadWheels,
      combineTank: { ...this.combineTank },
      cargoSlots: this.cargo.cloneSlots(),
      trailerCargoSlots: this.trailerCargo.cloneSlots(),
    };
  }

  public dispose(): void {
    this.detachImplement();
    for (const lens of this.parts.headlightLenses) {
      (lens.material as THREE.Material).dispose();
    }
    disposeUnsharedGeometries(this.root);
  }
}

// ============================================================================
// POOLED TIRE TRACK DECALS (Zero-GC InstancedMesh)
// ============================================================================

interface TrackDecalSlot {
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  width: number;
  age: number;
  life: number;
}

export class TireTrackPool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly capacity: number;
  private readonly slots: TrackDecalSlot[] = [];
  private cursor = 0;
  private readonly dummy = new THREE.Object3D();

  constructor(mats: MaterialLibrary, capacity = 160) {
    this.capacity = capacity;
    const geo = mats.geo.custom('tire-track-quad', () => {
      const g = new THREE.PlaneGeometry(1, 0.72);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3b2514,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    mats.disposables.push(mat);

    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;

    for (let i = 0; i < capacity; i++) {
      this.slots.push({ active: false, x: 0, z: 0, yaw: 0, width: 0.4, age: 0, life: 12 });
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public stamp(x: number, z: number, yaw: number, width = 0.44): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.yaw = yaw;
    slot.width = width;
    slot.age = 0;
    slot.life = 14;
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const fade = Math.max(0.05, 1 - s.age / s.life);
      this.dummy.position.set(s.x, 0.046, s.z);
      this.dummy.rotation.set(0, s.yaw, 0);
      this.dummy.scale.set(s.width, 1, 0.9 * fade);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i++) {
      this.slots[i].active = false;
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.dispose();
  }
}

// ============================================================================
// VEHICLE MANAGER (Fleet, Shared Dynamic SpotLights & Tire Tracks)
// ============================================================================

export class VehicleManager {
  public readonly group = new THREE.Group();
  public readonly vehicles: Vehicle[] = [];
  public readonly tracks: TireTrackPool;

  private readonly trailersGroup = new THREE.Group();
  private readonly mats: MaterialLibrary;
  private readonly headlights: [THREE.SpotLight, THREE.SpotLight];
  private readonly scratchVec = new THREE.Vector3();
  private readonly scratchTarget = new THREE.Vector3();
  private idCounter = 0;

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.group.name = 'ranch-vehicles';
    this.trailersGroup.name = 'ranch-trailers';
    this.tracks = new TireTrackPool(mats, 160);
    this.group.add(this.trailersGroup, this.tracks.mesh);

    // Performance budget: ONLY 2 unshadowed SpotLights total, attached dynamically to the active driven vehicle
    const makeBeam = () => {
      const spot = new THREE.SpotLight(0xfff1c4, 0, 24, 0.54, 0.58, 1.3);
      spot.castShadow = false;
      spot.visible = false;
      this.group.add(spot);
      this.group.add(spot.target);
      return spot;
    };
    this.headlights = [makeBeam(), makeBeam()];
  }

  public spawnVehicle(
    vehicleId: VehicleId,
    x: number,
    z: number,
    yaw = 0,
    forcedInstanceId?: string
  ): Vehicle {
    this.idCounter += 1;
    const id = forcedInstanceId ?? `veh-${vehicleId}-${this.idCounter}`;
    const v = new Vehicle(id, vehicleId, x, z, yaw, this.mats, this.trailersGroup);
    this.group.add(v.root);
    this.vehicles.push(v);
    return v;
  }

  public removeVehicle(vehicle: Vehicle): boolean {
    const idx = this.vehicles.indexOf(vehicle);
    if (idx === -1) return false;
    this.group.remove(vehicle.root);
    vehicle.dispose();
    this.vehicles.splice(idx, 1);
    return true;
  }

  public clearAll(): void {
    while (this.vehicles.length > 0) {
      this.removeVehicle(this.vehicles[this.vehicles.length - 1]);
    }
    this.tracks.clear();
    this.disableHeadlights();
  }

  public findNearestVehicle(px: number, pz: number, maxRange = 3.2): Vehicle | null {
    let best: Vehicle | null = null;
    let bestDist = maxRange;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - px, v.z - pz) - v.spec.collisionRadius * 0.45;
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  public findNearestTrailer(px: number, pz: number, maxRange = 3.1): Vehicle | null {
    let best: Vehicle | null = null;
    let bestDist = maxRange;
    for (const v of this.vehicles) {
      if (v.attachmentId !== 'trailer') continue;
      const d = Math.hypot(v.trailerState.x - px, v.trailerState.z - pz);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  public updateActiveHeadlights(activeVehicle: Vehicle | null, isNight: boolean): void {
    if (!activeVehicle) {
      this.disableHeadlights();
      return;
    }
    const lit = activeVehicle.headlightsOn || isNight;
    if (!lit) {
      this.disableHeadlights();
      return;
    }
    const intensity = isNight ? 18 : 7;
    for (let i = 0; i < 2; i++) {
      const pos = activeVehicle.spec.headlightPositions[i];
      activeVehicle.localToWorld(pos.x, pos.y, pos.z + 0.12, this.scratchVec);
      activeVehicle.localToWorld(pos.x * 1.15, 0.1, pos.z + 11.5, this.scratchTarget);
      const spot = this.headlights[i];
      spot.position.copy(this.scratchVec);
      spot.target.position.copy(this.scratchTarget);
      spot.intensity = intensity;
      spot.visible = true;
    }
  }

  public disableHeadlights(): void {
    for (const spot of this.headlights) {
      spot.visible = false;
      spot.intensity = 0;
    }
  }

  public serializeAll(): SerializedVehicleData[] {
    return this.vehicles.map((v) => v.serialize());
  }

  public loadAll(saved: readonly SerializedVehicleData[]): void {
    this.clearAll();
    for (const s of saved) {
      if (!VEHICLES[s.vehicleId]) continue;
      const v = this.spawnVehicle(s.vehicleId, s.x, s.z, s.yaw, s.instanceId);
      v.kinematics.fuel = Math.max(0, Math.min(v.spec.fuelTankSize, s.fuel));
      v.headlightsOn = Boolean(s.headlightsOn);
      v.sprayerWater = Math.max(0, Math.min(ATTACHMENTS.sprayer.tankCapacity, s.sprayerWater ?? 200));
      v.condition=Math.max(0,Math.min(100,s.condition??100));
      if(s.roadWheels)v.fitRoadWheels();
      v.combineTank = s.combineTank ? { ...s.combineTank } : {};
      if (Array.isArray(s.cargoSlots)) v.cargo.loadSlots(s.cargoSlots);
      if (Array.isArray(s.trailerCargoSlots)) v.trailerCargo.loadSlots(s.trailerCargoSlots);
      if (s.attachmentId && ATTACHMENTS[s.attachmentId]) {
        v.attachImplement(s.attachmentId);
        v.attachmentLowered = Boolean(s.attachmentLowered);
        v.attachmentLift = v.attachmentLowered ? 0 : 1;
      }
      v.syncCargoVisuals();
      v.syncTransform();
    }
  }

  public dispose(): void {
    this.clearAll();
    this.tracks.dispose();
  }
}

import {road,blocked} from './regions';
import type { Collider, ItemId } from './config';
import { dampAngle, dampScalar, moveWithSliding, resolveCircleVsBox, resolveCircleVsCircle } from './physics';
import { clampToOrganicRanch } from './terrain';

export type VehicleId =
  | 'small_tractor'
  | 'large_tractor'
  | 'pickup'
  | 'farm_truck'
  | 'combine_harvester'
  | 'quad_bike'
  | 'horse_cart'
  | 'tree_cutter_machine';

export type AttachmentId = 'plow' | 'seeder' | 'sprayer' | 'trailer';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  shortDesc: string;
  maxSpeed: number; // m/s forward
  reverseSpeed: number; // m/s backward (positive scalar)
  acceleration: number; // m/s^2
  braking: number; // m/s^2
  coastDrag: number; // m/s^2 natural slowdown
  turnRate: number; // rad/s base yaw rate
  turnRadius: number; // nominal turning radius (m)
  mass: number; // kg-ish arcade weight affecting lean/impact
  fuelTankSize: number; // liters (0 = horse drawn, no fuel)
  fuelUseRate: number; // liters/second at full throttle
  allowsBoost: boolean;
  boostMultiplier: number;
  boostFuelMultiplier: number;
  isHorseDrawn: boolean;
  openCab: boolean;
  seatOffset: Vec3Tuple;
  exitOffset: Vec3Tuple;
  collisionRadius: number;
  halfW: number;
  halfD: number;
  wheelRadiusFront: number;
  wheelRadiusRear: number;
  headlightPositions: [Vec3Tuple, Vec3Tuple];
  exhaustPosition: Vec3Tuple | null;
  attachmentSlot: 'none' | 'rear' | 'both';
  hitchOffsetZ: number; // local Z of rear hitch point
  cargoSlots: number; // built-in bed cargo capacity (pickup, farm_truck, horse_cart)
  combineTankCapacity: number; // >0 for combine harvester
  price: number;
  sellRefundRatio: number;
  unlockLevel: number;
  engineBasePitch: number;
}

export interface AttachmentSpec {
  id: AttachmentId;
  itemId: ItemId;
  name: string;
  description: string;
  price: number;
  unlockLevel: number;
  workWidth: number;
  workOffsetZ: number; // local Z behind tractor where work applies
  tankCapacity: number; // water capacity for sprayer
  cargoSlots: number; // cargo slots for trailer
}

export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  horse_cart: {
    id: 'horse_cart',
    name: 'Horse & Wagon',
    shortDesc: 'Zero fuel needed. Early low-cost wooden wagon with 8 cargo slots.',
    maxSpeed: 7.4,
    reverseSpeed: 2.8,
    acceleration: 6.2,
    braking: 10.5,
    coastDrag: 3.4,
    turnRate: 1.55,
    turnRadius: 4.8,
    mass: 650,
    fuelTankSize: 0,
    fuelUseRate: 0,
    allowsBoost: false,
    boostMultiplier: 1.0,
    boostFuelMultiplier: 1.0,
    isHorseDrawn: true,
    openCab: true,
    seatOffset: { x: 0, y: 1.18, z: -0.22 },
    exitOffset: { x: -1.85, y: 0, z: -0.25 },
    collisionRadius: 1.55,
    halfW: 1.0,
    halfD: 2.35,
    wheelRadiusFront: 0.54,
    wheelRadiusRear: 0.62,
    headlightPositions: [
      { x: -0.68, y: 1.32, z: 0.28 },
      { x: 0.68, y: 1.32, z: 0.28 },
    ],
    exhaustPosition: null,
    attachmentSlot: 'none',
    hitchOffsetZ: -2.0,
    cargoSlots: 8,
    combineTankCapacity: 0,
    price: 350,
    sellRefundRatio: 0.65,
    unlockLevel: 1,
    engineBasePitch: 0,
  },
  small_tractor: {
    id: 'small_tractor',
    name: 'Small Farm Tractor',
    shortDesc: 'Reliable open-cab green tractor. Pulls plow, seeder, sprayer, or trailer.',
    maxSpeed: 10.6,
    reverseSpeed: 4.5,
    acceleration: 8.4,
    braking: 13.5,
    coastDrag: 3.6,
    turnRate: 2.05,
    turnRadius: 3.9,
    mass: 1450,
    fuelTankSize: 60,
    fuelUseRate: 0.48,
    allowsBoost: false,
    boostMultiplier: 1.0,
    boostFuelMultiplier: 1.0,
    isHorseDrawn: false,
    openCab: true,
    seatOffset: { x: 0, y: 1.16, z: -0.62 },
    exitOffset: { x: -1.9, y: 0, z: -0.55 },
    collisionRadius: 1.45,
    halfW: 1.15,
    halfD: 1.85,
    wheelRadiusFront: 0.44,
    wheelRadiusRear: 0.74,
    headlightPositions: [
      { x: -0.46, y: 1.24, z: 1.56 },
      { x: 0.46, y: 1.24, z: 1.56 },
    ],
    exhaustPosition: { x: 0.68, y: 2.45, z: 0.92 },
    attachmentSlot: 'both',
    hitchOffsetZ: -1.78,
    cargoSlots: 0,
    combineTankCapacity: 0,
    price: 650,
    sellRefundRatio: 0.65,
    unlockLevel: 2,
    engineBasePitch: 64,
  },
  quad_bike: {
    id: 'quad_bike',
    name: 'Ranch Quad Bike',
    shortDesc: 'Light, nimble ATV with Shift turbo boost for fast trips around the island.',
    maxSpeed: 16.5,
    reverseSpeed: 5.5,
    acceleration: 14.5,
    braking: 19.0,
    coastDrag: 4.2,
    turnRate: 2.65,
    turnRadius: 2.8,
    mass: 360,
    fuelTankSize: 32,
    fuelUseRate: 0.42,
    allowsBoost: true,
    boostMultiplier: 1.32,
    boostFuelMultiplier: 2.4,
    isHorseDrawn: false,
    openCab: true,
    seatOffset: { x: 0, y: 0.88, z: -0.18 },
    exitOffset: { x: -1.35, y: 0, z: -0.1 },
    collisionRadius: 0.95,
    halfW: 0.72,
    halfD: 1.1,
    wheelRadiusFront: 0.34,
    wheelRadiusRear: 0.36,
    headlightPositions: [
      { x: -0.34, y: 0.86, z: 0.98 },
      { x: 0.34, y: 0.86, z: 0.98 },
    ],
    exhaustPosition: { x: 0.3, y: 0.56, z: -1.02 },
    attachmentSlot: 'none',
    hitchOffsetZ: -1.05,
    cargoSlots: 0,
    combineTankCapacity: 0,
    price: 750,
    sellRefundRatio: 0.65,
    unlockLevel: 2,
    engineBasePitch: 108,
  },
  pickup: {
    id: 'pickup',
    name: 'Pickup Truck',
    shortDesc: 'Quick ranch pickup with Boost and a 10-slot open bed for crop runs.',
    maxSpeed: 15.2,
    reverseSpeed: 5.8,
    acceleration: 11.8,
    braking: 17.5,
    coastDrag: 3.2,
    turnRate: 2.15,
    turnRadius: 4.4,
    mass: 1650,
    fuelTankSize: 75,
    fuelUseRate: 0.62,
    allowsBoost: true,
    boostMultiplier: 1.25,
    boostFuelMultiplier: 2.2,
    isHorseDrawn: false,
    openCab: false,
    seatOffset: { x: -0.36, y: 1.12, z: 0.14 },
    exitOffset: { x: -1.95, y: 0, z: 0.15 },
    collisionRadius: 1.55,
    halfW: 1.05,
    halfD: 2.08,
    wheelRadiusFront: 0.48,
    wheelRadiusRear: 0.48,
    headlightPositions: [
      { x: -0.62, y: 0.96, z: 2.0 },
      { x: 0.62, y: 0.96, z: 2.0 },
    ],
    exhaustPosition: { x: -0.58, y: 0.42, z: -2.05 },
    attachmentSlot: 'none',
    hitchOffsetZ: -2.05,
    cargoSlots: 10,
    combineTankCapacity: 0,
    price: 1850,
    sellRefundRatio: 0.65,
    unlockLevel: 3,
    engineBasePitch: 82,
  },
  large_tractor: {
    id: 'large_tractor',
    name: 'Large Red Tractor',
    shortDesc: 'Heavy enclosed-cab workhorse with stronger torque and dual hitch points.',
    maxSpeed: 13.0,
    reverseSpeed: 5.2,
    acceleration: 10.2,
    braking: 15.0,
    coastDrag: 3.8,
    turnRate: 1.9,
    turnRadius: 4.5,
    mass: 2600,
    fuelTankSize: 95,
    fuelUseRate: 0.66,
    allowsBoost: true,
    boostMultiplier: 1.18,
    boostFuelMultiplier: 1.9,
    isHorseDrawn: false,
    openCab: false,
    seatOffset: { x: 0, y: 1.55, z: -0.62 },
    exitOffset: { x: -2.15, y: 0, z: -0.55 },
    collisionRadius: 1.72,
    halfW: 1.38,
    halfD: 2.2,
    wheelRadiusFront: 0.56,
    wheelRadiusRear: 0.92,
    headlightPositions: [
      { x: -0.58, y: 1.48, z: 2.05 },
      { x: 0.58, y: 1.48, z: 2.05 },
    ],
    exhaustPosition: { x: 0.84, y: 3.15, z: 1.05 },
    attachmentSlot: 'both',
    hitchOffsetZ: -2.18,
    cargoSlots: 0,
    combineTankCapacity: 0,
    price: 3200,
    sellRefundRatio: 0.65,
    unlockLevel: 4,
    engineBasePitch: 52,
  },
  farm_truck: {
    id: 'farm_truck',
    name: 'Farm Flatbed Truck',
    shortDesc: 'Heavy hauler with an 18-slot staked flatbed built for big market runs.',
    maxSpeed: 13.6,
    reverseSpeed: 4.8,
    acceleration: 8.6,
    braking: 14.5,
    coastDrag: 3.0,
    turnRate: 1.65,
    turnRadius: 5.4,
    mass: 3100,
    fuelTankSize: 110,
    fuelUseRate: 0.78,
    allowsBoost: false,
    boostMultiplier: 1.0,
    boostFuelMultiplier: 1.0,
    isHorseDrawn: false,
    openCab: false,
    seatOffset: { x: -0.42, y: 1.48, z: 1.42 },
    exitOffset: { x: -2.15, y: 0, z: 1.4 },
    collisionRadius: 1.85,
    halfW: 1.22,
    halfD: 2.65,
    wheelRadiusFront: 0.56,
    wheelRadiusRear: 0.56,
    headlightPositions: [
      { x: -0.72, y: 1.12, z: 2.48 },
      { x: 0.72, y: 1.12, z: 2.48 },
    ],
    exhaustPosition: { x: 0.98, y: 2.68, z: 0.68 },
    attachmentSlot: 'none',
    hitchOffsetZ: -2.6,
    cargoSlots: 18,
    combineTankCapacity: 0,
    price: 4800,
    sellRefundRatio: 0.65,
    unlockLevel: 4,
    engineBasePitch: 58,
  },
  combine_harvester: {
    id: 'combine_harvester',
    name: 'Combine Harvester',
    shortDesc: 'Wide yellow cutter header automatically harvests ripe crops into a 24-crop grain tank.',
    maxSpeed: 8.6,
    reverseSpeed: 3.6,
    acceleration: 6.4,
    braking: 12.5,
    coastDrag: 4.0,
    turnRate: 1.45,
    turnRadius: 5.8,
    mass: 4600,
    fuelTankSize: 140,
    fuelUseRate: 0.92,
    allowsBoost: false,
    boostMultiplier: 1.0,
    boostFuelMultiplier: 1.0,
    isHorseDrawn: false,
    openCab: false,
    seatOffset: { x: 0, y: 2.28, z: 0.95 },
    exitOffset: { x: -2.65, y: 0, z: 0.8 },
    collisionRadius: 2.15,
    halfW: 1.85,
    halfD: 2.8,
    wheelRadiusFront: 0.84,
    wheelRadiusRear: 0.56,
    headlightPositions: [
      { x: -0.78, y: 2.45, z: 1.72 },
      { x: 0.78, y: 2.45, z: 1.72 },
    ],
    exhaustPosition: { x: 1.12, y: 3.35, z: -1.1 },
    attachmentSlot: 'none',
    hitchOffsetZ: -2.6,
    cargoSlots: 0,
    combineTankCapacity: 24,
    price: 12500,
    sellRefundRatio: 0.65,
    unlockLevel: 5,
    engineBasePitch: 46,
  },
  tree_cutter_machine: {
    id: 'tree_cutter_machine',
    name: 'Forestry Tree Harvester',
    shortDesc: 'Heavy articulated timber harvester with front hydraulic saw that fells trees as you drive.',
    maxSpeed: 8.2,
    reverseSpeed: 3.8,
    acceleration: 6.8,
    braking: 13.0,
    coastDrag: 4.2,
    turnRate: 1.55,
    turnRadius: 5.2,
    mass: 4200,
    fuelTankSize: 130,
    fuelUseRate: 0.88,
    allowsBoost: false,
    boostMultiplier: 1.0,
    boostFuelMultiplier: 1.0,
    isHorseDrawn: false,
    openCab: false,
    seatOffset: { x: 0, y: 2.05, z: 0.35 },
    exitOffset: { x: -2.4, y: 0, z: 0.2 },
    collisionRadius: 1.95,
    halfW: 1.55,
    halfD: 2.55,
    wheelRadiusFront: 0.78,
    wheelRadiusRear: 0.78,
    headlightPositions: [
      { x: -0.68, y: 2.38, z: 1.28 },
      { x: 0.68, y: 2.38, z: 1.28 },
    ],
    exhaustPosition: { x: 0.92, y: 2.95, z: -1.15 },
    attachmentSlot: 'none',
    hitchOffsetZ: -2.4,
    cargoSlots: 12,
    combineTankCapacity: 0,
    price: 8900,
    sellRefundRatio: 0.65,
    unlockLevel: 4,
    engineBasePitch: 48,
  },
};

export const VEHICLE_IDS: readonly VehicleId[] = [
  'horse_cart',
  'small_tractor',
  'quad_bike',
  'pickup',
  'large_tractor',
  'farm_truck',
  'combine_harvester',
  'tree_cutter_machine',
];

export const ATTACHMENTS: Record<AttachmentId, AttachmentSpec> = {
  plow: {
    id: 'plow',
    itemId: 'attachment_plow',
    name: 'Tractor Plow',
    description: 'Lowers behind a tractor to rapidly plow grass plots as you drive.',
    price: 220,
    unlockLevel: 2,
    workWidth: 2.4,
    workOffsetZ: -2.55,
    tankCapacity: 0,
    cargoSlots: 0,
  },
  seeder: {
    id: 'seeder',
    itemId: 'attachment_seeder',
    name: 'Seed Drill',
    description: 'Plants your selected seed type into every plowed plot you pass over.',
    price: 280,
    unlockLevel: 2,
    workWidth: 2.4,
    workOffsetZ: -2.5,
    tankCapacity: 0,
    cargoSlots: 0,
  },
  sprayer: {
    id: 'sprayer',
    itemId: 'attachment_sprayer',
    name: 'Water Sprayer Tank',
    description: 'Wide spray booms water plots on the move. Refill at the well or pond.',
    price: 320,
    unlockLevel: 2,
    workWidth: 3.6,
    workOffsetZ: -2.4,
    tankCapacity: 200,
    cargoSlots: 0,
  },
  trailer: {
    id: 'trailer',
    itemId: 'attachment_trailer',
    name: 'Farm Trailer',
    description: 'Hinged 2-wheel trailer with 12 cargo slots. Left-click trailer to load/unload.',
    price: 360,
    unlockLevel: 2,
    workWidth: 0,
    workOffsetZ: -3.6,
    tankCapacity: 0,
    cargoSlots: 12,
  },
};

export const ATTACHMENT_IDS: readonly AttachmentId[] = ['plow', 'seeder', 'sprayer', 'trailer'];

export function getAttachmentIdFromItem(itemId: ItemId): AttachmentId | null {
  if (itemId === 'attachment_plow') return 'plow';
  if (itemId === 'attachment_seeder') return 'seeder';
  if (itemId === 'attachment_sprayer') return 'sprayer';
  if (itemId === 'attachment_trailer') return 'trailer';
  return null;
}

export interface VehicleKinematicsState {
  x: number;
  z: number;
  yaw: number;
  speed: number; // signed forward speed (m/s)
  steerAngle: number; // smoothed front wheel steer angle (-maxSteer..maxSteer)
  fuel: number; // current liters
  wheelSpinFront: number;
  wheelSpinRear: number;
  bodyRoll: number; // lean into turns (radians)
  bodyPitch: number; // rock on accel/brake (radians)
  sputterTimer: number;
  boosting: boolean;
}

export interface VehicleControlInput {
  throttle: number; // -1..1 (+ forward, - brake/reverse)
  steer: number; // -1..1 (- left, + right)
  handbrake: boolean;
  boost: boolean;
}

export interface VehicleStepResult {
  distanceMoved: number;
  collided: boolean;
  outOfFuelSputter: boolean;
  throttleIntensity: number; // 0..1 for exhaust/engine audio
}

export interface TrailerHingeState {
  x: number;
  z: number;
  yaw: number;
  wheelSpin: number;
}

const _moveOut = { x: 0, z: 0 };
const _checkOut = { x: 0, z: 0 };

/**
 * Pure arcade vehicle kinematics & sliding collision step.
 * - Uses single clamped dt and frame-rate independent damping.
 * - Steering only turns the vehicle while moving, shrinks turn rate at high speed, and flips in reverse.
 * - Slides cleanly along world colliders and land barrier instead of stopping dead or bouncing.
 */
export function stepVehicleKinematics(
  state: VehicleKinematicsState,
  spec: VehicleSpec,
  controls: VehicleControlInput,
  dt: number,
  colliders: readonly Collider[],
  playableRadius: number,
  gateOpen = false
): VehicleStepResult {
  const maxSteer = 0.56;
  const clampedThrottle = Math.max(-1, Math.min(1, controls.throttle));
  const clampedSteer = Math.max(-1, Math.min(1, controls.steer));

  // Smooth steering angle so front wheels turn gradually and softly self-center
  const targetSteer = -clampedSteer * maxSteer; // Three.js +Y yaw turns left, so right steer is negative yaw
  state.steerAngle = dampScalar(state.steerAngle, targetSteer, clampedSteer !== 0 ? 9.5 : 8.0, dt);

  const hasFuel = spec.isHorseDrawn || spec.fuelTankSize <= 0 || state.fuel > 0.01;
  let outOfFuelSputter = false;

  const isBoosting =
    hasFuel &&
    controls.boost &&
    spec.allowsBoost &&
    clampedThrottle > 0.15 &&
    !controls.handbrake;
  state.boosting = isBoosting;

  const prevSpeed = state.speed;
  const effectiveMaxSpeed = spec.maxSpeed * (isBoosting ? spec.boostMultiplier : 1);
  const effectiveAccel = spec.acceleration * (isBoosting ? 1.35 : 1);

  if (controls.handbrake) {
    const decel = spec.braking * 1.35 * dt;
    if (Math.abs(state.speed) <= decel) {
      state.speed = 0;
    } else {
      state.speed -= Math.sign(state.speed) * decel;
    }
  } else if (!hasFuel) {
    if (Math.abs(clampedThrottle) > 0.15) {
      state.sputterTimer += dt;
      if (state.sputterTimer > 0.45) {
        state.sputterTimer = 0;
        outOfFuelSputter = true;
      }
    }
    const drag = spec.coastDrag * 1.4 * dt;
    if (Math.abs(state.speed) <= drag) state.speed = 0;
    else state.speed -= Math.sign(state.speed) * drag;
  } else if (clampedThrottle > 0.03) {
    if (state.speed < -0.15) {
      // Braking from reverse
      state.speed = Math.min(0, state.speed + spec.braking * clampedThrottle * dt);
    } else {
      state.speed = Math.min(effectiveMaxSpeed, state.speed + effectiveAccel * clampedThrottle * dt);
    }
  } else if (clampedThrottle < -0.03) {
    const revInput = -clampedThrottle;
    if (state.speed > 0.15) {
      // Braking from forward
      state.speed = Math.max(0, state.speed - spec.braking * revInput * dt);
    } else {
      state.speed = Math.max(-spec.reverseSpeed, state.speed - spec.acceleration * 0.72 * revInput * dt);
    }
  } else {
    // Natural coasting slowdown
    const drag = spec.coastDrag * dt;
    if (Math.abs(state.speed) <= drag) state.speed = 0;
    else state.speed -= Math.sign(state.speed) * drag;
  }

  // Fuel drain scaled by throttle + idle trickle when driving
  let throttleIntensity = 0;
  if (hasFuel && !spec.isHorseDrawn && spec.fuelTankSize > 0) {
    throttleIntensity = Math.abs(clampedThrottle);
    const boostMult = isBoosting ? spec.boostFuelMultiplier : 1;
    const burnFactor = 0.08 + throttleIntensity * 0.92;
    // Reduced rolling resistance along the surfaced highway.
    const resistance = state.z >= 98 && state.z < 350 && Math.abs(state.x-road(state.z)) < 6 ? 0.7 : 1;
    state.fuel = Math.max(0, state.fuel - spec.fuelUseRate * burnFactor * boostMult * dt * resistance);
  } else if (spec.isHorseDrawn) {
    throttleIntensity = Math.min(1, Math.abs(state.speed) / Math.max(1, spec.maxSpeed));
  }

  // Steering turns the vehicle ONLY while moving; turn rate shrinks smoothly at high speed & flips in reverse
  const absSpeed = Math.abs(state.speed);
  if (absSpeed > 0.08 && Math.abs(state.steerAngle) > 0.002) {
    const moveFactor = Math.min(1, absSpeed / 2.2);
    const highSpeedDamp = 1 / (1 + absSpeed * 0.075);
    const radiusScale = 4.2 / Math.max(2.2, spec.turnRadius);
    const reverseSign = state.speed >= 0 ? 1 : -1;
    const yawRate =
      (state.steerAngle / maxSteer) *
      spec.turnRate *
      Math.min(1.25, radiusScale) *
      moveFactor *
      highSpeedDamp *
      reverseSign;
    state.yaw += yawRate * dt;
  }

  // Move forward along local +Z heading (sin(yaw), cos(yaw)) with single-pass sliding collision
  const fwdX = Math.sin(state.yaw);
  const fwdZ = Math.cos(state.yaw);
  const desiredDx = fwdX * state.speed * dt;
  const desiredDz = fwdZ * state.speed * dt;

  const prevX = state.x;
  const prevZ = state.z;
  let collided = false;
  let distanceMoved = 0;

  if (Math.abs(desiredDx) > 1e-6 || Math.abs(desiredDz) > 1e-6) {
    collided = moveWithSliding(
      prevX,
      prevZ,
      desiredDx,
      desiredDz,
      spec.collisionRadius,
      colliders,
      playableRadius,
      _moveOut,
      0.02,
      gateOpen
    );
    const actualDx = _moveOut.x - prevX;
    const actualDz = _moveOut.z - prevZ;
    state.x = _moveOut.x;
    state.z = _moveOut.z;
    distanceMoved = Math.hypot(actualDx, actualDz);

    // Project resolved displacement back onto vehicle heading so hits smoothly bleed speed
    if (collided && dt > 0) {
      const projectedSpeed = (actualDx * fwdX + actualDz * fwdZ) / dt;
      state.speed = projectedSpeed * 0.82;
    }
  }

  // Wheel spin matches real ground distance traveled (signed by direction)
  const signedDist = distanceMoved * (state.speed >= 0 ? 1 : -1);
  state.wheelSpinFront += signedDist / Math.max(0.2, spec.wheelRadiusFront);
  state.wheelSpinRear += signedDist / Math.max(0.2, spec.wheelRadiusRear);

  // Body lean into turns & pitch rock over acceleration/braking
  const speedRatio = Math.min(1, absSpeed / Math.max(1, spec.maxSpeed));
  const massRollScale = Math.min(1.3, 1200 / Math.max(500, spec.mass));
  const targetRoll = (state.steerAngle / maxSteer) * speedRatio * 0.085 * massRollScale * (state.speed >= 0 ? 1 : -1);
  const accelRate = dt > 0 ? (state.speed - prevSpeed) / dt : 0;
  const targetPitch = Math.max(-0.07, Math.min(0.07, -accelRate * 0.0042));

  state.bodyRoll = dampScalar(state.bodyRoll, targetRoll, 9.0, dt);
  state.bodyPitch = dampScalar(state.bodyPitch, targetPitch, 10.0, dt);

  return {
    distanceMoved,
    collided,
    outOfFuelSputter,
    throttleIntensity,
  };
}

/**
 * Pure articulated trailer hinge follow kinematics.
 * Keeps the trailer's drawbar locked to the tractor's rear hitch while allowing natural swing in turns.
 */
export function stepTrailerHinge(
  tractorX: number,
  tractorZ: number,
  tractorYaw: number,
  tractorHitchOffsetZ: number,
  trailerDrawbarLength: number,
  trailer: TrailerHingeState,
  dt: number
): number {
  const hitchX = tractorX + Math.sin(tractorYaw) * tractorHitchOffsetZ;
  const hitchZ = tractorZ + Math.cos(tractorYaw) * tractorHitchOffsetZ;

  const dx = hitchX - trailer.x;
  const dz = hitchZ - trailer.z;
  const dist = Math.hypot(dx, dz);

  if (dist > 0.0001) {
    let targetYaw = Math.atan2(dx, dz);
    // Clamp jackknife angle relative to tractor yaw to [-1.15, 1.15] rad
    let rel = (targetYaw - tractorYaw) % (Math.PI * 2);
    if (rel > Math.PI) rel -= Math.PI * 2;
    if (rel < -Math.PI) rel += Math.PI * 2;
    const clampedRel = Math.max(-1.15, Math.min(1.15, rel));
    targetYaw = tractorYaw + clampedRel;
    trailer.yaw = dampAngle(trailer.yaw, targetYaw, 14.0, dt);
  }

  const prevX = trailer.x;
  const prevZ = trailer.z;
  trailer.x = hitchX - Math.sin(trailer.yaw) * trailerDrawbarLength;
  trailer.z = hitchZ - Math.cos(trailer.yaw) * trailerDrawbarLength;

  const moved = Math.hypot(trailer.x - prevX, trailer.z - prevZ);
  const fwdDot = (trailer.x - prevX) * Math.sin(trailer.yaw) + (trailer.z - prevZ) * Math.cos(trailer.yaw);
  const sign = fwdDot >= 0 ? 1 : -1;
  trailer.wheelSpin += (moved * sign) / 0.42;
  return moved;
}

/**
 * Checks whether a point is clear of all colliders and inside the playable island radius.
 */
export function isSpotWalkable(
  x: number,
  z: number,
  actorRadius: number,
  colliders: readonly Collider[],
  playableRadius: number,
  gateOpen = false
): boolean {
  if (playableRadius > 2000 && blocked(x,z,actorRadius)) return false;
  if (clampToOrganicRanch(x, z, actorRadius, playableRadius, gateOpen, _checkOut, 0.08)) {
    return false;
  }
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.kind === 'circle') {
      if (resolveCircleVsCircle(x, z, actorRadius, c, _checkOut, 0.05)) return false;
    } else {
      if (resolveCircleVsBox(x, z, actorRadius, c, _checkOut, 0.05)) return false;
    }
  }
  return true;
}

/**
 * Finds the nearest unblocked exit spot beside, opposite, or behind a vehicle when getting off.
 */
export function findSafeVehicleExit(
  vx: number,
  vz: number,
  vyaw: number,
  localExit: Vec3Tuple,
  actorRadius: number,
  colliders: readonly Collider[],
  playableRadius: number,
  gateOpen = false
): { x: number; z: number } {
  const cos = Math.cos(vyaw);
  const sin = Math.sin(vyaw);
  const toWorld = (lx: number, lz: number) => ({
    x: vx + lx * cos + lz * sin,
    z: vz - lx * sin + lz * cos,
  });

  const absX = Math.max(1.5, Math.abs(localExit.x));
  const candidates: [number, number][] = [
    [localExit.x, localExit.z], // Preferred door side
    [-localExit.x, localExit.z], // Opposite side
    [localExit.x * 1.35, localExit.z], // Further door side
    [-localExit.x * 1.35, localExit.z], // Further opposite side
    [0, -absX - 1.4], // Directly behind
    [-absX, -absX - 0.8], // Rear-left
    [absX, -absX - 0.8], // Rear-right
    [0, absX + 1.4], // Front fallback
  ];

  for (const [lx, lz] of candidates) {
    const p = toWorld(lx, lz);
    if (isSpotWalkable(p.x, p.z, actorRadius, colliders, playableRadius, gateOpen)) {
      return p;
    }
  }

  // Fallback: push preferred exit cleanly out of colliders
  const fallback = toWorld(localExit.x, localExit.z);
  moveWithSliding(fallback.x, fallback.z, 0, 0, actorRadius, colliders, playableRadius, _moveOut, 0.05, gateOpen);
  return { x: _moveOut.x, z: _moveOut.z };
}

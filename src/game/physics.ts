import {blocked} from './regions';
import type { BoxCollider, CircleCollider, Collider } from './config';
import { clampToOrganicRanch } from './terrain';

export interface Vec2 {
  x: number;
  z: number;
}

/**
 * Shortest signed angular difference from angle `a` to angle `b` in [-PI, PI].
 */
export function shortestAngleDelta(a: number, b: number): number {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Frame-rate independent exponential angle damping (always takes shortest arc).
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const factor = 1 - Math.exp(-lambda * dt);
  return current + shortestAngleDelta(current, target) * factor;
}

/**
 * Frame-rate independent exponential scalar damping.
 */
export function dampScalar(current: number, target: number, lambda: number, dt: number): number {
  const factor = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * factor;
}

/**
 * Push a circle out of a static circle collider with a small skin width to prevent jitter.
 */
export function resolveCircleVsCircle(
  px: number,
  pz: number,
  pRadius: number,
  col: CircleCollider,
  out: Vec2,
  skinWidth = 0.015
): boolean {
  const dx = px - col.x;
  const dz = pz - col.z;
  const minDist = pRadius + col.radius + skinWidth;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    out.x = px;
    out.z = pz;
    return false;
  }
  const dist = Math.sqrt(distSq);
  if (dist < 0.0001) {
    out.x = col.x + minDist;
    out.z = col.z;
    return true;
  }
  const push = minDist - dist;
  out.x = px + (dx / dist) * push;
  out.z = pz + (dz / dist) * push;
  return true;
}

/**
 * Push a circle out of a static axis-aligned or Y-rotated box collider (OBB) with skin width.
 * Resolves along the minimum translation normal so the player slides cleanly without oscillation.
 */
export function resolveCircleVsBox(
  px: number,
  pz: number,
  pRadius: number,
  col: BoxCollider,
  out: Vec2,
  skinWidth = 0.015
): boolean {
  const effectiveR = pRadius + skinWidth;
  const rot = col.rotationY ?? 0;
  const cos = rot === 0 ? 1 : Math.cos(-rot);
  const sin = rot === 0 ? 0 : Math.sin(-rot);

  // Transform point into box-local space
  const relX = px - col.x;
  const relZ = pz - col.z;
  const localX = relX * cos - relZ * sin;
  const localZ = relX * sin + relZ * cos;

  // Closest point on box in local space
  const clampedX = Math.max(-col.halfW, Math.min(col.halfW, localX));
  const clampedZ = Math.max(-col.halfD, Math.min(col.halfD, localZ));

  const dx = localX - clampedX;
  const dz = localZ - clampedZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= effectiveR * effectiveR) {
    out.x = px;
    out.z = pz;
    return false;
  }

  let pushLocalX = 0;
  let pushLocalZ = 0;

  if (distSq > 0.000001) {
    const dist = Math.sqrt(distSq);
    const overlap = effectiveR - dist;
    pushLocalX = (dx / dist) * overlap;
    pushLocalZ = (dz / dist) * overlap;
  } else {
    // Circle center inside box: push out along nearest face
    const penX = col.halfW - Math.abs(localX);
    const penZ = col.halfD - Math.abs(localZ);
    if (penX < penZ) {
      pushLocalX = (localX >= 0 ? 1 : -1) * (penX + effectiveR);
    } else {
      pushLocalZ = (localZ >= 0 ? 1 : -1) * (penZ + effectiveR);
    }
  }

  // Rotate push vector back to world space
  const invCos = cos;
  const invSin = -sin;
  const pushWorldX = pushLocalX * invCos - pushLocalZ * invSin;
  const pushWorldZ = pushLocalX * invSin + pushLocalZ * invCos;

  out.x = px + pushWorldX;
  out.z = pz + pushWorldZ;
  return true;
}

/**
 * Keep a moving circle smoothly inside the current unlocked circular land boundary.
 */
export function clampToIsland(
  px: number,
  pz: number,
  pRadius: number,
  playableRadius: number,
  out: Vec2,
  skinWidth = 0.015
): boolean {
  const maxR = Math.max(1, playableRadius - pRadius - skinWidth);
  const distSq = px * px + pz * pz;
  if (distSq <= maxR * maxR) {
    out.x = px;
    out.z = pz;
    return false;
  }
  const dist = Math.sqrt(distSq);
  out.x = (px / dist) * maxR;
  out.z = (pz / dist) * maxR;
  return true;
}

const _stepOut: Vec2 = { x: 0, z: 0 };

/**
 * Resolves movement with sliding collision against all world colliders + unlocked ranch clearing.
 * Uses a tiny skin width and zero heap allocations per frame to eliminate wall jitter.
 */
export function moveWithSliding(
  startX: number,
  startZ: number,
  moveX: number,
  moveZ: number,
  actorRadius: number,
  colliders: readonly Collider[],
  playableRadius: number,
  out: Vec2,
  skinWidth = 0.015,
  gateOpen = false,
  useOrganicBoundary = true
): boolean {
  let x = startX + moveX;
  let z = startZ + moveZ;
  let hit = false;

  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.kind === 'circle') {
        if (resolveCircleVsCircle(x, z, actorRadius, c, _stepOut, skinWidth)) {
          x = _stepOut.x;
          z = _stepOut.z;
          hit = true;
        }
      } else {
        if (resolveCircleVsBox(x, z, actorRadius, c, _stepOut, skinWidth)) {
          x = _stepOut.x;
          z = _stepOut.z;
          hit = true;
        }
      }
    }
    const clamped = useOrganicBoundary
      ? clampToOrganicRanch(x, z, actorRadius, playableRadius, gateOpen, _stepOut, skinWidth)
      : clampToIsland(x, z, actorRadius, playableRadius, _stepOut, skinWidth);
    if (clamped) {
      x = _stepOut.x;
      z = _stepOut.z;
      hit = true;
    }
  }

  if(playableRadius>2000 && blocked(x,z,actorRadius)){
    if(!blocked(startX,z,actorRadius))x=startX;
    else if(!blocked(x,startZ,actorRadius))z=startZ;
    else {x=startX;z=startZ}
    hit=true;
  }
  out.x = x;
  out.z = z;
  return hit;
}

/**
 * Projects screen-relative horizontal input (inputX, inputZ) onto the XZ ground plane
 * using ONLY camera horizontal yaw (ignoring camera pitch so W never tilts toward camera).
 */
export function projectMoveToCameraYaw(
  inputX: number,
  inputZ: number,
  cameraYaw: number,
  out: Vec2
): void {
  const cos = Math.cos(cameraYaw);
  const sin = Math.sin(cameraYaw);
  out.x = inputX * cos + inputZ * sin;
  out.z = -inputX * sin + inputZ * cos;
}

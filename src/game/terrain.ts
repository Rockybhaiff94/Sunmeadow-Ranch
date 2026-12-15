import {biome,road,river,width,water,crossings} from './regions';
/**
 * Pure terrain heightmap, organic forest-clearing ranch boundary, and curving city-road geometry math.
 * Keeps the central homestead, farm plots, building pads, pond basin, and road cleanly flat (y = 0)
 * while rolling soft storybook hills rise around the meadow edges, outer forest, and distant mountain horizon.
 */

export const RANCH_GATE_Z = 42.5;
export const CITY_ROAD_END_Z = 98.0;
export const CITY_ROAD_HALF_WIDTH = 3.2;

/**
 * Deterministic smooth 2D trigonometric pseudo-noise in [-1, 1] (zero allocations, fast for 10,000+ lookups).
 */
export function smoothNoise2D(x: number, z: number): number {
  const n1 = Math.sin(x * 0.031 + z * 0.024) * Math.cos(z * 0.029 - x * 0.017);
  const n2 = Math.sin(x * 0.067 - z * 0.053 + 1.4) * Math.cos(x * 0.041 + z * 0.062 - 0.7);
  const n3 = Math.sin(x * 0.13 + z * 0.11 + 2.6) * 0.5;
  return (n1 * 0.56 + n2 * 0.3 + n3 * 0.14);
}

/**
 * Gently curving X center of the dirt road leading south from the Ranch Entrance Gate toward the City.
 */
export function getCityRoadCenterX(z: number): number {
  if (z <= RANCH_GATE_Z) return 0;
  const t = Math.max(0, (z - RANCH_GATE_Z) / (CITY_ROAD_END_Z - RANCH_GATE_Z));
  // Smooth S-curve curving gently east then back west into the forest
  return Math.sin(t * Math.PI * 1.15) * 9.5 + Math.sin(t * Math.PI * 0.5) * 2.5;
}

/**
 * Tangent angle (yaw in radians around Y, where 0 faces +Z) of the curving city road at z.
 */
export function getCityRoadYaw(z: number): number {
  const dz = 0.5;
  const x0 = getCityRoadCenterX(z - dz);
  const x1 = getCityRoadCenterX(z + dz);
  return Math.atan2(x1 - x0, dz * 2);
}

/**
 * Organic non-circular ranch border radius at a given polar angle (atan2(z, x)) for a base radius.
 * Produces a cozy, natural woodland clearing shape (never a rigid circle!) with a welcoming southern entrance.
 */
export function getOrganicRanchRadius(angle: number, baseRadius: number): number {
  const lobe1 = Math.sin(angle * 3 + 0.65) * 0.085;
  const lobe2 = Math.cos(angle * 5 - 1.1) * 0.045;
  const lobe3 = Math.sin(angle * 2 - 0.35) * 0.05;
  // Slightly elongated east-west meadow + gentle curve near south gate
  const shapeFactor = 1.0 + lobe1 + lobe2 + lobe3;
  return baseRadius * shapeFactor;
}

/**
 * True if (x, z) lies inside the southern city-road corridor (from gate to "To the city" barrier).
 */
export function isOnCityRoadCorridor(x: number, z: number, extraMargin = 0): boolean {
  if (z < RANCH_GATE_Z - 4 || z > CITY_ROAD_END_Z - 2) return false;
  const cx = getCityRoadCenterX(z);
  return Math.abs(x - cx) <= CITY_ROAD_HALF_WIDTH + extraMargin;
}

/**
 * Computes the soft storybook terrain height at world (x, z).
 * - Central homestead, farm fields, yard, and buildable flat zones remain level at y = 0
 *   so buildings, farm plots, vehicles, and paths never clip or float!
 * - Outer meadows roll gently (+0.35m to +1.8m).
 * - Dense surrounding forest rises into lush foothills (+2m to +12m).
 * - Far horizon (r > 135m) rises into soft storybook mountain silhouettes (+12m to +36m).
 */
export function getTerrainHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z);

  // Keep the main playable ranch clearing + city road smoothly flat for crisp farming & construction
  if (dist > 94) {
    const r=biome(x,z);
    const roadDistance=Math.abs(x-road(z));
    if(z>=94 && z<=1355 && roadDistance<7) return 0;
    if(r.id==='city')return 0;
    const shore=Math.abs(z-river(x))-width(x);
    const pond=Math.hypot(x-134,z-786)-32;
    if(water(x,z)){
      if(z<900 && crossings.some(a=>Math.abs(x-a)<(a===0?5.3:4)))return 0;
      return -1.3;
    }
    const ramp=(v:number)=>Math.max(0,Math.min(1,v));
    const edge=Math.max(Math.abs(x)-750,-z-362);
    const [l,t,right,b]=r.bounds;
    const amp=r.amplitude*ramp(Math.min(x-l,z-t,right-x,b-z)/52);
    const y=amp*(.54+.52*smoothNoise2D(x,z))*ramp(Math.min(shore,pond,1860-z)/24)
      *(z>94&&z<1355?ramp((roadDistance-7)/20):1)+Math.max(0,edge)*.78;
    const blend=ramp((dist-94)/32);
    const foothills=5*Math.exp(-(((dist-150)/32)**2))*ramp((Math.abs(x)-10)/30);
    return (y+foothills)*blend+(1-blend)*computeRawHillsHeight(x,z,Math.min(dist,110));
  }
  if (dist < 48) return 0;

  // Flatten smoothly along the southern city road corridor so players & vehicles drive cleanly down it
  if (z > RANCH_GATE_Z - 6 && z < CITY_ROAD_END_Z + 12) {
    const roadDist = Math.abs(x - getCityRoadCenterX(z));
    if (roadDist < CITY_ROAD_HALF_WIDTH + 4.5) {
      return 0;
    }
    if (roadDist < CITY_ROAD_HALF_WIDTH + 14) {
      const roadBlend = (roadDist - (CITY_ROAD_HALF_WIDTH + 4.5)) / 9.5;
      const smoothRoad = roadBlend * roadBlend * (3 - 2 * roadBlend);
      return computeRawHillsHeight(x, z, dist) * smoothRoad;
    }
  }

  // Smooth fade-in from flat ranch clearing (48..96m) into gentle meadow & forest hills
  const clearingBlend = Math.max(0, Math.min(1, (dist - 48) / 48));
  const smoothClearing = clearingBlend * clearingBlend * (3 - 2 * clearingBlend);
  return computeRawHillsHeight(x, z, dist) * smoothClearing;
}

function computeRawHillsHeight(x: number, z: number, dist: number): number {
  const n = smoothNoise2D(x, z);
  const gentleRoll = (n * 0.5 + 0.5) * 2.4;

  // Forest foothills outside ~92m
  const forestRise = Math.max(0, (dist - 88) / 55);
  const forestHills = forestRise * forestRise * (4.2 + (n * 0.5 + 0.5) * 6.5);

  // Far distant mountains outside ~148m (soft alpine silhouettes around the entire horizon)
  const mountainT = Math.max(0, (dist - 142) / 95);
  const ridge = Math.abs(Math.sin(Math.atan2(z, x) * 7.0 + 0.8)) * 0.65 + 0.35;
  const mountains = mountainT * mountainT * (14.0 + ridge * 24.0 + Math.max(0, n) * 9.0);

  return gentleRoll + forestHills + mountains;
}

/**
 * Clamps an actor smoothly inside the organic unlocked ranch clearing,
 * while also allowing walking/driving through the open southern entrance gate down the city road!
 */
export function clampToOrganicRanch(
  px: number,
  pz: number,
  actorRadius: number,
  basePlayableRadius: number,
  gateOpen: boolean,
  out: { x: number; z: number },
  skinWidth = 0.015
): boolean {
  if(basePlayableRadius>2000){
    out.x=px;out.z=pz;
    return false;
  }
  // Allow travelling along the southern city road when the entrance gate is open
  if (gateOpen && pz >= RANCH_GATE_Z - 3.5 && pz <= CITY_ROAD_END_Z - 3.2) {
    const roadCenter = getCityRoadCenterX(pz);
    const maxRoadOffset = CITY_ROAD_HALF_WIDTH + 1.2 - actorRadius - skinWidth;
    if (Math.abs(px - roadCenter) <= maxRoadOffset + 2.5) {
      let clamped = false;
      let cx = px;
      let cz = pz;
      if (cx < roadCenter - maxRoadOffset) {
        cx = roadCenter - maxRoadOffset;
        clamped = true;
      } else if (cx > roadCenter + maxRoadOffset) {
        cx = roadCenter + maxRoadOffset;
        clamped = true;
      }
      if (cz > CITY_ROAD_END_Z - 3.6) {
        cz = CITY_ROAD_END_Z - 3.6;
        clamped = true;
      }
      out.x = cx;
      out.z = cz;
      return clamped;
    }
  }

  const angle = Math.atan2(pz, px);
  const organicR = getOrganicRanchRadius(angle, basePlayableRadius);
  const maxR = Math.max(4, organicR - actorRadius - skinWidth);
  const distSq = px * px + pz * pz;

  // If gate is closed, also keep players north of the gate threshold
  if (!gateOpen && pz > RANCH_GATE_Z - 1.4 && Math.abs(px) < 6.5) {
    out.x = px;
    out.z = Math.min(pz, RANCH_GATE_Z - 1.4);
    return pz > RANCH_GATE_Z - 1.4;
  }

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

/**
 * Classifies biome tint zone for storybook vertex coloring & prop placement.
 */
export type RanchBiome = 'homestead' | 'orchard' | 'flower_meadow' | 'pond_bank' | 'pasture' | 'forest_floor';

export function getBiomeAt(x: number, z: number): RanchBiome {
  if (Math.hypot(x - 19, z - 11) < 13) return 'pond_bank';
  if (x < -16 && z < -6 && Math.hypot(x, z) < 58) return 'orchard';
  if (x > 16 && z > -24 && z < 6 && Math.hypot(x, z) < 58) return 'flower_meadow';
  if (Math.hypot(x, z) < 34) return 'homestead';
  if (Math.hypot(x, z) < 76) return 'pasture';
  return 'forest_floor';
}

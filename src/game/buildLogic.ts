import type { BuildGridMode, ItemId } from './config';
import { CONFIG } from './config';
import { ITEMS } from './items';

export type BuildCategory =
  | 'roads'
  | 'houses'
  | 'farm_buildings'
  | 'fences'
  | 'decoration'
  | 'utilities';

export interface BuildCategoryInfo {
  id: BuildCategory;
  label: string;
  shortLabel: string;
}

export const BUILD_CATEGORIES: readonly BuildCategoryInfo[] = [
  { id: 'roads', label: 'Roads & Paths', shortLabel: 'Roads' },
  { id: 'houses', label: 'Houses', shortLabel: 'Houses' },
  { id: 'farm_buildings', label: 'Farm Buildings', shortLabel: 'Farm' },
  { id: 'fences', label: 'Fences & Walls', shortLabel: 'Fences' },
  { id: 'decoration', label: 'Decoration', shortLabel: 'Decor' },
  { id: 'utilities', label: 'Utilities', shortLabel: 'Utilities' },
];

export const ALL_BUILDING_MATERIALS: readonly ItemId[] = [
  'log',
  'wood_plank',
  'stone',
  'gravel',
  'sand',
  'brick',
  'cement',
  'asphalt',
  'nails',
  'glass',
  'roof_shingles',
  'iron_bar',
  'rope',
  'paint',
];

export interface MaterialRequirement {
  itemId: ItemId;
  count: number;
}

export interface MaterialChecklistItem {
  itemId: ItemId;
  name: string;
  need: number;
  have: number;
  missing: number;
  ok: boolean;
}

export interface CraftingRecipe {
  id: string;
  station: 'sawmill' | 'stonecutter';
  outputItem: ItemId;
  outputCount: number;
  inputs: MaterialRequirement[];
  description: string;
}

export const CRAFTING_RECIPES: readonly CraftingRecipe[] = [
  {
    id: 'craft_planks',
    station: 'sawmill',
    outputItem: 'wood_plank',
    outputCount: 3,
    inputs: [{ itemId: 'log', count: 1 }],
    description: 'Saw 1 Timber Log into 3 smooth Wood Planks.',
  },
  {
    id: 'craft_shingles',
    station: 'sawmill',
    outputItem: 'roof_shingles',
    outputCount: 2,
    inputs: [
      { itemId: 'wood_plank', count: 2 },
      { itemId: 'nails', count: 1 },
    ],
    description: 'Shape planks and nails into weatherproof Roof Shingles.',
  },
  {
    id: 'craft_gravel',
    station: 'stonecutter',
    outputItem: 'gravel',
    outputCount: 3,
    inputs: [{ itemId: 'stone', count: 1 }],
    description: 'Crush 1 Field Stone into 3 Gravel.',
  },
  {
    id: 'craft_brick',
    station: 'stonecutter',
    outputItem: 'brick',
    outputCount: 2,
    inputs: [
      { itemId: 'stone', count: 1 },
      { itemId: 'sand', count: 1 },
    ],
    description: 'Shape and fire Stone + Sand into 2 Clay Bricks.',
  },
  {
    id: 'craft_cement',
    station: 'stonecutter',
    outputItem: 'cement',
    outputCount: 2,
    inputs: [
      { itemId: 'gravel', count: 2 },
      { itemId: 'sand', count: 1 },
    ],
    description: 'Blend Gravel and Sand into 2 Cement bags.',
  },
  {
    id: 'craft_asphalt',
    station: 'stonecutter',
    outputItem: 'asphalt',
    outputCount: 2,
    inputs: [
      { itemId: 'gravel', count: 2 },
      { itemId: 'cement', count: 1 },
    ],
    description: 'Mix Gravel and Cement into 2 Asphalt Mix.',
  },
  {
    id: 'craft_steel_axe',
    station: 'sawmill',
    outputItem: 'steel_axe',
    outputCount: 1,
    inputs: [
      { itemId: 'iron_bar', count: 2 },
      { itemId: 'wood_plank', count: 2 },
    ],
    description: 'Forge a heavy Steel Axe that fells ranch trees twice as fast.',
  },
  {
    id: 'craft_chainsaw',
    station: 'sawmill',
    outputItem: 'chainsaw',
    outputCount: 1,
    inputs: [
      { itemId: 'iron_bar', count: 4 },
      { itemId: 'nails', count: 3 },
      { itemId: 'rope', count: 2 },
    ],
    description: 'Assemble a high-speed Forestry Chainsaw for clearing timber.',
  },
  {
    id: 'craft_tree_sapling',
    station: 'sawmill',
    outputItem: 'tree_sapling',
    outputCount: 2,
    inputs: [
      { itemId: 'branch', count: 2 },
      { itemId: 'soil', count: 1 },
    ],
    description: 'Root fresh cuttings in rich soil to grow 2 Tree Saplings.',
  },
];

export const BUILDING_SUPPLY_STOCK: readonly ItemId[] = [
  'log',
  'wood_plank',
  'stone',
  'gravel',
  'sand',
  'brick',
  'cement',
  'asphalt',
  'nails',
  'glass',
  'roof_shingles',
  'iron_bar',
  'rope',
  'paint',
];

export const STAGE_LABELS = [
  'Site Prep & Foundation',
  'Framing & Walls',
  'Roof & Enclosure',
  'Finishing & Trim',
] as const;

export const ROAD_STAGE_LABELS = [
  'Grading Soil',
  'Gravel Sub-base',
  'Surface Finishing',
] as const;

export function snapWorldPosition(
  x: number,
  z: number,
  gridMode: BuildGridMode
): { x: number; z: number } {
  if (gridMode === 'free') {
    return { x: Number(x.toFixed(2)), z: Number(z.toFixed(2)) };
  }
  const step =
    gridMode === 'fine' ? CONFIG.building.fineGridSnap : CONFIG.building.defaultGridSnap;
  return {
    x: Math.round(x / step) * step,
    z: Math.round(z / step) * step,
  };
}

export function normalizeAngleRad(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a;
}

export function scaleMaterials(
  materials: readonly MaterialRequirement[],
  count: number
): MaterialRequirement[] {
  const mult = Math.max(1, Math.floor(count));
  return materials.map((m) => ({
    itemId: m.itemId,
    count: m.count * mult,
  }));
}

export function computeMaterialChecklist(
  materials: readonly MaterialRequirement[],
  available: Record<string, number>
): {
  items: MaterialChecklistItem[];
  canAfford: boolean;
  missingCount: number;
  totalCoinValue: number;
} {
  let canAfford = true;
  let missingCount = 0;
  let totalCoinValue = 0;
  const items: MaterialChecklistItem[] = [];

  for (const req of materials) {
    const def = ITEMS[req.itemId];
    const have = Math.max(0, Math.floor(available[req.itemId] ?? 0));
    const missing = Math.max(0, req.count - have);
    const ok = missing === 0;
    if (!ok) {
      canAfford = false;
      missingCount += missing;
    }
    totalCoinValue += (def?.buyPrice ?? def?.sellPrice ?? 10) * req.count;
    items.push({
      itemId: req.itemId,
      name: def?.name ?? req.itemId,
      need: req.count,
      have,
      missing,
      ok,
    });
  }

  return { items, canAfford, missingCount, totalCoinValue };
}

export function computeUpgradeMaterialDiff(
  fromMaterials: readonly MaterialRequirement[],
  toMaterials: readonly MaterialRequirement[]
): MaterialRequirement[] {
  const fromMap = new Map<ItemId, number>();
  for (const m of fromMaterials) {
    fromMap.set(m.itemId, (fromMap.get(m.itemId) ?? 0) + m.count);
  }
  const diff: MaterialRequirement[] = [];
  for (const m of toMaterials) {
    const prev = fromMap.get(m.itemId) ?? 0;
    const needed = Math.max(0, m.count - prev);
    if (needed > 0) {
      diff.push({ itemId: m.itemId, count: needed });
    }
  }
  // Guarantee at least a small material fee if target has same or fewer listed items
  if (diff.length === 0 && toMaterials.length > 0) {
    diff.push({ itemId: toMaterials[0].itemId, count: Math.max(1, Math.ceil(toMaterials[0].count * 0.35)) });
  }
  return diff;
}

export function computeDemolishRefund(
  materials: readonly MaterialRequirement[],
  refundPct: number = CONFIG.building.defaultRefundPct
): MaterialRequirement[] {
  const out: MaterialRequirement[] = [];
  const pct = Math.max(0.1, Math.min(1, refundPct));
  for (const m of materials) {
    const refunded = Math.floor(m.count * pct);
    if (refunded > 0) {
      out.push({ itemId: m.itemId, count: refunded });
    }
  }
  return out;
}

export function computeSkipCoins(remainingSeconds: number): number {
  if (remainingSeconds <= 0) return 0;
  return Math.max(15, Math.ceil(remainingSeconds * CONFIG.building.skipCoinsPerSecond));
}

export interface CraftMissingStep {
  recipeId: string;
  batches: number;
  outputItem: ItemId;
  outputTotal: number;
}

/**
 * Computes which crafting recipes can be automatically executed using currently
 * available raw materials to supply missing items for a blueprint.
 */
export function planCraftMissingMaterials(
  requirements: readonly MaterialRequirement[],
  available: Record<string, number>
): { steps: CraftMissingStep[]; canCraftAny: boolean } {
  const sim: Record<string, number> = { ...available };
  const steps: CraftMissingStep[] = [];

  const tryCraft = (targetItem: ItemId, neededQty: number, depth = 0): number => {
    if (neededQty <= 0 || depth > 3) return 0;
    const recipe = CRAFTING_RECIPES.find((r) => r.outputItem === targetItem);
    if (!recipe) return 0;

    const batchesNeeded = Math.ceil(neededQty / recipe.outputCount);
    let craftedBatches = 0;

    for (let b = 0; b < batchesNeeded; b++) {
      // Ensure inputs exist (recursively craft sub-inputs if needed)
      let allInputsReady = true;
      for (const inp of recipe.inputs) {
        const have = sim[inp.itemId] ?? 0;
        if (have < inp.count) {
          tryCraft(inp.itemId, inp.count - have, depth + 1);
        }
        if ((sim[inp.itemId] ?? 0) < inp.count) {
          allInputsReady = false;
          break;
        }
      }
      if (!allInputsReady) break;

      for (const inp of recipe.inputs) {
        sim[inp.itemId] = (sim[inp.itemId] ?? 0) - inp.count;
      }
      sim[recipe.outputItem] = (sim[recipe.outputItem] ?? 0) + recipe.outputCount;
      craftedBatches++;
    }

    if (craftedBatches > 0) {
      const existing = steps.find((s) => s.recipeId === recipe.id);
      if (existing) {
        existing.batches += craftedBatches;
        existing.outputTotal += craftedBatches * recipe.outputCount;
      } else {
        steps.push({
          recipeId: recipe.id,
          batches: craftedBatches,
          outputItem: recipe.outputItem,
          outputTotal: craftedBatches * recipe.outputCount,
        });
      }
    }

    return craftedBatches * recipe.outputCount;
  };

  for (const req of requirements) {
    const have = sim[req.itemId] ?? 0;
    if (have < req.count) {
      tryCraft(req.itemId, req.count - have, 0);
    }
  }

  return { steps, canCraftAny: steps.length > 0 };
}

export interface LineSegmentPlacement {
  buildId: string;
  x: number;
  z: number;
  rotationY: number;
}

/**
 * Computes piece placements for click-start -> click-end line drawing.
 * - For `fence`: straight connected chain of segments end-to-end.
 * - For `road`: straight run OR L-shaped turn with an automatic `road_corner` at the bend.
 */
export function computeLinePlacementSegments(
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  pieceLength: number,
  mode: 'road' | 'fence',
  baseId: string,
  maxPieces = 28
): LineSegmentPlacement[] {
  const step = Math.max(mode==='road'?1:1.2, pieceLength);
  const dx = endX - startX;
  const dz = endZ - startZ;
  const dist = Math.hypot(dx, dz);

  if (dist < step * 0.45) {
    return [{ buildId: baseId, x: startX, z: startZ, rotationY: 0 }];
  }

  if (mode === 'fence') {
    const count = Math.min(maxPieces, Math.max(1, Math.round(dist / step)));
    const angle = Math.atan2(dx, dz);
    // Fence pieces span along local X axis, so rotate so local X aligns with direction (dx, dz)
    const rotY = Math.atan2(-dz, dx);
    const ux = dx / dist;
    const uz = dz / dist;
    const segments: LineSegmentPlacement[] = [];
    for (let i = 0; i < count; i++) {
      const along = i * step;
      segments.push({
        buildId: baseId,
        x: startX + ux * along,
        z: startZ + uz * along,
        rotationY: Number.isFinite(rotY) ? rotY : angle,
      });
    }
    return segments;
  }

  // Road line mode: grid-aligned straight or L-turn with auto road_corner
  const absX = Math.abs(dx);
  const absZ = Math.abs(dz);
  const dirX = dx >= 0 ? 1 : -1;
  const dirZ = dz >= 0 ? 1 : -1;
  const stepsX = Math.round(absX / step);
  const stepsZ = Math.round(absZ / step);

  // Straight along X
  if (stepsZ === 0 || absZ < step * 0.65) {
    const n = Math.min(maxPieces, Math.max(1, stepsX + 1));
    const out: LineSegmentPlacement[] = [];
    for (let i = 0; i < n; i++) {
      out.push({
        buildId: baseId,
        x: startX + dirX * i * step,
        z: startZ,
        rotationY: Math.PI / 2,
      });
    }
    return out;
  }

  // Straight along Z
  if (stepsX === 0 || absX < step * 0.65) {
    const n = Math.min(maxPieces, Math.max(1, stepsZ + 1));
    const out: LineSegmentPlacement[] = [];
    for (let i = 0; i < n; i++) {
      out.push({
        buildId: baseId,
        x: startX,
        z: startZ + dirZ * i * step,
        rotationY: 0,
      });
    }
    return out;
  }

  // L-turn: run along X first, place auto road_corner at (cornerX, startZ), then run along Z
  const out: LineSegmentPlacement[] = [];
  const xCount = Math.min(Math.floor(maxPieces / 2), stepsX);
  const zCount = Math.min(maxPieces - xCount - 1, stepsZ);

  for (let i = 0; i < xCount; i++) {
    out.push({
      buildId: baseId,
      x: startX + dirX * i * step,
      z: startZ,
      rotationY: Math.PI / 2,
    });
  }

  const cornerX = startX + dirX * xCount * step;
  const cornerZ = startZ;

  // Determine corner rotation: road_corner connects +Z and +X in local space.
  // Incoming is from -dirX (on X axis), outgoing is +dirZ (on Z axis).
  // Needs local connections along (-dirX, 0) and (0, +dirZ):
  // rot 0: +X, +Z | rot PI/2: +Z, -X | rot PI: -X, -Z | rot -PI/2: -Z, +X
  let cornerRot = 0;
  if (-dirX > 0 && dirZ > 0) cornerRot = 0;
  else if (-dirX < 0 && dirZ > 0) cornerRot = -Math.PI / 2;
  else if (-dirX < 0 && dirZ < 0) cornerRot = Math.PI;
  else cornerRot = Math.PI / 2;

  const cornerId =
    baseId === 'paved_road' || baseId === 'gravel_road' || baseId === 'dirt_path'
      ? 'road_corner'
      : baseId;

  out.push({
    buildId: cornerId,
    x: cornerX,
    z: cornerZ,
    rotationY: cornerRot,
  });

  for (let j = 1; j <= zCount; j++) {
    out.push({
      buildId: baseId,
      x: cornerX,
      z: cornerZ + dirZ * j * step,
      rotationY: 0,
    });
  }

  return out;
}

export type StageAnimStyle = 'rise' | 'drop' | 'pop' | 'slide' | 'grade';

export interface StageTransform {
  visible: boolean;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  offsetY: number;
}

/**
 * Computes natural animation transforms for a building part given its local stage progress (0..1).
 */
export function evaluateStageTransform(
  localProgress: number,
  style: StageAnimStyle = 'rise'
): StageTransform {
  if (localProgress <= 0.001) {
    return { visible: false, scaleX: 0.001, scaleY: 0.001, scaleZ: 0.001, offsetY: 0 };
  }
  const t = Math.min(1, Math.max(0, localProgress));
  // Smooth ease-out cubic
  const easeOut = 1 - Math.pow(1 - t, 3);
  // Subtle completion bounce near 1.0
  const bounce = t > 0.72 ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.06 : 0;

  if (style === 'drop') {
    return {
      visible: true,
      scaleX: 0.88 + 0.12 * easeOut + bounce * 0.5,
      scaleY: 0.88 + 0.12 * easeOut - bounce * 0.3,
      scaleZ: 0.88 + 0.12 * easeOut + bounce * 0.5,
      offsetY: (1 - easeOut) * 1.45,
    };
  }
  if (style === 'pop') {
    const s = Math.min(1.08, easeOut + bounce * 1.4);
    return {
      visible: true,
      scaleX: s,
      scaleY: s,
      scaleZ: s,
      offsetY: 0,
    };
  }
  if (style === 'grade') {
    return {
      visible: true,
      scaleX: 0.25 + 0.75 * easeOut,
      scaleY: 0.2 + 0.8 * easeOut,
      scaleZ: 0.25 + 0.75 * easeOut,
      offsetY: 0,
    };
  }
  if (style === 'slide') {
    return {
      visible: true,
      scaleX: 0.15 + 0.85 * easeOut,
      scaleY: 1,
      scaleZ: 1,
      offsetY: (1 - easeOut) * 0.35,
    };
  }
  // Default 'rise': grows up smoothly from its base
  return {
    visible: true,
    scaleX: 0.94 + 0.06 * easeOut,
    scaleY: Math.max(0.05, easeOut + bounce),
    scaleZ: 0.94 + 0.06 * easeOut,
    offsetY: -(1 - easeOut) * 0.45,
  };
}

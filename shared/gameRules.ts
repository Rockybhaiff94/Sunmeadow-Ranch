/**
 * Pure canonical Sunmeadow Ranch game economy, worker, crop, progression, and animal rules
 * shared safely across the browser game, Cloudflare Workers API, and Official Discord Bot.
 * Contains zero Three.js or DOM dependencies.
 */

export const BOT_NAME = 'Sunmeadow Ranch Bot';
export const STARTING_COINS = 500;
export const SITE_BASE_URL = 'https://sunmeadow-ranch.vercel.app';
export const PLAY_ACTIVITY_URL = 'https://sunmeadow-ranch.vercel.app';

export type FarmWorkerId = 'water' | 'harvest' | 'builders';
export type CropId = 'wheat' | 'carrot' | 'tomato' | 'corn' | 'strawberry' | 'pumpkin';
export type AnimalSpecies = 'chicken' | 'sheep' | 'pig' | 'cow' | 'horse' | 'duck' | 'goat' | 'dog';
export type ShelterKind = 'chicken_coop' | 'barn' | 'stable' | 'pig_pen' | 'none';

export const FARM_JOB_SPECS = {
  water: {
    id: 'water' as const,
    name: 'June',
    role: 'Irrigation',
    hireFee: 100,
    detail: 'Waters planted squares when moisture falls below 40%.',
  },
  harvest: {
    id: 'harvest' as const,
    name: 'Rowan',
    role: 'Harvest',
    hireFee: 150,
    detail: 'Picks ripe crops and stores them in your ranch chest.',
  },
} as const;

export const WORKER_TIER_SPECS = [
  { count: 0, label: 'Solo (DIY)', fee: 0, speedMultiplier: 0 },
  { count: 1, label: '1 Builder', fee: 45, speedMultiplier: 1.0 },
  { count: 2, label: '2 Builders', fee: 95, speedMultiplier: 1.75 },
  { count: 3, label: '3 Builders', fee: 160, speedMultiplier: 2.55 },
] as const;

export const CROP_RULE_TABLE: Record<
  CropId,
  {
    id: CropId;
    name: string;
    seedItemId: string;
    cropItemId: string;
    seedPrice: number;
    sellPrice: number;
    stageMinutes: number;
    harvestYield: number;
    regrowStage: number | null;
    unlockLevel: number;
    xpOnHarvest: number;
  }
> = {
  wheat: { id: 'wheat', name: 'Wheat', seedItemId: 'seed_wheat', cropItemId: 'crop_wheat', seedPrice: 10, sellPrice: 24, stageMinutes: 40, harvestYield: 2, regrowStage: null, unlockLevel: 1, xpOnHarvest: 18 },
  carrot: { id: 'carrot', name: 'Carrot', seedItemId: 'seed_carrot', cropItemId: 'crop_carrot', seedPrice: 18, sellPrice: 44, stageMinutes: 50, harvestYield: 2, regrowStage: null, unlockLevel: 2, xpOnHarvest: 22 },
  tomato: { id: 'tomato', name: 'Tomato', seedItemId: 'seed_tomato', cropItemId: 'crop_tomato', seedPrice: 26, sellPrice: 48, stageMinutes: 68, harvestYield: 3, regrowStage: null, unlockLevel: 2, xpOnHarvest: 26 },
  corn: { id: 'corn', name: 'Corn', seedItemId: 'seed_corn', cropItemId: 'crop_corn', seedPrice: 36, sellPrice: 84, stageMinutes: 85, harvestYield: 2, regrowStage: null, unlockLevel: 3, xpOnHarvest: 30 },
  strawberry: { id: 'strawberry', name: 'Strawberry', seedItemId: 'seed_strawberry', cropItemId: 'crop_strawberry', seedPrice: 52, sellPrice: 54, stageMinutes: 65, harvestYield: 3, regrowStage: 2, unlockLevel: 3, xpOnHarvest: 28 },
  pumpkin: { id: 'pumpkin', name: 'Pumpkin', seedItemId: 'seed_pumpkin', cropItemId: 'crop_pumpkin', seedPrice: 75, sellPrice: 230, stageMinutes: 120, harvestYield: 1, regrowStage: null, unlockLevel: 4, xpOnHarvest: 42 },
};

export interface AnimalRuleSpec {
  id: AnimalSpecies;
  name: string;
  buyPrice: number;
  sellPrice: number;
  unlockLevel: number;
  shelterType: ShelterKind;
  capacityCost: number;
  variants: number;
  productItem: 'egg' | 'wool' | 'milk' | 'truffle' | null;
  growthDays: { babyToYoung: number; youngToAdult: number };
  variantsLabel: readonly string[];
  defaultNames: readonly string[];
  thumbnailUrl: string;
}

export const SHELTER_CAPACITIES: Record<Exclude<ShelterKind, 'none'>, { name: string; capacity: number }> = {
  chicken_coop: { name: 'Chicken Coop', capacity: 8 },
  barn: { name: 'Red Barn', capacity: 12 },
  pig_pen: { name: 'Pig Pen', capacity: 6 },
  stable: { name: 'Horse Stable', capacity: 4 },
};

export const ANIMAL_RULE_SPECS: Record<AnimalSpecies, AnimalRuleSpec> = {
  chicken: {
    id: 'chicken', name: 'Chicken', buyPrice: 90, sellPrice: 65, unlockLevel: 4,
    shelterType: 'chicken_coop', capacityCost: 1, variants: 6, productItem: 'egg',
    growthDays: { babyToYoung: 2, youngToAdult: 4 },
    variantsLabel: ['White hen', 'Red hen', 'Black hen', 'White rooster', 'Red rooster', 'Black rooster'],
    defaultNames: ['Lily', 'Ginger', 'Jet', 'Frost', 'Copper', 'Onyx'],
    thumbnailUrl: `${SITE_BASE_URL}/build-catalog/chicken_coop.png`,
  },
  sheep: {
    id: 'sheep', name: 'Sheep', buyPrice: 240, sellPrice: 175, unlockLevel: 5,
    shelterType: 'barn', capacityCost: 1, variants: 4, productItem: 'wool',
    growthDays: { babyToYoung: 3, youngToAdult: 6 },
    variantsLabel: ['Cream ewe', 'Ivory ewe', 'Charcoal ram', 'Russet ram'],
    defaultNames: ['Woolly', 'Cloud', 'Fluffy', 'Mochi', 'Cotton', 'Clover', 'Bramble', 'Snowball'],
    thumbnailUrl: `${SITE_BASE_URL}/build-catalog/barn.png`,
  },
  pig: {
    id: 'pig', name: 'Pig', buyPrice: 310, sellPrice: 230, unlockLevel: 6,
    shelterType: 'pig_pen', capacityCost: 1, variants: 6, productItem: 'truffle',
    growthDays: { babyToYoung: 3, youngToAdult: 6 },
    variantsLabel: ['Rosy', 'Blossom', 'Pepper', 'Toffee', 'Spotted', 'Nutmeg'],
    defaultNames: ['Peaches', 'Rosie', 'Pepper', 'Toffee', 'Pip', 'Nutmeg'],
    thumbnailUrl: `${SITE_BASE_URL}/build-catalog/pig_pen.png`,
  },
  cow: {
    id: 'cow', name: 'Dairy Cow', buyPrice: 480, sellPrice: 350, unlockLevel: 7,
    shelterType: 'barn', capacityCost: 1, variants: 4, productItem: 'milk',
    growthDays: { babyToYoung: 4, youngToAdult: 8 },
    variantsLabel: ['Black-spotted dairy', 'Brown-spotted dairy', 'Black bull', 'Brown bull'],
    defaultNames: ['Hilda', 'Bessie', 'Buttercup', 'Maple', 'Moochi', 'Rosie', 'Hazel', 'Clara'],
    thumbnailUrl: `${SITE_BASE_URL}/build-catalog/big_barn.png`,
  },
  horse: {
    id: 'horse', name: 'Horse', buyPrice: 850, sellPrice: 640, unlockLevel: 8,
    shelterType: 'stable', capacityCost: 1, variants: 6, productItem: null,
    growthDays: { babyToYoung: 4, youngToAdult: 9 },
    variantsLabel: ['Chestnut', 'Dapple grey', 'Obsidian black', 'Buckskin', 'Bay', 'Strawberry roan'],
    defaultNames: ['Maple', 'Pearl', 'Eclipse', 'Honey', 'Rowan', 'Bramble'],
    thumbnailUrl: `${SITE_BASE_URL}/build-catalog/stable.png`,
  },
  duck: {
    id: 'duck', name: 'Duck', buyPrice: 120, sellPrice: 75, unlockLevel: 4,
    shelterType: 'chicken_coop', capacityCost: 1, variants: 6, productItem: 'egg',
    growthDays: { babyToYoung: 2, youngToAdult: 4 },
    variantsLabel: ['Pekin duck', 'Mallard duck', 'Cayuga duck', 'Pekin drake', 'Mallard drake', 'Cayuga drake'],
    defaultNames: ['Pearl', 'Hazel', 'Olive', 'Cloud', 'Reed', 'Basil'],
    thumbnailUrl: `${SITE_BASE_URL}/build-catalog/chicken_coop.png`,
  },
  goat: {
    id: 'goat', name: 'Goat', buyPrice: 440, sellPrice: 290, unlockLevel: 5,
    shelterType: 'barn', capacityCost: 1, variants: 6, productItem: 'milk',
    growthDays: { babyToYoung: 4, youngToAdult: 8 },
    variantsLabel: ['Honey doe', 'Walnut doe', 'Pied doe', 'Honey buck', 'Walnut buck', 'Pied buck'],
    defaultNames: ['Poppy', 'Cocoa', 'Fern', 'Cedar', 'Bruno', 'Flint'],
    thumbnailUrl: `${SITE_BASE_URL}/build-catalog/barn.png`,
  },
  dog: {
    id: 'dog', name: 'Farm Dog', buyPrice: 280, sellPrice: 180, unlockLevel: 2,
    shelterType: 'none', capacityCost: 0, variants: 4, productItem: null,
    growthDays: { babyToYoung: 2, youngToAdult: 5 },
    variantsLabel: ['Golden cream', 'Tricolor', 'Red white', 'Slate white'],
    defaultNames: ['Sunny', 'Scout', 'Rusty', 'Mist'],
    thumbnailUrl: `${SITE_BASE_URL}/build-catalog/small_cabin.png`,
  },
};

export const ANIMAL_SPECIES_LIST: readonly AnimalSpecies[] = [
  'chicken', 'sheep', 'pig', 'cow', 'horse', 'duck', 'goat', 'dog',
];

export const ITEM_CATALOG_META: Record<string, { name: string; type: string; stackSize: number; sellPrice: number }> = {
  hoe: { name: 'Iron Hoe', type: 'tool', stackSize: 1, sellPrice: 0 },
  watering_can: { name: 'Watering Can', type: 'tool', stackSize: 1, sellPrice: 0 },
  sickle: { name: 'Harvest Sickle', type: 'tool', stackSize: 1, sellPrice: 0 },
  axe: { name: 'Wood Axe', type: 'tool', stackSize: 1, sellPrice: 0 },
  steel_axe: { name: 'Steel Axe', type: 'tool', stackSize: 1, sellPrice: 120 },
  chainsaw: { name: 'Forestry Chainsaw', type: 'tool', stackSize: 1, sellPrice: 310 },
  pickaxe: { name: 'Stone Pickaxe', type: 'tool', stackSize: 1, sellPrice: 0 },
  shovel: { name: 'Iron Shovel', type: 'tool', stackSize: 1, sellPrice: 0 },
  shears: { name: 'Wool Shears', type: 'tool', stackSize: 1, sellPrice: 0 },
  milking_bucket: { name: 'Milking Bucket', type: 'tool', stackSize: 1, sellPrice: 0 },
  feed_bucket: { name: 'Feed Bucket', type: 'tool', stackSize: 1, sellPrice: 0 },
  seed_wheat: { name: 'Wheat Seeds', type: 'seed', stackSize: 99, sellPrice: 5 },
  seed_carrot: { name: 'Carrot Seeds', type: 'seed', stackSize: 99, sellPrice: 9 },
  seed_tomato: { name: 'Tomato Seeds', type: 'seed', stackSize: 99, sellPrice: 13 },
  seed_corn: { name: 'Corn Seeds', type: 'seed', stackSize: 99, sellPrice: 18 },
  seed_strawberry: { name: 'Strawberry Seeds', type: 'seed', stackSize: 99, sellPrice: 26 },
  seed_pumpkin: { name: 'Pumpkin Seeds', type: 'seed', stackSize: 99, sellPrice: 36 },
  crop_wheat: { name: 'Golden Wheat', type: 'crop', stackSize: 99, sellPrice: 24 },
  crop_carrot: { name: 'Fresh Carrot', type: 'crop', stackSize: 99, sellPrice: 44 },
  crop_tomato: { name: 'Ripe Tomato', type: 'crop', stackSize: 99, sellPrice: 48 },
  crop_corn: { name: 'Sweet Corn', type: 'crop', stackSize: 99, sellPrice: 84 },
  crop_strawberry: { name: 'Strawberry', type: 'crop', stackSize: 99, sellPrice: 54 },
  crop_pumpkin: { name: 'Prize Pumpkin', type: 'crop', stackSize: 99, sellPrice: 230 },
  hay: { name: 'Fresh Hay', type: 'feed', stackSize: 99, sellPrice: 12 },
  grain: { name: 'Ranch Grain', type: 'feed', stackSize: 99, sellPrice: 14 },
  chicken_feed: { name: 'Chicken Feed', type: 'feed', stackSize: 99, sellPrice: 10 },
  veg_scraps: { name: 'Vegetable Scraps', type: 'feed', stackSize: 99, sellPrice: 8 },
  water_bucket: { name: 'Bucket of Water', type: 'feed', stackSize: 16, sellPrice: 6 },
  animal_medicine: { name: 'Animal Tonic', type: 'medicine', stackSize: 16, sellPrice: 30 },
  egg_normal: { name: 'Fresh Egg', type: 'product', stackSize: 99, sellPrice: 28 },
  egg_good: { name: 'Good Fresh Egg', type: 'product', stackSize: 99, sellPrice: 40 },
  egg_excellent: { name: 'Excellent Golden Egg', type: 'product', stackSize: 99, sellPrice: 56 },
  wool_normal: { name: 'Soft Wool', type: 'product', stackSize: 99, sellPrice: 68 },
  wool_good: { name: 'Good Fine Wool', type: 'product', stackSize: 99, sellPrice: 95 },
  wool_excellent: { name: 'Excellent Merino Wool', type: 'product', stackSize: 99, sellPrice: 128 },
  milk_normal: { name: 'Fresh Milk', type: 'product', stackSize: 99, sellPrice: 75 },
  milk_good: { name: 'Good Cream Milk', type: 'product', stackSize: 99, sellPrice: 105 },
  milk_excellent: { name: 'Excellent Gold-Top Milk', type: 'product', stackSize: 99, sellPrice: 145 },
  truffle_normal: { name: 'Forest Truffle', type: 'product', stackSize: 99, sellPrice: 140 },
  truffle_good: { name: 'Good Black Truffle', type: 'product', stackSize: 99, sellPrice: 195 },
  truffle_excellent: { name: 'Excellent Royal Truffle', type: 'product', stackSize: 99, sellPrice: 265 },
  cheese: { name: 'Farmhouse Cheese', type: 'product', stackSize: 99, sellPrice: 185 },
  bacon: { name: 'Smoked Bacon', type: 'product', stackSize: 99, sellPrice: 175 },
  crate: { name: 'Wooden Crate', type: 'product', stackSize: 16, sellPrice: 15 },
  bucket: { name: 'Metal Bucket', type: 'product', stackSize: 16, sellPrice: 18 },
  jerry_can: { name: 'Fuel Jerry Can', type: 'fuel', stackSize: 5, sellPrice: 45 },
  attachment_plow: { name: 'Tractor Plow', type: 'attachment', stackSize: 1, sellPrice: 140 },
  attachment_seeder: { name: 'Seed Drill', type: 'attachment', stackSize: 1, sellPrice: 180 },
  attachment_sprayer: { name: 'Water Sprayer', type: 'attachment', stackSize: 1, sellPrice: 205 },
  attachment_trailer: { name: 'Farm Trailer', type: 'attachment', stackSize: 1, sellPrice: 230 },
  log: { name: 'Timber Log', type: 'material', stackSize: 999, sellPrice: 6 },
  wood_plank: { name: 'Wood Plank', type: 'material', stackSize: 999, sellPrice: 3 },
  stone: { name: 'Stone Block', type: 'material', stackSize: 999, sellPrice: 5 },
  gravel: { name: 'Crushed Gravel', type: 'material', stackSize: 999, sellPrice: 4 },
  sand: { name: 'Fine Sand', type: 'material', stackSize: 999, sellPrice: 4 },
  brick: { name: 'Clay Brick', type: 'material', stackSize: 999, sellPrice: 6 },
  cement: { name: 'Cement Bag', type: 'material', stackSize: 999, sellPrice: 8 },
  asphalt: { name: 'Asphalt Mix', type: 'material', stackSize: 999, sellPrice: 10 },
  nails: { name: 'Iron Nails', type: 'material', stackSize: 999, sellPrice: 5 },
  glass: { name: 'Glass Pane', type: 'material', stackSize: 999, sellPrice: 12 },
  roof_shingles: { name: 'Roof Shingles', type: 'material', stackSize: 999, sellPrice: 9 },
  iron_bar: { name: 'Iron Bar', type: 'material', stackSize: 999, sellPrice: 14 },
  rope: { name: 'Hemp Rope', type: 'material', stackSize: 999, sellPrice: 5 },
  paint: { name: 'Barn Paint', type: 'material', stackSize: 999, sellPrice: 10 },
  soil: { name: 'Rich Soil', type: 'material', stackSize: 999, sellPrice: 3 },
  clay: { name: 'Potter Clay', type: 'material', stackSize: 999, sellPrice: 7 },
  branch: { name: 'Tree Branch', type: 'material', stackSize: 999, sellPrice: 3 },
  resin: { name: 'Pine Resin', type: 'resource', stackSize: 99, sellPrice: 18 },
  birds_nest: { name: "Abandoned Bird's Nest", type: 'product', stackSize: 16, sellPrice: 32 },
  old_bottle: { name: 'Antique Glass Bottle', type: 'product', stackSize: 16, sellPrice: 48 },
  fossil: { name: 'Valley Fossil', type: 'product', stackSize: 16, sellPrice: 85 },
  worms: { name: 'Garden Worms', type: 'feed', stackSize: 99, sellPrice: 9 },
  tree_sapling: { name: 'Tree Sapling', type: 'seed', stackSize: 32, sellPrice: 12 },
};

export function xpThresholdForLevel(level: number): number {
  if (level <= 1) return 0;
  const table = [0, 0, 100, 260, 480, 760];
  if (level < table.length) return table[level];
  return 760 + (level - 5) * 340;
}

export function levelFromXp(xp: number): number {
  let lvl = 1;
  while (xp >= xpThresholdForLevel(lvl + 1) && lvl < 99) lvl++;
  return lvl;
}

export function computeDailyReward(level: number, nextStreak: number): { coins: number; streakBonus: number } {
  const safeLevel = Math.max(1, Math.min(99, Math.floor(level)));
  const clampedStreak = Math.max(1, Math.min(14, Math.floor(nextStreak)));
  const base = 50 + safeLevel * 10;
  const streakBonus = (clampedStreak - 1) * 15;
  return { coins: base + streakBonus, streakBonus };
}

export const SHIFT_DURATIONS_MIN = [120, 240, 480] as const;
export type ShiftDurationMin = (typeof SHIFT_DURATIONS_MIN)[number];

/**
 * Deterministic reward calculation reusing canonical crop yields, item sell prices, and builder speed multipliers.
 */
export function computeWorkerShiftReward(params: {
  workerId: FarmWorkerId;
  durationMin: ShiftDurationMin;
  tier: number;
  level: number;
  plotCount: number;
  cropId?: CropId | null;
}): {
  rewardCoins: number;
  rewardXp: number;
  tendedPlots: number;
  harvestedItems: number;
  cropItemId: string | null;
  cropName: string | null;
} {
  const safePlots = Math.max(1, Math.min(64, Math.floor(params.plotCount || 9)));
  const hours = params.durationMin / 60;
  if (params.workerId === 'water') {
    // June waters irrigated beds; value represents dry-prevention + soil productivity bonus.
    const tendedPlots = Math.min(safePlots * 2, Math.max(3, Math.round(safePlots * 0.45 * hours)));
    const rewardCoins = Math.max(15, tendedPlots * 6 + params.level * 4);
    const rewardXp = Math.max(8, tendedPlots * 2);
    return { rewardCoins, rewardXp, tendedPlots, harvestedItems: 0, cropItemId: null, cropName: null };
  }
  if (params.workerId === 'harvest') {
    // Rowan picks mature crops based on unlocked crops in canonical CROP_RULE_TABLE.
    const unlockedCrops = Object.values(CROP_RULE_TABLE).filter((c) => c.unlockLevel <= params.level);
    const chosen =
      (params.cropId && CROP_RULE_TABLE[params.cropId]?.unlockLevel <= params.level
        ? CROP_RULE_TABLE[params.cropId]
        : unlockedCrops[unlockedCrops.length - 1]) ?? CROP_RULE_TABLE.wheat;
    const cycles = Math.max(1, Math.floor((params.durationMin * 0.35) / Math.max(30, chosen.stageMinutes)));
    const tendedPlots = Math.min(safePlots, Math.max(2, Math.round(safePlots * 0.5)));
    const harvestedItems = Math.max(2, Math.min(48, Math.round(tendedPlots * chosen.harvestYield * 0.5 * cycles)));
    const rewardCoins = Math.max(25, Math.round(harvestedItems * chosen.sellPrice * 0.35));
    const rewardXp = Math.max(10, Math.round((rewardCoins / 10) * 1 + tendedPlots * 3));
    return {
      rewardCoins,
      rewardXp,
      tendedPlots,
      harvestedItems,
      cropItemId: chosen.cropItemId,
      cropName: chosen.name,
    };
  }
  // Construction crew tier progression value
  const tierSpec = WORKER_TIER_SPECS[Math.max(1, Math.min(3, Math.floor(params.tier || 1)))];
  const rewardCoins = Math.max(20, Math.round(hours * 18 * tierSpec.speedMultiplier));
  const rewardXp = Math.max(10, Math.round(hours * 8 * tierSpec.speedMultiplier));
  return {
    rewardCoins,
    rewardXp,
    tendedPlots: tierSpec.count,
    harvestedItems: 0,
    cropItemId: null,
    cropName: null,
  };
}

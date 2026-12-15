import type { ItemId } from './config';

export type AnimalId = 'chicken' | 'sheep' | 'cow' | 'pig' | 'horse' | 'dog' | 'duck' | 'goat';
export type AnimalAgeStage = 'baby' | 'young' | 'adult';
export type AnimalAIState =
  | 'idle'
  | 'wander'
  | 'graze'
  | 'go_to_food'
  | 'go_to_water'
  | 'sleep'
  | 'follow'
  | 'flee'
  | 'herd';

export type AnimalIdleSubBehavior =
  | 'stand'
  | 'graze'
  | 'look_around'
  | 'sit_lie'
  | 'scratch'
  | 'chew'
  | 'tail_flick'
  | 'peck'
  | 'hop';

export type ProductQuality = 'normal' | 'good' | 'excellent';

export type ShelterKind = 'chicken_coop' | 'barn' | 'stable' | 'pig_pen' | 'none';

export type StructureTypeId =
  | 'chicken_coop'
  | 'barn'
  | 'stable'
  | 'pig_pen'
  | 'feeding_trough'
  | 'water_trough'
  | 'hay_rack'
  | 'chicken_feeder'
  | 'wooden_fence'
  | 'stone_fence'
  | 'fence_gate';

export interface AnimalSpec {
  id: AnimalId;
  name: string;
  description: string;
  walkSpeed: number;
  runSpeed: number;
  size: { width: number; height: number; depth: number };
  collisionRadius: number;
  maxHealth: number;
  hungerRate: number; // Points lost per game hour
  thirstRate: number; // Points lost per game hour
  favouriteFood: ItemId[];
  acceptedFoods: ItemId[];
  productItem: 'egg' | 'wool' | 'milk' | 'truffle' | null;
  productTimeMinutes: number; // Game minutes between products
  growthDays: { babyToYoung: number; youngToAdult: number };
  lifespanDays: number | null;
  buyPrice: number;
  sellPrice: number;
  unlockLevel: number;
  shelterType: ShelterKind;
  capacityCost: number;
  variants: number;
  isQuadruped: boolean;
  hasSaddlePoint: boolean;
}

export interface StructureSpec {
  id: StructureTypeId;
  name: string;
  category: 'shelter' | 'trough' | 'fence';
  description: string;
  price: number;
  unlockLevel: number;
  capacity: number;
  shelterKind: ShelterKind;
  troughKind?: 'food' | 'water' | 'chicken_food' | 'hay';
  size: { width: number; depth: number; height: number };
  colliderRadius: number;
  doorOffset?: { x: number; z: number };
}

export interface HomeArea {
  x: number;
  z: number;
  radius: number;
  shelterId: string | null;
  polygon?: { x: number; z: number }[];
  enclosed: boolean;
}

export interface AnimalStats {
  hunger: number; // 0..100 (100 = full)
  thirst: number; // 0..100 (100 = hydrated)
  happiness: number; // 0..100
  health: number; // 0..100
  sick: boolean;
  cleanliness: number; // 0..100
}

export interface FenceSegment2D {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  length: number;
  isGate?: boolean;
  gateOpen?: boolean;
}

export interface EnclosedPasture {
  id: string;
  polygon: { x: number; z: number }[];
  centerX: number;
  centerZ: number;
  radius: number;
  area: number;
  capacity: number;
  hasOpenGate: boolean;
}

export const ANIMALS: Record<AnimalId, AnimalSpec> = {
  chicken: {
    id: 'chicken',
    name: 'Chicken',
    description: 'Cheerful laying hen. Pecks the ground and lays fresh eggs in coop nests.',
    walkSpeed: 1.65,
    runSpeed: 3.3,
    size: { width: 0.55, height: 0.72, depth: 0.62 },
    collisionRadius: 0.42,
    maxHealth: 100,
    hungerRate: 4.5,
    thirstRate: 5.2,
    favouriteFood: ['chicken_feed', 'grain'],
    acceptedFoods: ['chicken_feed', 'grain', 'crop_wheat', 'crop_corn', 'veg_scraps'],
    productItem: 'egg',
    productTimeMinutes: 360, // 6 game hours
    growthDays: { babyToYoung: 2, youngToAdult: 4 },
    lifespanDays: 60,
    buyPrice: 90,
    sellPrice: 65,
    unlockLevel: 4,
    shelterType: 'chicken_coop',
    capacityCost: 1,
    variants: 6, // hens then roosters
    isQuadruped: false,
    hasSaddlePoint: false,
  },
  sheep: {
    id: 'sheep',
    name: 'Sheep',
    description: 'Fluffy meadow grazer. Grows thick wool fleece ready for shearing.',
    walkSpeed: 1.85,
    runSpeed: 3.8,
    size: { width: 0.95, height: 1.05, depth: 1.25 },
    collisionRadius: 0.66,
    maxHealth: 100,
    hungerRate: 4.0,
    thirstRate: 4.4,
    favouriteFood: ['hay', 'crop_wheat'],
    acceptedFoods: ['hay', 'crop_wheat', 'grain', 'crop_carrot', 'veg_scraps'],
    productItem: 'wool',
    productTimeMinutes: 540, // 9 game hours to regrow full fleece
    growthDays: { babyToYoung: 3, youngToAdult: 6 },
    lifespanDays: 90,
    buyPrice: 240,
    sellPrice: 175,
    unlockLevel: 5,
    shelterType: 'barn',
    capacityCost: 1,
    variants: 4, // cream and warm ivory ewes, then rams
    isQuadruped: true,
    hasSaddlePoint: false,
  },
  pig: {
    id: 'pig',
    name: 'Pig',
    description: 'Playful pig that roots in mud and unearths valuable truffles in pastures.',
    walkSpeed: 1.9,
    runSpeed: 3.7,
    size: { width: 0.85, height: 0.85, depth: 1.22 },
    collisionRadius: 0.64,
    maxHealth: 100,
    hungerRate: 5.0,
    thirstRate: 4.8,
    favouriteFood: ['veg_scraps', 'crop_carrot', 'crop_pumpkin'],
    acceptedFoods: ['veg_scraps', 'crop_carrot', 'crop_tomato', 'crop_corn', 'crop_pumpkin', 'grain', 'hay'],
    productItem: 'truffle',
    productTimeMinutes: 600,
    growthDays: { babyToYoung: 3, youngToAdult: 6 },
    lifespanDays: 85,
    buyPrice: 310,
    sellPrice: 230,
    unlockLevel: 6,
    shelterType: 'pig_pen',
    capacityCost: 1,
    variants: 6,
    isQuadruped: true,
    hasSaddlePoint: false,
  },
  cow: {
    id: 'cow',
    name: 'Dairy Cow',
    description: 'Gentle spotted dairy cow. Produces rich milk when milked with a bucket.',
    walkSpeed: 1.6,
    runSpeed: 3.4,
    size: { width: 1.15, height: 1.5, depth: 1.85 },
    collisionRadius: 0.88,
    maxHealth: 100,
    hungerRate: 4.6,
    thirstRate: 5.0,
    favouriteFood: ['hay', 'crop_corn'],
    acceptedFoods: ['hay', 'crop_wheat', 'crop_corn', 'grain', 'crop_carrot'],
    productItem: 'milk',
    productTimeMinutes: 420,
    growthDays: { babyToYoung: 4, youngToAdult: 8 },
    lifespanDays: 120,
    buyPrice: 480,
    sellPrice: 350,
    unlockLevel: 7,
    shelterType: 'barn',
    capacityCost: 1,
    variants: 4, // dairy 0-1 and bull 2-3, black then brown
    isQuadruped: true,
    hasSaddlePoint: false,
  },
  horse: {
    id: 'horse',
    name: 'Horse',
    description: 'Swift ranch horse with a built-in saddle mount, ready for riding in a future stage.',
    walkSpeed: 2.35,
    runSpeed: 5.4,
    size: { width: 1.05, height: 2.05, depth: 2.05 },
    collisionRadius: 0.92,
    maxHealth: 100,
    hungerRate: 4.2,
    thirstRate: 4.8,
    favouriteFood: ['crop_carrot', 'hay'],
    acceptedFoods: ['hay', 'crop_carrot', 'grain', 'crop_wheat', 'crop_corn'],
    productItem: null,
    productTimeMinutes: 0,
    growthDays: { babyToYoung: 4, youngToAdult: 9 },
    lifespanDays: 150,
    buyPrice: 850,
    sellPrice: 640,
    unlockLevel: 8,
    shelterType: 'stable',
    capacityCost: 1,
    variants: 6, // original chestnut, grey and black slots followed by buckskin, bay and roan
    isQuadruped: true,
    hasSaddlePoint: true,
  },
  duck: {
    id: 'duck',
    name: 'Duck',
    description: 'Web-footed coop birds. Female ducks lay eggs.',
    walkSpeed: 1.65,
    runSpeed: 3.3,
    size: { width: 0.55, height: 0.72, depth: 0.62 },
    collisionRadius: 0.42,
    maxHealth: 100,
    hungerRate: 4.5,
    thirstRate: 5.2,
    favouriteFood: ['chicken_feed', 'grain'],
    acceptedFoods: ['chicken_feed', 'grain', 'crop_wheat', 'crop_corn', 'veg_scraps'],
    productItem: 'egg',
    productTimeMinutes: 360, // 6 game hours
    growthDays: { babyToYoung: 2, youngToAdult: 4 },
    lifespanDays: 60,
    buyPrice: 120,
    sellPrice: 75,
    unlockLevel: 4,
    shelterType: 'chicken_coop',
    capacityCost: 1,
    variants: 6, // ducks then drakes
    isQuadruped: false,
    hasSaddlePoint: false,
  },
  goat: {
    id: 'goat',
    name: 'Goat',
    description: 'Barn grazers. Milk adult does with a bucket.',
    walkSpeed: 1.6,
    runSpeed: 3.4,
    size: { width: 0.86, height: 1.47, depth: 1.54 },
    collisionRadius: 0.65,
    maxHealth: 100,
    hungerRate: 4.6,
    thirstRate: 5.0,
    favouriteFood: ['hay', 'crop_corn'],
    acceptedFoods: ['hay', 'crop_wheat', 'crop_corn', 'grain', 'crop_carrot'],
    productItem: 'milk',
    productTimeMinutes: 420,
    growthDays: { babyToYoung: 4, youngToAdult: 8 },
    lifespanDays: 120,
    buyPrice: 440,
    sellPrice: 290,
    unlockLevel: 5,
    shelterType: 'barn',
    capacityCost: 1,
    variants: 6, // does then bucks
    isQuadruped: true,
    hasSaddlePoint: false,
  },
  dog: {
    id: 'dog',
    name: 'Farm Dog',
    description: 'Loyal ranch companion that follows you around and can be told to stay. Guards against predators later.',
    walkSpeed: 2.8,
    runSpeed: 5.6,
    size: { width: 0.56, height: 0.78, depth: 0.96 },
    collisionRadius: 0.48,
    maxHealth: 100,
    hungerRate: 3.2,
    thirstRate: 3.6,
    favouriteFood: ['veg_scraps', 'grain'],
    acceptedFoods: ['veg_scraps', 'grain', 'crop_carrot', 'hay', 'chicken_feed'],
    productItem: null,
    productTimeMinutes: 0,
    growthDays: { babyToYoung: 2, youngToAdult: 5 },
    lifespanDays: null,
    buyPrice: 280,
    sellPrice: 180,
    unlockLevel: 2,
    shelterType: 'none',
    capacityCost: 0,
    variants: 4, // collie coats
    isQuadruped: true,
    hasSaddlePoint: false,
  },
};

export const ANIMAL_IDS: readonly AnimalId[] = ['chicken', 'sheep', 'pig', 'cow', 'horse', 'dog', 'duck', 'goat'];

export const ANIMAL_STRUCTURES: Record<StructureTypeId, StructureSpec> = {
  chicken_coop: {
    id: 'chicken_coop',
    name: 'Chicken Coop',
    category: 'shelter',
    description: 'Cozy stilted house with ramp, fenced run & nesting boxes. Houses up to 8 chickens.',
    price: 420,
    unlockLevel: 4,
    capacity: 8,
    shelterKind: 'chicken_coop',
    size: { width: 4.8, depth: 4.6, height: 2.9 },
    colliderRadius: 2.2,
    doorOffset: { x: 0, z: 2.85 },
  },
  barn: {
    id: 'barn',
    name: 'Red Barn',
    category: 'shelter',
    description: 'Classic red barn with hayloft and wide double doors. Houses cows, goats and sheep.',
    price: 1100,
    unlockLevel: 5,
    capacity: 12,
    shelterKind: 'barn',
    size: { width: 9.2, depth: 7.6, height: 9.4 },
    colliderRadius: 4.2,
    doorOffset: { x: 0, z: 4.9 },
  },
  pig_pen: {
    id: 'pig_pen',
    name: 'Pig Pen',
    category: 'shelter',
    description: 'Muddy fenced enclosure with a shaded wooden shelter. Houses up to 6 pigs.',
    price: 520,
    unlockLevel: 6,
    capacity: 6,
    shelterKind: 'pig_pen',
    size: { width: 6.2, depth: 5.4, height: 2.3 },
    colliderRadius: 2.8,
    doorOffset: { x: 0, z: 3.1 },
  },
  stable: {
    id: 'stable',
    name: 'Horse Stable',
    category: 'shelter',
    description: 'Timber horse stable with stalls and half-doors. Houses up to 4 horses.',
    price: 1450,
    unlockLevel: 8,
    capacity: 4,
    shelterKind: 'stable',
    size: { width: 7.8, depth: 5.4, height: 4.2 },
    colliderRadius: 3.5,
    doorOffset: { x: 0, z: 3.6 },
  },
  feeding_trough: {
    id: 'feeding_trough',
    name: 'Feeding Trough',
    category: 'trough',
    description: 'Fill with hay, grain, crops, or scraps so animals eat whenever hungry.',
    price: 85,
    unlockLevel: 1,
    capacity: 0,
    shelterKind: 'none',
    troughKind: 'food',
    size: { width: 2.0, depth: 0.9, height: 0.75 },
    colliderRadius: 0.85,
  },
  water_trough: {
    id: 'water_trough',
    name: 'Water Trough',
    category: 'trough',
    description: 'Fill with a Water Bucket or Watering Can so livestock stay hydrated.',
    price: 85,
    unlockLevel: 1,
    capacity: 0,
    shelterKind: 'none',
    troughKind: 'water',
    size: { width: 2.0, depth: 0.9, height: 0.72 },
    colliderRadius: 0.85,
  },
  hay_rack: {
    id: 'hay_rack',
    name: 'Hay Rack',
    category: 'trough',
    description: 'Elevated wooden hay feeder loved by sheep, cows, and horses.',
    price: 110,
    unlockLevel: 4,
    capacity: 0,
    shelterKind: 'none',
    troughKind: 'hay',
    size: { width: 1.9, depth: 1.0, height: 1.45 },
    colliderRadius: 0.9,
  },
  chicken_feeder: {
    id: 'chicken_feeder',
    name: 'Chicken Feeder',
    category: 'trough',
    description: 'Gravity grain hopper designed for chickens. Fill with Chicken Feed or Grain.',
    price: 75,
    unlockLevel: 4,
    capacity: 0,
    shelterKind: 'none',
    troughKind: 'chicken_food',
    size: { width: 0.95, depth: 0.95, height: 0.95 },
    colliderRadius: 0.52,
  },
  wooden_fence: {
    id: 'wooden_fence',
    name: 'Wooden Fence',
    category: 'fence',
    description: 'Place in a closed loop to create a safe pasture home area for livestock.',
    price: 25,
    unlockLevel: 1,
    capacity: 0,
    shelterKind: 'none',
    size: { width: 2.9, depth: 0.4, height: 1.2 },
    colliderRadius: 1.45,
  },
  stone_fence: {
    id: 'stone_fence',
    name: 'Stone Fence',
    category: 'fence',
    description: 'Sturdy low stone wall for enclosing pastures.',
    price: 55,
    unlockLevel: 3,
    capacity: 0,
    shelterKind: 'none',
    size: { width: 2.9, depth: 0.7, height: 1.1 },
    colliderRadius: 1.45,
  },
  fence_gate: {
    id: 'fence_gate',
    name: 'Pasture Gate',
    category: 'fence',
    description: 'Swinging wooden fence gate (press E to open/close). Blocks animals when shut.',
    price: 65,
    unlockLevel: 1,
    capacity: 0,
    shelterKind: 'none',
    size: { width: 2.9, depth: 0.45, height: 1.25 },
    colliderRadius: 1.45,
  },
};

export const STRUCTURE_IDS: readonly StructureTypeId[] = Object.keys(ANIMAL_STRUCTURES) as StructureTypeId[];

const DEFAULT_NAMES: Record<AnimalId, readonly string[]> = {
  chicken: ['Lily', 'Ginger', 'Jet', 'Frost', 'Copper', 'Onyx'],
  sheep: ['Woolly', 'Cloud', 'Fluffy', 'Mochi', 'Cotton', 'Clover', 'Bramble', 'Snowball'],
  cow: ['Hilda', 'Bessie', 'Buttercup', 'Maple', 'Moochi', 'Rosie', 'Hazel', 'Clara'],
  goat: ['Poppy', 'Cocoa', 'Fern', 'Cedar', 'Bruno', 'Flint'],
  duck: ['Pearl', 'Hazel', 'Olive', 'Cloud', 'Reed', 'Basil'],
  pig: ['Peaches', 'Rosie', 'Pepper', 'Toffee', 'Pip', 'Nutmeg'],
  horse: ['Maple', 'Pearl', 'Eclipse', 'Honey', 'Rowan', 'Bramble'],
  dog: ['Sunny', 'Scout', 'Rusty', 'Mist'],
};

export function pickDefaultAnimalName(animalId: AnimalId, index: number): string {
  const pool = DEFAULT_NAMES[animalId];
  const base = pool[index % pool.length];
  const cycle = Math.floor(index / pool.length);
  return cycle > 0 ? `${base} ${cycle + 1}` : base;
}

export function getAnimalAgeStage(ageDays: number, spec: AnimalSpec): AnimalAgeStage {
  if (ageDays < spec.growthDays.babyToYoung) return 'baby';
  if (ageDays < spec.growthDays.youngToAdult) return 'young';
  return 'adult';
}

export function computeProductQuality(happiness: number, health: number): ProductQuality {
  const score = happiness * 0.6 + health * 0.4;
  if (score >= 82 && health >= 75) return 'excellent';
  if (score >= 55 && health >= 55) return 'good';
  return 'normal';
}

export function getQualityProductItemId(
  product: 'egg' | 'wool' | 'milk' | 'truffle',
  quality: ProductQuality
): ItemId {
  return `${product}_${quality}` as ItemId;
}

export function computeAnimalSellPrice(
  spec: AnimalSpec,
  ageStage: AnimalAgeStage,
  health: number,
  happiness: number
): number {
  const ageMult = ageStage === 'adult' ? 1.0 : ageStage === 'young' ? 0.78 : 0.58;
  const conditionMult = 0.55 + (Math.max(0, Math.min(100, health)) / 100) * 0.25 + (Math.max(0, Math.min(100, happiness)) / 100) * 0.35;
  return Math.max(15, Math.round(spec.sellPrice * ageMult * conditionMult));
}

export function isFeedItemForAnimal(itemId: ItemId, animalId: AnimalId): boolean {
  const spec = ANIMALS[animalId];
  return spec.acceptedFoods.includes(itemId);
}

export function getFeedRestoreAmount(itemId: ItemId, spec: AnimalSpec): { hunger: number; happiness: number } {
  if (spec.favouriteFood.includes(itemId)) {
    return { hunger: 55, happiness: 14 };
  }
  if (spec.acceptedFoods.includes(itemId)) {
    return { hunger: 38, happiness: 7 };
  }
  return { hunger: 0, happiness: 0 };
}

export function isFoodItemForTrough(
  itemId: ItemId,
  troughKind: 'food' | 'water' | 'chicken_food' | 'hay'
): boolean {
  if (troughKind === 'water') {
    return itemId === 'water_bucket' || itemId === 'watering_can';
  }
  if (troughKind === 'chicken_food') {
    return itemId === 'chicken_feed' || itemId === 'grain' || itemId === 'crop_wheat' || itemId === 'crop_corn';
  }
  if (troughKind === 'hay') {
    return itemId === 'hay' || itemId === 'crop_wheat';
  }
  return (
    itemId === 'hay' ||
    itemId === 'grain' ||
    itemId === 'chicken_feed' ||
    itemId === 'veg_scraps' ||
    itemId === 'feed_bucket' ||
    itemId === 'crop_wheat' ||
    itemId === 'crop_carrot' ||
    itemId === 'crop_tomato' ||
    itemId === 'crop_corn' ||
    itemId === 'crop_pumpkin'
  );
}

/**
 * Pure per-tick animal needs update (hunger, thirst, cleanliness, happiness, health, sickness).
 */
export function stepAnimalNeeds(
  stats: AnimalStats,
  spec: AnimalSpec,
  dtGameMinutes: number,
  options: { hasSpace: boolean; shelteredAtNight: boolean; isNight: boolean; sickRoll?: number }
): { becameHungry: boolean; becameThirsty: boolean; becameSick: boolean } {
  const hours = dtGameMinutes / 60;
  if (hours <= 0) {
    return { becameHungry: false, becameThirsty: false, becameSick: false };
  }

  const prevHunger = stats.hunger;
  const prevThirst = stats.thirst;
  const prevSick = stats.sick;

  stats.hunger = Math.max(0, stats.hunger - spec.hungerRate * hours);
  stats.thirst = Math.max(0, stats.thirst - spec.thirstRate * hours);
  stats.cleanliness = Math.max(25, stats.cleanliness - 1.4 * hours);

  // Target happiness reflects food, water, space, cleanliness, and night shelter
  let targetHappiness = 40;
  if (stats.hunger > 45) targetHappiness += 22;
  else if (stats.hunger < 20) targetHappiness -= 24;
  if (stats.thirst > 45) targetHappiness += 18;
  else if (stats.thirst < 20) targetHappiness -= 22;
  if (options.hasSpace) targetHappiness += 10;
  else targetHappiness -= 12;
  if (stats.cleanliness > 55) targetHappiness += 10;
  else targetHappiness -= 14;
  if (options.isNight && !options.shelteredAtNight && spec.shelterType !== 'none') {
    targetHappiness -= 10;
  }
  if (stats.sick) targetHappiness -= 25;
  targetHappiness = Math.max(5, Math.min(100, targetHappiness));

  // Smooth drift toward target happiness (petting boosts stay above target for a while)
  const driftRate = stats.happiness > targetHappiness ? 2.2 : 3.2;
  const diff = targetHappiness - stats.happiness;
  stats.happiness = Math.max(0, Math.min(100, stats.happiness + Math.sign(diff) * Math.min(Math.abs(diff), driftRate * hours)));

  // Health drops if hunger or thirst hits 0, or while sick; recovers when fed & hydrated & healthy
  if (stats.hunger <= 0.1 || stats.thirst <= 0.1) {
    const starveRate = (stats.hunger <= 0.1 ? 5.5 : 0) + (stats.thirst <= 0.1 ? 6.5 : 0);
    stats.health = Math.max(10, stats.health - starveRate * hours);
  } else if (stats.sick) {
    stats.health = Math.max(15, stats.health - 3.0 * hours);
  } else if (stats.hunger >= 45 && stats.thirst >= 45 && stats.health < spec.maxHealth) {
    stats.health = Math.min(spec.maxHealth, stats.health + 4.5 * hours);
  }

  // Sickness chance when unhappy or dirty
  if (!stats.sick && (stats.happiness < 28 || stats.cleanliness < 35)) {
    const chance = 0.04 * hours;
    const roll = options.sickRoll ?? Math.random();
    if (roll < chance) {
      stats.sick = true;
    }
  }

  return {
    becameHungry: prevHunger >= 28 && stats.hunger < 28,
    becameThirsty: prevThirst >= 28 && stats.thirst < 28,
    becameSick: !prevSick && stats.sick,
  };
}

/**
 * Pure breeding eligibility check for two same-species adults in the same home area.
 */
export function checkBreedingEligibility(
  a: { species: AnimalId; variant?: number; ageStage: AnimalAgeStage; stats: AnimalStats; x: number; z: number; breedingCooldownDays: number },
  b: { species: AnimalId; variant?: number; ageStage: AnimalAgeStage; stats: AnimalStats; x: number; z: number; breedingCooldownDays: number },
  currentPenCount: number,
  penCapacity: number
): boolean {
  if (a.species !== b.species) return false;
  if (['chicken','duck','goat'].includes(a.species) && ((a.variant??0)>=3)===((b.variant??0)>=3)) return false;
  if (a.species==='sheep' && a.variant!==undefined && b.variant!==undefined && (a.variant>=2)===(b.variant>=2)) return false;
  if (a.species==='cow' && ((a.variant??0)>=2)===((b.variant??0)>=2)) return false;
  if (a.species === 'dog') return false;
  if (a.ageStage !== 'adult' || b.ageStage !== 'adult') return false;
  if (a.breedingCooldownDays > 0 || b.breedingCooldownDays > 0) return false;
  if (currentPenCount >= penCapacity) return false;
  if (a.stats.sick || b.stats.sick) return false;
  if (a.stats.happiness < 70 || b.stats.happiness < 70) return false;
  if (a.stats.hunger < 60 || b.stats.hunger < 60) return false;
  if (a.stats.thirst < 55 || b.stats.thirst < 55) return false;
  const dist = Math.hypot(a.x - b.x, a.z - b.z);
  return dist <= 5.5;
}

/**
 * Computes separation steering vector so animals never overlap each other.
 */
export function computeSeparationSteering(
  selfX: number,
  selfZ: number,
  selfRadius: number,
  others: readonly { x: number; z: number; radius: number }[],
  out: { x: number; z: number }
): { x: number; z: number } {
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < others.length; i++) {
    const o = others[i];
    const dx = selfX - o.x;
    const dz = selfZ - o.z;
    const minDist = selfRadius + o.radius + 0.22;
    const distSq = dx * dx + dz * dz;
    if (distSq > 0.0001 && distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      const push = (minDist - dist) / minDist;
      sx += (dx / dist) * push;
      sz += (dz / dist) * push;
    }
  }
  out.x = sx;
  out.z = sz;
  return out;
}

/**
 * Computes herding escape velocity when player holds Shift near an animal and walks behind it.
 */
export function computeHerdingDirection(
  animalX: number,
  animalZ: number,
  playerX: number,
  playerZ: number,
  herdingRadius = 4.6
): { active: boolean; dx: number; dz: number } {
  const dx = animalX - playerX;
  const dz = animalZ - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001 || dist > herdingRadius) {
    return { active: false, dx: 0, dz: 0 };
  }
  return { active: true, dx: dx / dist, dz: dz / dist };
}

/**
 * Computes avoidance steering so animals step out of the way of approaching vehicles.
 */
export function computeVehicleAvoidance(
  animalX: number,
  animalZ: number,
  vehicles: readonly { x: number; z: number; yaw: number; speed: number; radius: number }[]
): { active: boolean; dx: number; dz: number } {
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (Math.abs(v.speed) < 0.45) continue;
    const vx = Math.sin(v.yaw) * Math.sign(v.speed);
    const vz = Math.cos(v.yaw) * Math.sign(v.speed);
    const toAx = animalX - v.x;
    const toAz = animalZ - v.z;
    const dist = Math.hypot(toAx, toAz);
    const dangerR = v.radius + 3.4;
    if (dist > dangerR || dist < 0.001) continue;
    const ahead = toAx * vx + toAz * vz;
    if (ahead < -1.0) continue; // Behind the moving vehicle
    // Step sideways + slightly away from vehicle centerline
    const sideDot = toAx * -vz + toAz * vx;
    const sideSign = sideDot >= 0 ? 1 : -1;
    const dodgeX = -vz * sideSign * 0.85 + (toAx / dist) * 0.45;
    const dodgeZ = vx * sideSign * 0.85 + (toAz / dist) * 0.45;
    const len = Math.hypot(dodgeX, dodgeZ) || 1;
    return { active: true, dx: dodgeX / len, dz: dodgeZ / len };
  }
  return { active: false, dx: 0, dz: 0 };
}

/**
 * Point-in-polygon test (ray casting) for checking whether an animal is inside a fenced pasture loop.
 */
export function isPointInPolygon(px: number, pz: number, poly: readonly { x: number; z: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Detects closed fence loops from placed fence & gate segments by snapping nearby endpoints
 * into graph vertices and extracting simple cycles. Computes enclosed area, centroid, and capacity!
 */
export function detectEnclosedPastures(
  segments: readonly FenceSegment2D[],
  snapTolerance = 1.05
): EnclosedPasture[] {
  if (segments.length < 3) return [];

  interface Node {
    id: number;
    x: number;
    z: number;
    count: number;
  }
  const nodes: Node[] = [];

  const getOrAddNode = (x: number, z: number): number => {
    for (let i = 0; i < nodes.length; i++) {
      if (Math.hypot(nodes[i].x - x, nodes[i].z - z) <= snapTolerance) {
        nodes[i].x = (nodes[i].x * nodes[i].count + x) / (nodes[i].count + 1);
        nodes[i].z = (nodes[i].z * nodes[i].count + z) / (nodes[i].count + 1);
        nodes[i].count += 1;
        return i;
      }
    }
    const id = nodes.length;
    nodes.push({ id, x, z, count: 1 });
    return id;
  };

  interface Edge {
    u: number;
    v: number;
    isOpenGate: boolean;
  }
  const edges: Edge[] = [];
  const adj = new Map<number, { to: number; edgeIdx: number }[]>();

  for (const seg of segments) {
    const half = seg.length * 0.5;
    const dirX = Math.cos(seg.rotationY);
    const dirZ = -Math.sin(seg.rotationY);
    const ax = seg.x - dirX * half;
    const az = seg.z - dirZ * half;
    const bx = seg.x + dirX * half;
    const bz = seg.z + dirZ * half;
    const u = getOrAddNode(ax, az);
    const v = getOrAddNode(bx, bz);
    if (u === v) continue;
    const idx = edges.length;
    edges.push({ u, v, isOpenGate: Boolean(seg.isGate && seg.gateOpen) });
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.has(v)) adj.set(v, []);
    adj.get(u)!.push({ to: v, edgeIdx: idx });
    adj.get(v)!.push({ to: u, edgeIdx: idx });
  }

  // Extract connected components where every node in a cycle has degree >= 2
  const seenCycleKeys = new Set<string>();
  const pastures: EnclosedPasture[] = [];

  const maxDepth = 24;
  for (let start = 0; start < nodes.length; start++) {
    const neighbors = adj.get(start);
    if (!neighbors || neighbors.length < 2) continue;

    // Walk shortest simple cycles using BFS from each neighbor of `start`
    for (const first of neighbors) {
      const queue: { node: number; path: number[]; edgePath: number[] }[] = [
        { node: first.to, path: [start, first.to], edgePath: [first.edgeIdx] },
      ];
      const visited = new Set<number>([first.to]);
      let foundCycle: { path: number[]; edgePath: number[] } | null = null;

      while (queue.length > 0 && !foundCycle) {
        const cur = queue.shift()!;
        if (cur.path.length > maxDepth) continue;
        const nexts = adj.get(cur.node) ?? [];
        for (const n of nexts) {
          if (cur.edgePath.includes(n.edgeIdx)) continue;
          if (n.to === start && cur.path.length >= 3) {
            foundCycle = { path: cur.path, edgePath: [...cur.edgePath, n.edgeIdx] };
            break;
          }
          if (!visited.has(n.to) && n.to > start) {
            visited.add(n.to);
            queue.push({
              node: n.to,
              path: [...cur.path, n.to],
              edgePath: [...cur.edgePath, n.edgeIdx],
            });
          }
        }
      }

      if (foundCycle) {
        const key = [...foundCycle.path].sort((a, b) => a - b).join('-');
        if (seenCycleKeys.has(key)) continue;
        seenCycleKeys.add(key);

        const poly = foundCycle.path.map((idx) => ({ x: nodes[idx].x, z: nodes[idx].z }));
        // Shoelace area
        let area2 = 0;
        let cx = 0;
        let cz = 0;
        for (let i = 0; i < poly.length; i++) {
          const p0 = poly[i];
          const p1 = poly[(i + 1) % poly.length];
          area2 += p0.x * p1.z - p1.x * p0.z;
          cx += p0.x;
          cz += p0.z;
        }
        const area = Math.abs(area2) * 0.5;
        if (area < 4.0) continue;
        cx /= poly.length;
        cz /= poly.length;
        let avgR = 0;
        for (const p of poly) avgR += Math.hypot(p.x - cx, p.z - cz);
        avgR /= poly.length;

        const hasOpenGate = foundCycle.edgePath.some((eIdx) => edges[eIdx].isOpenGate);
        pastures.push({
          id: `pasture-${pastures.length + 1}`,
          polygon: poly,
          centerX: cx,
          centerZ: cz,
          radius: Math.max(1.8, avgR * 0.85),
          area,
          capacity: Math.max(2, Math.min(24, Math.floor(area / 6.5))),
          hasOpenGate,
        });
      }
    }
  }

  return pastures;
}

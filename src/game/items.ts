import * as THREE from 'three';
import type { CropId, ItemDefinition, ItemId } from './config';
import { CROPS } from './crops';
import type { MaterialLibrary } from './materials';

/**
 * Full ITEMS data table (tools, seeds, crops, resources, and products).
 * Easily extendable for future animal products, crafted goods, and machines.
 */
export const ITEMS: Record<ItemId, ItemDefinition> = {
  hoe: {
    id: 'hoe',
    name: 'Iron Hoe',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'hoe',
    description: 'Plows grass plots into rich tilled soil.',
  },
  watering_can: {
    id: 'watering_can',
    name: 'Watering Can',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'watering_can',
    description: 'Waters seeded and growing plots. Refill at the well or pond.',
  },
  sickle: {
    id: 'sickle',
    name: 'Harvest Sickle',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'sickle',
    description: 'Harvests ripe crops and cuts tall meadow grass into fresh Hay.',
  },
  axe: {
    id: 'axe',
    name: 'Wood Axe',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'axe',
    description: 'Chops trees on owned ranch land into Logs and Branches.',
  },
  steel_axe: {
    id: 'steel_axe',
    name: 'Steel Axe',
    type: 'tool',
    stackSize: 1,
    sellPrice: 120,
    buyPrice: 240,
    icon: 'steel_axe',
    description: 'Forged steel felling axe. Chops trees twice as fast as a Wood Axe.',
  },
  chainsaw: {
    id: 'chainsaw',
    name: 'Forestry Chainsaw',
    type: 'tool',
    stackSize: 1,
    sellPrice: 310,
    buyPrice: 620,
    icon: 'chainsaw',
    description: 'High-speed petrol chainsaw. Tears through large trees rapidly (uses fuel).',
  },
  pickaxe: {
    id: 'pickaxe',
    name: 'Stone Pickaxe',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'pickaxe',
    description: 'Mines limestone rocks around the ranch for Stone and Gravel.',
  },
  shovel: {
    id: 'shovel',
    name: 'Iron Shovel',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'shovel',
    description: 'Digs holes up to 3 levels deep, removes tree stumps, and helps create ponds.',
  },
  shears: {
    id: 'shears',
    name: 'Wool Shears',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'shears',
    description: 'Left-click a fluffy sheep to gently shear fresh wool fleece.',
  },
  milking_bucket: {
    id: 'milking_bucket',
    name: 'Milking Bucket',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'milking_bucket',
    description: 'Left-click a fed, happy Dairy Cow to milk fresh cream-top milk.',
  },
  feed_bucket: {
    id: 'feed_bucket',
    name: 'Feed Bucket',
    type: 'tool',
    stackSize: 1,
    sellPrice: 0,
    icon: 'feed_bucket',
    description: 'Handy scoop for pouring feed into troughs or hand-feeding livestock.',
  },
  seed_wheat: {
    id: 'seed_wheat',
    name: 'Wheat Seeds',
    type: 'seed',
    stackSize: 99,
    sellPrice: 5,
    icon: 'seed_wheat',
    description: 'Fast-growing golden grain.',
    cropId: 'wheat',
  },
  seed_carrot: {
    id: 'seed_carrot',
    name: 'Carrot Seeds',
    type: 'seed',
    stackSize: 99,
    sellPrice: 9,
    icon: 'seed_carrot',
    description: 'Crisp quick-growing orange roots.',
    cropId: 'carrot',
  },
  seed_tomato: {
    id: 'seed_tomato',
    name: 'Tomato Seeds',
    type: 'seed',
    stackSize: 99,
    sellPrice: 13,
    icon: 'seed_tomato',
    description: 'Leafy vines yielding plump red tomatoes.',
    cropId: 'tomato',
  },
  seed_corn: {
    id: 'seed_corn',
    name: 'Corn Seeds',
    type: 'seed',
    stackSize: 99,
    sellPrice: 18,
    icon: 'seed_corn',
    description: 'Tall sunny stalks with sweet golden cobs.',
    cropId: 'corn',
  },
  seed_strawberry: {
    id: 'seed_strawberry',
    name: 'Strawberry Seeds',
    type: 'seed',
    stackSize: 99,
    sellPrice: 26,
    icon: 'seed_strawberry',
    description: 'Low berry plant that keeps producing multiple harvests!',
    cropId: 'strawberry',
  },
  seed_pumpkin: {
    id: 'seed_pumpkin',
    name: 'Pumpkin Seeds',
    type: 'seed',
    stackSize: 99,
    sellPrice: 36,
    icon: 'seed_pumpkin',
    description: 'Slow-growing heirloom vine with prized orange pumpkins.',
    cropId: 'pumpkin',
  },
  crop_wheat: {
    id: 'crop_wheat',
    name: 'Golden Wheat',
    type: 'crop',
    stackSize: 99,
    sellPrice: CROPS.wheat.sellPrice,
    icon: 'crop_wheat',
    description: 'Freshly harvested golden wheat sheaf.',
    cropId: 'wheat',
  },
  crop_carrot: {
    id: 'crop_carrot',
    name: 'Fresh Carrot',
    type: 'crop',
    stackSize: 99,
    sellPrice: CROPS.carrot.sellPrice,
    icon: 'crop_carrot',
    description: 'Sweet crunchy farm-grown carrot.',
    cropId: 'carrot',
  },
  crop_tomato: {
    id: 'crop_tomato',
    name: 'Ripe Tomato',
    type: 'crop',
    stackSize: 99,
    sellPrice: CROPS.tomato.sellPrice,
    icon: 'crop_tomato',
    description: 'Juicy sun-ripened ranch tomato.',
    cropId: 'tomato',
  },
  crop_corn: {
    id: 'crop_corn',
    name: 'Sweet Corn',
    type: 'crop',
    stackSize: 99,
    sellPrice: CROPS.corn.sellPrice,
    icon: 'crop_corn',
    description: 'Golden sweet corn fresh off the stalk.',
    cropId: 'corn',
  },
  crop_strawberry: {
    id: 'crop_strawberry',
    name: 'Strawberry',
    type: 'crop',
    stackSize: 99,
    sellPrice: CROPS.strawberry.sellPrice,
    icon: 'crop_strawberry',
    description: 'Fragrant red ranch strawberries.',
    cropId: 'strawberry',
  },
  crop_pumpkin: {
    id: 'crop_pumpkin',
    name: 'Prize Pumpkin',
    type: 'crop',
    stackSize: 99,
    sellPrice: CROPS.pumpkin.sellPrice,
    icon: 'crop_pumpkin',
    description: 'Heavy, vibrant orange autumn pumpkin.',
    cropId: 'pumpkin',
  },
  hay: {
    id: 'hay',
    name: 'Fresh Hay',
    type: 'feed',
    stackSize: 99,
    sellPrice: 12,
    buyPrice: 18,
    icon: 'hay',
    description: 'Cut meadow grass dried for livestock troughs or hand-feeding.',
  },
  grain: {
    id: 'grain',
    name: 'Ranch Grain',
    type: 'feed',
    stackSize: 99,
    sellPrice: 14,
    buyPrice: 22,
    icon: 'grain',
    description: 'Hearty cracked grain enjoyed by chickens, cows, sheep, pigs, and horses.',
  },
  chicken_feed: {
    id: 'chicken_feed',
    name: 'Chicken Feed',
    type: 'feed',
    stackSize: 99,
    sellPrice: 10,
    buyPrice: 16,
    icon: 'chicken_feed',
    description: 'Nutritious golden poultry scratch for Chicken Feeders and hens.',
  },
  veg_scraps: {
    id: 'veg_scraps',
    name: 'Vegetable Scraps',
    type: 'feed',
    stackSize: 99,
    sellPrice: 8,
    buyPrice: 14,
    icon: 'veg_scraps',
    description: 'Crisp kitchen trimmings—a favourite treat for pigs and dogs.',
  },
  water_bucket: {
    id: 'water_bucket',
    name: 'Bucket of Water',
    type: 'feed',
    stackSize: 16,
    sellPrice: 6,
    buyPrice: 10,
    icon: 'water_bucket',
    description: 'Fresh well water. Left-click a Water Trough or thirsty animal.',
  },
  animal_medicine: {
    id: 'animal_medicine',
    name: 'Animal Tonic',
    type: 'medicine',
    stackSize: 16,
    sellPrice: 30,
    buyPrice: 65,
    icon: 'animal_medicine',
    description: 'Herbal veterinary tonic. Left-click a sick animal to cure it immediately.',
  },
  egg_normal: {
    id: 'egg_normal',
    name: 'Fresh Egg',
    type: 'product',
    stackSize: 99,
    sellPrice: 28,
    icon: 'egg_normal',
    description: 'Farm-fresh chicken egg ready for the Shipping Box.',
  },
  egg_good: {
    id: 'egg_good',
    name: 'Good Fresh Egg',
    type: 'product',
    stackSize: 99,
    sellPrice: 40,
    icon: 'egg_good',
    description: 'Rich amber-yolk egg from a well-cared-for hen.',
  },
  egg_excellent: {
    id: 'egg_excellent',
    name: 'Excellent Golden Egg',
    type: 'product',
    stackSize: 99,
    sellPrice: 56,
    icon: 'egg_excellent',
    description: 'Prize-quality egg laid by a joyful, thriving chicken.',
  },
  wool_normal: {
    id: 'wool_normal',
    name: 'Soft Wool',
    type: 'product',
    stackSize: 99,
    sellPrice: 68,
    icon: 'wool_normal',
    description: 'Cleanly sheared sheep fleece.',
  },
  wool_good: {
    id: 'wool_good',
    name: 'Good Fine Wool',
    type: 'product',
    stackSize: 99,
    sellPrice: 95,
    icon: 'wool_good',
    description: 'Plush thick fleece from a happy meadow sheep.',
  },
  wool_excellent: {
    id: 'wool_excellent',
    name: 'Excellent Merino Wool',
    type: 'product',
    stackSize: 99,
    sellPrice: 128,
    icon: 'wool_excellent',
    description: 'Silky premium fleece fetching top ranch market prices.',
  },
  milk_normal: {
    id: 'milk_normal',
    name: 'Fresh Milk',
    type: 'product',
    stackSize: 99,
    sellPrice: 75,
    icon: 'milk_normal',
    description: 'Wholesome jug of fresh dairy milk.',
  },
  milk_good: {
    id: 'milk_good',
    name: 'Good Cream Milk',
    type: 'product',
    stackSize: 99,
    sellPrice: 105,
    icon: 'milk_good',
    description: 'Rich creamy milk from a well-fed dairy cow.',
  },
  milk_excellent: {
    id: 'milk_excellent',
    name: 'Excellent Gold-Top Milk',
    type: 'product',
    stackSize: 99,
    sellPrice: 145,
    icon: 'milk_excellent',
    description: 'Velvety award-winning milk from an overjoyed cow.',
  },
  truffle_normal: {
    id: 'truffle_normal',
    name: 'Forest Truffle',
    type: 'product',
    stackSize: 99,
    sellPrice: 140,
    icon: 'truffle_normal',
    description: 'Earthy aromatic truffle sniffed out by a pasture pig.',
  },
  truffle_good: {
    id: 'truffle_good',
    name: 'Good Black Truffle',
    type: 'product',
    stackSize: 99,
    sellPrice: 195,
    icon: 'truffle_good',
    description: 'Prized gourmet truffle unearthed by a happy pig.',
  },
  truffle_excellent: {
    id: 'truffle_excellent',
    name: 'Excellent Royal Truffle',
    type: 'product',
    stackSize: 99,
    sellPrice: 265,
    icon: 'truffle_excellent',
    description: 'Rare chef-grade truffle worth a small fortune.',
  },
  cheese: {
    id: 'cheese',
    name: 'Farmhouse Cheese',
    type: 'product',
    stackSize: 99,
    sellPrice: 185,
    icon: 'cheese',
    description: 'Golden aged cheese wheel (artisan crafting coming in a future stage).',
  },
  bacon: {
    id: 'bacon',
    name: 'Smoked Bacon',
    type: 'product',
    stackSize: 99,
    sellPrice: 175,
    icon: 'bacon',
    description: 'Savory smokehouse specialty (artisan processing coming in a future stage).',
  },
  crate: {
    id: 'crate',
    name: 'Wooden Crate',
    type: 'product',
    stackSize: 16,
    sellPrice: 15,
    icon: 'crate',
    description: 'Sturdy slatted harvest crate.',
  },
  bucket: {
    id: 'bucket',
    name: 'Metal Bucket',
    type: 'product',
    stackSize: 16,
    sellPrice: 18,
    icon: 'bucket',
    description: 'Galvanized ranch bucket for water or milk.',
  },
  jerry_can: {
    id: 'jerry_can',
    name: 'Fuel Jerry Can',
    type: 'fuel',
    stackSize: 5,
    sellPrice: 45,
    icon: 'jerry_can',
    description: 'Portable fuel can (+40L). Click or press E near any vehicle to refuel.',
  },
  attachment_plow: {
    id: 'attachment_plow',
    name: 'Tractor Plow',
    type: 'attachment',
    stackSize: 1,
    sellPrice: 140,
    icon: 'attachment_plow',
    description: 'Press G near or inside a tractor to attach. Lowers with R to plow plots.',
  },
  attachment_seeder: {
    id: 'attachment_seeder',
    name: 'Seed Drill',
    type: 'attachment',
    stackSize: 1,
    sellPrice: 180,
    icon: 'attachment_seeder',
    description: 'Press G to attach to a tractor. Lowers with R to plant selected seeds.',
  },
  attachment_sprayer: {
    id: 'attachment_sprayer',
    name: 'Water Sprayer',
    type: 'attachment',
    stackSize: 1,
    sellPrice: 205,
    icon: 'attachment_sprayer',
    description: 'Press G to attach to a tractor. Lowers with R to spray water over plots.',
  },
  attachment_trailer: {
    id: 'attachment_trailer',
    name: 'Farm Trailer',
    type: 'attachment',
    stackSize: 1,
    sellPrice: 230,
    icon: 'attachment_trailer',
    description: 'Press G to hitch behind a tractor. Holds 12 stacks of crops or crates.',
  },
  // --- Stage 6: Building Materials ---
  log: {
    id: 'log',
    name: 'Timber Log',
    type: 'material',
    stackSize: 999,
    sellPrice: 6,
    buyPrice: 12,
    icon: 'log',
    description: 'Chopped timber log. Saw into Wood Planks at the Sawmill.',
  },
  wood_plank: {
    id: 'wood_plank',
    name: 'Wood Plank',
    type: 'material',
    stackSize: 999,
    sellPrice: 3,
    buyPrice: 6,
    icon: 'wood_plank',
    description: 'Sawn construction lumber milled from Logs at the Sawmill.',
  },
  stone: {
    id: 'stone',
    name: 'Stone Block',
    type: 'material',
    stackSize: 999,
    sellPrice: 5,
    buyPrice: 10,
    icon: 'stone',
    description: 'Mined quarry stone for foundations, walls, and masonry.',
  },
  gravel: {
    id: 'gravel',
    name: 'Crushed Gravel',
    type: 'material',
    stackSize: 999,
    sellPrice: 4,
    buyPrice: 8,
    icon: 'gravel',
    description: 'Crushed stone aggregate for rural roads and paving base.',
  },
  sand: {
    id: 'sand',
    name: 'Fine Sand',
    type: 'material',
    stackSize: 999,
    sellPrice: 4,
    buyPrice: 7,
    icon: 'sand',
    description: 'Washed builder sand for mortar, cement, and glass.',
  },
  brick: {
    id: 'brick',
    name: 'Clay Brick',
    type: 'material',
    stackSize: 999,
    sellPrice: 6,
    buyPrice: 12,
    icon: 'brick',
    description: 'Kiln-fired red masonry bricks for sturdy walls and chimneys.',
  },
  cement: {
    id: 'cement',
    name: 'Cement Bag',
    type: 'material',
    stackSize: 999,
    sellPrice: 8,
    buyPrice: 16,
    icon: 'cement',
    description: 'Heavy-duty Portland cement mix for foundations and kerbs.',
  },
  asphalt: {
    id: 'asphalt',
    name: 'Asphalt Mix',
    type: 'material',
    stackSize: 999,
    sellPrice: 10,
    buyPrice: 20,
    icon: 'asphalt',
    description: 'Dark bitumen surfacing mix for smooth paved ranch roads.',
  },
  nails: {
    id: 'nails',
    name: 'Iron Nails',
    type: 'material',
    stackSize: 999,
    sellPrice: 5,
    buyPrice: 10,
    icon: 'nails',
    description: 'Box of forged carpentry nails for framing and roofing.',
  },
  glass: {
    id: 'glass',
    name: 'Glass Pane',
    type: 'material',
    stackSize: 999,
    sellPrice: 12,
    buyPrice: 24,
    icon: 'glass',
    description: 'Clear window glass for cabins, cottages, and greenhouses.',
  },
  roof_shingles: {
    id: 'roof_shingles',
    name: 'Roof Shingles',
    type: 'material',
    stackSize: 999,
    sellPrice: 9,
    buyPrice: 18,
    icon: 'roof_shingles',
    description: 'Weatherproof roofing tiles for barns, houses, and sheds.',
  },
  iron_bar: {
    id: 'iron_bar',
    name: 'Iron Bar',
    type: 'material',
    stackSize: 999,
    sellPrice: 14,
    buyPrice: 28,
    icon: 'iron_bar',
    description: 'Smelted structural iron bar for metal fences, silos, and generators.',
  },
  rope: {
    id: 'rope',
    name: 'Hemp Rope',
    type: 'material',
    stackSize: 999,
    sellPrice: 5,
    buyPrice: 10,
    icon: 'rope',
    description: 'Braided ranch rope for rope fences, scaffolding, and wells.',
  },
  paint: {
    id: 'paint',
    name: 'Barn Paint',
    type: 'material',
    stackSize: 999,
    sellPrice: 10,
    buyPrice: 20,
    icon: 'paint',
    description: 'Weather-resistant exterior paint for finishing and repainting buildings.',
  },
  // --- Stage 8: Digging, Forestry & Rare Finds ---
  soil: {
    id: 'soil',
    name: 'Rich Soil',
    type: 'material',
    stackSize: 999,
    sellPrice: 3,
    buyPrice: 6,
    icon: 'soil',
    description: 'Freshly dug loam. Select and click a hole to fill it back in.',
  },
  clay: {
    id: 'clay',
    name: 'Potter Clay',
    type: 'material',
    stackSize: 999,
    sellPrice: 7,
    buyPrice: 14,
    icon: 'clay',
    description: 'Dense riverbank clay useful for firing red bricks or selling.',
  },
  branch: {
    id: 'branch',
    name: 'Tree Branch',
    type: 'material',
    stackSize: 999,
    sellPrice: 3,
    icon: 'branch',
    description: 'Kindling and sturdy branches gathered from felled trees.',
  },
  resin: {
    id: 'resin',
    name: 'Pine Resin',
    type: 'resource',
    stackSize: 99,
    sellPrice: 18,
    icon: 'resin',
    description: 'Fragrant amber sap collected from felled pines and orchard trees.',
  },
  birds_nest: {
    id: 'birds_nest',
    name: "Abandoned Bird's Nest",
    type: 'product',
    stackSize: 16,
    sellPrice: 32,
    icon: 'birds_nest',
    description: 'Delicate woven twig nest tumbled from high branches.',
  },
  old_bottle: {
    id: 'old_bottle',
    name: 'Antique Glass Bottle',
    type: 'product',
    stackSize: 16,
    sellPrice: 48,
    icon: 'old_bottle',
    description: 'Sun-tinted vintage bottle unearthed while digging.',
  },
  fossil: {
    id: 'fossil',
    name: 'Valley Fossil',
    type: 'product',
    stackSize: 16,
    sellPrice: 85,
    icon: 'fossil',
    description: 'Spiral ammonite imprint preserved in deep valley stone.',
  },
  worms: {
    id: 'worms',
    name: 'Garden Worms',
    type: 'feed',
    stackSize: 99,
    sellPrice: 9,
    icon: 'worms',
    description: 'Wriggly soil helpers—chickens love them as a treat!',
  },
  tree_sapling: {
    id: 'tree_sapling',
    name: 'Tree Sapling',
    type: 'seed',
    stackSize: 32,
    sellPrice: 12,
    buyPrice: 28,
    icon: 'tree_sapling',
    description: 'Plant in dug ground to grow a fresh oak, maple, pine, or blossom tree.',
  },
};

export interface ForestryToolSpec {
  id: 'wood_axe' | 'steel_axe' | 'chainsaw' | 'tree_cutter_machine';
  itemId?: ItemId;
  vehicleId?: 'tree_cutter_machine';
  name: string;
  damagePerHit: number;
  cooldownSec: number;
  stumpDamage: number;
  fuelPerUse: number;
  requiredLevel: number;
  buyPrice: number;
  craftRecipe?: { itemId: ItemId; count: number }[];
  description: string;
}

export const TOOLS: Record<ForestryToolSpec['id'], ForestryToolSpec> = {
  wood_axe: {
    id: 'wood_axe',
    itemId: 'axe',
    name: 'Wood Axe',
    damagePerHit: 18,
    cooldownSec: 0.56,
    stumpDamage: 8,
    fuelPerUse: 0,
    requiredLevel: 1,
    buyPrice: 0,
    description: 'Reliable starter axe. Takes several swings to fell mature trees.',
  },
  steel_axe: {
    id: 'steel_axe',
    itemId: 'steel_axe',
    name: 'Steel Axe',
    damagePerHit: 36,
    cooldownSec: 0.44,
    stumpDamage: 16,
    fuelPerUse: 0,
    requiredLevel: 2,
    buyPrice: 240,
    craftRecipe: [
      { itemId: 'iron_bar', count: 3 },
      { itemId: 'wood_plank', count: 2 },
    ],
    description: 'Tempered steel head that bites twice as deep into timber.',
  },
  chainsaw: {
    id: 'chainsaw',
    itemId: 'chainsaw',
    name: 'Forestry Chainsaw',
    damagePerHit: 62,
    cooldownSec: 0.28,
    stumpDamage: 30,
    fuelPerUse: 2.5,
    requiredLevel: 3,
    buyPrice: 620,
    craftRecipe: [
      { itemId: 'iron_bar', count: 6 },
      { itemId: 'nails', count: 4 },
      { itemId: 'jerry_can', count: 1 },
    ],
    description: 'Motorized saw that slices through thick trunks rapidly (uses fuel).',
  },
  tree_cutter_machine: {
    id: 'tree_cutter_machine',
    vehicleId: 'tree_cutter_machine',
    name: 'Tree Cutting Machine',
    damagePerHit: 125,
    cooldownSec: 0.35,
    stumpDamage: 100,
    fuelPerUse: 1.8,
    requiredLevel: 4,
    buyPrice: 2800,
    description: 'Heavy forestry harvester with front hydraulic saw head. Fells & clears fast!',
  },
};

export function getForestryToolForItem(itemId: ItemId | null): ForestryToolSpec | null {
  if (itemId === 'axe') return TOOLS.wood_axe;
  if (itemId === 'steel_axe') return TOOLS.steel_axe;
  if (itemId === 'chainsaw') return TOOLS.chainsaw;
  return null;
}

export const ITEM_IDS: readonly ItemId[] = Object.keys(ITEMS) as ItemId[];

export function isSeedItem(itemId: ItemId): boolean {
  return ITEMS[itemId]?.type === 'seed';
}

export function isToolItem(itemId: ItemId): boolean {
  return ITEMS[itemId]?.type === 'tool';
}

export function getSeedItemIdForCrop(cropId: CropId): ItemId {
  return CROPS[cropId].seedItemId;
}

/**
 * Builds composite low-poly 3D meshes (3-8 parts each, bottom-center grounded or tool-grip aligned)
 * for tools, seeds, crops, resources, and props using shared geometries & materials.
 */
export function buildItemMesh(kind: ItemId, mats: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = `item-${kind}`;
  const { geo } = mats;

  // --- Farming Tools (grip origin at bottom of handle for clean right-hand attachment) ---
  if (kind === 'hoe') {
    const handle = new THREE.Mesh(geo.cylinder(0.036, 0.04, 1.12, 6), mats.woodLight);
    handle.position.set(0, 0.48, 0);
    handle.castShadow = true;
    group.add(handle);

    const collar = new THREE.Mesh(geo.cylinder(0.052, 0.052, 0.1, 6), mats.metalDark);
    collar.position.set(0, 1.0, 0);
    group.add(collar);

    const blade = new THREE.Mesh(geo.box(0.24, 0.055, 0.34), mats.metalSteel);
    blade.position.set(0, 1.01, 0.16);
    blade.rotation.x = 0.25;
    blade.castShadow = true;
    group.add(blade);

    const tip = new THREE.Mesh(geo.box(0.22, 0.03, 0.09), mats.metalDark);
    tip.position.set(0, 0.96, 0.34);
    tip.rotation.x = 0.45;
    group.add(tip);
    return group;
  }

  if (kind === 'watering_can') {
    const canMat = mats.getFlatMaterial(0x3a82c4, 0.42, 0.35);
    const body = new THREE.Mesh(geo.cylinder(0.22, 0.24, 0.38, 10), canMat);
    body.position.set(0, 0.2, 0.18);
    body.castShadow = true;
    group.add(body);

    const rim = new THREE.Mesh(geo.torus(0.22, 0.022, 6, 10), mats.metalSteel);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.39, 0.18);
    group.add(rim);

    const spout = new THREE.Mesh(geo.cylinder(0.035, 0.06, 0.42, 6), canMat);
    spout.position.set(0, 0.24, 0.5);
    spout.rotation.x = 0.95;
    spout.castShadow = true;
    group.add(spout);

    const rose = new THREE.Mesh(geo.cylinder(0.085, 0.04, 0.09, 7), mats.tractorYellow);
    rose.position.set(0, 0.37, 0.69);
    rose.rotation.x = 0.95;
    group.add(rose);

    const handle = new THREE.Mesh(geo.torus(0.18, 0.024, 6, 10, Math.PI * 1.15), mats.metalSteel);
    handle.rotation.y = Math.PI / 2;
    handle.position.set(0, 0.28, -0.02);
    group.add(handle);
    return group;
  }

  if (kind === 'sickle') {
    const grip = new THREE.Mesh(geo.cylinder(0.04, 0.045, 0.34, 6), mats.woodMedium);
    grip.position.set(0, 0.16, 0);
    grip.castShadow = true;
    group.add(grip);

    const ferrule = new THREE.Mesh(geo.cylinder(0.048, 0.048, 0.06, 6), mats.tractorYellow);
    ferrule.position.set(0, 0.33, 0);
    group.add(ferrule);

    const blade1 = new THREE.Mesh(geo.box(0.04, 0.28, 0.09), mats.metalSteel);
    blade1.position.set(0, 0.47, 0.06);
    blade1.rotation.x = 0.35;
    blade1.castShadow = true;
    group.add(blade1);

    const blade2 = new THREE.Mesh(geo.box(0.035, 0.32, 0.08), mats.metalSteel);
    blade2.position.set(0, 0.6, 0.24);
    blade2.rotation.x = 1.25;
    blade2.castShadow = true;
    group.add(blade2);

    const tip = new THREE.Mesh(geo.cone(0.042, 0.16, 4), mats.metalSteel);
    tip.position.set(0, 0.56, 0.43);
    tip.rotation.x = 2.05;
    group.add(tip);
    return group;
  }

  if (kind === 'axe' || kind === 'steel_axe') {
    const isSteel = kind === 'steel_axe';
    const handle = new THREE.Mesh(
      geo.cylinder(0.032, 0.042, 1.06, 7),
      isSteel ? mats.woodDark : mats.woodMedium
    );
    handle.position.set(0, 0.46, 0);
    handle.castShadow = true;
    const gripWrap = new THREE.Mesh(geo.cylinder(0.045, 0.046, 0.24, 7), mats.twineBrown);
    gripWrap.position.set(0, 0.16, 0);
    const poll = new THREE.Mesh(geo.box(0.085, 0.14, 0.14), isSteel ? mats.metalSteel : mats.metalDark);
    poll.position.set(0, 0.92, -0.02);
    poll.castShadow = true;
    const cheek = new THREE.Mesh(
      geo.box(0.065, 0.24, 0.22),
      isSteel ? mats.getFlatMaterial(0xdbe4ec, 0.28, 0.72) : mats.metalSteel
    );
    cheek.position.set(0, 0.92, 0.12);
    cheek.castShadow = true;
    const bit = new THREE.Mesh(
      geo.box(0.028, 0.3, 0.11),
      isSteel ? mats.getFlatMaterial(0xf2f7fb, 0.22, 0.8) : mats.metalDark
    );
    bit.position.set(0, 0.92, 0.25);
    group.add(handle, gripWrap, poll, cheek, bit);
    return group;
  }

  if (kind === 'chainsaw') {
    const body = new THREE.Mesh(geo.box(0.24, 0.24, 0.36), mats.getFlatMaterial(0xe05a1e, 0.42, 0.15));
    body.position.set(0, 0.2, 0.08);
    body.castShadow = true;
    const motorVent = new THREE.Mesh(geo.box(0.26, 0.14, 0.18), mats.metalDark);
    motorVent.position.set(0, 0.2, 0.06);
    const topHandle = new THREE.Mesh(geo.torus(0.14, 0.024, 6, 10, Math.PI), mats.tireRubber);
    topHandle.position.set(0, 0.31, 0.06);
    const rearGrip = new THREE.Mesh(geo.box(0.08, 0.14, 0.18), mats.tireRubber);
    rearGrip.position.set(0, 0.16, -0.14);
    const bar = new THREE.Mesh(geo.box(0.03, 0.11, 0.56), mats.metalSteel);
    bar.position.set(0, 0.18, 0.5);
    bar.castShadow = true;
    const chain = new THREE.Mesh(geo.box(0.042, 0.128, 0.58), mats.metalDark);
    chain.position.set(0, 0.18, 0.5);
    const tipNose = new THREE.Mesh(geo.cylinder(0.056, 0.056, 0.036, 8), mats.tractorYellow);
    tipNose.rotation.z = Math.PI / 2;
    tipNose.position.set(0, 0.18, 0.78);
    group.add(body, motorVent, topHandle, rearGrip, bar, chain, tipNose);
    return group;
  }

  if (kind === 'shovel') {
    const shaft = new THREE.Mesh(geo.cylinder(0.032, 0.036, 1.02, 7), mats.woodLight);
    shaft.position.set(0, 0.5, 0);
    shaft.castShadow = true;
    const dGripBar = new THREE.Mesh(geo.cylinder(0.024, 0.024, 0.18, 6), mats.woodDark);
    dGripBar.rotation.z = Math.PI / 2;
    dGripBar.position.set(0, 0.02, 0);
    const collar = new THREE.Mesh(geo.cylinder(0.044, 0.052, 0.14, 7), mats.metalDark);
    collar.position.set(0, 0.96, 0);
    const blade = new THREE.Mesh(geo.box(0.24, 0.28, 0.04), mats.metalSteel);
    blade.position.set(0, 1.12, 0.03);
    blade.rotation.x = 0.14;
    blade.castShadow = true;
    const bladeTip = new THREE.Mesh(geo.cone(0.125, 0.16, 4), mats.metalSteel);
    bladeTip.rotation.y = Math.PI / 4;
    bladeTip.scale.set(1.2, 1.0, 0.28);
    bladeTip.position.set(0, 1.32, 0.06);
    bladeTip.rotation.x = 0.14;
    const stepLip = new THREE.Mesh(geo.box(0.26, 0.035, 0.07), mats.metalDark);
    stepLip.position.set(0, 1.0, 0.01);
    group.add(shaft, dGripBar, collar, blade, bladeTip, stepLip);
    return group;
  }

  if (kind === 'pickaxe') {
    const handle = new THREE.Mesh(geo.cylinder(0.034, 0.04, 1.06, 7), mats.woodLight);
    handle.position.set(0, 0.46, 0);
    handle.castShadow = true;
    const grip = new THREE.Mesh(geo.cylinder(0.044, 0.044, 0.22, 7), mats.twineBrown);
    grip.position.set(0, 0.14, 0);
    const hub = new THREE.Mesh(geo.box(0.11, 0.13, 0.16), mats.metalDark);
    hub.position.set(0, 0.95, 0);
    const frontPick = new THREE.Mesh(geo.cone(0.055, 0.36, 5), mats.metalSteel);
    frontPick.rotation.x = Math.PI * 0.56;
    frontPick.position.set(0, 0.92, 0.22);
    frontPick.castShadow = true;
    const backPick = new THREE.Mesh(geo.box(0.08, 0.06, 0.26), mats.metalSteel);
    backPick.rotation.x = -0.18;
    backPick.position.set(0, 0.93, -0.16);
    backPick.castShadow = true;
    group.add(handle, grip, hub, frontPick, backPick);
    return group;
  }

  if (kind === 'soil' || kind === 'clay') {
    const mat =
      kind === 'clay'
        ? mats.getFlatMaterial(0xb46d4c, 0.88, 0.02)
        : mats.getFlatMaterial(0x6e4b30, 0.95, 0.0);
    const mound = new THREE.Mesh(geo.dodecahedron(0.24, 0), mat);
    mound.scale.set(1.25, 0.65, 1.15);
    mound.position.y = 0.14;
    mound.castShadow = true;
    const clod = new THREE.Mesh(geo.dodecahedron(0.12, 0), mat);
    clod.position.set(0.16, 0.09, 0.12);
    group.add(mound, clod);
    return group;
  }

  if (kind === 'branch') {
    const main = new THREE.Mesh(geo.cylinder(0.04, 0.055, 0.62, 6), mats.bark);
    main.rotation.z = Math.PI / 2 - 0.15;
    main.position.y = 0.08;
    main.castShadow = true;
    const twig = new THREE.Mesh(geo.cylinder(0.02, 0.032, 0.28, 5), mats.bark);
    twig.rotation.z = 0.7;
    twig.position.set(0.12, 0.14, 0.04);
    const leaf = new THREE.Mesh(geo.dodecahedron(0.07, 0), mats.leafAccent);
    leaf.position.set(0.24, 0.22, 0.05);
    group.add(main, twig, leaf);
    return group;
  }

  if (kind === 'resin') {
    const drop = new THREE.Mesh(geo.dodecahedron(0.16, 0), mats.getFlatMaterial(0xe39b24, 0.25, 0.1));
    drop.scale.set(0.9, 1.2, 0.9);
    drop.position.y = 0.16;
    drop.castShadow = true;
    group.add(drop);
    return group;
  }

  if (kind === 'birds_nest') {
    const bowl = new THREE.Mesh(geo.torus(0.17, 0.065, 6, 10), mats.twineBrown);
    bowl.rotation.x = Math.PI / 2;
    bowl.position.y = 0.08;
    bowl.castShadow = true;
    const egg1 = new THREE.Mesh(geo.sphere(0.055, 6, 5), mats.getFlatMaterial(0x9cd3e8, 0.4));
    egg1.position.set(-0.04, 0.1, 0.02);
    const egg2 = new THREE.Mesh(geo.sphere(0.052, 6, 5), mats.getFlatMaterial(0x9cd3e8, 0.4));
    egg2.position.set(0.05, 0.1, -0.02);
    group.add(bowl, egg1, egg2);
    return group;
  }

  if (kind === 'old_bottle') {
    const body = new THREE.Mesh(geo.cylinder(0.1, 0.11, 0.34, 8), mats.getFlatMaterial(0x63a69f, 0.22, 0.15));
    body.position.y = 0.17;
    body.castShadow = true;
    const neck = new THREE.Mesh(geo.cylinder(0.042, 0.065, 0.14, 8), mats.getFlatMaterial(0x63a69f, 0.22, 0.15));
    neck.position.y = 0.4;
    const cork = new THREE.Mesh(geo.cylinder(0.04, 0.036, 0.06, 6), mats.woodMedium);
    cork.position.y = 0.48;
    group.add(body, neck, cork);
    return group;
  }

  if (kind === 'fossil') {
    const rock = new THREE.Mesh(geo.cylinder(0.2, 0.22, 0.09, 8), mats.stone);
    rock.position.y = 0.05;
    rock.castShadow = true;
    const spiral = new THREE.Mesh(geo.torus(0.1, 0.028, 6, 12), mats.barnTrim);
    spiral.rotation.x = Math.PI / 2;
    spiral.position.y = 0.1;
    group.add(rock, spiral);
    return group;
  }

  if (kind === 'worms') {
    const wormMat = mats.getFlatMaterial(0xc96b67, 0.55);
    const dirt = new THREE.Mesh(geo.cylinder(0.18, 0.2, 0.07, 8), mats.getFlatMaterial(0x6e4b30, 0.95));
    dirt.position.y = 0.04;
    const w1 = new THREE.Mesh(geo.torus(0.09, 0.022, 5, 10, Math.PI * 1.4), wormMat);
    w1.rotation.x = Math.PI / 2;
    w1.position.set(-0.02, 0.09, 0);
    group.add(dirt, w1);
    return group;
  }

  if (kind === 'tree_sapling') {
    const pot = new THREE.Mesh(geo.cylinder(0.14, 0.1, 0.18, 8), mats.roofTerracotta);
    pot.position.y = 0.09;
    pot.castShadow = true;
    const stem = new THREE.Mesh(geo.cylinder(0.022, 0.032, 0.34, 6), mats.bark);
    stem.position.y = 0.3;
    const crown = new THREE.Mesh(geo.dodecahedron(0.16, 0), mats.leafMid);
    crown.position.y = 0.5;
    crown.castShadow = true;
    group.add(pot, stem, crown);
    return group;
  }

  // --- Stage 6 Building Material Ground/Icon Meshes ---
  if (kind === 'log') {
    const cyl = new THREE.Mesh(geo.cylinder(0.14, 0.16, 0.58, 7), mats.bark);
    cyl.rotation.z = Math.PI / 2;
    cyl.position.y = 0.16;
    cyl.castShadow = true;
    const endCap = new THREE.Mesh(geo.cylinder(0.12, 0.12, 0.6, 7), mats.woodLight);
    endCap.rotation.z = Math.PI / 2;
    endCap.position.y = 0.16;
    group.add(cyl, endCap);
    return group;
  }

  if (kind === 'wood_plank') {
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(geo.box(0.54, 0.07, 0.16), i % 2 === 0 ? mats.woodLight : mats.woodMedium);
      p.position.set(0, 0.04 + i * 0.075, (i - 1) * 0.03);
      p.rotation.y = (i - 1) * 0.08;
      p.castShadow = true;
      group.add(p);
    }
    return group;
  }

  if (kind === 'stone' || kind === 'gravel' || kind === 'sand') {
    const mat =
      kind === 'sand'
        ? mats.sandShore
        : kind === 'gravel'
          ? mats.stoneDark
          : mats.stone;
    const main = new THREE.Mesh(geo.dodecahedron(0.22, 0), mat);
    main.scale.set(1.2, 0.78, 1.0);
    main.position.y = 0.16;
    main.castShadow = true;
    const sub = new THREE.Mesh(geo.dodecahedron(0.13, 0), mat);
    sub.position.set(0.16, 0.1, 0.12);
    group.add(main, sub);
    return group;
  }

  if (kind === 'brick' || kind === 'roof_shingles') {
    const mat = kind === 'brick' ? mats.barnRed : mats.roofTerracotta;
    for (let i = 0; i < 2; i++) {
      const b = new THREE.Mesh(geo.box(0.36, 0.12, 0.18), mat);
      b.position.set(0, 0.07 + i * 0.125, i * 0.04);
      b.rotation.y = i * 0.2;
      b.castShadow = true;
      group.add(b);
    }
    return group;
  }

  if (kind === 'cement' || kind === 'asphalt') {
    const mat = kind === 'asphalt' ? mats.tireRubber : mats.stone;
    const bag = new THREE.Mesh(geo.box(0.38, 0.22, 0.28), mat);
    bag.position.y = 0.12;
    bag.castShadow = true;
    const label = new THREE.Mesh(geo.box(0.24, 0.23, 0.14), mats.barnTrim);
    label.position.y = 0.12;
    group.add(bag, label);
    return group;
  }

  if (kind === 'nails' || kind === 'iron_bar') {
    const b1 = new THREE.Mesh(geo.box(0.46, 0.09, 0.12), mats.metalSteel);
    b1.position.y = 0.06;
    b1.castShadow = true;
    const b2 = new THREE.Mesh(geo.box(0.46, 0.09, 0.12), mats.metalDark);
    b2.position.set(0.03, 0.14, 0.04);
    b2.rotation.y = 0.25;
    group.add(b1, b2);
    return group;
  }

  if (kind === 'glass') {
    const pane = new THREE.Mesh(geo.box(0.42, 0.36, 0.05), mats.glassCab);
    pane.position.y = 0.2;
    const frame = new THREE.Mesh(geo.box(0.46, 0.05, 0.07), mats.woodLight);
    frame.position.y = 0.03;
    group.add(pane, frame);
    return group;
  }

  if (kind === 'rope') {
    const coil = new THREE.Mesh(geo.torus(0.18, 0.06, 6, 12), mats.rope);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = 0.07;
    coil.castShadow = true;
    group.add(coil);
    return group;
  }

  if (kind === 'paint') {
    const tin = new THREE.Mesh(geo.cylinder(0.16, 0.16, 0.3, 10), mats.metalSteel);
    tin.position.y = 0.15;
    tin.castShadow = true;
    const stripe = new THREE.Mesh(geo.cylinder(0.165, 0.165, 0.11, 10), mats.tractorYellow);
    stripe.position.y = 0.17;
    group.add(tin, stripe);
    return group;
  }

  // --- Seed Bags (Burlap pouch with crop-colored emblem patch) ---
  if (kind.startsWith('seed_')) {
    const cropId = ITEMS[kind].cropId as CropId;
    const accent = mats.getFlatMaterial(CROPS[cropId].colors.seedTint, 0.72, 0);
    const sackBody = new THREE.Mesh(geo.dodecahedron(0.26, 0), mats.burlap);
    sackBody.scale.set(1.05, 1.12, 0.9);
    sackBody.position.y = 0.26;
    sackBody.castShadow = true;
    group.add(sackBody);

    const tie = new THREE.Mesh(geo.torus(0.11, 0.024, 6, 10), mats.twineBrown);
    tie.rotation.x = Math.PI / 2;
    tie.position.y = 0.5;
    group.add(tie);

    const topRuffle = new THREE.Mesh(geo.cone(0.16, 0.16, 7), mats.burlap);
    topRuffle.rotation.x = Math.PI;
    topRuffle.position.y = 0.57;
    group.add(topRuffle);

    const patch = new THREE.Mesh(geo.box(0.18, 0.16, 0.05), mats.awningWhite);
    patch.position.set(0, 0.27, 0.23);
    group.add(patch);

    const emblem = new THREE.Mesh(geo.dodecahedron(0.065, 0), accent);
    emblem.position.set(0, 0.27, 0.27);
    group.add(emblem);
    return group;
  }

  // --- Harvested Crops & Hay ---
  if (kind === 'crop_wheat') {
    const bundle = new THREE.Mesh(geo.cylinder(0.14, 0.18, 0.54, 7), mats.hayGold);
    bundle.position.y = 0.27;
    bundle.rotation.z = 0.22;
    bundle.castShadow = true;
    group.add(bundle);
    const tie = new THREE.Mesh(geo.torus(0.14, 0.022, 5, 10), mats.barnRed);
    tie.rotation.x = Math.PI / 2;
    tie.position.y = 0.26;
    group.add(tie);
    const top = new THREE.Mesh(geo.cone(0.18, 0.22, 6), mats.getFlatMaterial(0xf5cf5b, 0.82, 0));
    top.position.set(-0.06, 0.55, 0);
    group.add(top);
    return group;
  }

  if (kind === 'crop_carrot') {
    const orange = mats.getFlatMaterial(0xf07824, 0.72, 0);
    const root = new THREE.Mesh(geo.cone(0.12, 0.42, 6), orange);
    root.rotation.x = Math.PI;
    root.position.y = 0.22;
    root.castShadow = true;
    group.add(root);
    const top = new THREE.Mesh(geo.cone(0.12, 0.22, 5), mats.leafAccent);
    top.position.y = 0.5;
    group.add(top);
    return group;
  }

  if (kind === 'crop_tomato') {
    const red = mats.getFlatMaterial(0xd93026, 0.42, 0.04);
    const body = new THREE.Mesh(geo.sphere(0.19, 8, 7), red);
    body.scale.set(1.1, 0.88, 1.1);
    body.position.y = 0.2;
    body.castShadow = true;
    group.add(body);
    const calyx = new THREE.Mesh(geo.cone(0.09, 0.08, 5), mats.leafAccent);
    calyx.position.y = 0.37;
    group.add(calyx);
    return group;
  }

  if (kind === 'crop_corn') {
    const cob = new THREE.Mesh(geo.cylinder(0.1, 0.12, 0.44, 7), mats.getFlatMaterial(0xf7cc38, 0.65, 0));
    cob.position.y = 0.26;
    cob.castShadow = true;
    group.add(cob);
    const husk = new THREE.Mesh(geo.cone(0.16, 0.28, 6), mats.leafAccent);
    husk.position.y = 0.15;
    group.add(husk);
    return group;
  }

  if (kind === 'crop_strawberry') {
    const berry = new THREE.Mesh(geo.cone(0.16, 0.28, 6), mats.getFlatMaterial(0xe32b42, 0.45, 0.02));
    berry.rotation.x = Math.PI;
    berry.position.y = 0.18;
    berry.castShadow = true;
    group.add(berry);
    const cap = new THREE.Mesh(geo.cylinder(0.14, 0.12, 0.06, 6), mats.leafAccent);
    cap.position.y = 0.33;
    group.add(cap);
    return group;
  }

  if (kind === 'crop_pumpkin') {
    const orange = mats.getFlatMaterial(0xe8731e, 0.66, 0.02);
    const body = new THREE.Mesh(geo.dodecahedron(0.28, 0), orange);
    body.scale.set(1.18, 0.82, 1.18);
    body.position.y = 0.24;
    body.castShadow = true;
    group.add(body);
    const stem = new THREE.Mesh(geo.cylinder(0.04, 0.06, 0.14, 5), mats.getFlatMaterial(0x4c6929, 0.9, 0));
    stem.position.y = 0.47;
    stem.rotation.z = 0.22;
    group.add(stem);
    return group;
  }

  if (kind === 'hay') {
    const bale = new THREE.Mesh(geo.box(0.46, 0.3, 0.34), mats.hayGold);
    bale.position.y = 0.16;
    bale.castShadow = true;
    group.add(bale);
    const strap = new THREE.Mesh(geo.box(0.48, 0.04, 0.05), mats.twineBrown);
    strap.position.set(0, 0.16, 0.1);
    group.add(strap);
    const strap2 = new THREE.Mesh(geo.box(0.48, 0.04, 0.05), mats.twineBrown);
    strap2.position.set(0, 0.16, -0.1);
    group.add(strap2);
    return group;
  }

  if (kind === 'crate') {
    const core = new THREE.Mesh(geo.box(0.56, 0.48, 0.56), mats.woodMedium);
    core.position.y = 0.24;
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);
    const postGeo = geo.box(0.08, 0.52, 0.08);
    for (const [ox, oz] of [
      [-0.27, -0.27],
      [0.27, -0.27],
      [-0.27, 0.27],
      [0.27, 0.27],
    ]) {
      const post = new THREE.Mesh(postGeo, mats.woodLight);
      post.position.set(ox, 0.26, oz);
      group.add(post);
    }
    const brace = new THREE.Mesh(geo.box(0.54, 0.07, 0.04), mats.woodDark);
    brace.position.set(0, 0.26, 0.3);
    brace.rotation.z = 0.58;
    group.add(brace);
    return group;
  }

  if (kind === 'jerry_can') {
    const body = new THREE.Mesh(geo.box(0.32, 0.44, 0.2), mats.tractorRed);
    body.position.y = 0.22;
    body.castShadow = true;
    group.add(body);
    const spout = new THREE.Mesh(geo.cylinder(0.032, 0.04, 0.16, 6), mats.tractorYellow);
    spout.position.set(0.09, 0.48, 0);
    spout.rotation.z = -0.35;
    group.add(spout);
    const handle = new THREE.Mesh(geo.box(0.22, 0.06, 0.07), mats.tractorRed);
    handle.position.set(-0.04, 0.47, 0);
    group.add(handle);
    return group;
  }

  if (kind.startsWith('attachment_')) {
    const accent =
      kind === 'attachment_plow'
        ? mats.tractorRed
        : kind === 'attachment_seeder'
          ? mats.tractorGreen
          : kind === 'attachment_sprayer'
            ? mats.getFlatMaterial(0x2f86cf, 0.35, 0.18)
            : mats.woodMedium;
    const base = new THREE.Mesh(geo.box(0.58, 0.28, 0.44), accent);
    base.position.y = 0.2;
    base.castShadow = true;
    group.add(base);
    const bar = new THREE.Mesh(geo.box(0.64, 0.08, 0.12), mats.metalSteel);
    bar.position.set(0, 0.36, 0);
    group.add(bar);
    const hitch = new THREE.Mesh(geo.box(0.14, 0.1, 0.28), mats.metalDark);
    hitch.position.set(0, 0.18, 0.28);
    group.add(hitch);
    return group;
  }

  if (kind === 'shears') {
    const b1 = new THREE.Mesh(geo.box(0.05, 0.34, 0.08), mats.metalSteel);
    b1.position.set(-0.04, 0.36, 0.06);
    b1.rotation.z = -0.18;
    b1.castShadow = true;
    const b2 = new THREE.Mesh(geo.box(0.05, 0.34, 0.08), mats.metalSteel);
    b2.position.set(0.04, 0.36, 0.06);
    b2.rotation.z = 0.18;
    b2.castShadow = true;
    const h1 = new THREE.Mesh(geo.torus(0.06, 0.018, 6, 8), mats.barnRed);
    h1.position.set(-0.07, 0.14, 0);
    const h2 = new THREE.Mesh(geo.torus(0.06, 0.018, 6, 8), mats.barnRed);
    h2.position.set(0.07, 0.14, 0);
    group.add(b1, b2, h1, h2);
    return group;
  }

  if (kind === 'milking_bucket' || kind === 'feed_bucket' || kind === 'water_bucket') {
    const bMat =
      kind === 'feed_bucket'
        ? mats.woodMedium
        : kind === 'water_bucket'
          ? mats.getFlatMaterial(0x3a82c4, 0.4, 0.35)
          : mats.metalSteel;
    const body = new THREE.Mesh(geo.cylinder(0.22, 0.16, 0.4, 10), bMat);
    body.position.y = 0.2;
    body.castShadow = true;
    group.add(body);
    const fillMat =
      kind === 'water_bucket'
        ? mats.waterPond
        : kind === 'feed_bucket'
          ? mats.hayGold
          : mats.barnTrim;
    const fill = new THREE.Mesh(geo.cylinder(0.19, 0.19, 0.05, 10), fillMat);
    fill.position.y = 0.36;
    group.add(fill);
    const handle = new THREE.Mesh(geo.torus(0.22, 0.016, 6, 10, Math.PI), mats.metalDark);
    handle.position.y = 0.4;
    group.add(handle);
    return group;
  }

  if (kind === 'grain' || kind === 'chicken_feed' || kind === 'veg_scraps') {
    const sackMat =
      kind === 'chicken_feed'
        ? mats.getFlatMaterial(0xd99b44, 0.88)
        : kind === 'veg_scraps'
          ? mats.getFlatMaterial(0x5da143, 0.84)
          : mats.burlap;
    const body = new THREE.Mesh(geo.dodecahedron(0.26, 0), sackMat);
    body.scale.set(1.05, 1.05, 0.92);
    body.position.y = 0.26;
    body.castShadow = true;
    group.add(body);
    const tie = new THREE.Mesh(geo.torus(0.11, 0.022, 5, 10), mats.twineBrown);
    tie.rotation.x = Math.PI / 2;
    tie.position.y = 0.48;
    group.add(tie);
    return group;
  }

  if (kind === 'animal_medicine') {
    const bottle = new THREE.Mesh(geo.cylinder(0.12, 0.12, 0.34, 8), mats.getFlatMaterial(0x45b878, 0.35, 0.1));
    bottle.position.y = 0.17;
    bottle.castShadow = true;
    const cap = new THREE.Mesh(geo.cylinder(0.07, 0.07, 0.1, 8), mats.barnTrim);
    cap.position.y = 0.38;
    const crossH = new THREE.Mesh(geo.box(0.14, 0.04, 0.04), mats.barnRed);
    crossH.position.set(0, 0.18, 0.12);
    const crossV = new THREE.Mesh(geo.box(0.04, 0.14, 0.04), mats.barnRed);
    crossV.position.set(0, 0.18, 0.12);
    group.add(bottle, cap, crossH, crossV);
    return group;
  }

  if (kind.startsWith('egg_')) {
    const mat =
      kind === 'egg_excellent'
        ? mats.getFlatMaterial(0xf7d259, 0.35, 0.25)
        : kind === 'egg_good'
          ? mats.getFlatMaterial(0xf3dfc0, 0.55)
          : mats.getFlatMaterial(0xfbf7ee, 0.58);
    const egg = new THREE.Mesh(geo.sphere(0.16, 8, 7), mat);
    egg.scale.set(0.86, 1.18, 0.86);
    egg.position.y = 0.19;
    egg.castShadow = true;
    group.add(egg);
    return group;
  }

  if (kind.startsWith('wool_')) {
    const mat =
      kind === 'wool_excellent'
        ? mats.getFlatMaterial(0xfff9ea, 0.94)
        : mats.getFlatMaterial(0xf1ead8, 0.96);
    for (const [ox, oy, oz, r] of [
      [0, 0.2, 0, 0.2],
      [-0.12, 0.16, 0.06, 0.14],
      [0.12, 0.18, -0.05, 0.14],
    ] as [number, number, number, number][]) {
      const puff = new THREE.Mesh(geo.dodecahedron(r, 0), mat);
      puff.position.set(ox, oy, oz);
      puff.castShadow = true;
      group.add(puff);
    }
    return group;
  }

  if (kind.startsWith('milk_')) {
    const jug = new THREE.Mesh(geo.cylinder(0.1, 0.16, 0.38, 8), mats.barnTrim);
    jug.position.y = 0.19;
    jug.castShadow = true;
    const band = new THREE.Mesh(
      geo.cylinder(0.145, 0.155, 0.08, 8),
      kind === 'milk_excellent' ? mats.tractorYellow : mats.getFlatMaterial(0x3a82c4, 0.5)
    );
    band.position.y = 0.18;
    const lid = new THREE.Mesh(geo.cylinder(0.11, 0.11, 0.06, 8), mats.metalSteel);
    lid.position.y = 0.4;
    group.add(jug, band, lid);
    return group;
  }

  if (kind.startsWith('truffle_')) {
    const truf = new THREE.Mesh(geo.dodecahedron(0.18, 0), mats.getFlatMaterial(0x473328, 0.92));
    truf.scale.set(1.15, 0.82, 1.0);
    truf.position.y = 0.16;
    truf.castShadow = true;
    group.add(truf);
    return group;
  }

  if (kind === 'cheese') {
    const wheel = new THREE.Mesh(geo.cylinder(0.22, 0.22, 0.16, 10), mats.getFlatMaterial(0xf5c442, 0.68));
    wheel.position.y = 0.09;
    wheel.castShadow = true;
    group.add(wheel);
    return group;
  }

  if (kind === 'bacon') {
    const strip = new THREE.Mesh(geo.box(0.38, 0.08, 0.2), mats.getFlatMaterial(0xc95249, 0.7));
    strip.position.y = 0.06;
    strip.castShadow = true;
    const fat = new THREE.Mesh(geo.box(0.38, 0.085, 0.05), mats.barnTrim);
    fat.position.set(0, 0.062, 0);
    group.add(strip, fat);
    return group;
  }

  // Default / bucket
  const body = new THREE.Mesh(geo.cylinder(0.24, 0.17, 0.44, 10), mats.metalSteel);
  body.position.y = 0.22;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  const topRim = new THREE.Mesh(geo.torus(0.24, 0.025, 6, 12), mats.metalDark);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 0.44;
  group.add(topRim);
  const handle = new THREE.Mesh(geo.torus(0.24, 0.016, 6, 12, Math.PI), mats.metalDark);
  handle.position.y = 0.43;
  group.add(handle);
  return group;
}

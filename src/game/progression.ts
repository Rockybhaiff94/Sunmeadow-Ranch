import type { CropId } from './config';

export interface LevelUnlockReward {
  level: number;
  crops: CropId[];
  catalogIds: string[];
  landNote?: string;
  headline: string;
  summary: string;
}

export const LEVEL_UNLOCKS: readonly LevelUnlockReward[] = [
  {
    level: 2,
    crops: ['carrot', 'tomato'],
    catalogIds: ['dog'],
    headline: 'Level 2 Reached!',
    summary: 'Unlocked Carrot & Tomato seeds plus the loyal Farm Dog!',
  },
  {
    level: 3,
    crops: ['corn', 'strawberry'],
    catalogIds: ['stone_fence'],
    headline: 'Level 3 Reached!',
    summary: 'Unlocked Corn & Strawberry seeds (multi-harvest!) & Stone Fences',
  },
  {
    level: 4,
    crops: ['pumpkin'],
    catalogIds: ['chicken_coop', 'chicken', 'hay_rack', 'chicken_feeder'],
    headline: 'Level 4 Reached!',
    summary: 'Unlocked Pumpkin seeds, Chicken Coop & Chickens at the Animal Market!',
  },
  {
    level: 5,
    crops: [],
    catalogIds: ['barn', 'sheep'],
    landNote: 'meadow_ring',
    headline: 'Level 5 Reached!',
    summary: 'Unlocked Red Barn, Sheep & Meadow Ring Land Expansion!',
  },
  {
    level: 6,
    crops: [],
    catalogIds: ['pig_pen', 'pig'],
    headline: 'Level 6 Reached!',
    summary: 'Unlocked Pig Pen & Pigs at the Animal Market!',
  },
  {
    level: 7,
    crops: [],
    catalogIds: ['cow'],
    headline: 'Level 7 Reached!',
    summary: 'Unlocked Dairy Cows at the Animal Market!',
  },
  {
    level: 8,
    crops: [],
    catalogIds: ['stable', 'horse'],
    headline: 'Level 8 Reached!',
    summary: 'Unlocked Horse Stable & Ranch Horses at the Animal Market!',
  },
];

export const XP_REWARDS = {
  plow: 5,
  plant: 8,
  water: 4,
  cutGrass: 3,
  shipPerTenCoins: 1,
  petAnimal: 4,
  feedAnimal: 5,
  fillTrough: 6,
  shearWool: 12,
  milkCow: 12,
  healAnimal: 15,
  collectProduct: 10,
  buildShelter: 25,
  buildHelp: 8,
  gatherResource: 4,
  craftMaterial: 5,
} as const;

export function xpThresholdForLevel(level: number): number {
  if (level <= 1) return 0;
  // Level 2: 100, Level 3: 260, Level 4: 480, Level 5: 760, Level 6+: +340 per level
  const table = [0, 0, 100, 260, 480, 760];
  if (level < table.length) return table[level];
  return 760 + (level - 5) * 340;
}

export interface XpGainResult {
  leveledUp: boolean;
  oldLevel: number;
  newLevel: number;
  unlockedRewards: LevelUnlockReward[];
}

/**
 * Pure XP & Level progression manager.
 * Computes unlocked crops & catalog entries deterministically from current level.
 */
export class ProgressionSystem {
  public level = 1;
  public xp = 0;

  public reset(): void {
    this.level = 1;
    this.xp = 0;
  }

  public load(level: number, xp: number): void {
    this.level = Math.max(1, Math.floor(level));
    this.xp = Math.max(0, Math.floor(xp));
  }

  public addXp(amount: number): XpGainResult {
    const oldLevel = this.level;
    this.xp = Math.max(0, this.xp + Math.round(amount));
    while (this.xp >= xpThresholdForLevel(this.level + 1)) {
      this.level += 1;
    }

    const unlockedRewards: LevelUnlockReward[] = [];
    if (this.level > oldLevel) {
      for (const reward of LEVEL_UNLOCKS) {
        if (reward.level > oldLevel && reward.level <= this.level) {
          unlockedRewards.push(reward);
        }
      }
    }

    return {
      leveledUp: this.level > oldLevel,
      oldLevel,
      newLevel: this.level,
      unlockedRewards,
    };
  }

  public getXpForNextLevel(): number {
    return xpThresholdForLevel(this.level + 1);
  }

  public getProgressToNextLevel(): number {
    const curFloor = xpThresholdForLevel(this.level);
    const nextFloor = xpThresholdForLevel(this.level + 1);
    const span = Math.max(1, nextFloor - curFloor);
    return Math.max(0, Math.min(1, (this.xp - curFloor) / span));
  }

  public getUnlockedCrops(): CropId[] {
    const unlocked: CropId[] = ['wheat'];
    for (const reward of LEVEL_UNLOCKS) {
      if (this.level >= reward.level) {
        for (const c of reward.crops) {
          if (!unlocked.includes(c)) unlocked.push(c);
        }
      }
    }
    return unlocked;
  }

  public isCropUnlocked(cropId: CropId): boolean {
    return this.getUnlockedCrops().includes(cropId);
  }

  public getUnlockedCatalogIds(): string[] {
    const ids: string[] = [];
    for (const reward of LEVEL_UNLOCKS) {
      if (this.level >= reward.level) {
        for (const id of reward.catalogIds) {
          if (!ids.includes(id)) ids.push(id);
        }
      }
    }
    return ids;
  }
}

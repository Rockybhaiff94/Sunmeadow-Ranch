import {ranchStorage} from '../activity';
import type { CropId, ItemStack } from './config';
import type { SerializedPlotData } from './farmField';
import type { LandZoneId, SerializedLandPlots } from './landManager';
import type { SerializedVehicleData } from './vehicles';
import type { SerializedAnimalData } from './animals';
import type { SerializedStructureData } from './ranchStructures';
import type { SerializedBuiltSite } from './construction';
import type { SerializedDigTerrain } from './digTerrain';
import type { SerializedForestry } from './forestry';

export const SAVE_STORAGE_KEY = 'sunmeadow_ranch_save_v3';

export interface RanchSaveData {
  version: 3 | 4 | 5 | 6 | 7 | 8;
  savedAt: number;
  coins: number;
  level: number;
  xp: number;
  totalMinutes: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  waterLevel: number;
  selectedSlot: number;
  selectedSeedId: CropId;
  inventorySlots: (ItemStack | null)[];
  chestSlots: (ItemStack | null)[];
  shippingSlots: (ItemStack | null)[];
  plots: SerializedPlotData[];
  farmDuties?: Partial<Record<import('./farmHands').FarmJob,import('./farmHands').Duty>>;
  farmJobs?: import('./farmHands').FarmJob[];
  trails?: number[][];
  unlockedZones: LandZoneId[];
  unlockedCatalogIds: string[];
  tutorialStep: number;
  tutorialDismissed: boolean;
  masterVolume: number;
  vehicles?: SerializedVehicleData[];
  allVehiclesUnlocked?: boolean;
  garageBuilt?: boolean;
  animals?: SerializedAnimalData[];
  structures?: SerializedStructureData[];
  firstAnimalGiftGiven?: boolean;
  allAnimalsUnlocked?: boolean;
  starterPaving?: boolean;
  climate?:ReturnType<import('./weather').WeatherSystem['snapshot']>;
  placements?: import('./placeables').Pose[];
  builtSites?: SerializedBuiltSite[];
  instantBuild?: boolean;
  allBuildUnlocked?: boolean;
  gateOpen?: boolean;
  // Stage 8 persistence
  landPlots?: SerializedLandPlots;
  digTerrain?: SerializedDigTerrain;
  forestry?: SerializedForestry;
  lanternOn?: boolean;
  cityCenterZ?: number;
  travel?: import("./regions").Travel;
  chainsawFuel?: number;
}

export function serializeSaveData(data: RanchSaveData): string {
  return JSON.stringify(data);
}

export function deserializeSaveData(raw: string): RanchSaveData | null {
  try {
    const parsed = JSON.parse(raw) as Partial<RanchSaveData>;
    if (
      !parsed ||
      (parsed.version !== 3 &&
        parsed.version !== 4 &&
        parsed.version !== 5 &&
        parsed.version !== 6 &&
        parsed.version !== 7 &&
        parsed.version !== 8)
    )
      return null;
    if (typeof parsed.coins !== 'number' || !Number.isFinite(parsed.coins)) return null;
    if (typeof parsed.totalMinutes !== 'number' || !Number.isFinite(parsed.totalMinutes)) return null;
    if (!Array.isArray(parsed.inventorySlots) || !Array.isArray(parsed.plots)) return null;
    // Map old Bellwater positions once, retaining the same street and doorway.
    if(parsed.cityCenterZ===undefined) {
      const inOldCity=(x:number,z:number)=>Math.abs(x)<=150 && z>=1350 && z<=1650;
      if(typeof parsed.playerX==="number" && typeof parsed.playerZ==="number" && inOldCity(parsed.playerX,parsed.playerZ)) parsed.playerZ-=1050;
      if(Array.isArray(parsed.vehicles)) for(const v of parsed.vehicles) {
        if(v && inOldCity(v.x,v.z)) v.z-=1050;
      }
      const waypoint=parsed.travel?.waypoint;
      if(waypoint && inOldCity(waypoint.x,waypoint.z)) waypoint.z-=1050;
    }
    return {
      cityCenterZ:450,
      version: 8,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      coins: Math.max(0, Math.round(parsed.coins)),
      level: typeof parsed.level === 'number' ? Math.max(1, Math.floor(parsed.level)) : 1,
      xp: typeof parsed.xp === 'number' ? Math.max(0, Math.floor(parsed.xp)) : 0,
      totalMinutes: parsed.totalMinutes,
      playerX: typeof parsed.playerX === 'number' ? parsed.playerX : 0,
      playerZ: typeof parsed.playerZ === 'number' ? parsed.playerZ : 2.5,
      playerYaw: typeof parsed.playerYaw === 'number' ? parsed.playerYaw : 0,
      waterLevel: typeof parsed.waterLevel === 'number' ? parsed.waterLevel : 100,
      selectedSlot: typeof parsed.selectedSlot === 'number' ? parsed.selectedSlot : 0,
      selectedSeedId: (parsed.selectedSeedId as CropId) ?? 'wheat',
      inventorySlots: parsed.inventorySlots,
      chestSlots: Array.isArray(parsed.chestSlots) ? parsed.chestSlots : [],
      shippingSlots: Array.isArray(parsed.shippingSlots) ? parsed.shippingSlots : [],
      plots: parsed.plots,
      farmDuties: parsed.farmDuties,
      farmJobs: Array.isArray(parsed.farmJobs) ? parsed.farmJobs : [],
      trails: Array.isArray(parsed.trails) ? parsed.trails : [],
      unlockedZones: Array.isArray(parsed.unlockedZones) ? parsed.unlockedZones : ['starter'],
      unlockedCatalogIds: Array.isArray(parsed.unlockedCatalogIds) ? parsed.unlockedCatalogIds : [],
      tutorialStep: typeof parsed.tutorialStep === 'number' ? parsed.tutorialStep : 0,
      tutorialDismissed: Boolean(parsed.tutorialDismissed),
      masterVolume: typeof parsed.masterVolume === 'number' ? Math.max(0, Math.min(1, parsed.masterVolume)) : 0.75,
      vehicles: Array.isArray(parsed.vehicles) ? parsed.vehicles : [],
      allVehiclesUnlocked: Boolean(parsed.allVehiclesUnlocked),
      garageBuilt: Boolean(parsed.garageBuilt),
      animals: Array.isArray(parsed.animals) ? parsed.animals : [],
      structures: Array.isArray(parsed.structures) ? parsed.structures : [],
      firstAnimalGiftGiven: Boolean(parsed.firstAnimalGiftGiven),
      allAnimalsUnlocked: Boolean(parsed.allAnimalsUnlocked),
      starterPaving: parsed.starterPaving === true,
      climate:parsed.climate,
      placements: Array.isArray(parsed.placements) ? parsed.placements : [],
      builtSites: Array.isArray(parsed.builtSites) ? parsed.builtSites : [],
      instantBuild: Boolean(parsed.instantBuild),
      allBuildUnlocked: Boolean(parsed.allBuildUnlocked),
      gateOpen: Boolean(parsed.gateOpen),
      landPlots: parsed.landPlots,
      digTerrain: parsed.digTerrain,
      forestry: parsed.forestry,
      lanternOn: Boolean(parsed.lanternOn),
      travel: parsed.travel,
      chainsawFuel: typeof parsed.chainsawFuel === 'number' ? parsed.chainsawFuel : 100,
    };
  } catch {
    return null;
  }
}

export function writeSaveToStorage(data: RanchSaveData): boolean {
  try {
    ranchStorage.setItem(SAVE_STORAGE_KEY, serializeSaveData(data));
    return true;
  } catch {
    return false;
  }
}

export function readSaveFromStorage(): RanchSaveData | null {
  try {
    const raw = ranchStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    return deserializeSaveData(raw);
  } catch {
    return null;
  }
}

// HUD snapshots run many times per second. Validate only when the save changes.
let lastRaw: string | null = null;
let lastValid = false;
export function hasSavedGameInStorage(): boolean {
  try {
    const raw = ranchStorage.getItem(SAVE_STORAGE_KEY);
    if (raw !== lastRaw) {
      lastValid = !!raw && deserializeSaveData(raw) !== null;
      lastRaw = raw;
    }
    return lastValid;
  } catch { return false; }
}

export function clearSaveInStorage(): void {
  try {
    ranchStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore storage quota / privacy errors
  }
}

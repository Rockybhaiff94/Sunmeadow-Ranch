import { CONFIG } from './config';

export type LandZoneId = 'starter' | 'meadow_ring' | 'full_island';

export interface LandZone {
  id: LandZoneId;
  displayName: string;
  radius: number;
  price: number;
  unlocked: boolean;
}

/**
 * LandManager tracks unlocked land zones on the circular ranch island.
 * Starts with only the small 25-unit starter circle unlocked; calling unlockZone()
 * removes the barrier and expands the walkable radius for future stages.
 */
export class LandManager {
  private readonly zones: Map<LandZoneId, LandZone> = new Map();

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.zones.clear();
    this.zones.set('starter', {
      id: 'starter',
      displayName: 'Homestead Clearing',
      radius: CONFIG.world.starterPlayableRadius,
      price: 0,
      unlocked: true,
    });
    this.zones.set('meadow_ring', {
      id: 'meadow_ring',
      displayName: 'Sunlit Meadow & Orchard',
      radius: CONFIG.world.meadowPlayableRadius,
      price: CONFIG.farming.landExpansionPrice,
      unlocked: false,
    });
    this.zones.set('full_island', {
      id: 'full_island',
      displayName: 'Full Sunmeadow Valley',
      radius: CONFIG.world.fullPlayableRadius,
      price: 4000,
      unlocked: false,
    });
  }

  public isZoneUnlocked(zoneId: LandZoneId): boolean {
    return this.zones.get(zoneId)?.unlocked ?? false;
  }

  public unlockZone(zoneId: LandZoneId): boolean {
    const zone = this.zones.get(zoneId);
    if (!zone) return false;
    if (zone.unlocked) return false;
    zone.unlocked = true;
    // Unlocking full_island implicitly unlocks meadow_ring as well
    if (zoneId === 'full_island') {
      const inner = this.zones.get('meadow_ring');
      if (inner) inner.unlocked = true;
    }
    return true;
  }

  public unlockAll(): void {
    for (const zone of this.zones.values()) {
      zone.unlocked = true;
    }
  }

  public getPlayableRadius(): number {
    let maxRadius: number = CONFIG.world.starterPlayableRadius;
    for (const zone of this.zones.values()) {
      if (zone.unlocked && zone.radius > maxRadius) {
        maxRadius = zone.radius;
      }
    }
    return maxRadius;
  }

  public isStarterBarrierActive(): boolean {
    return !this.isZoneUnlocked('meadow_ring') && !this.isZoneUnlocked('full_island');
  }

  public getZones(): LandZone[] {
    return Array.from(this.zones.values()).map((z) => ({ ...z }));
  }

  public getUnlockedZoneIds(): LandZoneId[] {
    const out: LandZoneId[] = [];
    for (const z of this.zones.values()) {
      if (z.unlocked) out.push(z.id);
    }
    return out;
  }

  public loadUnlockedZones(ids: readonly LandZoneId[]): void {
    this.reset();
    for (const id of ids) {
      this.unlockZone(id);
    }
  }
}

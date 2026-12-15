import { CONFIG, type LandPlotHudSummary } from './config';

export type LandZoneId = 'starter' | 'meadow_ring' | 'full_island';

export interface LandZone {
  id: LandZoneId;
  displayName: string;
  radius: number;
  price: number;
  unlocked: boolean;
}

export type LandPlotId =
  | 'plot_0_0'
  | 'plot_1_0'
  | 'plot_2_0'
  | 'plot_0_1'
  | 'plot_1_1'
  | 'plot_2_1'
  | 'plot_0_2'
  | 'plot_1_2'
  | 'plot_2_2';

export type LandPlotTier = 1 | 2 | 3 | 4;

export interface LandPlotDef {
  id: LandPlotId;
  number: number; // 1..9 displayed on corner markers
  row: number; // 0 (north) .. 2 (south)
  col: number; // 0 (west) .. 2 (east)
  name: string;
  biome: 'meadow' | 'forest' | 'stream' | 'hills' | 'orchard';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
  price: number;
  unlockLevel: number;
  description: string;
}

export interface LandPlotState {
  id: LandPlotId;
  owned: boolean;
  tier: LandPlotTier;
}

export interface SerializedLandPlots {
  plots: Array<{ id: LandPlotId; owned: boolean; tier: LandPlotTier }>;
}

export const LAND_PLOT_SIZE = 72;
export const LAND_GRID_ORIGIN_X = -LAND_PLOT_SIZE * 1.5; // -108
export const LAND_GRID_ORIGIN_Z = -LAND_PLOT_SIZE * 1.5 + 8; // -100 (center plot [1,1] spans z=-28..44)

export const LAND_TIER_INFO: Record<
  LandPlotTier,
  { name: string; bonus: string; upgradeCost: number }
> = {
  1: { name: 'Raw Land', bonus: 'Base plot — ready to clear & build', upgradeCost: 0 },
  2: { name: 'Cleared & Levelled', bonus: 'Tidy ground, flat building pads', upgradeCost: 350 },
  3: { name: 'Fertile Soil', bonus: '+35% crop growth speed on this plot', upgradeCost: 750 },
  4: { name: 'Irrigated', bonus: '+35% growth & auto-waters all crops daily', upgradeCost: 1350 },
};

function makePlotDef(
  col: number,
  row: number,
  number: number,
  name: string,
  biome: LandPlotDef['biome'],
  price: number,
  unlockLevel: number,
  description: string
): LandPlotDef {
  const minX = LAND_GRID_ORIGIN_X + col * LAND_PLOT_SIZE;
  const maxX = minX + LAND_PLOT_SIZE;
  const minZ = LAND_GRID_ORIGIN_Z + row * LAND_PLOT_SIZE;
  const maxZ = minZ + LAND_PLOT_SIZE;
  return {
    id: `plot_${col}_${row}` as LandPlotId,
    number,
    row,
    col,
    name,
    biome,
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
    price,
    unlockLevel,
    description,
  };
}

export const LAND_PLOT_DEFS: readonly LandPlotDef[] = [
  // Row 0 (North)
  makePlotDef(0, 0, 1, 'Pinewood Ridge', 'forest', 1250, 3, 'Tall timber stand & mossy stone outcrops in the northwest.'),
  makePlotDef(1, 0, 2, 'North Orchard Glade', 'orchard', 650, 1, 'Sun-warmed northern meadow dotted with blossoming trees.'),
  makePlotDef(2, 0, 3, 'Whispering Woods', 'forest', 1350, 3, 'Quiet northeastern woodland rich with resin pines and birch.'),
  // Row 1 (Center)
  makePlotDef(0, 1, 4, 'West Clover Pasture', 'meadow', 550, 1, 'Broad western grassland ideal for barns, pastures, and fields.'),
  makePlotDef(1, 1, 5, 'Homestead Meadow', 'meadow', 0, 1, 'Your starting ranch — cottage, garage, sawmill, pond, and fields.'),
  makePlotDef(2, 1, 6, 'Willow Creek Flats', 'stream', 750, 1, 'Rich eastern loam beside the pond with sandy clay banks.'),
  // Row 2 (South)
  makePlotDef(0, 2, 7, 'Sunstone Terrace', 'hills', 1500, 4, 'Warm southern ridge with gravel pockets and sunny grazing.'),
  makePlotDef(1, 2, 8, 'South Gate Commons', 'meadow', 850, 2, 'Roadside meadow flanking the grand ranch entrance gate.'),
  makePlotDef(2, 2, 9, 'Amber Brook Hollow', 'stream', 1650, 4, 'Lush southeastern hollow with deep fertile soil and creek reeds.'),
];

export const LAND_PLOT_BY_ID: Record<LandPlotId, LandPlotDef> = LAND_PLOT_DEFS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<LandPlotId, LandPlotDef>
);

/**
 * LandManager owns both the Stage 8 3x3 upgradable land-plot grid AND
 * preserves the legacy circular LandZone API for backwards-compatible saves/tests.
 */
export class LandManager {
  private readonly zones: Map<LandZoneId, LandZone> = new Map();
  private readonly plotStates: Map<LandPlotId, LandPlotState> = new Map();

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

    this.plotStates.clear();
    for (const def of LAND_PLOT_DEFS) {
      this.plotStates.set(def.id, {
        id: def.id,
        owned: def.id === 'plot_1_1',
        tier: def.id === 'plot_1_1' ? 2 : 1,
      });
    }
  }

  // ---- Stage 8 3x3 Land Plot API ----

  public getPlotDef(id: LandPlotId): LandPlotDef {
    return LAND_PLOT_BY_ID[id];
  }

  public getPlotState(id: LandPlotId): LandPlotState {
    return this.plotStates.get(id) ?? { id, owned: false, tier: 1 };
  }

  public getAllPlotStates(): LandPlotState[] {
    return LAND_PLOT_DEFS.map((d) => ({ ...this.getPlotState(d.id) }));
  }

  public getPlotAt(x: number, z: number): LandPlotDef | null {
    const col = Math.floor((x - LAND_GRID_ORIGIN_X) / LAND_PLOT_SIZE);
    const row = Math.floor((z - LAND_GRID_ORIGIN_Z) / LAND_PLOT_SIZE);
    if (col < 0 || col > 2 || row < 0 || row > 2) return null;
    const id = `plot_${col}_${row}` as LandPlotId;
    return LAND_PLOT_BY_ID[id] ?? null;
  }

  public isPointOwned(x: number, z: number): boolean {
    const plot = this.getPlotAt(x, z);
    if (!plot) return false;
    return this.getPlotState(plot.id).owned;
  }

  public isPointAdjacentToOwned(x: number, z: number): boolean {
    const plot = this.getPlotAt(x, z);
    if (!plot) return false;
    return this.isPlotAdjacentToOwned(plot.id);
  }

  public isPlotAdjacentToOwned(id: LandPlotId): boolean {
    const def = LAND_PLOT_BY_ID[id];
    if (!def) return false;
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (const [dc, dr] of dirs) {
      const nc = def.col + dc;
      const nr = def.row + dr;
      if (nc < 0 || nc > 2 || nr < 0 || nr > 2) continue;
      const nid = `plot_${nc}_${nr}` as LandPlotId;
      if (this.plotStates.get(nid)?.owned) return true;
    }
    return false;
  }

  public getPlotStatus(id: LandPlotId, playerLevel: number): 'owned' | 'for_sale' | 'locked' {
    const state = this.getPlotState(id);
    if (state.owned) return 'owned';
    const def = LAND_PLOT_BY_ID[id];
    if (!def) return 'locked';
    if (playerLevel < def.unlockLevel) return 'locked';
    // Must be cardinally adjacent to an owned plot to be for sale
    if (!this.isPlotAdjacentToOwned(id)) return 'locked';
    return 'for_sale';
  }

  public getOwnedPlotCount(): number {
    let count = 0;
    for (const st of this.plotStates.values()) {
      if (st.owned) count++;
    }
    return count;
  }

  public buyPlot(
    id: LandPlotId,
    playerCoins: number,
    playerLevel: number
  ): { ok: boolean; cost: number; reason?: string; plotName?: string } {
    const def = LAND_PLOT_BY_ID[id];
    const st = this.plotStates.get(id);
    if (!def || !st) return { ok: false, cost: 0, reason: 'Unknown land plot.' };
    if (st.owned) return { ok: false, cost: 0, reason: `${def.name} is already yours.` };
    if (playerLevel < def.unlockLevel) {
      return { ok: false, cost: def.price, reason: `Requires Ranch Level ${def.unlockLevel}.` };
    }
    if (!this.isPlotAdjacentToOwned(id)) {
      return { ok: false, cost: def.price, reason: 'Buy an adjoining plot first.' };
    }
    if (playerCoins < def.price) {
      return { ok: false, cost: def.price, reason: `Need ${def.price}g to purchase ${def.name}.` };
    }
    st.owned = true;
    st.tier = 1;
    // Buying any extra plot automatically expands legacy meadow/island radii
    this.syncLegacyZonesFromPlots();
    return { ok: true, cost: def.price, plotName: def.name };
  }

  public upgradePlot(
    id: LandPlotId,
    playerCoins: number
  ): { ok: boolean; cost: number; newTier?: LandPlotTier; reason?: string; plotName?: string } {
    const def = LAND_PLOT_BY_ID[id];
    const st = this.plotStates.get(id);
    if (!def || !st) return { ok: false, cost: 0, reason: 'Unknown land plot.' };
    if (!st.owned) return { ok: false, cost: 0, reason: 'You must own this plot before upgrading it.' };
    if (st.tier >= 4) return { ok: false, cost: 0, reason: `${def.name} is already at maximum Tier 4.` };
    const nextTier = (st.tier + 1) as LandPlotTier;
    const cost = LAND_TIER_INFO[nextTier].upgradeCost;
    if (playerCoins < cost) {
      return { ok: false, cost, reason: `Need ${cost}g to upgrade to ${LAND_TIER_INFO[nextTier].name}.` };
    }
    st.tier = nextTier;
    return { ok: true, cost, newTier: nextTier, plotName: def.name };
  }

  /** Crop growth multiplier from plot tier (Tier 3+ gives +35% speed). */
  public getCropGrowthMultiplierAt(x: number, z: number): number {
    const def = this.getPlotAt(x, z);
    if (!def) return 1;
    const st = this.plotStates.get(def.id);
    if (!st || !st.owned) return 1;
    return st.tier >= 3 ? 1.35 : 1.0;
  }

  /** Whether crops at (x, z) are automatically irrigated (Tier 4). */
  public isAutoIrrigatedAt(x: number, z: number): boolean {
    const def = this.getPlotAt(x, z);
    if (!def) return false;
    const st = this.plotStates.get(def.id);
    return !!(st && st.owned && st.tier >= 4);
  }

  public getPlotSummary(id: LandPlotId, playerLevel: number): LandPlotHudSummary {
    const def = LAND_PLOT_BY_ID[id];
    const st = this.getPlotState(id);
    const status = this.getPlotStatus(id, playerLevel);
    const tierInfo = LAND_TIER_INFO[st.tier];
    const nextTier = st.tier < 4 ? ((st.tier + 1) as LandPlotTier) : null;
    return {
      id: def.id,
      name: def.name,
      row: def.row,
      col: def.col,
      status,
      tier: st.tier,
      tierLabel: tierInfo.name,
      tierName: tierInfo.name,
      price: def.price,
      upgradePrice: nextTier ? LAND_TIER_INFO[nextTier].upgradeCost : 0,
      unlockLevel: def.unlockLevel,
      bonuses: st.owned ? tierInfo.bonus : def.description,
    };
  }

  public getPlotSummaries(playerLevel: number): LandPlotHudSummary[] {
    return LAND_PLOT_DEFS.map((d) => this.getPlotSummary(d.id, playerLevel));
  }

  public getPlotSummaryAt(x: number, z: number, playerLevel: number): LandPlotHudSummary | null {
    const def = this.getPlotAt(x, z);
    if (!def) return null;
    return this.getPlotSummary(def.id, playerLevel);
  }

  public serializePlots(): SerializedLandPlots {
    return {
      plots: LAND_PLOT_DEFS.map((d) => {
        const st = this.getPlotState(d.id);
        return { id: d.id, owned: st.owned, tier: st.tier };
      }),
    };
  }

  public loadPlots(data: SerializedLandPlots | undefined | null): void {
    if (!data || !Array.isArray(data.plots)) return;
    for (const p of data.plots) {
      const existing = this.plotStates.get(p.id);
      if (existing) {
        existing.owned = !!p.owned;
        existing.tier = Math.max(1, Math.min(4, Math.round(p.tier || 1))) as LandPlotTier;
      }
    }
    // Starter homestead is always owned
    const home = this.plotStates.get('plot_1_1');
    if (home) home.owned = true;
    this.syncLegacyZonesFromPlots();
  }

  private syncLegacyZonesFromPlots(): void {
    const ownedCount = this.getOwnedPlotCount();
    if (ownedCount >= 2) {
      const m = this.zones.get('meadow_ring');
      if (m) m.unlocked = true;
    }
    if (ownedCount >= 5) {
      const f = this.zones.get('full_island');
      if (f) f.unlocked = true;
    }
  }

  // ---- Legacy LandZone API (preserved for compatibility) ----

  public isZoneUnlocked(zoneId: LandZoneId): boolean {
    return this.zones.get(zoneId)?.unlocked ?? false;
  }

  public unlockZone(zoneId: LandZoneId): boolean {
    const zone = this.zones.get(zoneId);
    if (!zone) return false;
    if (zone.unlocked) return false;
    zone.unlocked = true;
    if (zoneId === 'meadow_ring') {
      // Unlocking meadow_ring via legacy button/console grants the 4 cardinal neighbor plots
      for (const id of ['plot_1_0', 'plot_0_1', 'plot_2_1', 'plot_1_2'] as LandPlotId[]) {
        const st = this.plotStates.get(id);
        if (st) st.owned = true;
      }
    } else if (zoneId === 'full_island') {
      const inner = this.zones.get('meadow_ring');
      if (inner) inner.unlocked = true;
      for (const st of this.plotStates.values()) {
        st.owned = true;
      }
    }
    return true;
  }

  public unlockAll(): void {
    for (const zone of this.zones.values()) {
      zone.unlocked = true;
    }
    for (const st of this.plotStates.values()) {
      st.owned = true;
    }
  }

  public getPlayableRadius(): number {
    // Allow walking freely to inspect adjacent plots & outer timber belt up to valley radius
    const ownedCount = this.getOwnedPlotCount();
    if (ownedCount >= 5) return CONFIG.world.fullPlayableRadius;
    let maxRadius: number = CONFIG.world.meadowPlayableRadius;
    for (const zone of this.zones.values()) {
      if (zone.unlocked && zone.radius > maxRadius) {
        maxRadius = zone.radius;
      }
    }
    return maxRadius;
  }

  public isStarterBarrierActive(): boolean {
    return false; // Replaced by visible 3x3 land boundaries & ownership checks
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

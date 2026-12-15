import * as THREE from 'three';
import { CONFIG, type Collider, type ItemId } from './config';
import { createSoftMat } from './materials';
import { getTerrainHeight } from './terrain';

export interface DigCellState {
  gx: number;
  gz: number;
  depth: number; // 0..3 (0 = filled & regrowing grass)
  hasPondWater: boolean;
  pondAge: number; // seconds since becoming water (grows reeds & lily pads)
  regrowProgress: number; // 0..1 when depth === 0
  moundDir: number; // 0..3
}

export interface DigValidationContext {
  occupiedByField?: (x:number,z:number) => boolean;
  isPointOwned: (x: number, z: number) => boolean;
  colliders: readonly Collider[];
  animalPenZones?: ReadonlyArray<{ x: number; z: number; radius: number }>;
  roadZones?: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
}

export interface DigCheckResult {
  canDig: boolean;
  canFill: boolean;
  canPourWater: boolean;
  needsPenConfirm: boolean;
  reason: string;
  gx: number;
  gz: number;
  centerX: number;
  centerZ: number;
  currentDepth: number;
  hasPondWater: boolean;
}

export interface DigLootDrop {
  itemId?: ItemId;
  count?: number;
  bonusCoins?: number;
  rareLabel?: string;
}

export interface DigActionResult {
  ok: boolean;
  reason?: string;
  newDepth: number;
  createdPond: boolean;
  centerX: number;
  centerZ: number;
  drops: DigLootDrop[];
}

export interface SerializedDigTerrain {
  cells: Array<{
    gx: number;
    gz: number;
    depth: number;
    hasPondWater?: boolean;
    pondAge?: number;
  }>;
}

interface DigChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  dirty: boolean;
  waterMeshes: THREE.Mesh[];
}

// Main ranch pond center & approximate radius from world.ts
const MAIN_POND_X = 16.5;
const MAIN_POND_Z = 7.4;
const MAIN_POND_RADIUS = 6.8;

/**
 * ChunkedDigTerrain manages player-dug ground cells in 16m x 16m chunks (2m cells).
 * Only modified chunks are allocated and rebuilt, keeping 60fps performance across the entire valley.
 */
export class ChunkedDigTerrain {
  public readonly group = new THREE.Group();
  private readonly chunksGroup = new THREE.Group();
  private readonly cursorGroup = new THREE.Group();

  private readonly cellSize = CONFIG.digging.cellSize;
  private readonly chunkCells = Math.round(CONFIG.digging.chunkSize / CONFIG.digging.cellSize);
  private readonly maxDepth = CONFIG.digging.maxDepth;

  private readonly cells: Map<string, DigCellState> = new Map();
  private readonly chunks: Map<string, DigChunk> = new Map();

  // Shared materials
  private readonly rimSoilMat: THREE.MeshStandardMaterial;
  private readonly wallSoilMat: THREE.MeshStandardMaterial;
  private readonly deepSoilMat: THREE.MeshStandardMaterial;
  private readonly wetBankMat: THREE.MeshStandardMaterial;
  private readonly moundMat: THREE.MeshStandardMaterial;
  private readonly waterMat: THREE.MeshStandardMaterial;
  private readonly reedMat: THREE.MeshStandardMaterial;
  private readonly lilyMat: THREE.MeshStandardMaterial;
  private readonly blossomMat: THREE.MeshStandardMaterial;

  // Ground preview cursor
  private readonly cursorMesh: THREE.Mesh;
  private readonly cursorMat: THREE.MeshBasicMaterial;
  private readonly cursorFillMesh: THREE.Mesh;
  private readonly cursorFillMat: THREE.MeshBasicMaterial;

  // Pond water shimmer time
  private shimmerTime = 0;

  constructor() {
    this.group.name = 'chunked_dig_terrain';
    this.group.add(this.chunksGroup, this.cursorGroup);

    this.rimSoilMat = createSoftMat(0x7c5837, 0.94);
    this.wallSoilMat = createSoftMat(0x5b3e24, 0.96);
    this.deepSoilMat = createSoftMat(0x422c19, 0.98);
    this.wetBankMat = createSoftMat(0x4b3a28, 0.82);
    this.moundMat = createSoftMat(0x88613d, 0.93);
    this.waterMat = createSoftMat(0x4ba3c3, 0.22, 0.08, {
      transparent: true,
      opacity: 0.86,
      emissive: 0x163c4f,
      emissiveIntensity: 0.16,
    });
    this.reedMat = createSoftMat(0x4e7c3e, 0.86);
    this.lilyMat = createSoftMat(0x4c9347, 0.72);
    this.blossomMat = createSoftMat(0xf8dce6, 0.65);

    // Tile validity cursor (border frame + translucent fill)
    const s = this.cellSize * 0.94;
    const fillGeo = new THREE.PlaneGeometry(s, s);
    fillGeo.rotateX(-Math.PI / 2);
    this.cursorFillMat = new THREE.MeshBasicMaterial({
      color: 0x52c45a,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cursorFillMesh = new THREE.Mesh(fillGeo, this.cursorFillMat);
    this.cursorFillMesh.renderOrder = 4;

    const ringGeo = new THREE.RingGeometry(s * 0.44, s * 0.54, 4);
    ringGeo.rotateX(-Math.PI / 2);
    ringGeo.rotateY(Math.PI / 4);
    this.cursorMat = new THREE.MeshBasicMaterial({
      color: 0x67e06f,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cursorMesh = new THREE.Mesh(ringGeo, this.cursorMat);
    this.cursorMesh.renderOrder = 5;

    this.cursorGroup.add(this.cursorFillMesh, this.cursorMesh);
    this.cursorGroup.visible = false;
  }

  private cellKey(gx: number, gz: number): string {
    return `${gx},${gz}`;
  }

  private chunkCoordsForCell(gx: number, gz: number): { cx: number; cz: number; key: string } {
    const cx = Math.floor(gx / this.chunkCells);
    const cz = Math.floor(gz / this.chunkCells);
    return { cx, cz, key: `${cx},${cz}` };
  }

  public worldToCell(wx: number, wz: number): { gx: number; gz: number; centerX: number; centerZ: number } {
    const gx = Math.floor(wx / this.cellSize);
    const gz = Math.floor(wz / this.cellSize);
    return {
      gx,
      gz,
      centerX: (gx + 0.5) * this.cellSize,
      centerZ: (gz + 0.5) * this.cellSize,
    };
  }

  public getCell(gx: number, gz: number): DigCellState | undefined {
    return this.cells.get(this.cellKey(gx, gz));
  }

  public getDepthAt(wx: number, wz: number): number {
    const { gx, gz } = this.worldToCell(wx, wz);
    return this.cells.get(this.cellKey(gx, gz))?.depth ?? 0;
  }

  public isDugCell(wx: number, wz: number): boolean {
    return this.getDepthAt(wx, wz) > 0;
  }

  public isPondWaterAt(wx: number, wz: number): boolean {
    const { gx, gz } = this.worldToCell(wx, wz);
    return !!this.cells.get(this.cellKey(gx, gz))?.hasPondWater;
  }

  /** Returns all dug-pond water centers for firefly spawning or watering refills. */
  public getDugPondCenters(): Array<{ x: number; z: number }> {
    const out: Array<{ x: number; z: number }> = [];
    for (const cell of this.cells.values()) {
      if (cell.hasPondWater && cell.depth >= 2) {
        out.push({
          x: (cell.gx + 0.5) * this.cellSize,
          z: (cell.gz + 0.5) * this.cellSize,
        });
      }
    }
    return out;
  }

  public isNearAnyWater(wx: number, wz: number, extraRange = 2.6): boolean {
    const dMain = Math.hypot(wx - MAIN_POND_X, wz - MAIN_POND_Z);
    if (dMain <= MAIN_POND_RADIUS + extraRange) return true;
    const { gx, gz } = this.worldToCell(wx, wz);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue;
        const n = this.cells.get(this.cellKey(gx + dx, gz + dz));
        if (n && n.hasPondWater) return true;
      }
    }
    return false;
  }

  public checkCell(wx: number, wz: number, ctx: DigValidationContext): DigCheckResult {
    const { gx, gz, centerX, centerZ } = this.worldToCell(wx, wz);
    const existing = this.cells.get(this.cellKey(gx, gz));
    const currentDepth = existing?.depth ?? 0;
    const hasPondWater = !!existing?.hasPondWater;

    const base: DigCheckResult = {
      canDig: false,
      canFill: currentDepth > 0,
      canPourWater: currentDepth >= 2 && !hasPondWater,
      needsPenConfirm: false,
      reason: 'Ready to dig',
      gx,
      gz,
      centerX,
      centerZ,
      currentDepth,
      hasPondWater,
    };

    if (!ctx.isPointOwned(centerX, centerZ)) {
      base.reason = 'Unowned land — buy this plot on the Land Map (M)';
      return base;
    }

    if (ctx.occupiedByField?.(centerX,centerZ)) {
      base.reason = 'Remove the farming plot before digging';
      return base;
    }
    // Block digging directly inside the main ranch pond
    const distPond = Math.hypot(centerX - MAIN_POND_X, centerZ - MAIN_POND_Z);
    if (distPond < MAIN_POND_RADIUS - 0.5) {
      base.reason = 'Cannot dig inside existing pond water';
      return base;
    }

    // Block digging on the main stone driveway / south entrance road
    if (Math.abs(centerX) < 3.4 && centerZ > -5.5 && centerZ < 48) {
      base.reason = 'Cannot dig through the stone ranch lane';
      return base;
    }

    if (ctx.roadZones) {
      for (const rz of ctx.roadZones) {
        if (centerX >= rz.minX && centerX <= rz.maxX && centerZ >= rz.minZ && centerZ <= rz.maxZ) {
          base.reason = 'Cannot dig under roads or paved paths';
          return base;
        }
      }
    }

    // Block digging under buildings, structures, or solid colliders
    const pad = this.cellSize * 0.45;
    for (let i = 0; i < ctx.colliders.length; i++) {
      const c = ctx.colliders[i];
      if (c.kind === 'circle') {
        if (Math.hypot(centerX - c.x, centerZ - c.z) < c.radius + pad) {
          base.reason = 'Blocked by structure or obstacle';
          return base;
        }
      } else {
        if (
          centerX >= c.x - c.halfW - pad &&
          centerX <= c.x + c.halfW + pad &&
          centerZ >= c.z - c.halfD - pad &&
          centerZ <= c.z + c.halfD + pad
        ) {
          base.reason = 'Cannot dig under buildings or walls';
          return base;
        }
      }
    }

    if (currentDepth >= this.maxDepth) {
      base.reason = hasPondWater ? 'Pond pit at max depth' : 'Hole at max depth (pour water to make a pond)';
      return base;
    }

    // Check if inside an animal pen (allowed with warning/confirmation)
    if (ctx.animalPenZones) {
      for (const pen of ctx.animalPenZones) {
        if (Math.hypot(centerX - pen.x, centerZ - pen.z) < pen.radius) {
          base.needsPenConfirm = true;
          base.reason = 'Inside animal pen — click again to confirm digging';
          break;
        }
      }
    }

    base.canDig = true;
    if (!base.needsPenConfirm) {
      base.reason =
        currentDepth === 0
          ? 'Dig shallow pit (Depth 1/3)'
          : currentDepth === 1
          ? 'Dig deep pit (Depth 2/3 — holds pond water)'
          : 'Dig deep excavation (Depth 3/3 — richer stone & fossils)';
    }
    return base;
  }

  public updateCursor(visible: boolean, check: DigCheckResult | null, time: number): void {
    if (!visible || !check) {
      this.cursorGroup.visible = false;
      return;
    }
    this.cursorGroup.visible = true;
    const y = getTerrainHeight(check.centerX, check.centerZ) + 0.09;
    this.cursorGroup.position.set(check.centerX, y, check.centerZ);

    const pulse = 0.94 + Math.sin(time * 5.2) * 0.06;
    this.cursorMesh.scale.setScalar(pulse);

    if (check.canDig) {
      const col = check.needsPenConfirm ? 0xf2b544 : 0x5be068;
      this.cursorMat.color.setHex(col);
      this.cursorFillMat.color.setHex(col);
    } else {
      this.cursorMat.color.setHex(0xe84a3c);
      this.cursorFillMat.color.setHex(0xe84a3c);
    }
  }

  public digAt(
    wx: number,
    wz: number,
    biome: 'meadow' | 'forest' | 'stream' | 'hills' | 'orchard',
    ctx: DigValidationContext,
    forceConfirmPen = false
  ): DigActionResult {
    const check = this.checkCell(wx, wz, ctx);
    if (!check.canDig) {
      return {
        ok: false,
        reason: check.reason,
        newDepth: check.currentDepth,
        createdPond: false,
        centerX: check.centerX,
        centerZ: check.centerZ,
        drops: [],
      };
    }
    if (check.needsPenConfirm && !forceConfirmPen) {
      return {
        ok: false,
        reason: 'Confirm digging inside animal pen by clicking again.',
        newDepth: check.currentDepth,
        createdPond: false,
        centerX: check.centerX,
        centerZ: check.centerZ,
        drops: [],
      };
    }

    const key = this.cellKey(check.gx, check.gz);
    let cell = this.cells.get(key);
    if (!cell) {
      cell = {
        gx: check.gx,
        gz: check.gz,
        depth: 0,
        hasPondWater: false,
        pondAge: 0,
        regrowProgress: 0,
        moundDir: Math.abs(check.gx * 7 + check.gz * 13) % 4,
      };
      this.cells.set(key, cell);
    }

    cell.depth = Math.min(this.maxDepth, cell.depth + 1);
    cell.regrowProgress = 0;

    // Auto-fill with pond water when deep enough (>= 2) AND adjacent to existing water
    let createdPond = false;
    if (cell.depth >= 2 && !cell.hasPondWater && this.isNearAnyWater(check.centerX, check.centerZ, 3.2)) {
      cell.hasPondWater = true;
      cell.pondAge = 0;
      createdPond = true;
      this.floodConnectedPits(cell.gx, cell.gz);
    }

    this.markChunkDirty(cell.gx, cell.gz);

    const drops = this.rollDigLoot(cell.depth, biome, this.isNearAnyWater(check.centerX, check.centerZ, 8));
    return {
      ok: true,
      newDepth: cell.depth,
      createdPond,
      centerX: check.centerX,
      centerZ: check.centerZ,
      drops,
    };
  }

  /** Pour water from a Watering Can or Water Bucket into a deep dug hole (>= 2) to create a new small pond. */
  public pourWaterAt(wx: number, wz: number): { ok: boolean; count: number; centerX: number; centerZ: number } {
    const { gx, gz, centerX, centerZ } = this.worldToCell(wx, wz);
    const cell = this.cells.get(this.cellKey(gx, gz));
    if (!cell || cell.depth < 2 || cell.hasPondWater) {
      return { ok: false, count: 0, centerX, centerZ };
    }
    cell.hasPondWater = true;
    cell.pondAge = 0;
    this.markChunkDirty(gx, gz);
    const extra = this.floodConnectedPits(gx, gz);
    return { ok: true, count: 1 + extra, centerX, centerZ };
  }

  /** Flood-fill any orthogonally adjacent depth >= 2 dry pits so players can carve larger ponds. */
  private floodConnectedPits(startGx: number, startGz: number): number {
    const queue: Array<[number, number]> = [[startGx, startGz]];
    let flooded = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    while (queue.length > 0 && flooded < 36) {
      const [gx, gz] = queue.shift()!;
      for (const [dx, dz] of dirs) {
        const nx = gx + dx;
        const nz = gz + dz;
        const n = this.cells.get(this.cellKey(nx, nz));
        if (n && n.depth >= 2 && !n.hasPondWater) {
          n.hasPondWater = true;
          n.pondAge = 0;
          this.markChunkDirty(nx, nz);
          queue.push([nx, nz]);
          flooded++;
        }
      }
    }
    return flooded;
  }

  /** Fill a dug hole back in using Soil; grass will gradually regrow over it. */
  public fillAt(wx: number, wz: number): { ok: boolean; centerX: number; centerZ: number } {
    const { gx, gz, centerX, centerZ } = this.worldToCell(wx, wz);
    const cell = this.cells.get(this.cellKey(gx, gz));
    if (!cell || cell.depth <= 0) {
      return { ok: false, centerX, centerZ };
    }
    cell.depth = Math.max(0, cell.depth - 1);
    if (cell.depth < 2) {
      cell.hasPondWater = false;
      cell.pondAge = 0;
    }
    if (cell.depth === 0) {
      cell.regrowProgress = 0.05;
    }
    this.markChunkDirty(gx, gz);
    return { ok: true, centerX, centerZ };
  }

  /** Instant dig/fill helpers for dev console commands. */
  public devDigAt(wx: number, wz: number, depth = 2): { centerX: number; centerZ: number } {
    const { gx, gz, centerX, centerZ } = this.worldToCell(wx, wz);
    const key = this.cellKey(gx, gz);
    const clamped = Math.max(1, Math.min(this.maxDepth, Math.round(depth)));
    const cell: DigCellState = {
      gx,
      gz,
      depth: clamped,
      hasPondWater: clamped >= 2 && this.isNearAnyWater(centerX, centerZ, 3.2),
      pondAge: 0,
      regrowProgress: 0,
      moundDir: Math.abs(gx * 7 + gz * 13) % 4,
    };
    this.cells.set(key, cell);
    this.markChunkDirty(gx, gz);
    return { centerX, centerZ };
  }

  public devFillAt(wx: number, wz: number): boolean {
    const { gx, gz } = this.worldToCell(wx, wz);
    const key = this.cellKey(gx, gz);
    const cell = this.cells.get(key);
    if (!cell) return false;
    this.cells.delete(key);
    this.markChunkDirty(gx, gz);
    return true;
  }

  private rollDigLoot(
    depth: number,
    biome: 'meadow' | 'forest' | 'stream' | 'hills' | 'orchard',
    nearWater: boolean
  ): DigLootDrop[] {
    const drops: DigLootDrop[] = [];
    // Primary earth drop
    if (nearWater || biome === 'stream') {
      drops.push({ itemId: depth >= 2 ? 'clay' : 'sand', count: 1 + (Math.random() < 0.4 ? 1 : 0) });
      drops.push({ itemId: 'soil', count: 1 });
    } else if (biome === 'hills') {
      drops.push({ itemId: depth >= 2 ? 'stone' : 'gravel', count: 1 + (Math.random() < 0.35 ? 1 : 0) });
      drops.push({ itemId: 'soil', count: 1 });
    } else {
      drops.push({ itemId: 'soil', count: depth === 1 ? 2 : 1 });
      if (depth >= 2 && Math.random() < 0.65) {
        drops.push({ itemId: Math.random() < 0.55 ? 'clay' : 'stone', count: 1 });
      }
      if (depth >= 3) {
        drops.push({ itemId: Math.random() < 0.5 ? 'stone' : 'gravel', count: 2 });
      }
    }

    // Occasional charming rare discoveries
    const rareRoll = Math.random();
    const rareBoost = depth === 3 ? 0.24 : depth === 2 ? 0.14 : 0.08;
    if (rareRoll < rareBoost) {
      const pick = Math.random();
      if (pick < 0.38) {
        drops.push({ itemId: 'worms', count: 2, rareLabel: 'Found fat fishing worms!' });
      } else if (pick < 0.65) {
        drops.push({ itemId: 'old_bottle', count: 1, rareLabel: 'Unearthed a vintage glass bottle!' });
      } else if (pick < 0.85 && depth >= 2) {
        drops.push({ itemId: 'fossil', count: 1, rareLabel: 'Discovered an ancient ammonite fossil!' });
      } else {
        const coins = 12 + Math.floor(Math.random() * 22);
        drops.push({ bonusCoins: coins, rareLabel: `Found a buried cash pouch (+$${coins})!` });
      }
    }

    return drops;
  }

  private markChunkDirty(gx: number, gz: number): void {
    const { cx, cz, key } = this.chunkCoordsForCell(gx, gz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      const g = new THREE.Group();
      g.name = `dig_chunk_${key}`;
      this.chunksGroup.add(g);
      chunk = { key, cx, cz, group: g, dirty: true, waterMeshes: [] };
      this.chunks.set(key, chunk);
    } else {
      chunk.dirty = true;
    }
  }

  private rebuildChunk(chunk: DigChunk): void {
    while (chunk.group.children.length > 0) {
      chunk.group.remove(chunk.group.children.pop()!);
    }
    chunk.waterMeshes.length = 0;

    const minGx = chunk.cx * this.chunkCells;
    const maxGx = minGx + this.chunkCells - 1;
    const minGz = chunk.cz * this.chunkCells;
    const maxGz = minGz + this.chunkCells - 1;
    const cs = this.cellSize;

    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const cell = this.cells.get(this.cellKey(gx, gz));
        if (!cell) continue;

        const wx = (gx + 0.5) * cs;
        const wz = (gz + 0.5) * cs;
        const wy = getTerrainHeight(wx, wz);

        if (cell.depth <= 0) {
          // Freshly filled dirt patch fading smoothly back to meadow grass
          const alpha = Math.max(0.05, 1 - cell.regrowProgress);
          const patchMat = new THREE.MeshStandardMaterial({
            color: 0x7b5c3b,
            roughness: 0.95,
            transparent: true,
            opacity: alpha * 0.88,
            depthWrite: false,
          });
          const patch = new THREE.Mesh(new THREE.CircleGeometry(cs * 0.48, 10), patchMat);
          patch.rotation.x = -Math.PI / 2;
          patch.position.set(wx, wy + 0.04, wz);
          chunk.group.add(patch);
          continue;
        }

        const pitDepth = cell.depth * 0.34;
        const innerMat = cell.hasPondWater
          ? this.wetBankMat
          : cell.depth >= 3
          ? this.deepSoilMat
          : this.wallSoilMat;

        // Outer beveled dirt rim sitting cleanly on terrain
        const rim = new THREE.Mesh(
          new THREE.RingGeometry(cs * 0.36, cs * 0.56, 12),
          cell.hasPondWater ? this.wetBankMat : this.rimSoilMat
        );
        rim.rotation.x = -Math.PI / 2;
        rim.position.set(wx, wy + 0.045, wz);
        chunk.group.add(rim);

        // Recessed earthen pit ring / inner bowl (illusion of stepped depth that works cleanly above terrain plane)
        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(cs * 0.4, cs * 0.28, 0.14 + pitDepth * 0.25, 10),
          innerMat
        );
        bowl.position.set(wx, wy + 0.02 - pitDepth * 0.05, wz);
        chunk.group.add(bowl);

        // Dark floor disc inside pit to accentuate depth tiers 1..3
        const floor = new THREE.Mesh(
          new THREE.CircleGeometry(cs * (0.34 - cell.depth * 0.03), 10),
          this.deepSoilMat
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(wx, wy + 0.065, wz);
        chunk.group.add(floor);

        // Beside-hole dirt mound (when dry)
        if (!cell.hasPondWater) {
          const ang = cell.moundDir * (Math.PI * 0.5) + 0.45;
          const mx = wx + Math.cos(ang) * (cs * 0.52);
          const mz = wz + Math.sin(ang) * (cs * 0.52);
          const moundScale = 0.72 + cell.depth * 0.22;
          const mound = new THREE.Mesh(
            new THREE.SphereGeometry(0.42 * moundScale, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
            this.moundMat
          );
          mound.scale.set(1.25, 0.65, 1.05);
          mound.position.set(mx, getTerrainHeight(mx, mz) - 0.02, mz);
          mound.castShadow = true;
          chunk.group.add(mound);
        } else {
          // Shimmering pond water surface
          const water = new THREE.Mesh(new THREE.CircleGeometry(cs * 0.44, 14), this.waterMat);
          water.rotation.x = -Math.PI / 2;
          water.position.set(wx, wy + 0.085, wz);
          water.userData.baseY = wy + 0.085;
          water.userData.phase = gx * 0.8 + gz * 1.1;
          chunk.group.add(water);
          chunk.waterMeshes.push(water);

          // Organic growth of reeds & lily pads over time
          if (cell.pondAge >= 8) {
            const reedScale = Math.min(1, (cell.pondAge - 8) / 18);
            const reedOffsets: [number, number][] = [
              [-0.68, -0.52],
              [0.64, -0.44],
              [-0.54, 0.62],
            ];
            for (let r = 0; r < reedOffsets.length; r++) {
              const [rx, rz] = reedOffsets[r];
              const stalk = new THREE.Mesh(
                new THREE.CylinderGeometry(0.025, 0.038, 0.78 * reedScale, 5),
                this.reedMat
              );
              stalk.position.set(wx + rx, wy + 0.36 * reedScale, wz + rz);
              stalk.rotation.z = (r - 1) * 0.14;
              chunk.group.add(stalk);
            }
          }
          if (cell.pondAge >= 18) {
            const padScale = Math.min(1, (cell.pondAge - 18) / 14);
            const pad = new THREE.Mesh(new THREE.CircleGeometry(0.26 * padScale, 10), this.lilyMat);
            pad.rotation.x = -Math.PI / 2;
            pad.position.set(wx + 0.24, wy + 0.098, wz - 0.16);
            chunk.group.add(pad);

            if (cell.pondAge >= 30) {
              const flower = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.1, 6), this.blossomMat);
              flower.position.set(wx + 0.24, wy + 0.14, wz - 0.16);
              chunk.group.add(flower);
            }
          }
        }
      }
    }

    chunk.dirty = false;
  }

  public update(dt: number): void {
    this.shimmerTime += dt;

    // Advance grass regrowth & pond reed/lily growth
    for (const [key, cell] of this.cells.entries()) {
      if (cell.depth === 0) {
        cell.regrowProgress += dt / 45;
        if (cell.regrowProgress >= 1) {
          this.cells.delete(key);
          this.markChunkDirty(cell.gx, cell.gz);
        } else if (Math.floor(cell.regrowProgress * 10) !== Math.floor((cell.regrowProgress - dt / 45) * 10)) {
          this.markChunkDirty(cell.gx, cell.gz);
        }
      } else if (cell.hasPondWater && cell.pondAge < 35) {
        const prevStage = cell.pondAge < 8 ? 0 : cell.pondAge < 18 ? 1 : cell.pondAge < 30 ? 2 : 3;
        cell.pondAge += dt;
        const nextStage = cell.pondAge < 8 ? 0 : cell.pondAge < 18 ? 1 : cell.pondAge < 30 ? 2 : 3;
        if (nextStage !== prevStage) {
          this.markChunkDirty(cell.gx, cell.gz);
        }
      }
    }

    // Rebuild only dirty chunks & gently ripple pond water
    for (const chunk of this.chunks.values()) {
      if (chunk.dirty) {
        this.rebuildChunk(chunk);
      }
      for (let i = 0; i < chunk.waterMeshes.length; i++) {
        const wm = chunk.waterMeshes[i];
        const baseY = (wm.userData.baseY as number) || 0.08;
        const phase = (wm.userData.phase as number) || 0;
        wm.position.y = baseY + Math.sin(this.shimmerTime * 2.1 + phase) * 0.008;
      }
    }
  }

  public reset(): void {
    this.cells.clear();
    for (const chunk of this.chunks.values()) {
      this.chunksGroup.remove(chunk.group);
    }
    this.chunks.clear();
  }

  public serialize(): SerializedDigTerrain {
    const cells: SerializedDigTerrain['cells'] = [];
    for (const c of this.cells.values()) {
      if (c.depth > 0) {
        cells.push({
          gx: c.gx,
          gz: c.gz,
          depth: c.depth,
          hasPondWater: c.hasPondWater || undefined,
          pondAge: c.hasPondWater ? Math.round(c.pondAge) : undefined,
        });
      }
    }
    return { cells };
  }

  public loadState(data: SerializedDigTerrain | undefined | null): void {
    this.reset();
    if (!data || !Array.isArray(data.cells)) return;
    for (const raw of data.cells) {
      if (!Number.isFinite(raw.gx) || !Number.isFinite(raw.gz) || raw.depth <= 0) continue;
      const cell: DigCellState = {
        gx: Math.round(raw.gx),
        gz: Math.round(raw.gz),
        depth: Math.max(1, Math.min(this.maxDepth, Math.round(raw.depth))),
        hasPondWater: !!raw.hasPondWater,
        pondAge: Number.isFinite(raw.pondAge) ? Number(raw.pondAge) : 0,
        regrowProgress: 0,
        moundDir: Math.abs(Math.round(raw.gx) * 7 + Math.round(raw.gz) * 13) % 4,
      };
      this.cells.set(this.cellKey(cell.gx, cell.gz), cell);
      this.markChunkDirty(cell.gx, cell.gz);
    }
  }
}

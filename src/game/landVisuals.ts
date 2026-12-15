import * as THREE from 'three';
import {
  LAND_PLOT_DEFS,
  type LandManager,
  type LandPlotDef,
  type LandPlotId,
  type LandPlotTier,
} from './landManager';
import { createSoftMat } from './materials';
import type { Collider } from './config';
import { getTerrainHeight, RANCH_GATE_Z, getCityRoadCenterX, isOnCityRoadCorridor } from './terrain';

interface CelebrationEffect {
  plotId: LandPlotId;
  elapsed: number;
  duration: number;
  particles: THREE.Mesh[];
  velocities: THREE.Vector3[];
  flagMesh: THREE.Mesh | null;
}

interface GlowEdgeRibbon {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

/**
 * LandBoundaryVisuals builds and updates visible 3D ranch property lines:
 * - Owned plots: low wooden & stone boundary fences along outer owned edges,
 *   numbered stone corner markers with brass ranch emblems, and faint glowing border ribbon
 *   visible in Build Mode.
 * - Unowned plots: corner stakes with fluttering ribbon flags
 *   and painted "FOR SALE" / locked wooden price signs.
 * - Build Mode: translucent red hatched overlay on unowned plots.
 * - Plot Tiers 2-4: visual ground improvements (levelled trim, fertile soil flower beds, irrigation pipes).
 */
export class LandBoundaryVisuals {
  public readonly group = new THREE.Group();
  public readonly colliders: Collider[] = [];
  private readonly fenceParts = new Map<THREE.Material, THREE.Matrix4[]>();
  private readonly postLocations = new Set<string>();
  private readonly ownedGroup = new THREE.Group();
  private readonly unownedGroup = new THREE.Group();
  private readonly tierGroup = new THREE.Group();
  private readonly buildOverlayGroup = new THREE.Group();
  private readonly fxGroup = new THREE.Group();

  private readonly glowRibbons: GlowEdgeRibbon[] = [];
  private readonly flags: THREE.Mesh[] = [];
  private readonly celebrations: CelebrationEffect[] = [];

  private readonly woodPostMat: THREE.MeshStandardMaterial;
  private readonly woodRailMat: THREE.MeshStandardMaterial;
  private readonly stoneMarkerMat: THREE.MeshStandardMaterial;
  private readonly brassEmblemMat: THREE.MeshStandardMaterial;
  private readonly stakeMat: THREE.MeshStandardMaterial;
  private readonly flagForSaleMat: THREE.MeshStandardMaterial;
  private readonly flagLockedMat: THREE.MeshStandardMaterial;
  private readonly copperPipeMat: THREE.MeshStandardMaterial;
  private readonly fertileSoilMat: THREE.MeshStandardMaterial;
  private readonly hatchOverlayMat: THREE.MeshBasicMaterial;

  private readonly signTextures: Map<string, THREE.CanvasTexture> = new Map();
  private readonly cornerTextures: Map<number, THREE.CanvasTexture> = new Map();

  private buildModeActive = false;

  constructor() {
    this.group.name = 'land_boundary_visuals';
    this.group.add(
      this.ownedGroup,
      this.unownedGroup,
      this.tierGroup,
      this.buildOverlayGroup,
      this.fxGroup
    );
    this.buildOverlayGroup.visible = false;

    this.woodPostMat = createSoftMat(0x8a6443, 0.88);
    this.woodRailMat = createSoftMat(0xa57c56, 0.86);
    this.stoneMarkerMat = createSoftMat(0xa9a59c, 0.9);
    this.brassEmblemMat = createSoftMat(0xdca944, 0.36, 0.45);
    this.stakeMat = createSoftMat(0x7c5b3e, 0.9);
    this.flagForSaleMat = createSoftMat(0xf2c14e, 0.72, 0, { side: THREE.DoubleSide });
    this.flagLockedMat = createSoftMat(0x8c877f, 0.78, 0, { side: THREE.DoubleSide });
    this.copperPipeMat = createSoftMat(0xb77346, 0.42, 0.35);
    this.fertileSoilMat = createSoftMat(0x63452c, 0.95);
    this.hatchOverlayMat = new THREE.MeshBasicMaterial({
      map: this.createRedHatchTexture(),
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  private createRedHatchTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(205, 58, 48, 0.16)';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(225, 62, 52, 0.58)';
    ctx.lineWidth = 8;
    for (let i = -128; i < 256; i += 28) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private getCornerNumberTexture(num: number): THREE.CanvasTexture {
    const cached = this.cornerTextures.get(num);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#b4afa4';
    ctx.fillRect(0, 0, 96, 96);
    ctx.strokeStyle = '#6d6253';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 84, 84);
    ctx.fillStyle = '#4b3822';
    ctx.font = '700 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${num}`, 48, 52);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.cornerTextures.set(num, tex);
    return tex;
  }

  private getSignTexture(plot: LandPlotDef, status: 'for_sale' | 'locked'): THREE.CanvasTexture {
    const key = `${plot.id}_${status}`;
    const cached = this.signTextures.get(key);
    if (cached) return cached;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 144;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = status === 'for_sale' ? '#f5ebd1' : '#dcd6ca';
    ctx.fillRect(0, 0, 256, 144);
    ctx.strokeStyle = status === 'for_sale' ? '#7b532c' : '#6c665d';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 134);

    ctx.fillStyle = status === 'for_sale' ? '#8c3b1b' : '#58534c';
    ctx.font = '700 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(status === 'for_sale' ? 'FOR SALE — PRESS M' : `LOCKED (LV ${plot.unlockLevel})`, 128, 36);

    ctx.fillStyle = '#3c2a19';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(plot.name, 128, 72);

    ctx.fillStyle = status === 'for_sale' ? '#2e6a2e' : '#665e54';
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText(`$${plot.price}`, 128, 114);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.signTextures.set(key, tex);
    return tex;
  }

  private clearGroup(g: THREE.Group): void {
    g.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      if (child instanceof THREE.InstancedMesh) child.dispose();
      child.geometry.dispose();
      if (child.material instanceof THREE.MeshBasicMaterial && child.material !== this.hatchOverlayMat) {
        child.material.dispose();
      }
    });
    g.clear();
  }

  /** Rebuild all fences, stakes, signs, corner stones, tier props, and red build overlays. */
  public rebuild(landManager: LandManager, playerLevel: number): void {
    this.clearGroup(this.ownedGroup);
    this.clearGroup(this.unownedGroup);
    this.clearGroup(this.tierGroup);
    this.clearGroup(this.buildOverlayGroup);
    this.glowRibbons.length = 0;
    this.colliders.length = 0;
    this.postLocations.clear();
    this.fenceParts.clear();
    this.flags.length = 0;

    const isOwned = (col: number, row: number): boolean => {
      if (col < 0 || col > 2 || row < 0 || row > 2) return false;
      return landManager.getPlotState(`plot_${col}_${row}` as LandPlotId).owned;
    };

    for (const def of LAND_PLOT_DEFS) {
      const state = landManager.getPlotState(def.id);
      const status = landManager.getPlotStatus(def.id, playerLevel);

      if (state.owned) {
        // Build outer boundary fences only along edges facing unowned plots (keeps merged ranch open!)
        if (!isOwned(def.col, def.row - 1)) {
          this.addOwnedEdgeFence(def.minX, def.minZ, def.maxX, def.minZ, true);
        }
        if (!isOwned(def.col, def.row + 1)) {
          this.addOwnedEdgeFence(def.minX, def.maxZ, def.maxX, def.maxZ, true);
        }
        if (!isOwned(def.col - 1, def.row)) {
          this.addOwnedEdgeFence(def.minX, def.minZ, def.minX, def.maxZ, false);
        }
        if (!isOwned(def.col + 1, def.row)) {
          this.addOwnedEdgeFence(def.maxX, def.minZ, def.maxX, def.maxZ, false);
        }

        // Numbered corner boundary stones with brass ranch emblem
        this.addCornerStone(def.minX + 0.6, def.minZ + 0.6, def.number);
        this.addCornerStone(def.maxX - 0.6, def.minZ + 0.6, def.number);
        this.addCornerStone(def.minX + 0.6, def.maxZ - 0.6, def.number);
        this.addCornerStone(def.maxX - 0.6, def.maxZ - 0.6, def.number);

        // Plot Tier visual improvements
        this.addTierVisuals(def, state.tier);
      } else {
        // Unowned plot: red build-mode hatch overlay
        const overlayGeo = new THREE.PlaneGeometry(def.maxX - def.minX - 0.8, def.maxZ - def.minZ - 0.8);
        overlayGeo.rotateX(-Math.PI / 2);
        const overlay = new THREE.Mesh(overlayGeo, this.hatchOverlayMat);
        overlay.position.set(def.centerX, getTerrainHeight(def.centerX, def.centerZ) + 0.12, def.centerZ);
        overlay.renderOrder = 2;
        this.buildOverlayGroup.add(overlay);

        // Unowned stakes, fluttering flags, and FOR SALE signpost on plots near the ranch
        const isNearOwned = landManager.isPlotAdjacentToOwned(def.id);
        this.addUnownedStakes(def, status === 'for_sale' ? 'for_sale' : 'locked', isNearOwned);
      }
    }

    // Batch the whole perimeter by finish, including the caps and stone feet.
    for (const [material, matrices] of this.fenceParts) {
      const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, matrices.length);
      matrices.forEach((matrix, i) => batch.setMatrixAt(i, matrix));
      batch.castShadow = batch.receiveShadow = true;
      batch.name = 'ranch-fence';
      this.ownedGroup.add(batch);
    }
    this.fenceParts.clear();
  }

  private addOwnedEdgeFence(x1: number, z1: number, x2: number, z2: number, horizontal: boolean): void {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const angle = Math.atan2(x2 - x1, z2 - z1);

    // Subtle glowing border ribbon along the ground
    const ribbonGeo = new THREE.PlaneGeometry(0.45, length, 1, 36);
    ribbonGeo.rotateX(-Math.PI / 2);
    ribbonGeo.rotateY(angle);
    const vertices = ribbonGeo.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      vertices.setY(i, getTerrainHeight(midX + vertices.getX(i), midZ + vertices.getZ(i)));
    }
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: 0xf9db7a,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbon.position.set(midX, 0.08, midZ);
    this.buildOverlayGroup.add(ribbon);
    this.glowRibbons.push({ mesh: ribbon, mat: ribbonMat, x1, z1, x2, z2 });

    const part = new THREE.Object3D();
    const add = (mat: THREE.Material, width: number, height: number, depth: number) => {
      part.scale.set(width, height, depth);
      part.updateMatrix();
      if (!this.fenceParts.has(mat)) this.fenceParts.set(mat, []);
      this.fenceParts.get(mat)!.push(part.matrix.clone());
    };

    // The south span returns to the existing gate wings at x = +/-8.
    const atGate = horizontal && midX === 0 && z1 === 44;
    const gap = atGate ? 8 : 5;
    for (const side of [-1, 1]) {
      const start = side < 0 ? 0 : length / 2 + gap;
      const end = side < 0 ? length / 2 - gap : length;
      const span = end - start;
      const count = Math.ceil(span / 3.6);
      const point = (d: number) => {
        const x = horizontal ? x1 + d : x1;
        const z = horizontal ? z1 : z1 + d;
        return new THREE.Vector3(x, getTerrainHeight(x, z), z);
      };
      const collider = (a: THREE.Vector3, b: THREE.Vector3) => {
        this.colliders.push({
          kind: 'box', id: 'plot-fence-' + this.colliders.length,
          x: (a.x + b.x) / 2, z: (a.z + b.z) / 2,
          halfW: Math.abs(a.x - b.x) / 2 + 0.12,
          halfD: Math.abs(a.z - b.z) / 2 + 0.12,
        });
      };
      const rails = (a: THREE.Vector3, b: THREE.Vector3) => {
        const delta = b.clone().sub(a);
        const len = delta.length();
        part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), delta.normalize());
        for (const h of [0.42, 0.88]) {
          part.position.lerpVectors(a, b, 0.5);
          part.position.y += h;
          add(this.woodRailMat, 0.12, 0.16, len);
        }
      };
      collider(point(start), point(end));
      for (let i = 0; i <= count; i++) {
        const a = point(start + span * i / count);
        if (i < count) rails(a, point(start + span * (i + 1) / count));
        const key = a.x + ',' + a.z;
        if (this.postLocations.has(key)) continue;
        this.postLocations.add(key);
        part.rotation.set(0, 0, 0);
        part.position.copy(a);
        part.position.y += 0.52;
        add(this.woodPostMat, 0.22, 1.24, 0.22);
        part.position.y = a.y + 0.1;
        add(this.stoneMarkerMat, 0.34, 0.32, 0.34);
        part.position.y = a.y + 1.15;
        add(this.woodRailMat, 0.29, 0.09, 0.29);
      }
      if (atGate) {
        const a = point(length / 2 + side * gap);
        const b = new THREE.Vector3(a.x, 0, RANCH_GATE_Z);
        rails(a, b);
        collider(a, b);
      }
    }
  }

  private addCornerStone(x: number, z: number, plotNumber: number): void {
    const y = getTerrainHeight(x, z);
    const marker = new THREE.Group();
    marker.position.set(x, y, z);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.95, 0.66), this.stoneMarkerMat);
    base.position.y = 0.47;
    base.castShadow = true;
    marker.add(base);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.76), this.stoneMarkerMat);
    cap.position.y = 0.98;
    marker.add(cap);

    // Warm brass ranch emblem medallion on top
    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.08, 12), this.brassEmblemMat);
    emblem.position.y = 1.09;
    marker.add(emblem);

    // Numbered plaque on front & back
    const numMat = new THREE.MeshBasicMaterial({ map: this.getCornerNumberTexture(plotNumber) });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), numMat);
    plaque.position.set(0, 0.55, 0.34);
    marker.add(plaque);

    this.ownedGroup.add(marker);
  }

  private addUnownedStakes(
    def: LandPlotDef,
    status: 'for_sale' | 'locked',
    isNearOwned: boolean
  ): void {
    const inset = 1.2;
    const corners: [number, number][] = [
      [def.minX + inset, def.minZ + inset],
      [def.maxX - inset, def.minZ + inset],
      [def.maxX - inset, def.maxZ - inset],
      [def.minX + inset, def.maxZ - inset],
    ];

    const stakeGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.35, 6);
    const flagGeo = new THREE.PlaneGeometry(0.48, 0.28);
    const flagMat = status === 'for_sale' ? this.flagForSaleMat : this.flagLockedMat;

    for (const [cx, cz] of corners) {
      const cy = getTerrainHeight(cx, cz);
      const stake = new THREE.Mesh(stakeGeo, this.stakeMat);
      stake.position.set(cx, cy + 0.62, cz);
      this.unownedGroup.add(stake);

      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(cx + 0.25, cy + 1.12, cz);
      flag.userData.baseX = cx + 0.25;
      flag.userData.phase = cx * 0.13 + cz * 0.17;
      this.unownedGroup.add(flag);
      this.flags.push(flag);
    }

    // Place a painted wooden FOR SALE / LOCKED sign facing the homestead center
    const toCenterX = 0 - def.centerX;
    const toCenterZ = 8 - def.centerZ;
    const distToHome = Math.hypot(toCenterX, toCenterZ) || 1;
    let signX = def.centerX + (toCenterX / distToHome) * (isNearOwned ? 28 : 22);
    const signZ = def.centerZ + (toCenterZ / distToHome) * (isNearOwned ? 28 : 22);
    if (isOnCityRoadCorridor(signX, signZ, 2)) signX = getCityRoadCenterX(signZ) + 6;
    const signY = getTerrainHeight(signX, signZ);

    const signGroup = new THREE.Group();
    signGroup.position.set(signX, signY, signZ);
    signGroup.rotation.y = Math.atan2(toCenterX, toCenterZ);

    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.8, 0.14), this.woodPostMat);
    postL.position.set(-0.75, 0.9, 0);
    const postR = postL.clone();
    postR.position.set(0.75, 0.9, 0);
    signGroup.add(postL, postR);

    const board = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.22, 0.12), this.woodRailMat);
    board.position.set(0, 1.55, 0);
    board.castShadow = true;
    signGroup.add(board);

    const faceMat = new THREE.MeshBasicMaterial({ map: this.getSignTexture(def, status) });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.98, 1.08), faceMat);
    face.position.set(0, 1.55, 0.07);
    signGroup.add(face);
    const faceBack = face.clone();
    faceBack.position.set(0, 1.55, -0.07);
    faceBack.rotation.y = Math.PI;
    signGroup.add(faceBack);

    this.unownedGroup.add(signGroup);
  }

  private addTierVisuals(def: LandPlotDef, tier: LandPlotTier): void {
    if (tier <= 1) return;

    // Tier 3+: Rich dark fertile loam corner markers showing improved soil quality
    if (tier >= 3) {
      const patchGeo = new THREE.CircleGeometry(2.2, 10);
      patchGeo.rotateX(-Math.PI / 2);
      const corners: [number, number][] = [
        [def.minX + 5, def.minZ + 5],
        [def.maxX - 5, def.minZ + 5],
        [def.minX + 5, def.maxZ - 5],
        [def.maxX - 5, def.maxZ - 5],
      ];
      for (const [cx, cz] of corners) {
        const p = new THREE.Mesh(patchGeo, this.fertileSoilMat);
        p.position.set(cx, getTerrainHeight(cx, cz) + 0.05, cz);
        this.tierGroup.add(p);
      }
    }

    // Tier 4: Copper irrigation header pipes + brass standpipe sprinklers along corners
    if (tier >= 4) {
      const sprinklerOffsets: [number, number][] = [
        [def.minX + 6, def.centerZ],
        [def.maxX - 6, def.centerZ],
        [def.centerX, def.minZ + 6],
        [def.centerX, def.maxZ - 6],
      ];
      const riserGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.72, 8);
      const headGeo = new THREE.CylinderGeometry(0.11, 0.08, 0.12, 8);
      for (const [sx, sz] of sprinklerOffsets) {
        const sy = getTerrainHeight(sx, sz);
        const riser = new THREE.Mesh(riserGeo, this.copperPipeMat);
        riser.position.set(sx, sy + 0.36, sz);
        const head = new THREE.Mesh(headGeo, this.brassEmblemMat);
        head.position.set(sx, sy + 0.74, sz);
        this.tierGroup.add(riser, head);
      }
    }
  }

  /** Trigger a joyful celebration burst when the player purchases a plot. */
  public triggerPurchaseCelebration(plotDef: LandPlotDef): void {
    const particles: THREE.Mesh[] = [];
    const velocities: THREE.Vector3[] = [];
    const confettiGeo = new THREE.BoxGeometry(0.22, 0.22, 0.06);
    const colors = [0xf7c948, 0x7bc96f, 0xe86c4a, 0x6cb8e6, 0xfaf0d7];

    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length] });
      const m = new THREE.Mesh(confettiGeo, mat);
      const angle = (i / 28) * Math.PI * 2;
      const r = 1.5 + Math.random() * 5;
      const sx = plotDef.centerX + Math.cos(angle) * r;
      const sz = plotDef.centerZ + Math.sin(angle) * r;
      const sy = getTerrainHeight(sx, sz) + 1.2;
      m.position.set(sx, sy, sz);
      this.fxGroup.add(m);
      particles.push(m);
      velocities.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 4.5,
          4.5 + Math.random() * 4.0,
          (Math.random() - 0.5) * 4.5
        )
      );
    }

    // Rising celebratory ranch banner pole at plot center
    const flagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 2.4, 0.14),
      this.brassEmblemMat
    );
    flagMesh.position.set(plotDef.centerX, getTerrainHeight(plotDef.centerX, plotDef.centerZ) - 1.5, plotDef.centerZ);
    this.fxGroup.add(flagMesh);

    this.celebrations.push({
      plotId: plotDef.id,
      elapsed: 0,
      duration: 2.6,
      particles,
      velocities,
      flagMesh,
    });
  }

  public setBuildModeActive(active: boolean): void {
    this.buildModeActive = active;
    this.buildOverlayGroup.visible = active;
  }

  public update(dt: number, time: number, playerX: number, playerZ: number): void {
    // Gently flutter unowned plot corner flags
    for (let i = 0; i < this.flags.length; i++) {
      const f = this.flags[i];
      const phase = (f.userData.phase as number) || 0;
      f.rotation.y = Math.sin(time * 3.1 + phase) * 0.26;
    }

    // Modulate owned-border golden glow based on player proximity or Build Mode
    for (let i = 0; i < this.glowRibbons.length; i++) {
      const r = this.glowRibbons[i];
      const dist = pointToSegmentDist(playerX, playerZ, r.x1, r.z1, r.x2, r.z2);
      const prox = Math.max(0, 1 - dist / 8.5);
      const pulse = 0.85 + Math.sin(time * 2.2) * 0.15;
      const targetOpacity = this.buildModeActive
        ? Math.max(0.32, prox * 0.55) * pulse
        : (0.04 + prox * 0.34) * pulse;
      r.mat.opacity = targetOpacity;
    }

    // Step active purchase celebration bursts
    for (let i = this.celebrations.length - 1; i >= 0; i--) {
      const c = this.celebrations[i];
      c.elapsed += dt;
      const t = Math.min(1, c.elapsed / c.duration);
      for (let j = 0; j < c.particles.length; j++) {
        const p = c.particles[j];
        const v = c.velocities[j];
        v.y -= 9.5 * dt;
        p.position.addScaledVector(v, dt);
        p.rotation.x += dt * 4.2;
        p.rotation.y += dt * 3.1;
        p.scale.setScalar(Math.max(0.01, 1 - t));
      }
      if (c.flagMesh) {
        const rise = Math.min(1, c.elapsed / 0.9);
        const groundY = getTerrainHeight(c.flagMesh.position.x, c.flagMesh.position.z);
        c.flagMesh.position.y = groundY - 1.2 + rise * 2.4;
        if (t > 0.78) {
          c.flagMesh.scale.setScalar(Math.max(0.01, 1 - (t - 0.78) / 0.22));
        }
      }
      if (c.elapsed >= c.duration) {
        for (const p of c.particles) this.fxGroup.remove(p);
        if (c.flagMesh) this.fxGroup.remove(c.flagMesh);
        this.celebrations.splice(i, 1);
      }
    }
  }
}

function pointToSegmentDist(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const vx = x2 - x1;
  const vz = z2 - z1;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (pz - z1) * vz) / lenSq));
  return Math.hypot(px - (x1 + t * vx), pz - (z1 + t * vz));
}

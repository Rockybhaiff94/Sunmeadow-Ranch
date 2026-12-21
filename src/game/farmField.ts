import * as THREE from 'three';
import { CONFIG, type CropId, type PlotState } from './config';
import { CROPS, buildWitheredCropMesh } from './crops';
import type { MaterialLibrary } from './materials';
import { disposeUnsharedGeometries } from './renderOpt';
import { getTerrainHeight } from './terrain';
import { followGrade } from './followGrade';

export interface FarmPlotData {
  id: string;
  fieldId: string;
  row: number;
  col: number;
  x: number;
  z: number;
  state: PlotState;
  cropId: CropId | null;
  stage: number; // 0..3
  stageProgressMinutes: number;
  water: number; // 0..100
  dryMinutes: number;
}

export interface SerializedPlotData {
  id: string;
  removed?: boolean;
  placed?: { x: number; z: number; quarterTurn: boolean };
  state: PlotState;
  cropId: CropId | null;
  stage: number;
  stageProgressMinutes: number;
  water: number;
  dryMinutes: number;
}

/**
 * Pure plot growth & watering state machine step.
 * - Crops grow ONLY while watered (`water > 0`).
 * - Night grows at 0.5x speed.
 * - Rain waters all plots automatically.
 * - Dry planted plots stop growing and wither if left dry for `CONFIG.farming.witherDryMinutes`.
 */
export function stepPlotGrowth(
  plot: FarmPlotData,
  dtGameMinutes: number,
  isNight: boolean,
  isRaining: boolean
): { visualChanged: boolean; becameReady: boolean; withered: boolean } {
  let visualChanged = false;
  let becameReady = false;
  let withered = false;

  const wasWet = plot.water > 4;

  if (isRaining && plot.state !== 'grass') {
    plot.water = Math.min(100, plot.water + dtGameMinutes * CONFIG.weather.rainWaterRatePerGameMin);
    plot.dryMinutes = 0;
  }

  if ((plot.state === 'seeded' || plot.state === 'growing') && plot.cropId) {
    const crop = CROPS[plot.cropId];
    if (plot.water > 0.25) {
      const speedMult = isNight ? 0.5 : 1.0;
      const effectiveMin = dtGameMinutes * speedMult;
      plot.stageProgressMinutes += effectiveMin;
      plot.dryMinutes = 0;

      if (!isRaining) {
        const drainRate = crop.waterPerStage / Math.max(1, crop.stageMinutes);
        plot.water = Math.max(0, plot.water - drainRate * dtGameMinutes);
      }

      while (plot.stageProgressMinutes >= crop.stageMinutes && plot.state !== 'ready') {
        plot.stageProgressMinutes -= crop.stageMinutes;
        if (plot.state === 'seeded') {
          plot.state = 'growing';
          plot.stage = 1;
          visualChanged = true;
        } else if (plot.stage < crop.stages - 1) {
          plot.stage += 1;
          visualChanged = true;
          if (plot.stage >= crop.stages - 1) {
            plot.state = 'ready';
            plot.stageProgressMinutes = crop.stageMinutes;
            becameReady = true;
          }
        }
      }
    } else {
      // Dry plot pauses growth and accumulates drought time until withering
      plot.water = 0;
      plot.dryMinutes += dtGameMinutes;
      if (plot.dryMinutes >= CONFIG.farming.witherDryMinutes) {
        plot.state = 'withered';
        visualChanged = true;
        withered = true;
      }
    }
  } else if (plot.state === 'plowed' || plot.state === 'ready') {
    if (!isRaining && plot.water > 0) {
      plot.water = Math.max(0, plot.water - dtGameMinutes * 0.22);
    }
  }

  const isWet = plot.water > 4;
  if (wasWet !== isWet) {
    visualChanged = true;
  }

  return { visualChanged, becameReady, withered };
}

/** Computes overall 0..100 growth percentage for UI display. */
export function getPlotGrowthPercent(plot: FarmPlotData): number {
  if (!plot.cropId) return 0;
  if (plot.state === 'ready') return 100;
  if (plot.state === 'withered') return 0;
  const crop = CROPS[plot.cropId];
  const totalStages = crop.stages - 1; // 3 transitions: 0->1, 1->2, 2->3
  const completedStages = plot.state === 'seeded' ? 0 : plot.stage;
  const stageFrac = Math.min(1, plot.stageProgressMinutes / Math.max(1, crop.stageMinutes));
  return Math.round(((completedStages + stageFrac) / totalStages) * 100);
}

interface FarmPlotVisual {
  data: FarmPlotData;
  root: THREE.Group;
  grassBase: THREE.Mesh;
  soilGroup: THREE.Group;
  soilPad: THREE.Mesh;
  furrowMeshes: THREE.Mesh[];
  seedMounds: THREE.Group;
  cropHolder: THREE.Group;
  renderedKey: string;
  bounceTimer: number;
}

export interface TallGrassPatch {
  id: string;
  x: number;
  z: number;
  cut: boolean;
  mesh: THREE.Group;
}

/**
 * Manages all Farm Fields, individual plots, visual state transitions, glowing ground highlight,
 * bounce feedback animations, and cuttable tall grass patches.
 */
export class FarmFieldManager {
  bindWeather(surface:import('./wetSurfaces').WetSurfaces){
    surface.add(this.plotGrassMat,.19,.025)
    surface.add(this.wetSoilMat,.14,.04)
    surface.add(this.wetFurrowMat,.14,.04)
  }
  wind?:{x:number,z:number}
  public readonly group = new THREE.Group();
  public readonly plots: FarmPlotVisual[] = [];
  public readonly tallGrassPatches: TallGrassPatch[] = [];

  private readonly mats: MaterialLibrary;
  private readonly highlightGroup = new THREE.Group();
  private readonly wetSoilMat: THREE.MeshToonMaterial;
  private readonly wetFurrowMat: THREE.MeshToonMaterial;
  private readonly plotGrassMat: THREE.MeshToonMaterial;
  private readonly seedMoundMat: THREE.MeshToonMaterial;
  private readonly highlightMat: THREE.MeshBasicMaterial;
  private highlightedPlot: FarmPlotVisual | null = null;
  private animTime = 0;

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    this.group.name = 'farm-fields';

    this.wetSoilMat = mats.getPaintedMaterial(0x5e3f28, 'soil', 2, 2);
    this.wetFurrowMat = mats.getPaintedMaterial(0x4b311e, 'soil', 2, 2);
    this.plotGrassMat = mats.getPaintedMaterial(0x88b45a, 'grass', 2, 2);
    this.seedMoundMat = mats.getPaintedMaterial(0x9a724d, 'soil', 1, 1);

    this.highlightMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    mats.disposables.push(this.highlightMat);

    this.buildHighlightFrame();
    this.group.add(this.highlightGroup);
  }

  private buildHighlightFrame(): void {
    const s = CONFIG.farming.plotSize + 0.08;
    const thick = 0.09;
    const h = 0.03;
    const { geo } = this.mats;

    const barX = geo.box(s, h, thick);
    const barZ = geo.box(thick, h, s);

    const edges: [THREE.BufferGeometry, number, number][] = [
      [barX, 0, -s / 2],
      [barX, 0, s / 2],
      [barZ, -s / 2, 0],
      [barZ, s / 2, 0],
    ];
    for (const [g, ex, ez] of edges) {
      const m = new THREE.Mesh(g, this.highlightMat);
      m.position.set(ex, 0.09, ez);
      m.castShadow = false;
      m.receiveShadow = false;
      this.highlightGroup.add(m);
    }

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xfff3a8,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.mats.disposables.push(fillMat);
    const fill = new THREE.Mesh(geo.box(s - 0.12, 0.01, s - 0.12), fillMat);
    fill.position.y = 0.082;
    this.highlightGroup.add(fill);

    this.highlightGroup.visible = false;
  }

  /**
   * Expandable field builder: creates a `cols × rows` grid of independent interactive plots
   * centered at (centerX, centerZ). Starts every plot as untouched grass-covered ground.
   */
  private starterLayout?: [number,number,number,number];
  private starterDefaults:FarmPlotData[]=[];

  public createField(
    fieldId: string,
    centerX: number,
    centerZ: number,
    cols: number,
    rows: number
  ): FarmPlotData[] {
    if(fieldId==="starter") { this.starterLayout=[centerX,centerZ,cols,rows]; this.starterDefaults=[]; }
    const created: FarmPlotData[] = [];
    const { geo } = this.mats;
    const size = CONFIG.farming.plotSize;
    const spacing = CONFIG.farming.plotSpacing;

    const startX = centerX - ((cols - 1) * spacing) / 2;
    const startZ = centerZ - ((rows - 1) * spacing) / 2;

    const borderBaseGeo = geo.box(size + 0.12, 0.055, size + 0.12);
    const grassPadGeo = geo.box(size - 0.06, 0.068, size - 0.06);
    const soilPadGeo = geo.box(size - 0.08, 0.082, size - 0.08);
    const furrowGeo = geo.box(size - 0.24, 0.055, 0.19);
    const moundGeo = geo.cone(0.14, 0.1, 6);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = startX + c * spacing;
        const pz = startZ + r * spacing;
        const id = `${fieldId}-r${r}-c${c}`;

        const data: FarmPlotData = {
          id,
          fieldId,
          row: r,
          col: c,
          x: px,
          z: pz,
          state: 'grass',
          cropId: null,
          stage: 0,
          stageProgressMinutes: 0,
          water: 0,
          dryMinutes: 0,
        };

        const root = new THREE.Group();
        root.name = `plot-${id}`;
        root.position.set(px, getTerrainHeight(px, pz), pz);

        // Single-mesh rustic timber plot border rim (1 draw call instead of 4 per plot)
        const borderBase = new THREE.Mesh(borderBaseGeo, this.mats.soilBorder);
        borderBase.position.y = 0.028;
        borderBase.receiveShadow = true;
        root.add(borderBase);

        // Untouched grass surface sitting cleanly inside the timber rim
        const grassBase = new THREE.Mesh(grassPadGeo, this.plotGrassMat);
        grassBase.position.y = 0.036;
        grassBase.receiveShadow = true;
        root.add(grassBase);

        // Plowed soil + furrow lines (hidden while grass)
        const soilGroup = new THREE.Group();
        const soilPad = new THREE.Mesh(soilPadGeo, this.mats.soilTilled);
        soilPad.position.y = 0.04;
        soilPad.receiveShadow = true;
        soilGroup.add(soilPad);

        const furrowMeshes: THREE.Mesh[] = [];
        for (const fz of [-0.62, -0.21, 0.21, 0.62]) {
          const f = new THREE.Mesh(furrowGeo, this.mats.soilFurrow);
          f.position.set(0, 0.082, fz);
          f.receiveShadow = true;
          soilGroup.add(f);
          furrowMeshes.push(f);
        }
        soilGroup.visible = false;
        root.add(soilGroup);

        // Seed mounds (visible when seeded)
        const seedMounds = new THREE.Group();
        for (const [mx, mz] of [
          [-0.42, -0.4],
          [0.42, -0.4],
          [0, 0],
          [-0.42, 0.42],
          [0.42, 0.42],
        ]) {
          const mound = new THREE.Mesh(moundGeo, this.seedMoundMat);
          mound.position.set(mx, 0.11, mz);
          seedMounds.add(mound);
        }
        seedMounds.visible = false;
        root.add(seedMounds);

        // Crop visual holder
        const cropHolder = new THREE.Group();
        cropHolder.position.y = 0.08;
        root.add(cropHolder);

        this.group.add(root);
        const vis: FarmPlotVisual = {
          data,
          root,
          grassBase,
          soilGroup,
          soilPad,
          furrowMeshes,
          seedMounds,
          cropHolder,
          renderedKey: 'grass',
          bounceTimer: 0,
        };
        this.plots.push(vis);
        if(fieldId==="starter") this.starterDefaults.push({...data});
        created.push(data);
      }
    }

    return created;
  }

  public snapPlot(x: number, z: number): {x: number; z: number} | null {
    const step = CONFIG.farming.plotSpacing;
    let nearest = step * 1.65;
    let result: {x:number; z:number} | null = null;
    for (const {data: p} of this.plots) {
      const dx = x - p.x, dz = z - p.z;
      const distance = Math.hypot(dx, dz);
      if (distance >= nearest) continue;
      nearest = distance;
      result = {x: p.x + Math.round(dx / step) * step, z: p.z + Math.round(dz / step) * step};
    }
    return result;
  }

  public addPlot(x: number, z: number, quarterTurn = false): FarmPlotData | null {
    if (!Number.isFinite(x) || !Number.isFinite(z) ||
        this.plots.some(({data: p}) => Math.abs(x-p.x) < 2.12 && Math.abs(z-p.z) < 2.12)) return null;
    let field = `placed-${Math.round(x*100)}-${Math.round(z*100)}`;
    while(this.plots.some(v=>v.data.fieldId===field)) field+="-new";
    const [p] = this.createField(field, x, z, 1, 1);
    const visual = this.plots[this.plots.length - 1];
    visual.root.rotation.y = quarterTurn ? Math.PI / 2 : 0;
    followGrade(visual.root);
    p.state = 'plowed';
    this.rebuildPlotVisual(visual);
    return p;
  }

  public transformPlot(id:string,x:number,z:number,quarterTurn:boolean) {
    const v=this.plots.find(p=>p.data.id===id);
    if(!v || !Number.isFinite(x) || !Number.isFinite(z) ||
      this.plots.some(p=>p!==v && Math.abs(p.data.x-x)<2.12 && Math.abs(p.data.z-z)<2.12)) return false;
    this.positionPlot(v,x,z,quarterTurn);
    return true;
  }

  private positionPlot(v:FarmPlotVisual,x:number,z:number,quarterTurn:boolean) {
    v.data.x=x;
    v.data.z=z;
    v.root.position.set(x,getTerrainHeight(x,z),z);
    v.root.rotation.y=quarterTurn ? Math.PI/2 : 0;
    followGrade(v.root);
  }

  public removePlot(id: string): boolean {
    const i = this.plots.findIndex(p => p.data.id === id);
    const pv = this.plots[i];
    if (!pv || pv.data.cropId) return false;
    this.releasePlot(i);
    return true;
  }

  private releasePlot(i: number): void {
    const [pv] = this.plots.splice(i, 1);
    if (this.highlightedPlot === pv) {
      this.highlightedPlot = null;
      this.highlightGroup.visible = false;
    }
    this.group.remove(pv.root);
    disposeUnsharedGeometries(pv.root);
  }

  private clearPlacedPlots(): void {
    for (let i = this.plots.length - 1; i >= 0; i--) {
      if (this.plots[i].data.fieldId.startsWith('placed-') || this.plots[i].data.fieldId==='starter') this.releasePlot(i);
    }
    if(this.starterLayout) this.createField('starter',...this.starterLayout);
  }

  /** Creates cuttable tall grass patches inside the starter yard for Sickle -> Hay gathering. */
  public buildTallGrassPatches(): void {
    const spots: [number, number][] = [
      [-11.8, -1.8],
      [-12.4, 3.2],
      [-11.2, 8.8],
      [9.4, -7.2],
      [11.6, -1.5],
      [8.2, 10.6],
      [-4.2, 12.2],
      [4.2, 12.8],
    ];
    const { geo } = this.mats;
    const bladeGeo = geo.cone(0.17, 0.64, 4);
    const tallMat = this.mats.getFlatMaterial(0x5bb842, 0.88, 0);
    const tipMat = this.mats.getFlatMaterial(0x90cc48, 0.86, 0);

    for (let i = 0; i < spots.length; i++) {
      const [gx, gz] = spots[i];
      const g = new THREE.Group();
      g.position.set(gx, 0, gz);
      const offsets: [number, number, number][] = [
        [-0.2, -0.14, 0.16],
        [0.2, -0.12, -0.18],
        [0, 0.16, 0.06],
      ];
      for (let j = 0; j < offsets.length; j++) {
        const [ox, oz, tilt] = offsets[j];
        const b = new THREE.Mesh(bladeGeo, j % 2 === 0 ? tallMat : tipMat);
        b.position.set(ox, 0.31, oz);
        b.rotation.z = tilt;
        b.castShadow = false;
        b.receiveShadow = true;
        g.add(b);
      }
      this.group.add(g);
      this.tallGrassPatches.push({
        id: `tall-grass-${i}`,
        x: gx,
        z: gz,
        cut: false,
        mesh: g,
      });
    }
  }

  public regrowTallGrass(): void {
    for (const p of this.tallGrassPatches) {
      p.cut = false;
      p.mesh.visible = true;
    }
  }

  public findNearestTallGrass(px: number, pz: number, reach = 2.4): TallGrassPatch | null {
    let best: TallGrassPatch | null = null;
    let bestDist = reach;
    for (const p of this.tallGrassPatches) {
      if (p.cut || !p.mesh.visible) continue;
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  /**
   * Finds the plot the player is facing or standing closest to within `plotInteractReach`,
   * and snaps the glowing highlight square onto it.
   */
  public updateHighlightedPlot(
    px: number,
    pz: number,
    facingX: number,
    facingZ: number
  ): FarmPlotData | null {
    const probeX = px + facingX * 1.15;
    const probeZ = pz + facingZ * 1.15;

    let best: FarmPlotVisual | null = null;
    let bestScore = Infinity;

    for (const pv of this.plots) {
      const distPlayer = Math.hypot(pv.data.x - px, pv.data.z - pz);
      if (distPlayer > CONFIG.farming.plotInteractReach) continue;

      const distProbe = Math.hypot(pv.data.x - probeX, pv.data.z - probeZ);
      const score = distProbe * 0.72 + distPlayer * 0.28;
      if (score < bestScore) {
        bestScore = score;
        best = pv;
      }
    }

    this.highlightedPlot = best;
    if (best) {
      this.highlightGroup.visible = true;
      this.highlightGroup.position.copy(best.root.position);
      followGrade(this.highlightGroup);
    } else {
      this.highlightGroup.visible = false;
    }

    return best ? best.data : null;
  }

  public getHighlightedPlot(): FarmPlotData | null {
    return this.highlightedPlot ? this.highlightedPlot.data : null;
  }

  public triggerPlotBounce(plotId: string): void {
    const pv = this.plots.find((p) => p.data.id === plotId);
    if (pv) pv.bounceTimer = 0.32;
  }

  public syncPlotVisual(plotId: string): void {
    const pv = this.plots.find((p) => p.data.id === plotId);
    if (pv) this.rebuildPlotVisual(pv);
  }

  public syncAllVisuals(): void {
    for (const pv of this.plots) {
      this.rebuildPlotVisual(pv);
    }
  }

  private rebuildPlotVisual(pv: FarmPlotVisual): void {
    const d = pv.data;
    const isWet = d.water > 4;
    const isGrass = d.state === 'grass';

    pv.grassBase.visible = isGrass;
    pv.soilGroup.visible = !isGrass;
    pv.seedMounds.visible = d.state === 'seeded';

    if (!isGrass) {
      pv.soilPad.material = isWet ? this.wetSoilMat : this.mats.soilTilled;
      const fMat = isWet ? this.wetFurrowMat : this.mats.soilFurrow;
      for (const fm of pv.furrowMeshes) {
        fm.material = fMat;
      }
    }

    const nextKey =
      d.state === 'withered'
        ? 'withered'
        : (d.state === 'seeded' || d.state === 'growing' || d.state === 'ready') && d.cropId
          ? `${d.cropId}:${d.stage}`
          : 'empty';

    if (nextKey !== pv.renderedKey) {
      while (pv.cropHolder.children.length > 0) {
        const child = pv.cropHolder.children[0];
        pv.cropHolder.remove(child);
        disposeUnsharedGeometries(child);
      }

      if (nextKey === 'withered') {
        pv.cropHolder.add(buildWitheredCropMesh(this.mats));
      } else if (nextKey !== 'empty' && d.cropId) {
        const mesh = CROPS[d.cropId].buildStageMesh(d.stage, this.mats);
        pv.cropHolder.add(mesh);
      }
      pv.renderedKey = nextKey;
    }
  }

  public stepAllPlots(
    dtSeconds: number,
    dtGameMinutes: number,
    isNight: boolean,
    isRaining: boolean
  ): { readyCount: number } {
    this.animTime += dtSeconds;

    // Gentle pulse on ground highlight frame
    if (this.highlightGroup.visible) {
      this.highlightMat.opacity = 0.78 + Math.sin(this.animTime * 6.0) * 0.16;
    }

    let readyCount = 0;
    for (const pv of this.plots) {
      const prevStage = pv.data.stage;
      const res = stepPlotGrowth(pv.data, dtGameMinutes, isNight, isRaining);
      if (res.visualChanged) {
        this.rebuildPlotVisual(pv);
        if (pv.data.stage !== prevStage || res.becameReady) {
          pv.bounceTimer = 0.38;
        }
        if (res.becameReady) {
          readyCount += 1;
        }
      }

      const bend=.09+.034*Math.sin(this.animTime*2.4+pv.data.x*.7+pv.data.z)
      pv.cropHolder.rotation.x=(this.wind?.z??0)*bend
      pv.cropHolder.rotation.z=-(this.wind?.x??0)*bend
      // Per-plot bounce / gentle ready sway animation
      if (pv.bounceTimer > 0) {
        pv.bounceTimer = Math.max(0, pv.bounceTimer - dtSeconds);
        const t = 1 - pv.bounceTimer / 0.34;
        const s = 1 + Math.sin(t * Math.PI) * 0.24;
        pv.cropHolder.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
      } else if (pv.data.state === 'ready') {
        const sway = Math.sin(this.animTime * 2.4 + pv.data.x * 0.7) * 0.045;
        pv.cropHolder.rotation.z += sway*.4;
        pv.cropHolder.scale.set(1, 1, 1);
      } else {

        pv.cropHolder.scale.set(1, 1, 1);
      }
    }

    return { readyCount };
  }

  /** Dev console helper: instantly grows all seeded/growing crops to Ready stage. */
  public growAllPlantedCrops(): number {
    let grown = 0;
    for (const pv of this.plots) {
      const d = pv.data;
      if ((d.state === 'seeded' || d.state === 'growing') && d.cropId) {
        const crop = CROPS[d.cropId];
        d.state = 'ready';
        d.stage = crop.stages - 1;
        d.stageProgressMinutes = crop.stageMinutes;
        d.dryMinutes = 0;
        d.water = Math.max(d.water, 50);
        this.rebuildPlotVisual(pv);
        pv.bounceTimer = 0.36;
        grown += 1;
      }
    }
    return grown;
  }

  public waterAllPlots(): number {
    let watered = 0;
    for (const pv of this.plots) {
      if (pv.data.state !== 'grass') {
        pv.data.water = 100;
        pv.data.dryMinutes = 0;
        this.rebuildPlotVisual(pv);
        watered += 1;
      }
    }
    return watered;
  }

  public resetAllPlots(): void {
    this.clearPlacedPlots();
    for (const pv of this.plots) {
      pv.data.state = 'grass';
      pv.data.cropId = null;
      pv.data.stage = 0;
      pv.data.stageProgressMinutes = 0;
      pv.data.water = 0;
      pv.data.dryMinutes = 0;
      pv.bounceTimer = 0;
      this.rebuildPlotVisual(pv);
    }
    this.regrowTallGrass();
  }

  public serializePlots(): SerializedPlotData[] {
    const result: SerializedPlotData[]=this.plots.map((pv) => ({
      id: pv.data.id,
      placed: pv.data.fieldId==='starter' || pv.data.fieldId.startsWith('placed-')
        ? { x: pv.data.x, z: pv.data.z, quarterTurn: pv.root.rotation.y !== 0 }
        : undefined,
      state: pv.data.state,
      cropId: pv.data.cropId,
      stage: pv.data.stage,
      stageProgressMinutes: pv.data.stageProgressMinutes,
      water: pv.data.water,
      dryMinutes: pv.data.dryMinutes,
    }));
    for(const p of this.starterDefaults) if(!this.plots.some(v=>v.data.id===p.id)) result.push({...p,removed:true});
    return result;
  }

  public loadPlots(saved: readonly SerializedPlotData[]): void {
    this.clearPlacedPlots();
    for (const p of saved) {
      const starter=this.plots.find(v=>v.data.id===p.id && v.data.fieldId==='starter');
      if(starter && p.removed) this.removePlot(p.id);
      else if(starter && p.placed) this.positionPlot(starter,p.placed.x,p.placed.z,p.placed.quarterTurn);
    }
    for(const p of saved) {
      if(!p.placed || !p.id.startsWith('placed-')) continue;
      const added=this.addPlot(p.placed.x,p.placed.z,p.placed.quarterTurn);
      if(added) {added.id=p.id; added.fieldId=p.id.replace(/-r0-c0$/,'');}
    }
    const map = new Map(saved.map((p) => [p.id, p]));
    for (const pv of this.plots) {
      const s = map.get(pv.data.id);
      if (s) {
        pv.data.state = s.state;
        pv.data.cropId = s.cropId && CROPS[s.cropId] ? s.cropId : null;
        pv.data.stage = s.stage;
        pv.data.stageProgressMinutes = s.stageProgressMinutes;
        pv.data.water = s.water;
        pv.data.dryMinutes = s.dryMinutes;
        this.rebuildPlotVisual(pv);
      }
    }
  }
}

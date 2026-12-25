import {dragStep,magnet,overlaps,type Stamp} from './paving';
import {preparePathEdges,setPathEdges} from './buildMeshes';
import {buildPrice} from './buildPrices';
import { getTerrainHeight } from './terrain';
import { followGrade } from './followGrade';
import * as THREE from 'three';
import type {
  BuildGridMode,
  BuildPlacementHudState,

  Collider,
  ConstructionSiteHud,
  ItemId,
} from './config';
import { CONFIG } from './config';
import type { MaterialLibrary } from './materials';
import { BUILD_CATALOG, type BuildCatalogItem } from './buildCatalog';
import {
  computeLinePlacementSegments,
  computeMaterialChecklist,
  computeSkipCoins,
  evaluateStageTransform,
  normalizeAngleRad,
  ROAD_STAGE_LABELS,
  scaleMaterials,
  snapWorldPosition,
  STAGE_LABELS,
  type LineSegmentPlacement,
  type StageAnimStyle,
} from './buildLogic';
import {
  applyBuildingColors,
  buildConstructionSiteProps,
  buildNpcBuilderRig,
  buildRoadRollerModel,
  type ConstructionSiteProps,
  type NpcBuilderRig,
  type RoadRollerRig,
} from './buildMeshes';
import type { ParticlePool } from './particles';
import type { AudioEngine } from './audio';
import type { FenceSegment2D } from './animalLogic';


type PathSize = {width:number; depth:number};

function pathDefinition(base: BuildCatalogItem, size?: PathSize): BuildCatalogItem {
  if (!size || !(base.placementStyle === 'road_line' || base.id === 'stone_circle')) return base;
  if (![size.width,size.depth].every(n => Number.isFinite(n) && n >= 1 && n <= 8)) return base;
  const ratio = size.width * size.depth / (base.size.width * base.size.depth);
  return {...base, size:{...base.size,width:size.width,depth:size.depth},
    materials:base.materials.map(m => ({...m,count:Math.ceil(m.count * ratio)}))};
}

function scalePath(model: THREE.Group, def: BuildCatalogItem, bounce = 1) {
  const base = BUILD_CATALOG[def.id].size;
  model.scale.set(bounce * def.size.width/base.width, 1/Math.sqrt(bounce), bounce * def.size.depth/base.depth);
}

export interface SerializedBuiltSite {
  pathLevel?: number;
  blended?: boolean;
  pathSize?: PathSize;
  instanceId: string;
  buildId: string;
  x: number;
  z: number;
  rotationY: number;
  status: 'constructing' | 'complete' | 'demolishing';
  progress: number;
  workerCount: number;
  wallColor?: number;
  roofColor?: number;
  level: number;
  conditionPct: number;
  gateOpen?: boolean;
  fill?: number;
}

interface StagedPart {
  mesh: THREE.Mesh;
  basePosY: number;
  baseScale: THREE.Vector3;
  stage: number;
  anim: StageAnimStyle;
}

interface ActiveWorker {
  rig: NpcBuilderRig;
  angle: number;
  speed: number;
  state: 'walk_to_pile' | 'carry_to_site' | 'hammer' | 'saw';
  timer: number;
  targetX: number;
  targetZ: number;
  pileIdx: number;
}

export interface BuiltSite {
  pathLevel?: number;
  blended?: boolean;
  instanceId: string;
  buildId: string;
  def: BuildCatalogItem;
  x: number;
  z: number;
  rotationY: number;
  status: 'constructing' | 'complete' | 'demolishing';
  progress: number; // 0..1
  buildTime: number;
  workerCount: number; // 0..3
  wallColor: number;
  roofColor: number;
  level: number;
  conditionPct: number;
  gateOpen: boolean;
  fill: number;
  root: THREE.Group;
  modelGroup: THREE.Group;
  stagedParts: StagedPart[];
  stageCount: number;
  siteProps: ConstructionSiteProps | null;
  workers: ActiveWorker[];
  roller: RoadRollerRig | null;
  sfxTimer: number;
  particleTimer: number;
  completionBounce: number;
  gateAnim: number;
}

export interface PlacementContext {
  snapPlot?: (x: number, z: number) => {x: number; z: number};
  playableRadius: number;
  isOnWater: (x: number, z: number) => boolean;
  isBlockedByWorld: (x: number, z: number, halfW: number, halfD: number) => string | null;
  availableMaterials: Record<string, number>;
  workerFee: number;
  playerCoins: number;
  instantBuild: boolean;
}

export interface ConstructionCallbacks {
  onSiteCompleted: (site: BuiltSite) => void;
  onSiteDemolished: (site: BuiltSite) => void;
  onSound?: (kind: 'hammer' | 'saw' | 'complete' | 'demolish') => void;
}

function createHatchedLockedTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.16)';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-16, 48);
    ctx.lineTo(48, -16);
    ctx.moveTo(0, 64);
    ctx.lineTo(64, 0);
    ctx.moveTo(16, 80);
    ctx.lineTo(80, 16);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  return tex;
}

// Draw a dashed perimeter and a front-facing pointer in one ground-plane mesh.
function placementGuide(width: number, depth: number): THREE.BufferGeometry {
  const vertices: number[] = [];
  const w = width / 2 + 0.24, d = depth / 2 + 0.24;
  function edge(x: number, y: number, dx: number, dy: number) {
    const length = Math.hypot(dx, dy);
    const count = Math.ceil(length / 0.55);
    const nx = -dy / length * 0.085, ny = dx / length * 0.085;
    for (let i = 0; i < count; i++) {
      const a = x + dx * i / count, b = y + dy * i / count;
      const c = a + dx * 0.68 / count, e = b + dy * 0.68 / count;
      vertices.push(a,b,0, c,e,0, a+nx,b+ny,0, c,e,0, c+nx,e+ny,0, a+nx,b+ny,0);
    }
  }
  edge(-w,-d,2*w,0);
  edge(w,-d,0,2*d);
  edge(w,d,-2*w,0);
  edge(-w,d,0,-2*d);
  vertices.push(-0.36,-d-0.12,0, 0,-d-0.64,0, 0.36,-d-0.12,0);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
}

export class ConstructionManager {
  wetSurfaces?:import('./wetSurfaces').WetSurfaces;
  public readonly root = new THREE.Group();
  public readonly sites: BuiltSite[] = [];
  private nextId = 1;

  private readonly mats: MaterialLibrary;
  private readonly particles: ParticlePool;
  private readonly audio: AudioEngine;
  private readonly callbacks: ConstructionCallbacks;

  // Overhead electric pole wires
  private readonly wireGroup = new THREE.Group();
  private readonly wireMat: THREE.Material;

  // Placement ghost & line preview
  private readonly ghostContainer = new THREE.Group();
  private ghostMesh: THREE.Group | null = null;
  private ghostFootprint: THREE.Mesh | null = null;
  private aimAnchor: { x: number; z: number } | null = null;
  private readonly previewMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private readonly linePreviewGroup = new THREE.Group();
  private readonly ghostValidMat: THREE.MeshBasicMaterial;
  private readonly ghostInvalidMat: THREE.MeshBasicMaterial;
  private readonly outlineValidMat: THREE.MeshBasicMaterial;
  private readonly outlineInvalidMat: THREE.MeshBasicMaterial;

  // Hatched locked-land ring
  private lockedRing: THREE.Mesh | null = null;
  private lockedRingRadius = -1;
  private readonly lockedRingMat: THREE.MeshBasicMaterial;
  private readonly lockedRingTex: THREE.CanvasTexture | null;

  // Tool hover highlight ring


  // Active placement state
  public activeBuildId: string | null = null;
  public blueprint: {x:number,z:number}|null=null;
  private scaleAnchor: BuiltSite | null = null;
  public movingSiteId: string | null = null;
  public gridMode: BuildGridMode = 'normal';
  public rotationY = 0;
  public cursorX = 0;
  public cursorZ = 0;
  public placementValid = false;
  public placementReason: string | null = null;
  public lineStart: { x: number; z: number } | null = null;
  public lineSegments: LineSegmentPlacement[] = [];

  constructor(
    mats: MaterialLibrary,
    particles: ParticlePool,
    audio: AudioEngine,
    callbacks: ConstructionCallbacks
  ) {
    this.mats = mats;
    this.particles = particles;
    this.audio = audio;
    this.callbacks = callbacks;

    this.root.name = 'stage6-construction-root';
    this.wireGroup.name = 'electric-pole-wires';
    this.root.add(this.wireGroup);
    this.root.add(this.ghostContainer);
    this.ghostContainer.userData.ignoreCameraCollision=true;
    this.linePreviewGroup.userData.ignoreCameraCollision=true;
    this.root.add(this.linePreviewGroup);

    this.wireMat = mats.getFlatMaterial(0x1f2429, 0.65, 0.35);

    this.ghostValidMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.ghostInvalidMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.outlineValidMat = new THREE.MeshBasicMaterial({
      color: 0xe3fff3,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    this.outlineInvalidMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });

    this.lockedRingTex = createHatchedLockedTexture();
    this.lockedRingMat = new THREE.MeshBasicMaterial({
      ...(this.lockedRingTex ? { map: this.lockedRingTex } : { color: 0xef4444 }),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });


  }

  public setLockedRingVisible(visible: boolean, playableRadius: number): void {
    if (!visible) {
      if (this.lockedRing) this.lockedRing.visible = false;
      return;
    }
    if (!this.lockedRing || Math.abs(this.lockedRingRadius - playableRadius) > 0.25) {
      if (this.lockedRing) {
        this.root.remove(this.lockedRing);
        this.lockedRing.geometry.dispose();
      }
      const outer = CONFIG.world.islandRadius + 1.5;
      const inner = Math.min(outer - 1.5, Math.max(4, playableRadius));
      const geo = new THREE.RingGeometry(inner*Math.SQRT2, outer*Math.SQRT2, 4, 1, Math.PI/4);
      this.lockedRing = new THREE.Mesh(geo, this.lockedRingMat);
      this.lockedRing.rotation.x = -Math.PI / 2;
      this.lockedRing.position.y = 0.065;
      this.lockedRing.renderOrder = 3;
      this.root.add(this.lockedRing);
      this.lockedRingRadius = playableRadius;
    }
    this.lockedRing.visible = true;
  }



  public cycleGridMode(): BuildGridMode {
    if (this.gridMode === 'normal') this.gridMode = 'fine';
    else if (this.gridMode === 'fine') this.gridMode = 'free';
    else this.gridMode = 'normal';
    return this.gridMode;
  }

  public blended=true;
  public level=0;
  readonly stamps:Stamp[]=[];
  private candidateError:string|null=null;
  get painting(){return this.canBlend && !this.movingSiteId}
  setLevel(level:number){
    this.level=Math.min(5,Math.max(-3,Math.round(level*10)/10));
    this.blended=this.level<0;
    const last=this.stamps.at(-1);
    if(last)last.level=this.level;
  }
  undoStamp(){
    this.stamps.pop();
    const last=this.stamps.at(-1);
    this.blueprint=last??null;
    if(last){
      this.setLevel(last.level);
      this.rotationY=last.rotationY;
      if(this.canResize && this.ghostMesh && this.ghostFootprint){
        const {width,depth}=last.def.size;
        this.pathSize={width,depth};
        scalePath(this.ghostMesh,last.def);
        this.ghostFootprint.geometry.dispose();
        this.ghostFootprint.geometry=placementGuide(width,depth);
      }
    }
  }
  dragTo(x:number,z:number,ctx:PlacementContext){
    const def=this.placementDefinition;
    if(!this.painting || !def)return false;
    const before=this.stamps.length;
    while(this.stamps.length && this.stamps.length<128){
      const tile={x,z,def,rotationY:this.rotationY,buildId:def.id,level:this.level};
      const next=dragStep(this.stamps[this.stamps.length-1],tile);
      if(!next)break;
      Object.assign(tile,next);
      if(this.stamps.some(p=>overlaps(tile,p)) || this.validateSingleSpot(def,tile.x,tile.z,tile.rotationY,ctx))break;
      this.stamps.push(tile);
      this.blueprint=tile;
    }
    return before!==this.stamps.length;
  }
  stamp(){
    const def=this.placementDefinition;
    if(!this.painting || !def || this.candidateError || this.stamps.length>=128)return false;
    const tile={def,buildId:def.id,x:this.cursorX,z:this.cursorZ,rotationY:this.rotationY,level:this.level};
    if(this.stamps.some(p=>overlaps(p,tile)))return false;
    this.stamps.push(tile);
    this.blueprint=tile;
    return true;
  }
  requirements(def:BuildCatalogItem,count:number){
    if(!this.stamps.length)return scaleMaterials(def.materials,count);
    const totals=scaleMaterials(def.materials,1);
    for(const m of totals)m.count=this.stamps.reduce((n,p)=>n+(p.def.materials.find(r=>r.itemId===m.itemId)?.count??0),0);
    return totals;
  }
  public pathSize?: PathSize;

  private moveDefinition?: BuildCatalogItem;
  get placementDefinition() {
    if(this.moveDefinition)return this.moveDefinition;
    if (!this.activeBuildId) return null;
    return pathDefinition(BUILD_CATALOG[this.activeBuildId], this.pathSize);
  }

  get canBlend(){
    return this.canResize || this.activeBuildId==='road_corner' || this.activeBuildId==='road_junction';
  }

  get canResize() {
    const base = this.activeBuildId && BUILD_CATALOG[this.activeBuildId];
    return !!base && (base.placementStyle === 'road_line' || base.id === 'stone_circle');
  }

  resizePath(axis:'width'|'depth', delta:number) {
    if (!this.canResize || !this.ghostMesh || !this.ghostFootprint) return;
    const lastSize=this.stamps.at(-1)?.def.size;
    const size = lastSize?{width:lastSize.width,depth:lastSize.depth}:{...(this.pathSize ?? {width:3,depth:3})};
    size[axis] = Math.max(1,Math.min(8,Math.round((size[axis]+delta)*100)/100));
    const last=this.stamps.at(-1);
    if(last){
      const next={...last,def:pathDefinition(BUILD_CATALOG[last.buildId],size)};
      const others=this.stamps.slice(0,-1);
      const joint=magnet(next,[...others,...this.sites.filter(p=>p.def.isRoad)]);
      if(joint)Object.assign(next,joint);
      if(others.some(p=>overlaps(p,next)))return;
      Object.assign(last,next);
    }
    this.pathSize = size;
    scalePath(this.ghostMesh, this.placementDefinition!);
    this.ghostFootprint.geometry.dispose();
    this.ghostFootprint.geometry = placementGuide(size.width,size.depth);
  }

  placementCost(def:BuildCatalogItem,pieces:number,crew:number){
    if(this.stamps.length)return this.stamps.reduce((n,p)=>n+buildPrice(p.def),crew);
    if(!this.movingSiteId) return buildPrice(def)*pieces+crew;
    const original=this.sites.find(s=>s.instanceId===this.movingSiteId);
    return CONFIG.building.moveFee+(original ? Math.max(0,buildPrice(def)-buildPrice(original.def)) : 0);
  }

  moveMaterials(def:BuildCatalogItem) {
    const old = this.sites.find(s=>s.instanceId===this.movingSiteId);
    if (!old || !this.pathSize) return [];
    return def.materials.map((m,i)=>({...m,count:m.count-old.def.materials[i].count})).filter(m=>m.count>0);
  }

  public startPlacement(buildId: string, movingSiteId: string | null = null, source?:BuildCatalogItem): boolean {
    const site=this.sites.find(s=>s.instanceId===movingSiteId);
    const def = source ?? site?.def ?? BUILD_CATALOG[buildId];
    if (!def) return false;
    this.cancelPlacement();
    this.moveDefinition=source;
    if(site)this.rotationY=site.rotationY;
    this.activeBuildId = buildId;
    if (buildId === 'farm_plot') this.rotationY = 0;
    this.movingSiteId = movingSiteId;
    this.lineStart = null;
    this.lineSegments = [];

    const ghost = def.build(this.mats);
    this.blended=movingSiteId?!!this.sites.find(s=>s.instanceId===movingSiteId)?.blended:true;
    this.level=site?.pathLevel??(this.blended?0:4);
    if(this.canBlend)preparePathEdges(ghost,this.mats,buildId);
    if (this.canResize && movingSiteId) {
      this.pathSize = {width:def.size.width,depth:def.size.depth};
      scalePath(ghost,def);
    }
    ghost.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        this.previewMaterials.set(obj, obj.material);
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
    this.ghostMesh = ghost;
    this.ghostContainer.add(ghost);

    // Footprint ground outline
    const fpGeo = placementGuide(def.size.width, def.size.depth);
    const fp = new THREE.Mesh(fpGeo, this.outlineValidMat);
    fp.rotation.x = -Math.PI / 2;
    fp.position.y = 0.075;
    this.ghostFootprint = fp;
    this.ghostContainer.add(fp);

    return true;
  }

  public pinPathForScaling() {
    if (!this.canResize || !this.movingSiteId) return;
    this.scaleAnchor=this.sites.find(site=>site.instanceId===this.movingSiteId) ?? null;
    if(this.scaleAnchor) this.scaleAnchor.modelGroup.visible=false;
  }

  public cancelPlacement(): void {
    if(this.scaleAnchor) this.scaleAnchor.modelGroup.visible=true;
    this.stamps.length=0;
    this.blueprint=null;
    this.scaleAnchor=null;
    this.pathSize = undefined;
    this.aimAnchor = null;
    this.previewMaterials.clear();
    this.moveDefinition=undefined;
    this.activeBuildId = null;
    this.movingSiteId = null;
    this.lineStart = null;
    this.lineSegments = [];
    if (this.ghostMesh) {
      this.ghostContainer.remove(this.ghostMesh);
      this.ghostMesh = null;
    }
    if (this.ghostFootprint) {
      this.ghostContainer.remove(this.ghostFootprint);
      this.ghostFootprint.geometry.dispose();
      this.ghostFootprint = null;
    }
    this.clearLinePreview();
  }

  private previewKey="";
  private clearLinePreview(): void {
    this.previewKey="";
    while (this.linePreviewGroup.children.length > 0) {
      this.linePreviewGroup.remove(this.linePreviewGroup.children[0]);
    }
  }

  public rotatePlacement(direction: 1 | -1, fineOverride: boolean): void {
    const def = this.placementDefinition;
    const stepDeg = fineOverride && def?.id !== 'farm_plot' ? 15 : def?.rotateStepDeg ?? 15;
    this.rotationY = normalizeAngleRad(this.rotationY + direction * ((stepDeg * Math.PI) / 180));
  }

  public validateSingleSpot(
    def: BuildCatalogItem,
    x: number,
    z: number,
    rotationY: number,
    ctx: PlacementContext,
    ignoreSiteId: string | null = null
  ): string | null {
    const onWater = ctx.isOnWater(x, z);
    if (onWater && !def.allowWater) {
      return 'Cannot build on water (use Timber Road Bridge)';
    }

    const cos = Math.abs(Math.cos(rotationY));
    const sin = Math.abs(Math.sin(rotationY));
    const halfW = (def.size.width * cos + def.size.depth * sin) * 0.48;
    const halfD = (def.size.width * sin + def.size.depth * cos) * 0.48;

    if (Math.abs(x)+halfW > ctx.playableRadius || Math.abs(z)+halfD > ctx.playableRadius) {
      return 'Outside unlocked land — expand your ranch!';
    }
    const worldBlock = ctx.isBlockedByWorld(x, z, halfW, halfD);
    if (worldBlock) return worldBlock;

    // Check overlap with existing built sites (roads can sit cleanly under gates/signs/lamps)
    for (const s of this.sites) {
      if (s.instanceId === ignoreSiteId || s.status === 'demolishing') continue;
      if (def.id === 'farm_plot' && s.buildId === 'scarecrow') continue;
      if (def.isRoad && (s.def.isGate || s.def.colliderType === 'circle')) continue;
      if (s.def.isRoad && (def.isGate || def.colliderType === 'circle')) continue;

      if(def.isRoad && s.def.isRoad){
        if(overlaps({x,z,rotationY,def},s))return 'Overlaps '+s.def.name;
        continue;
      }
      const sCos = Math.abs(Math.cos(s.rotationY));
      const sSin = Math.abs(Math.sin(s.rotationY));
      const sHalfW = (s.def.size.width * sCos + s.def.size.depth * sSin) * 0.44;
      const sHalfD = (s.def.size.width * sSin + s.def.size.depth * sCos) * 0.44;

      // Allow fences & roads to connect snugly end-to-end
      const pad = def.isFence || def.isRoad ? -0.35 : 0.1;
      if (
        Math.abs(x - s.x) < halfW + sHalfW + pad &&
        Math.abs(z - s.z) < halfD + sHalfD + pad
      ) {
        return `Overlaps ${s.def.name}`;
      }
    }

    return null;
  }

  public updatePlacementCursor(
    rawX: number,
    rawZ: number,
    ctx: PlacementContext,
    shiftHeld: boolean,
    aimHeld = false
  ): BuildPlacementHudState | null {
    if (!this.activeBuildId) return null;
    const def = this.placementDefinition;
    if (!def) return null;

    const isLineCapable =
      !this.movingSiteId && (!this.pathSize || !!this.lineStart) &&
      (def.placementStyle === 'road_line' || def.placementStyle === 'fence_line');

    if(this.blueprint && !this.stamps.length){
      this.cursorX=this.blueprint.x;
      this.cursorZ=this.blueprint.z;
      this.aimAnchor=null;
    } else if (this.scaleAnchor) {
      this.cursorX=this.scaleAnchor.x;
      this.cursorZ=this.scaleAnchor.z;
    } else if (aimHeld && !this.canResize && !isLineCapable && def.id !== 'farm_plot') {
      this.aimAnchor ??= { x: this.cursorX, z: this.cursorZ };
      const dx = rawX - this.aimAnchor.x, dz = rawZ - this.aimAnchor.z;
      if (Math.hypot(dx, dz) > 0.8) {
        const step = Math.PI / 12;
        this.rotationY = normalizeAngleRad(Math.round(Math.atan2(dx, dz) / step) * step);
      }
    } else {
      this.aimAnchor = null;
      const snapped = def.id === 'farm_plot' && ctx.snapPlot && this.gridMode !== 'free'
        ? ctx.snapPlot(rawX, rawZ) : snapWorldPosition(rawX, rawZ, this.gridMode);
      this.cursorX = snapped.x;
      this.cursorZ = snapped.z;
    }

    if(this.canBlend && !this.scaleAnchor && !this.lineStart){
      const neighbors=[...this.stamps,...this.sites.filter(s=>s.def.isRoad && s.instanceId!==this.movingSiteId && s.status!=='demolishing')];
      const point=magnet({def,x:rawX,z:rawZ,rotationY:this.rotationY},neighbors);
      if(point){this.cursorX=point.x;this.cursorZ=point.z}
    }
    // Compute segments (1 if single or line not started, N if line started)
    if (isLineCapable && this.lineStart) {
      const mode = def.placementStyle === 'road_line' ? 'road' : 'fence';
      this.lineSegments = computeLinePlacementSegments(
        this.lineStart.x,
        this.lineStart.z,
        this.cursorX,
        this.cursorZ,
        this.pathSize?.depth ?? def.lineStep ?? 3.0,
        mode,
        def.id
      );
      if(this.lineSegments.length===1)this.lineSegments[0].rotationY=this.rotationY;
      // Fixed-size road corners need half a tile of clearance on either side.
      if(this.pathSize && mode==='road'){
        const turn=this.lineSegments.findIndex(seg=>seg.buildId==='road_corner');
        if(turn>0){
          const corner=this.lineSegments[turn];
          const gap=(BUILD_CATALOG.road_corner.size.width-this.pathSize.depth)/2;
          const dx=Math.sign(corner.x-this.lineStart.x)*gap;
          const dz=Math.sign(this.cursorZ-this.lineStart.z)*gap;
          for(let i=turn;i<this.lineSegments.length;i++){
            this.lineSegments[i].x+=dx;
            if(i>turn)this.lineSegments[i].z+=dz;
          }
        }
      }
    } else {
      this.lineSegments = [
        { buildId: def.id, x: this.cursorX, z: this.cursorZ, rotationY: this.rotationY },
      ];
    }

    // The hover tile is never part of the bill until a click or drag stamps it.
    const hover={x:this.cursorX,z:this.cursorZ,def,rotationY:this.rotationY};
    this.candidateError=this.painting ? this.validateSingleSpot(def,hover.x,hover.z,hover.rotationY,ctx)
      ?? (this.stamps.some(p=>overlaps(p,hover))?'Already planned':null) : null;
    if(this.stamps.length)this.lineSegments=this.stamps.slice();

    // Validate every segment
    let reason: string | null = null;
    for (const seg of this.lineSegments) {
      const segDef = (seg as Stamp).def ?? (seg.buildId === def.id ? def : BUILD_CATALOG[seg.buildId] ?? def);
      const err = this.validateSingleSpot(
        segDef,
        seg.x,
        seg.z,
        seg.rotationY,
        ctx,
        this.movingSiteId
      );
      if (err) {
        reason = err;
        break;
      }
    }

    // Check materials & coins (skip material check when moving an existing building)
    const pieceCount = this.lineSegments.length;
    const totalReq = this.movingSiteId ? this.moveMaterials(def) : this.requirements(def,pieceCount);
    const checklist = computeMaterialChecklist(totalReq, ctx.availableMaterials);
    if (!reason && !checklist.canAfford) {
      const firstMissing = checklist.items.find((i) => !i.ok);
      reason = firstMissing
        ? `Need ${firstMissing.missing} more ${firstMissing.name}`
        : 'Not enough building materials';
    }
    const cashCost=this.placementCost(def,pieceCount,ctx.workerFee);
    if (!reason && ctx.playerCoins<cashCost) reason='Need $'+cashCost+' · You have $'+ctx.playerCoins;

    this.placementValid = reason === null;
    this.placementReason = reason;

    // Update ghost visual
    const ghostMat = this.placementValid ? this.ghostValidMat : this.ghostInvalidMat;
    const outlineMat = this.placementValid ? this.outlineValidMat : this.outlineInvalidMat;

    if (this.lineStart && isLineCapable) {
      if (this.ghostMesh) this.ghostMesh.visible = false;
      for(const [mesh,original] of this.previewMaterials)mesh.material=original;
      if (this.ghostFootprint) this.ghostFootprint.visible = false;
      this.rebuildLinePreviewVisual(ghostMat);
    } else {
      if(this.stamps.length)this.rebuildLinePreviewVisual(ghostMat);
      else this.clearLinePreview();
      if (this.ghostMesh) {
        this.ghostMesh.visible = !this.candidateError;
        const lift=this.canBlend?setPathEdges(this.ghostMesh,this.blended,this.level):.03;
        this.ghostMesh.position.set(this.cursorX, getTerrainHeight(this.cursorX,this.cursorZ)+lift, this.cursorZ);
        this.ghostMesh.rotation.y = this.rotationY;
        if (def.isRoad || def.isFence || def.id === 'farm_plot') followGrade(this.ghostMesh);
        for (const [mesh, original] of this.previewMaterials) {
          mesh.material = this.placementValid && !this.movingSiteId && !this.blueprint ? original : ghostMat;
        }
      }
      if (this.ghostFootprint) {
        this.ghostFootprint.visible = !this.stamps.length || !this.candidateError;
        this.ghostFootprint.position.set(this.cursorX, getTerrainHeight(this.cursorX,this.cursorZ) + 0.075, this.cursorZ);
        this.ghostFootprint.rotation.z = this.rotationY;
        followGrade(this.ghostFootprint);
        this.ghostFootprint.material = outlineMat;
      }
    }

    return {
      buildId: def.id,
      name: def.name,
      category: def.category,
      valid: this.placementValid,
      reason: this.placementReason,
      rotationDeg: Math.round((this.rotationY * 180) / Math.PI) % 360,
      gridMode: this.gridMode,
      canResize: this.canResize,
      blended: this.canBlend ? this.blended : undefined,
      pathSize: this.pathSize,
      isLineMode: isLineCapable,
      lineStarted: this.lineStart !== null,
      linePieceCount: pieceCount,
      lineTotalMaterials: checklist.items.map((i) => ({
        itemId: i.itemId,
        name: i.name,
        need: i.need,
        have: i.have,
      })),
      cashCost,
      workerFee: this.movingSiteId ? CONFIG.building.moveFee : ctx.workerFee,
      isMoving: this.movingSiteId !== null,
      scaling: !!this.scaleAnchor,
      pinned: !!this.blueprint,
      pathLevel:this.canBlend?this.level:undefined,
      plannedPaths:this.painting?this.stamps.length:undefined,
      isChainShift: shiftHeld,
      aiming: !!this.aimAnchor,
    };
  }

  private rebuildLinePreviewVisual(mat: THREE.Material): void {
    const key=JSON.stringify([this.pathSize,this.stamps.length?this.stamps.map(p=>[p.x,p.z,p.rotationY,p.level,p.def.size]):this.lineSegments,this.placementValid,this.blended]);
    if(key===this.previewKey)return;
    this.clearLinePreview();
    this.previewKey=key;
    for (const seg of this.lineSegments) {
      const stamp=seg as Stamp;
      if(stamp.def && this.ghostMesh){
        const piece=this.ghostMesh.clone();
        piece.visible=true;
        const meshes:THREE.Mesh[]=[];
        piece.traverse(o=>{if(o instanceof THREE.Mesh)meshes.push(o)});
        let i=0;
        for(const original of this.previewMaterials.values())meshes[i++].material=this.placementValid?original:mat;
        scalePath(piece,stamp.def);
        piece.position.set(seg.x,getTerrainHeight(seg.x,seg.z)+setPathEdges(piece,stamp.level<0,stamp.level),seg.z);
        piece.rotation.y=seg.rotationY;
        followGrade(piece);
        this.linePreviewGroup.add(piece);
        continue;
      }
      const def = pathDefinition(BUILD_CATALOG[seg.buildId],this.pathSize);
      if (!def) continue;
      if(this.canResize && this.placementValid && this.ghostMesh){
        const piece=seg.buildId===this.activeBuildId?this.ghostMesh.clone():def.build(this.mats);
        if(seg.buildId!==this.activeBuildId)preparePathEdges(piece,this.mats,seg.buildId);
        piece.visible=true;
        piece.position.set(seg.x,getTerrainHeight(seg.x,seg.z)+setPathEdges(piece,this.blended),seg.z);
        piece.rotation.y=seg.rotationY;
        followGrade(piece);
        this.linePreviewGroup.add(piece);
        continue;
      }
      const box = new THREE.Mesh(
        this.mats.geo.box(def.size.width * 0.94, Math.max(0.24, def.size.height * 0.7), def.size.depth * 0.94),
        mat
      );
      box.position.set(seg.x, getTerrainHeight(seg.x,seg.z) + Math.max(0.14, def.size.height * 0.35), seg.z);
      box.rotation.y = seg.rotationY;
      followGrade(box);
      this.linePreviewGroup.add(box);
    }
  }

  /**
   * Spawns a new construction site (or instant completed building if `instant` is true).
   */
  // Seed only on a new ranch or the first migration from scenery-only roads.
  // Subsequent loads restore surviving pieces exactly like player-built paths.
  public seedPaving(blocked:(x:number,z:number,w:number,d:number)=>boolean=()=>false) {
    const add=(x:number,z:number,width:number,depth:number)=>{
      const instanceId='paving_'+x+'_'+z;
      if(blocked(x,z,width,depth) || this.sites.some(site=>{
        if(site.instanceId===instanceId)return true;
        const c=Math.abs(Math.cos(site.rotationY)),s=Math.abs(Math.sin(site.rotationY));
        const size=site.def.size;
        return Math.abs(site.x-x)*2<width+size.width*c+size.depth*s-.02 &&
          Math.abs(site.z-z)*2<depth+size.depth*c+size.width*s-.02;
      }))return;
      this.spawnSite('stone_road',x,z,0,{instanceId,instant:true,workerCount:0,pathSize:{width,depth}});
    };
    // Leave the cross streets flush with the edges of the main drive.
    add(0,-2.5,2,3);
    for(let z=1;z<43;z+=4)add(0,z,2,4);
    for(const side of [-1,1])for(const x of [2.5,5.5,8.5])
      add(x*side,side===1?3.5:-2,3,1);
  }

  public pavedAt(x:number,z:number,pad=0){
    return this.sites.some(site=>{
      if(!site.def.isRoad)return false;
      const dx=x-site.x,dz=z-site.z,c=Math.cos(site.rotationY),s=Math.sin(site.rotationY);
      const u=(dx*c-dz*s)/(site.def.size.width/2+pad);
      const v=(dx*s+dz*c)/(site.def.size.depth/2+pad);
      return site.buildId==='stone_circle'?u*u+v*v<=1:Math.max(Math.abs(u),Math.abs(v))<=1;
    });
  }

  public spawnSite(
    buildId: string,
    x: number,
    z: number,
    rotationY: number,
    options: {
      pathSize?: PathSize;
      pathLevel?: number;
      blended?: boolean;
      workerCount: number;
      instant?: boolean;
      wallColor?: number;
      roofColor?: number;
      instanceId?: string;
      initialProgress?: number;
      status?: 'constructing' | 'complete' | 'demolishing';
      level?: number;
      gateOpen?: boolean;
      fill?: number;
    }
  ): BuiltSite | null {
    if (!BUILD_CATALOG[buildId]) return null;
    const def = pathDefinition(BUILD_CATALOG[buildId], options.pathSize);

    const instanceId = options.instanceId ?? `bldg_${this.nextId++}`;
    const numMatch = /^bldg_(\d+)$/.exec(instanceId);
    if (numMatch) {
      this.nextId = Math.max(this.nextId, Number(numMatch[1]) + 1);
    }

    const root = new THREE.Group();
    if(def.isRoad)root.userData.ignoreCameraCollision=true;
    root.position.set(x, getTerrainHeight(x,z), z);
    root.rotation.y = rotationY;
    if (def.isRoad || def.isFence) followGrade(root);

    const modelGroup = def.build(this.mats);
    const wallColor = options.wallColor ?? def.defaultWallColor ?? 0xc58d52;
    const roofColor = options.roofColor ?? def.defaultRoofColor ?? 0x5c3c28;
    if (def.supportsPaint) {
      applyBuildingColors(modelGroup, wallColor, roofColor, this.mats);
    }
    if (def.isRoad) {
      scalePath(modelGroup,def);
      const soil=buildId==='dirt_path',wood=buildId==='road_bridge';
      modelGroup.traverse(obj=>{
        if(obj instanceof THREE.Mesh && !Array.isArray(obj.material))
          this.wetSurfaces?.add(obj.material,soil ? .36 : wood ? .22 : .27,soil ? .035 : wood ? .065 : .13);
      });
    }
    if(def.placementStyle==='road_line'||['stone_circle','road_corner','road_junction'].includes(def.id)){
      preparePathEdges(modelGroup,this.mats,buildId);
      modelGroup.position.y=setPathEdges(modelGroup,!!options.blended,options.pathLevel);
    }
    root.add(modelGroup);

    // Collect staged parts
    const stagedParts: StagedPart[] = [];
    let maxStage = 0;
    modelGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj.userData.isStorybookOutline) return;
      const stage = typeof obj.userData.buildStage === 'number' ? obj.userData.buildStage : 0;
      const anim: StageAnimStyle = obj.userData.stageAnim ?? 'rise';
      if (stage > maxStage) maxStage = stage;
      stagedParts.push({
        mesh: obj,
        basePosY: obj.position.y,
        baseScale: obj.scale.clone(),
        stage,
        anim,
      });
    });

    const isComplete = options.instant || options.status === 'complete';
    const status: BuiltSite['status'] = isComplete
      ? 'complete'
      : options.status ?? 'constructing';
    const progress = isComplete ? 1 : Math.max(0, Math.min(0.99, options.initialProgress ?? 0.02));

    const site: BuiltSite = {
      pathLevel:options.pathLevel,
      blended: options.blended,
      instanceId,
      buildId,
      def,
      x,
      z,
      rotationY,
      status,
      progress,
      buildTime: def.buildTime,
      workerCount: Math.max(0, Math.min(3, Math.floor(options.workerCount))),
      wallColor,
      roofColor,
      level: options.level ?? 1,
      conditionPct: 100,
      gateOpen: options.gateOpen ?? false,
      fill: options.fill ?? 0,
      root,
      modelGroup,
      stagedParts,
      stageCount: maxStage + 1,
      siteProps: null,
      workers: [],
      roller: null,
      sfxTimer: 0.4 + Math.random() * 0.6,
      particleTimer: 0.25 + Math.random() * 0.35,
      completionBounce: isComplete ? 0.35 : 0,
      gateAnim: options.gateOpen ? 1 : 0,
    };

    if (status === 'constructing') {
      this.attachSitePropsAndWorkers(site);
    }
    this.applyStagedVisuals(site);
    this.applyGateTransform(site);

    this.root.add(root);
    this.sites.push(site);

    if (status === 'complete' && def.isUtility === 'electric_pole') {
      this.rebuildPowerWires();
    }

    return site;
  }

  private attachSitePropsAndWorkers(site: BuiltSite): void {
    const props = buildConstructionSiteProps(
      site.def.size.width,
      site.def.size.depth,
      site.def.size.height,
      this.mats
    );
    site.siteProps = props;
    site.root.add(props.root);

    // Spawn mini road roller for roads!
    if (site.def.isRoad) {
      const roller = buildRoadRollerModel(this.mats);
      roller.root.position.set(0, 0, -site.def.size.depth * 0.4);
      site.roller = roller;
      site.root.add(roller.root);
    }

    // Spawn 1..3 NPC builders if hired
    for (let i = 0; i < site.workerCount; i++) {
      const rig = buildNpcBuilderRig(this.mats, i);
      const angle = (i / Math.max(1, site.workerCount)) * Math.PI * 2;
      const rad = Math.max(site.def.size.width, site.def.size.depth) * 0.56 + 0.65;
      rig.root.position.set(Math.cos(angle) * rad, 0, Math.sin(angle) * rad);
      site.root.add(rig.root);
      site.workers.push({
        rig,
        angle,
        speed: 2.1 + i * 0.25,
        state: i % 2 === 0 ? 'hammer' : 'walk_to_pile',
        timer: 1.0 + Math.random() * 1.6,
        targetX: Math.cos(angle) * rad,
        targetZ: Math.sin(angle) * rad,
        pileIdx: i % 3,
      });
    }
  }

  private detachSitePropsAndWorkers(site: BuiltSite): void {
    if (site.siteProps) {
      site.root.remove(site.siteProps.root);
      site.siteProps = null;
    }
    if (site.roller) {
      site.root.remove(site.roller.root);
      site.roller = null;
    }
    for (const w of site.workers) {
      site.root.remove(w.rig.root);
    }
    site.workers.length = 0;
  }

  private applyStagedVisuals(site: BuiltSite): void {
    const count = Math.max(1, site.stageCount);
    const scaled = site.progress * count;

    for (const part of site.stagedParts) {
      const localP = Math.max(0, Math.min(1, scaled - part.stage));
      const tr = evaluateStageTransform(localP, part.anim);
      part.mesh.visible = tr.visible;
      part.mesh.scale.set(
        part.baseScale.x * tr.scaleX,
        part.baseScale.y * tr.scaleY,
        part.baseScale.z * tr.scaleZ
      );
      part.mesh.position.y = part.basePosY + tr.offsetY;
    }

    // Shrink material piles & update 3D sign progress bar
    if (site.siteProps) {
      const remain = Math.max(0.05, 1 - site.progress);
      site.siteProps.materialPiles.forEach((pile, idx) => {
        const threshold = Math.max(0, 1 - site.progress * 1.15 - idx * 0.08);
        pile.visible = threshold > 0.04;
        pile.scale.set(1, Math.max(0.15, threshold), 1);
      });
      site.siteProps.progressFill.scale.x = Math.max(0.02, site.progress);
      site.siteProps.progressFill.position.x = -0.455 * (1 - site.progress);
      if (site.siteProps.scaffolding) {
        site.siteProps.scaffolding.visible =
          (site.def.size.width >= 3.2 || site.def.size.height >= 3.2) &&
          site.progress > 0.12 &&
          remain > 0.06;
      }
    }
  }

  private applyGateTransform(site: BuiltSite): void {
    const pivot = site.modelGroup.userData.gatePivot as THREE.Object3D | undefined;
    if (!pivot) return;
    if (site.buildId === 'road_gate') {
      // Lift barrier arm upwards smoothly
      pivot.rotation.z = site.gateAnim * 1.28;
    } else {
      // Swing pasture gate open
      pivot.rotation.y = site.gateAnim * 1.48;
    }
  }

  public toggleGate(instanceId: string): boolean {
    const site = this.sites.find((s) => s.instanceId === instanceId);
    if (!site || !site.def.isGate || site.status !== 'complete') return false;
    site.gateOpen = !site.gateOpen;
    this.audio.playGateCreak();
    return site.gateOpen;
  }

  public paintSite(instanceId: string, wallHex: number, roofHex: number): boolean {
    const site = this.sites.find((s) => s.instanceId === instanceId);
    if (!site || !site.def.supportsPaint) return false;
    site.wallColor = wallHex;
    site.roofColor = roofHex;
    applyBuildingColors(site.modelGroup, wallHex, roofHex, this.mats);
    this.audio.playPaintBrush();
    this.particles.burst(site.x, 1.4, site.z, 12, wallHex, 2.2, 0.55);
    return true;
  }

  public rotateSite(instanceId: string, deltaDeg = 90): boolean {
    const site = this.sites.find((s) => s.instanceId === instanceId);
    if (!site || site.status === 'demolishing') return false;
    site.rotationY = normalizeAngleRad(site.rotationY + (deltaDeg * Math.PI) / 180);
    site.root.rotation.y = site.rotationY;
    if (site.def.isRoad || site.def.isFence) followGrade(site.root);
    this.audio.playUiClick();
    return true;
  }

  public relocateSite(instanceId: string, newX: number, newZ: number, newRotY: number, pathSize?: PathSize, blended?:boolean,level?:number): boolean {
    const site = this.sites.find((s) => s.instanceId === instanceId);
    if (!site || site.status === 'demolishing') return false;
    if(blended!==undefined && site.def.isRoad){
      site.pathLevel=level;site.blended=blended;
      site.modelGroup.position.y=setPathEdges(site.modelGroup,blended,level);
    }
    if (pathSize && site.def.isRoad) {
      site.def = pathDefinition(BUILD_CATALOG[site.buildId], pathSize);
      scalePath(site.modelGroup,site.def);
    }
    site.x = newX;
    site.z = newZ;
    site.rotationY = newRotY;
    site.root.position.set(newX, getTerrainHeight(newX,newZ), newZ);
    site.root.rotation.y = newRotY;
    if (site.def.isRoad || site.def.isFence) followGrade(site.root);
    site.completionBounce = 0.28;
    this.particles.burst(newX, 0.6, newZ, 12, 0xd8c39e, 2.4, 0.5);
    if (site.def.isUtility === 'electric_pole') {
      this.rebuildPowerWires();
    }
    return true;
  }

  public startDemolish(instanceId: string): BuiltSite | null {
    const site = this.sites.find((s) => s.instanceId === instanceId);
    if (!site || site.status === 'demolishing') return null;
    site.status = 'demolishing';
    if (!site.siteProps) {
      const props = buildConstructionSiteProps(
        site.def.size.width,
        site.def.size.depth,
        site.def.size.height,
        this.mats
      );
      site.siteProps = props;
      site.root.add(props.root);
    }
    this.audio.playDemolishCrumble();
    this.particles.burst(site.x, 1.0, site.z, 16, 0xb8a082, 3.0, 0.65);
    return site;
  }

  public upgradeSite(
    instanceId: string,
    targetBuildId: string,
    workerCount: number,
    instant: boolean
  ): BuiltSite | null {
    const idx = this.sites.findIndex((s) => s.instanceId === instanceId);
    if (idx === -1) return null;
    const old = this.sites[idx];
    const targetDef = BUILD_CATALOG[targetBuildId];
    if (!targetDef) return null;

    // Remove old visual group and replace in-place with upgraded construction site
    this.root.remove(old.root);
    this.sites.splice(idx, 1);

    const upgraded = this.spawnSite(targetBuildId, old.x, old.z, old.rotationY, {
      workerCount: Math.max(1, workerCount),
      instant,
      wallColor: targetDef.defaultWallColor,
      roofColor: targetDef.defaultRoofColor,
      level: old.level + 1,
      initialProgress: 0.15,
    });
    if (upgraded && instant) {
      this.callbacks.onSiteCompleted(upgraded);
    }
    return upgraded;
  }

  public skipSiteConstruction(instanceId: string): BuiltSite | null {
    const site = this.sites.find((s) => s.instanceId === instanceId);
    if (!site || site.status !== 'constructing') return null;
    this.completeSite(site);
    return site;
  }

  /**
   * Player contributes manual hammering work to a nearby construction site
   * (either solo DIY or helping hired builders for bonus speed).
   */
  public applyPlayerWork(instanceId: string, dt: number, isSolo: boolean): boolean {
    const site = this.sites.find((s) => s.instanceId === instanceId);
    if (!site || site.status !== 'constructing') return false;
    const mult = isSolo
      ? CONFIG.building.soloWorkMultiplier
      : CONFIG.building.playerHelpBonus;
    site.progress = Math.min(1, site.progress + (dt * mult) / Math.max(1.5, site.buildTime));
    this.applyStagedVisuals(site);
    if (site.progress >= 1) {
      this.completeSite(site);
    }
    return true;
  }

  private completeSite(site: BuiltSite): void {
    site.status = 'complete';
    site.progress = 1;
    site.completionBounce = site.def.isRoad ? 0 : 0.42;
    this.detachSitePropsAndWorkers(site);
    this.applyStagedVisuals(site);
    this.audio.playBuildCompleteBell();
    // Sparkle & celebration burst
    this.particles.burst(site.x, 1.4, site.z, 22, 0xfde047, 3.4, 0.72);
    this.particles.burst(site.x, 0.7, site.z, 12, 0x86efac, 2.6, 0.6);
    if (site.def.isUtility === 'electric_pole') {
      this.rebuildPowerWires();
    }
    this.callbacks.onSiteCompleted(site);
  }

  public update(dt: number, elapsedSec: number, playerX: number, playerZ: number): void {
    const toRemove: BuiltSite[] = [];

    for (const site of this.sites) {
      // Windmill blade spin & campfire flicker on completed buildings
      if (site.status === 'complete') {
        const blades = site.modelGroup.userData.windmillBlades as THREE.Object3D | undefined;
        if (blades) blades.rotation.z -= dt * 0.75;
        const flame = site.modelGroup.userData.campfireFlame as THREE.Object3D | undefined;
        if (flame) {
          flame.scale.set(
            0.9 + Math.sin(elapsedSec * 12 + site.x) * 0.12,
            0.88 + Math.cos(elapsedSec * 15 + site.z) * 0.18,
            0.9 + Math.sin(elapsedSec * 11) * 0.12
          );
        }
        // Smooth gate swing animation
        const targetGate = site.gateOpen ? 1 : 0;
        if (Math.abs(site.gateAnim - targetGate) > 0.005) {
          site.gateAnim += (targetGate - site.gateAnim) * Math.min(1, dt * 8);
          this.applyGateTransform(site);
        }
      }

      // Completion bounce spring
      if (site.completionBounce > 0) {
        site.completionBounce = Math.max(0, site.completionBounce - dt);
        const t = site.completionBounce / 0.42;
        const spring = 1 + Math.sin(t * Math.PI * 2) * 0.075 * t;
        scalePath(site.modelGroup,site.def,spring);
        if (site.completionBounce <= 0.001) {
          scalePath(site.modelGroup,site.def);
        }
      }

      if (site.status === 'constructing') {
        const tier = CONFIG.building.workerTiers[site.workerCount] ?? CONFIG.building.workerTiers[0];
        if (tier.speedMultiplier > 0) {
          site.progress = Math.min(
            1,
            site.progress + (dt * tier.speedMultiplier) / Math.max(1.5, site.buildTime)
          );
          this.applyStagedVisuals(site);
        }

        // Animate NPC builders around construction site
        this.updateSiteWorkers(site, dt, elapsedSec);

        // Animate mini road roller back and forth along road piece
        if (site.roller) {
          const zTravel = Math.sin(elapsedSec * 2.2) * (site.def.size.depth * 0.36);
          site.roller.root.position.z = zTravel;
          site.roller.drum.rotation.x += dt * 6.5;
          site.roller.beacon.scale.setScalar(0.9 + Math.sin(elapsedSec * 10) * 0.2);
        }

        // Periodic construction dust / sawdust + hammer/saw SFX when workers are active
        if (site.workerCount > 0) {
          site.particleTimer -= dt;
          if (site.particleTimer <= 0) {
            site.particleTimer = 0.42 + Math.random() * 0.4;
            const ox = (Math.random() - 0.5) * site.def.size.width * 0.7;
            const oz = (Math.random() - 0.5) * site.def.size.depth * 0.7;
            const col = Math.random() < 0.55 ? 0xd9c29c : 0xe5b878;
            this.particles.burst(site.x + ox, 0.7 + site.progress * 1.4, site.z + oz, 4, col, 1.5, 0.42);
          }

          const distToPlayer = Math.hypot(playerX - site.x, playerZ - site.z);
          if (distToPlayer < 22) {
            site.sfxTimer -= dt;
            if (site.sfxTimer <= 0) {
              site.sfxTimer = 0.75 + Math.random() * 0.85;
              if (Math.random() < 0.68) this.audio.playHammerKnock();
              else this.audio.playSawRasp();
            }
          }
        }

        if (site.progress >= 1) {
          this.completeSite(site);
        }
      } else if (site.status === 'demolishing') {
        const demolishSpeed = 1 / Math.max(1.6, Math.min(4.0, site.buildTime * 0.22));
        site.progress = Math.max(0, site.progress - dt * demolishSpeed);
        this.applyStagedVisuals(site);

        site.particleTimer -= dt;
        if (site.particleTimer <= 0) {
          site.particleTimer = 0.22;
          this.particles.burst(site.x, 0.8, site.z, 6, 0xb9a286, 2.6, 0.5);
        }

        if (site.progress <= 0.005) {
          toRemove.push(site);
        }
      }
    }

    for (const dead of toRemove) {
      this.detachSitePropsAndWorkers(dead);
      this.root.remove(dead.root);
      const idx = this.sites.indexOf(dead);
      if (idx !== -1) this.sites.splice(idx, 1);
      if (dead.def.isUtility === 'electric_pole') {
        this.rebuildPowerWires();
      }
      this.callbacks.onSiteDemolished(dead);
    }
  }

  private updateSiteWorkers(site: BuiltSite, dt: number, elapsedSec: number): void {
    const hw = Math.max(1.0, site.def.size.width * 0.52);
    const hd = Math.max(1.0, site.def.size.depth * 0.52);

    for (let i = 0; i < site.workers.length; i++) {
      const w = site.workers[i];
      w.timer -= dt;

      if (w.state === 'walk_to_pile' || w.state === 'carry_to_site') {
        const dx = w.targetX - w.rig.root.position.x;
        const dz = w.targetZ - w.rig.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.2) {
          const step = Math.min(dist, w.speed * dt);
          w.rig.root.position.x += (dx / dist) * step;
          w.rig.root.position.z += (dz / dist) * step;
          w.rig.root.rotation.y = Math.atan2(dx, dz);
          const swing = Math.sin(elapsedSec * 9.5 + i * 2) * 0.62;
          w.rig.leftLeg.rotation.x = swing;
          w.rig.rightLeg.rotation.x = -swing;
          if (w.state === 'carry_to_site') {
            w.rig.plankProp.visible = true;
            w.rig.hammerProp.visible = false;
            w.rig.leftArm.rotation.x = -0.95;
            w.rig.rightArm.rotation.x = -0.95;
          } else {
            w.rig.plankProp.visible = false;
            w.rig.hammerProp.visible = true;
            w.rig.leftArm.rotation.x = -swing * 0.6;
            w.rig.rightArm.rotation.x = swing * 0.6;
          }
        } else {
          if (w.state === 'walk_to_pile') {
            w.state = 'carry_to_site';
            const edgeAngle = (i * 2.1 + elapsedSec * 0.5) % (Math.PI * 2);
            w.targetX = Math.cos(edgeAngle) * (hw + 0.45);
            w.targetZ = Math.sin(edgeAngle) * (hd + 0.45);
            w.timer = 2.6;
          } else {
            w.state = Math.random() < 0.7 ? 'hammer' : 'saw';
            w.timer = 1.6 + Math.random() * 1.4;
          }
        }
      } else {
        // Hammering or sawing facing the building center
        w.rig.plankProp.visible = false;
        w.rig.hammerProp.visible = true;
        w.rig.root.rotation.y = Math.atan2(-w.rig.root.position.x, -w.rig.root.position.z);
        w.rig.leftLeg.rotation.x = 0;
        w.rig.rightLeg.rotation.x = 0;
        if (w.state === 'hammer') {
          w.rig.rightArm.rotation.x = -1.1 + Math.sin(elapsedSec * 15 + i * 1.7) * 0.85;
          w.rig.leftArm.rotation.x = -0.35;
        } else {
          w.rig.rightArm.rotation.x = -0.85 + Math.sin(elapsedSec * 12 + i) * 0.35;
          w.rig.leftArm.rotation.x = -0.6;
        }
        if (w.timer <= 0) {
          w.state = 'walk_to_pile';
          w.pileIdx = (w.pileIdx + 1) % 3;
          w.targetX = w.pileIdx === 2 ? -hw - 0.55 : hw + 0.55;
          w.targetZ = w.pileIdx === 0 ? hd * 0.45 : -hd * 0.35;
          w.timer = 3.0;
        }
      }
    }
  }

  /** Automatically connects overhead sagging wires between nearby completed Electric Poles. */
  public rebuildPowerWires(): void {
    while (this.wireGroup.children.length > 0) {
      const ch = this.wireGroup.children[0];
      this.wireGroup.remove(ch);
      if (ch instanceof THREE.Mesh) ch.geometry.dispose();
    }

    const poles = this.sites.filter(
      (s) => s.status === 'complete' && s.def.isUtility === 'electric_pole'
    );
    const maxWireDist = 19.0;

    for (let i = 0; i < poles.length; i++) {
      for (let j = i + 1; j < poles.length; j++) {
        const a = poles[i];
        const b = poles[j];
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        if (dist > maxWireDist || dist < 1.0) continue;

        const yTop = 5.05;
        const p0 = new THREE.Vector3(a.x, yTop, a.z);
        const p1 = new THREE.Vector3((a.x + b.x) * 0.5, yTop - Math.min(0.95, dist * 0.05), (a.z + b.z) * 0.5);
        const p2 = new THREE.Vector3(b.x, yTop, b.z);
        const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
        const tubeGeo = new THREE.TubeGeometry(curve, 10, 0.032, 5, false);
        const wire = new THREE.Mesh(tubeGeo, this.wireMat);
        wire.castShadow = false;
        wire.receiveShadow = false;
        this.wireGroup.add(wire);
      }
    }
  }

  public findSiteAtPoint(x: number, z: number, extraMargin = 0.5): BuiltSite | null {
    let best: BuiltSite | null = null;
    let bestDist = Infinity;
    for (const site of this.sites) {
      const dx = x - site.x;
      const dz = z - site.z;
      const cos = Math.cos(-site.rotationY);
      const sin = Math.sin(-site.rotationY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const hw = site.def.size.width * 0.5 + extraMargin;
      const hd = site.def.size.depth * 0.5 + extraMargin;
      if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) {
        const d = Math.hypot(dx, dz);
        if (d < bestDist) {
          bestDist = d;
          best = site;
        }
      }
    }
    return best;
  }

  public findNearestConstructingSite(x: number, z: number, maxDist = 5.0): BuiltSite | null {
    let best: BuiltSite | null = null;
    let bestD = maxDist;
    for (const s of this.sites) {
      if (s.status !== 'constructing') continue;
      const reach = Math.max(s.def.size.width, s.def.size.depth) * 0.55 + 2.4;
      const d = Math.hypot(x - s.x, z - s.z);
      if (d <= Math.max(maxDist, reach) && d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  // Sample the same sheared deck plane used by followGrade, including custom paving height.
  walkingHeight(x:number,z:number,ground:number){
    let y=ground;
    for(const site of this.sites){
      if(!site.def.isRoad||site.status!=='complete')continue;
      const dx=x-site.x,dz=z-site.z,{width,depth}=site.def.size;
      if(Math.abs(dx)+Math.abs(dz)>width+depth)continue;
      const c=Math.cos(site.rotationY),s=Math.sin(site.rotationY);
      const u=dx*c-dz*s,v=dx*s+dz*c;
      if(Math.abs(u)>width/2||Math.abs(v)>depth/2)continue;
      if(site.buildId==='stone_circle' && (u/width)**2+(v/depth)**2>.25)continue;
      const e=site.root.matrix.elements;
      const top=site.buildId==='road_bridge'?.50:site.buildId==='road_kerb'?site.def.size.height:
        (site.modelGroup.userData.inset??.11)+.029;
      y=Math.max(y,site.root.position.y+e[1]*u+e[9]*v+site.modelGroup.position.y+top);
    }
    return y;
  }

  public getColliders(): Collider[] {
    const out: Collider[] = [];
    for (const site of this.sites) {
      if (site.status === 'demolishing') continue;
      if (site.def.colliderType === 'none') continue;
      if (site.def.isGate && site.gateOpen && site.status === 'complete') continue;
      if (site.def.isUtility === 'garage' && site.status === 'complete') {
        // Drive-in garage has walls on back/left/right, open front (+Z)
        const cos = Math.cos(site.rotationY);
        const sin = Math.sin(site.rotationY);
        const toW = (lx: number, lz: number) => ({
          x: site.x + lx * cos + lz * sin,
          z: site.z - lx * sin + lz * cos,
        });
        const back = toW(0, -3.0);
        const left = toW(-3.65, 0);
        const right = toW(3.65, 0);
        out.push({ kind: 'box', id: `${site.instanceId}_back`, x: back.x, z: back.z, halfW: 3.7, halfD: 0.35, rotationY: site.rotationY });
        out.push({ kind: 'box', id: `${site.instanceId}_l`, x: left.x, z: left.z, halfW: 0.35, halfD: 3.0, rotationY: site.rotationY });
        out.push({ kind: 'box', id: `${site.instanceId}_r`, x: right.x, z: right.z, halfW: 0.35, halfD: 3.0, rotationY: site.rotationY });
        continue;
      }
      if (site.def.colliderType === 'circle') {
        out.push({
          kind: 'circle',
          id: site.instanceId,
          x: site.x,
          z: site.z,
          radius: Math.max(0.38, Math.min(site.def.size.width, site.def.size.depth) * 0.5),
        });
      } else {
        out.push({
          kind: 'box',
          id: site.instanceId,
          x: site.x,
          z: site.z,
          halfW: site.def.size.width * 0.5,
          halfD: site.def.size.depth * 0.5,
          rotationY: site.rotationY,
        });
      }
    }
    return out;
  }

  /** Returns fence segments compatible with Stage 5 animal pasture detection! */
  public getFenceSegments(): FenceSegment2D[] {
    const segs: FenceSegment2D[] = [];
    for (const s of this.sites) {
      if (s.status !== 'complete' || !s.def.isFence) continue;
      segs.push({
        id: s.instanceId,
        x: s.x,
        z: s.z,
        rotationY: s.rotationY,
        length: Math.max(2.6, s.def.size.width),
        isGate: Boolean(s.def.isGate),
        gateOpen: s.gateOpen,
      });
    }
    return segs;
  }

  /** Returns extra livestock shelter capacities contributed by completed Stage 6 farm buildings. */
  public getShelterCapacities(): Record<string, number> {
    const caps: Record<string, number> = {
      chicken: 0,
      sheep: 0,
      cow: 0,
      pig: 0,
      horse: 0,
    };
    for (const s of this.sites) {
      if (s.status !== 'complete') continue;
      if (s.buildId === 'barn') {
        caps.cow += 6;
        caps.sheep += 8;
      } else if (s.buildId === 'big_barn') {
        caps.cow += 12;
        caps.sheep += 14;
      } else if (s.def.shelterSpecies && s.def.shelterCapacity) {
        caps[s.def.shelterSpecies] = (caps[s.def.shelterSpecies] ?? 0) + s.def.shelterCapacity;
      }
    }
    return caps;
  }

  public getCompletedByUtility(
    kind: NonNullable<BuildCatalogItem['isUtility']>
  ): BuiltSite[] {
    return this.sites.filter((s) => s.status === 'complete' && s.def.isUtility === kind);
  }

  public hasCompletedGarage(): boolean {
    return this.sites.some((s) => s.status === 'complete' && s.def.isUtility === 'garage');
  }

  public isInsideBuiltGarage(x: number, z: number): boolean {
    for (const g of this.getCompletedByUtility('garage')) {
      const dx = x - g.x;
      const dz = z - g.z;
      if (Math.hypot(dx, dz) < 4.1) return true;
    }
    return false;
  }

  public getConstructionHudList(
    playerX: number,
    playerZ: number,
    project: (pos: THREE.Vector3) => { x: number; y: number; visible: boolean }
  ): ConstructionSiteHud[] {
    const out: ConstructionSiteHud[] = [];
    const scratch = new THREE.Vector3();
    for (const s of this.sites) {
      if (s.status === 'complete') continue;
      const labels = s.def.isRoad ? ROAD_STAGE_LABELS : STAGE_LABELS;
      const stageIdx = Math.min(s.stageCount - 1, Math.floor(s.progress * s.stageCount));
      const stageLabel =
        s.status === 'demolishing'
          ? 'Demolishing…'
          : labels[Math.min(labels.length - 1, stageIdx)] ?? 'Building…';
      const remainSec = (1 - s.progress) * s.buildTime;
      const reach = Math.max(s.def.size.width, s.def.size.depth) * 0.55 + 3.0;
      const playerNear = Math.hypot(playerX - s.x, playerZ - s.z) <= reach;
      scratch.set(s.x, s.root.position.y + Math.max(1.8, s.def.size.height * 0.6 + 0.9), s.z);
      out.push({
        instanceId: s.instanceId,
        buildId: s.buildId,
        name: s.def.name,
        status: s.status,
        progressPct: Math.round(s.progress * 100),
        stageIndex: stageIdx + 1,
        stageCount: s.stageCount,
        stageLabel,
        workerCount: s.workerCount,
        skipCostCoins: computeSkipCoins(remainSec),
        playerNear,
        screen: project(scratch),
      });
    }
    return out;
  }

  public serialize(): SerializedBuiltSite[] {
    return this.sites
      .filter((s) => s.status !== 'demolishing')
      .map((s) => ({
        instanceId: s.instanceId,
        buildId: s.buildId,
        pathLevel:s.pathLevel,
        blended:s.blended,
        pathSize: s.def !== BUILD_CATALOG[s.buildId] ? {width:s.def.size.width,depth:s.def.size.depth} : undefined,
        x: Number(s.x.toFixed(2)),
        z: Number(s.z.toFixed(2)),
        rotationY: Number(s.rotationY.toFixed(3)),
        status: s.status,
        progress: Number(s.progress.toFixed(3)),
        workerCount: s.workerCount,
        wallColor: s.wallColor,
        roofColor: s.roofColor,
        level: s.level,
        conditionPct: s.conditionPct,
        gateOpen: s.gateOpen,
        fill: s.fill,
      }));
  }

  public deserialize(list: SerializedBuiltSite[]): void {
    this.clearAll();
    for (const item of list) {
      this.spawnSite(item.buildId, item.x, item.z, item.rotationY, {
        instanceId: item.instanceId,
        pathSize: item.pathSize,
        pathLevel:item.pathLevel,
        blended:item.blended,
        workerCount: item.workerCount ?? 1,
        status: item.status === 'complete' ? 'complete' : 'constructing',
        initialProgress: item.progress ?? 1,
        instant: item.status === 'complete',
        wallColor: item.wallColor,
        roofColor: item.roofColor,
        level: item.level ?? 1,
        gateOpen: item.gateOpen ?? false,
        fill: item.fill ?? 0,
      });
    }
    this.rebuildPowerWires();
  }

  public clearAll(): void {
    this.cancelPlacement();
    for (const s of this.sites) {
      this.detachSitePropsAndWorkers(s);
      this.root.remove(s.root);
    }
    this.sites.length = 0;
    this.nextId = 1;
    this.rebuildPowerWires();
  }

  public dispose(): void {
    this.clearAll();
    if (this.lockedRing) {
      this.root.remove(this.lockedRing);
      this.lockedRing.geometry.dispose();
    }
    this.lockedRingMat.dispose();
    if (this.lockedRingTex) this.lockedRingTex.dispose();
    this.ghostValidMat.dispose();
    this.ghostInvalidMat.dispose();
    this.outlineValidMat.dispose();
    this.outlineInvalidMat.dispose();

  }
}

import { Commute } from './commute';
import type { PathGrid } from './pathGrid';
import { buildNpcBuilderRig } from './buildMeshes';
import type { MaterialLibrary } from './materials';
import type { FarmFieldManager, FarmPlotData } from './farmField';
import { getTerrainHeight } from './terrain';
import { moveWithSliding } from './physics';
import type { Collider } from './config';
import { CROPS } from './crops';
import { ITEMS } from './items';
import type { SlotContainer } from './inventory';
import * as THREE from 'three';

export const FARM_JOBS = [
  {id:'water', name:'June', job:'Irrigation', fee:100, detail:'Waters planted squares when moisture falls below 40%.'},
  {id:'harvest', name:'Rowan', job:'Harvest', fee:150, detail:'Picks ripe crops and stores them in your ranch chest. Stops when it is full.'},
] as const;
export type FarmJob = typeof FARM_JOBS[number]['id'];

export function tendPlot(job: FarmJob, plot: FarmPlotData, chest: SlotContainer): boolean {
  if (!plot.cropId) return false;
  if (job === 'water') {
    if (plot.water >= 40 || (plot.state !== 'seeded' && plot.state !== 'growing')) return false;
    plot.water = 100;
    plot.dryMinutes = 0;
    return true;
  }
  if (plot.state !== 'ready') return false;
  const crop = CROPS[plot.cropId];
  const size = ITEMS[crop.cropItemId].stackSize;
  const room = chest.slots.reduce((n,s) => n + (!s ? size : s.itemId === crop.cropItemId ? size-s.count : 0), 0);
  if (room < crop.harvestYield) return false;
  chest.addItem(crop.cropItemId, crop.harvestYield);
  plot.state = crop.regrowStage === null ? 'plowed' : 'growing';
  if (crop.regrowStage === null) plot.cropId = null;
  plot.stage = crop.regrowStage ?? 0;
  plot.stageProgressMinutes = plot.dryMinutes = 0;
  return true;
}

export class FarmHand {
  readonly rig: ReturnType<typeof buildNpcBuilderRig>;
  hired = false;
  private commute=new Commute();
  private timer = 0;
  private phase = 0;
  private target: FarmPlotData | null = null;
  private travelTime = 0;
  constructor(readonly job: FarmJob, mats: MaterialLibrary) {
    this.rig = buildNpcBuilderRig(mats,job === 'water' ? 1 : 0);
    this.rig.hammerProp.visible = false;
    const basket = new THREE.Mesh(mats.geo.cylinder(0.19,0.15,0.31,8),job === 'water' ? mats.denim : mats.hayGold);
    basket.position.set(0,-0.64,0.12);
    this.rig.rightArm.add(basket);
    this.reset(false);
  }
  reset(hired: boolean) {
    this.hired = hired;
    this.commute.reset();
    this.timer = this.travelTime = 0;
    this.target = null;
    this.rig.root.visible = false;
    this.rig.root.position.set(this.job === 'water' ? -3.2 : -2.4,0,3.2);
  }
  update(dt: number, night: boolean, fields: FarmFieldManager, chest: SlotContainer, colliders: readonly Collider[], paths?:PathGrid) {
    const {root,leftLeg,rightLeg,leftArm,rightArm} = this.rig;
    root.visible = this.hired;
    if(this.hired && this.commute.update(this.job,night,dt,root,leftLeg,rightLeg,paths)){this.target=null;this.travelTime=0;return;}
    if (!root.visible) return;
    const p = root.position;
    this.timer -= dt;
    if (this.timer > 0) {
      rightArm.rotation.x = -0.35 - Math.sin(this.timer*5)*0.32;
      return;
    }
    const eligible = (d: FarmPlotData) => this.job === 'water'
      ? (d.state === 'seeded' || d.state === 'growing') && d.water < 40 : d.state === 'ready';
    if (!this.target || !eligible(this.target)) {
      this.target = null;
      this.travelTime = 0;
      let distance = Infinity;
      for (const {data} of fields.plots) {
        if (!eligible(data)) continue;
        const d = Math.hypot(data.x-p.x,data.z-p.z);
        if (d < distance) { distance = d; this.target = data; }
      }
    }
    const t = this.target;
    leftLeg.rotation.x = rightLeg.rotation.x = leftArm.rotation.x = rightArm.rotation.x = 0;
    if (!t) { this.timer = 1; return; }
    const dx = t.x-p.x, dz = t.z-p.z, dist = Math.hypot(dx,dz);
    root.rotation.y = Math.atan2(dx,dz);
    const waypoint=paths?.next(this,p.x,p.z,t.x,t.z);
    if (dist > 1.25 && (dist > 32 || this.travelTime > 15 || (paths && !waypoint))) {
      // Redeploy to distant fields or enclosed beds without crossing the entire world.
      p.set(t.x,getTerrainHeight(t.x,t.z+0.78),t.z+0.78);
      this.travelTime = 0;
    } else if (dist > 1.25) {
      this.travelTime += dt;
      const next = {x:p.x,z:p.z};
      const vx=(waypoint?.x ?? t.x)-p.x, vz=(waypoint?.z ?? t.z)-p.z;
      const fraction=Math.min(1,dt*2.3/Math.max(.001,Math.hypot(vx,vz)));
      root.rotation.y=Math.atan2(vx,vz);
      moveWithSliding(p.x,p.z,vx*fraction,vz*fraction,0.26,colliders,3000,next,0.01,true,false);
      if(paths && !paths.contains(next.x,next.z)) return;
      p.set(next.x,getTerrainHeight(next.x,next.z),next.z);
      this.phase += dt*9;
      leftLeg.rotation.x = rightArm.rotation.x = Math.sin(this.phase)*0.46;
      rightLeg.rotation.x = leftArm.rotation.x = -leftLeg.rotation.x;
    } else {
      if (tendPlot(this.job,t,chest)) {
        fields.syncPlotVisual(t.id);
        fields.triggerPlotBounce(t.id);
      }
      this.timer = 1.6;
      this.target = null;
    }
  }
}

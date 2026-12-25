import {WorkRoute} from './workRoute';
import type {ConstructionManager,BuiltSite} from './construction';
import { Commute } from './commute';
import type { PathGrid } from './pathGrid';
import { buildNpcBuilderRig } from './buildMeshes';
import type { MaterialLibrary } from './materials';
import type { FarmFieldManager, FarmPlotData } from './farmField';
import type { Collider } from './config';
import { CROPS } from './crops';
import { ITEMS } from './items';
import type { SlotContainer } from './inventory';
import * as THREE from 'three';

export const FARM_JOBS = [
  {id:'plant',name:'Ivy',job:'Planting',fee:125,detail:'Sows seeds from the ranch chest in empty tilled plots.'},
  {id:'water', name:'June', job:'Irrigation', fee:100, detail:'Waters planted squares when moisture falls below 40%.'},
  {id:'harvest', name:'Rowan', job:'Harvest', fee:150, detail:'Picks ripe crops and stores them in your ranch chest. Stops when it is full.'},
] as const;
export type FarmJob = typeof FARM_JOBS[number]['id'];

export function tendPlot(job: FarmJob, plot: FarmPlotData, chest: SlotContainer): boolean {
  if(job==='plant'){
    const crop=Object.values(CROPS).find(c=>chest.countOf(c.seedItemId)>0);
    if(!crop||plot.state!=='plowed'||plot.cropId||!chest.removeItem(crop.seedItemId))return false;
    Object.assign(plot,{state:'seeded',cropId:crop.id,stage:0,stageProgressMinutes:0,dryMinutes:0});
    return true;
  }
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

// One physical worker can contribute to one site at a time. No duplicate crew per tile.
export class RanchShift {
  private site?:BuiltSite;
  private phase=0;
  private route=new WorkRoute();
  work(dt:number,build:ConstructionManager,body:{root:THREE.Object3D,leftLeg:THREE.Object3D,rightLeg:THREE.Object3D,rightArm:THREE.Object3D},colliders:readonly Collider[],slot:number){
    const {root,leftLeg,rightLeg,rightArm}=body,p=root.position;
    if(!this.site || this.site.status!=='constructing' || !build.sites.includes(this.site)){
      this.site=undefined;

      let best=Infinity;
      for(const s of build.sites){
        if(s.status!=='constructing')continue;
        const score=Math.hypot(p.x-s.x,p.z-s.z)+(s.workerCount?10000:0);
        if(score<best){best=score;this.site=s}
      }
    }
    const site=this.site;
    if(!site)return false;
    const a=site.rotationY+slot*Math.PI/2;
    const radius=(slot%2?site.def.size.width:site.def.size.depth)/2+.48;
    const x=site.x+Math.sin(a)*radius,z=site.z+Math.cos(a)*radius;

    this.phase+=dt*10;
    if(!this.route.walk(root,{x,z},.85,dt,colliders)){
      leftLeg.rotation.x=rightArm.rotation.x=Math.sin(this.phase)*.48;
      rightLeg.rotation.x=-leftLeg.rotation.x;
    }else{
      root.rotation.y=Math.atan2(site.x-p.x,site.z-p.z);
      leftLeg.rotation.x=rightLeg.rotation.x=0;
      rightArm.rotation.x=-1.3+.75*Math.sin(this.phase);
      build.applyPlayerWork(site.instanceId,dt,false);
    }
    return true;
  }
}

export const DUTIES={
  auto:['Auto','Harvest ripe crops, water below 40%, sow tilled soil, then help build.'],
  plant:['Plant','Uses one stored seed per empty tilled plot.'],
  water:['Water','Refills at the well and waters planted plots below 40%.'],
  harvest:['Harvest','Collects ripe crops when the ranch chest has room.'],
  care:['Treat animals','Uses one stored animal medicine per sick animal.'],
  craft:['Saw planks','Continuously converts each stored log into 3 planks at the sawmill.'],
  build:['Build','Helps finish construction sites, prioritizing jobs without paid crews.'],
  rest:['Rest','Pauses work until reassigned.']
} as const;
export type Duty=keyof typeof DUTIES;
export class FarmHand {
  assignment:Duty='auto';
  private task:Duty='auto';
  private patient?:import('./animals').Animal;
  private spout=new THREE.Group();
  private seedMat:THREE.Material;
  private waterMat:THREE.Material;
  private canMat:THREE.Material;
  private strawMat:THREE.Material;
  assign(duty:Duty){
    if(!Object.hasOwn(DUTIES,duty))return;
    this.assignment=duty;
    this.task=duty;
    this.target=null;this.patient=undefined;this.timer=this.actionTime=this.carrying=0;
    this.route=new WorkRoute();this.shift=new RanchShift();
    this.action='idle';
  }
  private shift=new RanchShift();
  private basket:THREE.Mesh;
  readonly rig: ReturnType<typeof buildNpcBuilderRig>;
  hired = false;
  private commute=new Commute();
  private timer = 0;
  private phase = 0;
  private target: FarmPlotData | null = null;
  private route=new WorkRoute();
  private water=0;
  private actionTime=0;
  private drops=new THREE.Group();
  private load=new THREE.Group();
  private carrying=0;
  action='idle';
  constructor(readonly job: FarmJob, mats: MaterialLibrary) {
    this.rig = buildNpcBuilderRig(mats,job === 'water' ? 1 : 0);
    this.rig.hammerProp.visible = false;
    const basket = this.basket = new THREE.Mesh(mats.geo.cylinder(0.19,0.15,0.31,8),job === 'water' ? mats.denim : mats.hayGold);
    basket.position.set(0,-0.64,0.12);
    this.rig.rightArm.add(basket);
    this.seedMat=mats.getFlatMaterial(0xf6c360,1);this.waterMat=mats.getFlatMaterial(0x66cbff,1);
    this.canMat=mats.denim;this.strawMat=mats.hayGold;
    {
      const spout=new THREE.Mesh(mats.geo.box(.09,.09,.34),mats.denim);
      spout.position.set(0,0,.23);this.spout.add(spout);basket.add(this.spout);
    }
    for(let i=0;i<6;i++){
      const drop=new THREE.Mesh(mats.geo.box(.045,.06,.045),mats.getFlatMaterial(job==='water'?0x66cbff:0xf6c360,1));
      this.drops.add(drop);
      const fruit=new THREE.Mesh(mats.geo.box(.12,.14,.12),mats.getFlatMaterial(i%2?0xe69a36:0x87a43d,1));
      fruit.position.set(.1*Math.sin(i*1.2),.15+i*.012,.1*Math.cos(i*1.2));
      this.load.add(fruit);
    }
    basket.add(this.load);this.rig.root.add(this.drops);
    this.reset(false);
  }
  reset(hired: boolean) {
    this.shift=new RanchShift();
    this.assign(this.job);
    this.hired = hired;
    this.commute.reset();
    this.timer=this.actionTime=this.water=this.carrying=0;this.route=new WorkRoute();
    this.target = null;
    this.rig.root.visible = false;
    this.rig.root.position.set(this.job === 'water' ? -3.2 : this.job==='plant'?-4.2:-2.2,0,3.2);
  }
  update(dt:number,night:boolean,fields:FarmFieldManager,chest:SlotContainer,colliders:readonly Collider[],paths?:PathGrid,build?:ConstructionManager,well={x:8.4,z:-3.5},animals:readonly import('./animals').Animal[]=[],mill={x:-12,z:-2.2},claimed=new Set<string>()){
    const {root,leftLeg,rightLeg,leftArm,rightArm,hammerProp}=this.rig,p=root.position;
    this.action='idle';
    this.drops.visible=hammerProp.visible=false;
    this.basket.visible=true;
    this.load.visible=this.carrying>0;
    root.rotation.x=0;
    leftLeg.rotation.x=rightLeg.rotation.x=leftArm.rotation.x=rightArm.rotation.x=0;
    root.visible=this.hired;
    if(!this.hired)return;
    if(this.commute.update(this.job,night,dt,root,leftLeg,rightLeg,paths)||night){
      this.target=null;this.actionTime=0;this.action='commute';return;
    }
    this.phase+=dt*9;
    this.carrying=Math.max(0,this.carrying-dt);
    if((this.timer-=dt)>0){rightArm.rotation.x=-.7;return}

    const hasSeed=Object.values(CROPS).some(c=>chest.countOf(c.seedItemId)>0);
    const available=(d:FarmPlotData,task:Duty)=>{
      if(claimed.has(d.id))return false;
      if(task==='plant')return hasSeed&&d.state==='plowed'&&!d.cropId;
      if(task==='water')return (d.state==='seeded'||d.state==='growing')&&d.water<40;
      if(task!=='harvest'||d.state!=='ready'||!d.cropId)return false;
      const crop=CROPS[d.cropId],size=ITEMS[crop.cropItemId].stackSize;
      return chest.slots.reduce((n,s)=>n+(!s?size:s.itemId===crop.cropItemId?size-s.count:0),0)>=crop.harvestYield;
    };
    this.spout.visible=false;
    if(this.assignment==='rest'){this.action='Resting';return}
    if(this.assignment==='craft'||this.assignment==='care'){
      const craft=this.assignment==='craft';
      if(!craft){
        if(!this.patient?.stats.sick||!animals.includes(this.patient)||claimed.has(this.patient.instanceId)){
          this.patient=animals.find(a=>a.stats.sick&&!claimed.has(a.instanceId));
          this.actionTime=0;
        }
        if(!this.patient){this.action='No sick animals';return}
        if(!chest.countOf('animal_medicine')){this.action='Need animal medicine in chest';return}
        claimed.add(this.patient.instanceId);
      }else{
        if(!chest.countOf('log')){this.action='Need logs in chest';return}
        const room=chest.slots.reduce((n,s)=>n+(!s?ITEMS.wood_plank.stackSize:s.itemId==='wood_plank'?ITEMS.wood_plank.stackSize-s.count:0),0);
        if(room<3){this.action='Need room for 3 planks';return}
      }
      const goal=craft?mill:this.patient!;
      this.basket.visible=!craft;hammerProp.visible=craft;
      if(!this.route.walk(root,goal,craft?1.96:1.65,dt,colliders,paths)){
        this.action=craft?'Walking to sawmill':'Walking to sick animal';
        leftLeg.rotation.x=Math.sin(this.phase)*.45;rightLeg.rotation.x=-leftLeg.rotation.x;
        return;
      }
      root.rotation.y=Math.atan2(goal.x-p.x,goal.z-p.z);
      this.action=craft?'Sawing planks':'Giving medicine';
      rightArm.rotation.x=-1+.55*Math.sin(this.phase);root.rotation.x=.25;
      this.actionTime+=dt;
      if(this.actionTime>=(craft?5:2)){
        this.actionTime=0;
        if(craft){if(chest.removeItem('log',1))chest.addItem('wood_plank',3)}
        else if(this.patient?.stats.sick&&chest.removeItem('animal_medicine',1)){
          this.patient.stats.sick=false;this.patient.stats.health=this.patient.spec.maxHealth;
          this.patient.triggerPetBounce();this.patient=undefined;
        }
      }
      return;
    }
    if(!this.target||!available(this.target,this.task)||!fields.plots.some(v=>v.data===this.target)){
      this.target=null;this.actionTime=0;
      const tasks:Duty[]=this.assignment==='auto'?['harvest','water','plant']:[this.assignment];
      for(const task of tasks){
        let best=Infinity;
        for(const {data} of fields.plots){
          if(!available(data,task))continue;
          const d=Math.hypot(data.x-p.x,data.z-p.z);
          if(d<best){best=d;this.target=data;this.task=task}
        }
        if(this.target)break;
      }
    }
    if(this.target)claimed.add(this.target.id);
    this.spout.visible=this.task==='water';
    this.basket.material=this.spout.visible?this.canMat:this.strawMat;
    this.load.visible=this.task==='plant'||this.carrying>0;
    for(const drop of this.drops.children)(drop as THREE.Mesh).material=this.spout.visible?this.waterMat:this.seedMat;
    const t=this.target;
    if(!t){
      if((this.assignment==='build'||this.assignment==='auto')&&build&&this.shift.work(dt,build,this.rig,colliders,this.job==='water'?1:this.job==='plant'?2:3)){
        this.action='construction';this.basket.visible=false;hammerProp.visible=true;
      }else{
        const home={x:this.job==='water'?-3.2:this.job==='plant'?-4.2:-2.2,z:3.2};
        if(this.route.walk(root,home,.35,dt,colliders,paths))this.timer=.6;
        else{
          this.action='return';
          leftLeg.rotation.x=Math.sin(this.phase)*.45;
          rightLeg.rotation.x=-leftLeg.rotation.x;
          rightArm.rotation.x=this.carrying>0?-.75:leftLeg.rotation.x;
        }
      }
      return;
    }
    const refill=this.task==='water'&&!this.water,goal=refill?well:t;
    if(!this.route.walk(root,goal,refill?1.95:1.05,dt,colliders,paths)){
      this.action=refill?'walk to well':'walk to field';
      leftLeg.rotation.x=Math.sin(this.phase)*.45;rightLeg.rotation.x=-leftLeg.rotation.x;
      leftArm.rotation.x=-leftLeg.rotation.x;rightArm.rotation.x=-.5;
      return;
    }
    root.rotation.y=Math.atan2(goal.x-p.x,goal.z-p.z);
    this.action=refill?'refill':this.task;
    this.actionTime+=dt;
    const f=Math.min(1,this.actionTime/(refill?1.6:2)),bend=Math.sin(f*Math.PI);
    root.rotation.x=bend*(this.task==='water'?.25:.54);
    leftArm.rotation.x=-bend*.86;
    rightArm.rotation.x=refill?-1.5+bend:-(.25+bend*(this.task==='water'?1.45:.94)+.26*Math.sin(f*5*Math.PI));
    this.drops.visible=!refill&&this.task!=='harvest'&&f>.18&&f<.89;
    this.drops.children.forEach((drop,i)=>{
      const fall=(f*4+i/6)%1;
      drop.position.set(.28-.35*fall+.09*Math.sin(i*4),1.12*(1-fall)+.3,.74+.34*fall);
    });
    if(f<1)return;
    this.actionTime=0;this.timer=.45;
    if(refill){this.water=4;return}
    if(tendPlot(this.task as FarmJob,t,chest)){
      if(this.task==='water')this.water--;
      if(this.task==='harvest')this.carrying=2;
      fields.syncPlotVisual(t.id);fields.triggerPlotBounce(t.id);
    }
    this.target=null;
  }
}

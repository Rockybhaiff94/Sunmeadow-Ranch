import {morning,personality} from './voices';
import {AnimalManager, habits, type Animal} from './animals';
import {ANIMALS,type AnimalId} from './animalLogic';
import type {MaterialLibrary} from './materials';
import type {Group} from 'three';

type Visit='water'|'feed'|'roam'|'rest';
type Resident={a:Animal,tx:number,tz:number,visit:Visit,wait:number,timeout:number,callIn:number,cycle:number};
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

// Reserve the rear strip for the trough, hay and kennel. Display animals never enter player saves.
export class MarketPen {
  private crowDay=-1;
  readonly residents:Resident[]=[];
  readonly left:number;
  readonly right:number;
  readonly front:number;
  readonly rear:number;
  constructor(group:Group,m:MaterialLibrary,readonly species:AnimalId,readonly x:number,readonly z:number,readonly w:number,readonly d:number){
    const spec=ANIMALS[species],margin=spec.size.depth*.57+.22;
    this.left=x-w/2+margin;
    this.right=x+w/2-margin;
    this.rear=z-d*.31+.52+margin;
    if(species==='dog')this.rear=z-1.25+margin;
    this.front=z+d/2-margin;
    const area=(this.right-this.left)*(this.front-this.rear);
    const count=clamp(Math.floor(area/(2.8+spec.size.depth**2*1.55)),1,species==='chicken'?7:species==='dog'?4:6);
    const manager=new AnimalManager(m);
    const cols=Math.ceil(count/2);
    for(let i=0;i<count;i++){
      const px=this.left+(i%cols+.5)*(this.right-this.left)/cols;
      const pz=this.rear+(i<cols?.24:.76)*(this.front-this.rear);
      const a=manager.spawnAnimal(species,px,pz,{yaw:i*2.4,variant:i%spec.variants,forcedInstanceId:`market-${species}-${x}-${z}-${i}`});
      a.rig.root.position.y=.095;
      group.add(a.rig.root);
      this.residents.push({a,tx:px,tz:pz,visit:'roam',wait:i*.39,timeout:0,callIn:1+i*1.7*personality(a.instanceId).chatter,cycle:i*3});
    }
  }
  update(dt:number,x:number,z:number,life:number,night:number,audio?:import('./audio').AudioEngine,minutes=720){
    const visible=life>0&&Math.hypot(x-this.x,z-this.z)<100;
    const profile=habits[this.species];
    dt=Math.min(.08,dt);
    if(visible && audio && night<.78 && Math.hypot(x-this.x,z-this.z)<16){
      const day=morning(minutes);
      const rooster=day>=0 && day!==this.crowDay && this.species==='chicken'?
        this.residents.find(r=>r.a.variant>=3)?.a:undefined;
      if(rooster && audio.playAnimalSound('chicken',x,z,rooster.x,rooster.z,rooster,'dawn',true)){
        this.crowDay=day;
      }
    }
    for(const r of this.residents){
      const {a}=r,root=a.rig.root;
      root.visible=visible;
      if(!visible)continue;
      const asleep=night>.78;
      if(asleep && r.visit!=='rest'){
        r.visit='rest';r.wait=0;r.timeout=6;
        r.tx=a.x;r.tz=Math.min(this.front,a.z+1);
      }else if(!asleep && r.visit==='rest'){
        r.visit='roam';r.wait=Math.random();r.timeout=0;
      }
      if(!asleep && r.timeout===0 && (r.wait-=dt)<=0){
        const phase=r.cycle++%11;
        r.visit=phase===0?'water':phase===5?'feed':'roam';
        if(r.visit!=='roam' && this.residents.some(o=>o!==r&&o.visit===r.visit))r.visit='roam';
        r.tx=r.visit==='roam'?this.left+Math.random()*(this.right-this.left):this.x+this.w*(r.visit==='water'?-.26:.28);
        r.tz=r.visit==='roam'?this.rear+Math.random()*(this.front-this.rear):this.rear;
        r.timeout=6;r.wait=0;
      }
      const dx=r.tx-a.x,dz=r.tz-a.z,dist=Math.hypot(dx,dz);
      let step=0;
      if(r.timeout>0)r.timeout=Math.max(0,r.timeout-dt);
      if(r.timeout>0 && dist>.14){
        a.aiState='wander';a.idleSub='stand';
        let u=dx/dist,v=dz/dist;
        for(const o of this.residents){
          if(o===r)continue;
          const sx=a.x-o.a.x,sz=a.z-o.a.z,gap=Math.hypot(sx,sz)||.001;
          const force=Math.max(0,2.55*a.effectiveRadius-gap)/gap;
          u+=force*(sx+.4*sz);v+=force*(sz-.4*sx);
        }
        const angle=Math.atan2(u,v)-a.yaw;
        a.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*profile.turn));
        const pace=dist>2.6&&r.cycle%5<profile.burst*5?a.spec.runSpeed*.8:a.spec.walkSpeed;
        const travel=Math.min(dist,dt*pace*Math.max(0,Math.cos(angle)));
        const nx=clamp(a.x+Math.sin(a.yaw)*travel,this.left,this.right);
        const nz=clamp(a.z+Math.cos(a.yaw)*travel,this.rear,this.front);
        if(!this.residents.some(o=>o!==r&&Math.hypot(nx-o.a.x,nz-o.a.z)<2*a.effectiveRadius+.1)){
          step=Math.hypot(nx-a.x,nz-a.z);a.x=nx;a.z=nz;
        }
      }else{
        if(r.timeout!==0 || r.wait<=0){
          if(dist>.18&&!asleep)r.visit='roam';
          r.timeout=0;r.wait=asleep?Infinity:profile.pause*(.65+Math.random());
          const eating=r.visit==='feed'||r.visit==='water';
          a.aiState=asleep?'sleep':eating?r.visit==='water'?'go_to_water':'go_to_food':'idle';
          a.idleSub=asleep?'sit_lie':eating?'graze':this.species==='chicken'?'peck':
            this.species==='dog'?'look_around':r.cycle%3===0?'look_around':'graze';
        }
        if(r.visit==='water'||r.visit==='feed')a.yaw+=Math.atan2(Math.sin(Math.PI-a.yaw),Math.cos(Math.PI-a.yaw))*(1-Math.exp(-dt*6));
      }
      a.speed=dt?step/dt:0;
      if(audio && night<.78 && Math.hypot(x-a.x,z-a.z)<16 && (r.callIn-=dt)<=0){
        r.callIn=(8+Math.random()*10)*Math.sqrt(this.residents.length)*personality(a.instanceId).chatter;
        if(a.aiState!=='sleep')audio.playAnimalSound(a.species,x,z,a.x,a.z,a,
          a.species==='pig'&&a.aiState==='go_to_water'?'drink':a.voiceMood(),true);
      }
      root.position.set(a.x,.095,a.z);root.rotation.y=a.yaw;
      if(a.hoofContact(step))audio?.hoofAt(x,z,a.x,a.z,a.instanceId,a.speed>a.spec.walkSpeed*1.25);
      a.updateProceduralAnimation(dt,step);
    }
  }
}
